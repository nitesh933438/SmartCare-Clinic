/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ConsentChannel,
  ConsentPurpose,
  EngagementAuditEntityType,
  EngagementAuditRecord,
  FeedbackFollowUpHistoryEntry,
  FeedbackFollowUpRecord,
  FeedbackFollowUpStatus,
  LoyaltyEarningRule,
  LoyaltyEligibleActivityCategory,
  LoyaltyLedgerEntry,
  LoyaltyProgramConfig,
  LoyaltyProgrammeLifecycleStatus,
  OutreachProgrammeRecord,
  OutreachProgrammeStatus,
  OutreachProgrammeType,
  OutreachRegistrationRecord,
  OutreachRegistrationStatus,
  OutreachVolunteerAssignment,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientFeedbackRecord,
  PatientLoyaltySummary,
  PrivacyPreferenceUpdateSource,
  SatisfactionAnalyticsSlice,
  SatisfactionOutreachAnalyticsSummary,
  StaffRole,
  SurveyCategory,
  SurveyQuestionAnswer,
  SurveyQuestionDefinition,
  SurveyResponseRecord,
  SurveyTemplateRecord,
  SurveyTemplateStatus,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID, resolveRecordBranchId } from './branchIsolation';
import { getPatientConsentStatus, normalizePatientCommunicationPreferences } from './communicationConsent';
import { computePatientLoyaltySummary } from './crmEngagement';
import { SECRET_PATTERNS } from './securityOperations';

export interface EngagementActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  status?: string;
  branchId?: string;
  branchIds?: string[];
  crmAuthorized?: boolean;
  isPatientSession?: boolean;
  patientRecordId?: string;
}

export const MIN_ANALYTICS_GROUP_SIZE = 5;

export const SATISFACTION_OUTREACH_DISCLOSURES = {
  nonCashLoyaltyNotice:
    'Non-Cash Patient Appreciation Policy: Loyalty points are strictly non-cash, non-transferable, and create zero monetary or financial liability. Points are never awarded for clinical outcomes, prescriptions, medicine volumes, procedures, or referrals intended to influence medical decisions.',
  noStaffPunitiveRankingNotice:
    'Quality Improvement Safeguard: Patient satisfaction metrics are strictly aggregated at service-area, survey-template, and branch levels. Individual clinicians or staff members are never ranked or penalized using patient satisfaction scores.',
  privacyThresholdNotice:
    'Privacy Threshold Protection: Disaggregated satisfaction averages are automatically suppressed whenever fewer than 5 responses exist in a group to prevent re-identification of anonymous or low-volume respondents.',
  consentSeparationNotice:
    'Separate Outreach & Clinical Consent: Optional community outreach, promotional updates, and survey invitations require separate explicit opt-in and are suppressed immediately upon withdrawal. Essential clinical reminders (appointments, follow-ups, prescriptions, safety notices) are never impacted by outreach opt-outs.',
  noExternalGatewayNotice:
    'Free-Tier In-App Mode: Survey invitations, loyalty updates, and outreach notifications operate via the SmartCare Patient Portal and in-app Notification Center only. No paid SMS, WhatsApp, or external marketing gateway is configured.',
  noPhiSurveyNotice:
    'Data Minimization Notice: Please do not enter personal medical diagnoses, prescription details, laboratory readings, or government ID numbers into satisfaction surveys or outreach forms.',
} as const;

export const SURVEY_CATEGORY_LABELS: Record<SurveyCategory, { en: string; hi: string }> = {
  consultation_experience: {
    en: 'Consultation & Care Experience',
    hi: 'परामर्श एवं देखभाल अनुभव',
  },
  appointment_reception: {
    en: 'Appointment & Reception Experience',
    hi: 'अपॉइंटमेंट एवं रिसेप्शन अनुभव',
  },
  pharmacy_service: {
    en: 'Pharmacy Service Feedback',
    hi: 'फार्मेसी सेवा फीडबैक',
  },
  laboratory_diagnostic: {
    en: 'Laboratory & Diagnostic Service',
    hi: 'प्रयोगशाला एवं जांच सेवा',
  },
  overall_clinic: {
    en: 'Overall Clinic Experience',
    hi: 'समग्र क्लिनिक अनुभव',
  },
};

const SURVEY_PHI_BLOCK_PATTERNS: RegExp[] = [
  /\bdiagnosis\b/i,
  /\bhba1c\b/i,
  /\bmetformin\b/i,
  /\binsulin\b/i,
  /\btelmisartan\b/i,
  /\bchemotherapy\b/i,
  /\bhiv\b/i,
  /\btuberculosis\b/i,
  /\bprescription\s*(?:id|no|number|#)?\s*[:=]?\s*[a-z0-9-]+/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\b[6-9]\d{9}\b/,
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
];

const PROHIBITED_LOYALTY_CLINICAL_PATTERNS: RegExp[] = [
  /\bprescription\b/i,
  /\bmedicine\s*(?:purchase|sale|volume|dispens)/i,
  /\bpharmacy\s*(?:purchase|bill|spend)/i,
  /\bclinical\s*outcome\b/i,
  /\bdiagnos(?:is|ed|tic)\b/i,
  /\bsurgery\b/i,
  /\bprocedure\b/i,
  /\btreatment\s*(?:plan|sale|package|upgrade)\b/i,
  /\breferral\s*(?:bonus|commission|kickback|incentive)\b/i,
  /\bcash\s*(?:back|payout|redeem|refund|equivalent|voucher)\b/i,
  /\bextra\s*visit\s*bonus\b/i,
  /\blab\s*test\s*(?:commission|bonus|volume)\b/i,
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSequenceCode(prefix: string, existingCount: number, year?: string): string {
  const safeYear = year || new Date().getUTCFullYear().toString();
  return `${prefix}-${safeYear}-${String(existingCount + 1).padStart(4, '0')}`;
}

function isActorActive(actor: EngagementActorContext | null | undefined): boolean {
  if (!actor || !actor.uid) return false;
  if (!actor.status) return true;
  return actor.status.toLowerCase() === 'active';
}

export function assertNoUnnecessaryPhiInSurveyText(
  text: string | undefined,
  fieldLabel = 'Survey text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (SURVEY_PHI_BLOCK_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Data minimization safeguard: "${fieldLabel}" must not include patient diagnoses, medications, lab values, or government IDs.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not contain passwords, API keys, or authentication tokens.`
    );
  }
  return clean;
}

export function assertNonClinicalNonCashLoyaltyText(
  text: string | undefined,
  fieldLabel = 'Loyalty policy / reason'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (PROHIBITED_LOYALTY_CLINICAL_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Loyalty governance violation: "${fieldLabel}" cannot reference cash equivalents, prescriptions, clinical outcomes, procedures, or referral incentives.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(`Security safeguard: "${fieldLabel}" contains prohibited secret-like values.`);
  }
  return clean;
}

// ============================================================================
// 1. LEAST-PRIVILEGE RBAC & BRANCH ISOLATION
// ============================================================================

export function canActorAccessBranch(
  actor: EngagementActorContext | null | undefined,
  branchId?: string
): boolean {
  if (!isActorActive(actor)) return false;
  if (actor!.role === 'Admin') return true;
  if (actor!.isPatientSession || actor!.role === 'Patient') return true;
  if (!branchId || branchId === 'all') return true;
  return canStaffAccessBranch(
    {
      role: actor!.role as StaffRole,
      branchId: actor!.branchId,
      branchIds: actor!.branchIds,
    },
    resolveRecordBranchId(branchId)
  );
}

/**
 * Accountant has NO access to confidential feedback, survey responses, or community outreach by default.
 */
export function canActorViewSurveysAndFeedback(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor' || actor!.role === 'Receptionist') {
    return true;
  }
  if (actor!.role === 'Pharmacist') {
    return true; // Scoped strictly to pharmacy_service category unless crmAuthorized
  }
  return Boolean(actor!.crmAuthorized);
}

export function canActorManageSurveyTemplates(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  return (
    actor!.role === 'Admin' ||
    actor!.role === 'Receptionist' ||
    Boolean(actor!.crmAuthorized)
  );
}

export function canActorManageFeedbackFollowUp(
  actor: EngagementActorContext | null | undefined,
  category?: SurveyCategory | 'general_feedback'
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor' || actor!.role === 'Receptionist') {
    return true;
  }
  if (actor!.crmAuthorized) return true;
  if (actor!.role === 'Pharmacist') {
    return category === 'pharmacy_service';
  }
  return false;
}

export function canActorConfigureLoyaltyPolicy(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  return actor!.role === 'Admin';
}

export function canActorAwardGovernedLoyaltyPoints(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  return (
    actor!.role === 'Admin' ||
    actor!.role === 'Receptionist' ||
    Boolean(actor!.crmAuthorized)
  );
}

export function canActorViewOutreachProgrammes(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  if (actor!.role === 'Admin' || actor!.role === 'Doctor' || actor!.role === 'Receptionist') {
    return true;
  }
  return Boolean(actor!.crmAuthorized);
}

export function canActorManageOutreachProgrammes(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  return (
    actor!.role === 'Admin' ||
    actor!.role === 'Doctor' ||
    actor!.role === 'Receptionist' ||
    Boolean(actor!.crmAuthorized)
  );
}

export function canActorViewEngagementAudits(
  actor: EngagementActorContext | null | undefined
): boolean {
  if (!isActorActive(actor) || actor!.isPatientSession || actor!.role === 'Patient') return false;
  if (actor!.role === 'Accountant') return false;
  return actor!.role === 'Admin' || actor!.role === 'Doctor' || Boolean(actor!.crmAuthorized);
}

// ============================================================================
// 2. AUDIT HELPER
// ============================================================================

export function buildEngagementAuditRecord(params: {
  entityType: EngagementAuditEntityType;
  entityId: string;
  referenceCode: string;
  branchId: string;
  action: string;
  actor: EngagementActorContext;
  summary: string;
  nowIso?: string;
}): EngagementAuditRecord {
  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: makeId('eng_aud'),
    timestamp: nowIso,
    entityType: params.entityType,
    entityId: params.entityId,
    referenceCode: params.referenceCode,
    branchId: resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID),
    action: params.action.slice(0, 100),
    actorUid: params.actor.uid,
    actorName: params.actor.name.slice(0, 128),
    actorRole: params.actor.role,
    summary: params.summary.slice(0, 500),
  };
}

// ============================================================================
// 3. DEFAULT SEED DATA (FICTIONAL TEST DATA ONLY)
// ============================================================================

export const DEFAULT_SURVEY_TEMPLATES: SurveyTemplateRecord[] = [
  {
    id: 'srv_tmpl_consultation_v1',
    templateCode: 'SRV-2026-0001',
    category: 'consultation_experience',
    titleEn: 'Consultation & Care Communication Survey',
    titleHi: 'परामर्श एवं देखभाल संवाद सर्वेक्षण',
    descriptionEn:
      'Share your voluntary experience regarding consultation clarity, listening, and post-visit instructions. Do not include clinical diagnoses or prescriptions.',
    descriptionHi:
      'परामर्श की स्पष्टता, संवाद और विज़िट के बाद के निर्देशों पर अपना स्वैच्छिक अनुभव साझा करें। कृपया निदान या दवाओं का विवरण न लिखें।',
    consentExplanationEn:
      'Participation is completely voluntary and helps improve clinic service quality. You may submit anonymously. Declining will never affect your medical care.',
    consentExplanationHi:
      'भागीदारी पूर्णतः स्वैच्छिक है और क्लिनिक सेवा सुधार में मदद करती है। आप गुमनाम रूप से भी फीडबैक दे सकते हैं।',
    branchScope: 'all',
    department: 'General Medicine',
    allowAnonymous: true,
    requireExplicitConsent: true,
    publishDate: '2026-01-01',
    expiryDate: '2027-12-31',
    status: 'Published',
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T09:00:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Clinic Quality Admin',
        changeNotes: 'Initial bilingual consultation experience survey published.',
        questionsCount: 3,
      },
    ],
    questions: [
      {
        id: 'q_cons_1',
        promptEn: 'How clear were the explanations provided during your consultation?',
        promptHi: 'आपके परामर्श के दौरान दी गई जानकारी कितनी स्पष्ट थी?',
        type: 'rating_1_5',
        required: true,
        aspectKey: 'doctor_consultation_experience',
      },
      {
        id: 'q_cons_2',
        promptEn: 'Did you feel listened to and respected throughout your visit?',
        promptHi: 'क्या आपको अपनी पूरी विज़िट के दौरान सम्मान और ध्यान मिला?',
        type: 'yes_no',
        required: true,
      },
      {
        id: 'q_cons_3',
        promptEn: 'Any non-medical suggestions to improve clinic communication? (Optional)',
        promptHi: 'क्लिनिक संवाद बेहतर बनाने हेतु कोई गैर-चिकित्सीय सुझाव? (वैकल्पिक)',
        type: 'short_text',
        required: false,
      },
    ],
    createdByUid: 'admin-system',
    createdByName: 'Clinic Quality Admin',
    createdAt: '2026-01-01T09:00:00.000Z',
    updatedAt: '2026-01-01T09:00:00.000Z',
  },
  {
    id: 'srv_tmpl_reception_v1',
    templateCode: 'SRV-2026-0002',
    category: 'appointment_reception',
    titleEn: 'Appointment Scheduling & Front Desk Survey',
    titleHi: 'अपॉइंटमेंट और रिसेप्शन अनुभव सर्वेक्षण',
    descriptionEn:
      'Rate booking ease, check-in speed, waiting area comfort, and front-desk courtesy.',
    descriptionHi:
      'बुकिंग की सुगमता, चेक-इन गति, प्रतीक्षा क्षेत्र और रिसेप्शन व्यवहार पर फीडबैक दें।',
    consentExplanationEn:
      'Your optional feedback is reviewed in aggregate to improve queue flow and front-desk support.',
    consentExplanationHi:
      'आपका वैकल्पिक फीडबैक कतार प्रबंधन और रिसेप्शन सेवा सुधारने के लिए समग्र रूप से देखा जाता है।',
    branchScope: 'all',
    department: 'Front Desk',
    allowAnonymous: true,
    requireExplicitConsent: true,
    publishDate: '2026-01-01',
    expiryDate: '2027-12-31',
    status: 'Published',
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T09:10:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Clinic Quality Admin',
        changeNotes: 'Initial appointment & reception survey published.',
        questionsCount: 2,
      },
    ],
    questions: [
      {
        id: 'q_rec_1',
        promptEn: 'How smooth was your appointment booking and check-in experience?',
        promptHi: 'आपका अपॉइंटमेंट बुकिंग और चेक-इन अनुभव कैसा रहा?',
        type: 'rating_1_5',
        required: true,
        aspectKey: 'appointment_experience',
      },
      {
        id: 'q_rec_2',
        promptEn: 'How satisfied were you with waiting time transparency?',
        promptHi: 'प्रतीक्षा समय की पारदर्शिता से आप कितने संतुष्ट थे?',
        type: 'rating_1_5',
        required: true,
        aspectKey: 'waiting_time',
      },
    ],
    createdByUid: 'admin-system',
    createdByName: 'Clinic Quality Admin',
    createdAt: '2026-01-01T09:10:00.000Z',
    updatedAt: '2026-01-01T09:10:00.000Z',
  },
  {
    id: 'srv_tmpl_pharmacy_v1',
    templateCode: 'SRV-2026-0003',
    category: 'pharmacy_service',
    titleEn: 'Pharmacy Counter Service Feedback',
    titleHi: 'फार्मेसी काउंटर सेवा फीडबैक',
    descriptionEn:
      'Share non-clinical feedback on counter waiting time, counter courtesy, and billing clarity.',
    descriptionHi:
      'फार्मेसी काउंटर प्रतीक्षा समय, व्यवहार और बिलिंग स्पष्टता पर गैर-चिकित्सीय फीडबैक दें।',
    consentExplanationEn:
      'Voluntary pharmacy counter service feedback. Please do not list medicine names or dosages.',
    consentExplanationHi:
      'स्वैच्छिक फार्मेसी सेवा फीडबैक। कृपया दवाओं के नाम या खुराक न लिखें।',
    branchScope: 'all',
    department: 'Pharmacy',
    allowAnonymous: true,
    requireExplicitConsent: true,
    publishDate: '2026-01-01',
    expiryDate: '2027-12-31',
    status: 'Published',
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T09:15:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Clinic Quality Admin',
        changeNotes: 'Initial pharmacy service survey published.',
        questionsCount: 2,
      },
    ],
    questions: [
      {
        id: 'q_phm_1',
        promptEn: 'How satisfied were you with the pharmacy counter turnaround time?',
        promptHi: 'फार्मेसी काउंटर की सेवा गति से आप कितने संतुष्ट थे?',
        type: 'rating_1_5',
        required: true,
        aspectKey: 'pharmacy_service',
      },
      {
        id: 'q_phm_2',
        promptEn: 'Were counter instructions and receipt details clear?',
        promptHi: 'क्या काउंटर निर्देश और रसीद विवरण स्पष्ट थे?',
        type: 'yes_no',
        required: true,
      },
    ],
    createdByUid: 'admin-system',
    createdByName: 'Clinic Quality Admin',
    createdAt: '2026-01-01T09:15:00.000Z',
    updatedAt: '2026-01-01T09:15:00.000Z',
  },
  {
    id: 'srv_tmpl_lab_v1',
    templateCode: 'SRV-2026-0004',
    category: 'laboratory_diagnostic',
    titleEn: 'Laboratory & Diagnostic Service Experience',
    titleHi: 'प्रयोगशाला एवं जांच सेवा अनुभव',
    descriptionEn:
      'Evaluate sample collection comfort, waiting area cleanliness, and report turnaround communication.',
    descriptionHi:
      'सैंपल कलेक्शन सुविधा, स्वच्छता और रिपोर्ट समय की जानकारी पर अपना अनुभव साझा करें।',
    consentExplanationEn:
      'Optional diagnostic service survey. Do not share test names or clinical lab results.',
    consentExplanationHi:
      'वैकल्पिक जांच सेवा सर्वेक्षण। कृपया जांच रिपोर्ट या परिणाम न लिखें।',
    branchScope: 'all',
    department: 'Diagnostics',
    allowAnonymous: true,
    requireExplicitConsent: true,
    publishDate: '2026-01-01',
    expiryDate: '2027-12-31',
    status: 'Published',
    version: 1,
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-01-01T09:20:00.000Z',
        updatedByUid: 'admin-system',
        updatedByName: 'Clinic Quality Admin',
        changeNotes: 'Initial lab & diagnostic experience survey published.',
        questionsCount: 2,
      },
    ],
    questions: [
      {
        id: 'q_lab_1',
        promptEn: 'How comfortable and hygienic was the diagnostic collection area?',
        promptHi: 'जांच और सैंपल संग्रह क्षेत्र कितना स्वच्छ और सुविधाजनक था?',
        type: 'rating_1_5',
        required: true,
        aspectKey: 'laboratory_radiology_experience',
      },
      {
        id: 'q_lab_2',
        promptEn: 'Were expected report availability timelines explained clearly?',
        promptHi: 'क्या रिपोर्ट उपलब्ध होने की समय-सीमा स्पष्ट रूप से बताई गई थी?',
        type: 'yes_no',
        required: true,
      },
    ],
    createdByUid: 'admin-system',
    createdByName: 'Clinic Quality Admin',
    createdAt: '2026-01-01T09:20:00.000Z',
    updatedAt: '2026-01-01T09:20:00.000Z',
  },
];

export const DEFAULT_GOVERNED_LOYALTY_RULES: LoyaltyEarningRule[] = [
  {
    id: 'lrule_edu_attend',
    activityCategory: 'health_education_attendance',
    labelEn: 'Health Education Workshop Attendance',
    labelHi: 'स्वास्थ्य शिक्षा कार्यशाला में सहभागिता',
    pointsAwarded: 25,
    maxAwardsPerMonth: 2,
    enabled: true,
    nonClinicalVerified: true,
  },
  {
    id: 'lrule_outreach_part',
    activityCategory: 'community_outreach_participation',
    labelEn: 'Community Awareness Programme Participation',
    labelHi: 'सामुदायिक जागरूकता कार्यक्रम में भागीदारी',
    pointsAwarded: 30,
    maxAwardsPerMonth: 2,
    enabled: true,
    nonClinicalVerified: true,
  },
  {
    id: 'lrule_portal_onboard',
    activityCategory: 'portal_onboarding_milestone',
    labelEn: 'Patient Portal Digital Onboarding Completion',
    labelHi: 'पेशेंट पोर्टल डिजिटल ऑनबोर्डिंग पूर्णता',
    pointsAwarded: 20,
    maxAwardsPerMonth: 1,
    enabled: true,
    nonClinicalVerified: true,
  },
  {
    id: 'lrule_feedback_opt',
    activityCategory: 'optional_feedback_participation',
    labelEn: 'Voluntary Clinic Service Feedback Submission',
    labelHi: 'स्वैच्छिक क्लिनिक सेवा फीडबैक सहभागिता',
    pointsAwarded: 10,
    maxAwardsPerMonth: 2,
    enabled: true,
    nonClinicalVerified: true,
  },
];

export const DEFAULT_OUTREACH_PROGRAMMES: OutreachProgrammeRecord[] = [
  {
    id: 'out_prog_01',
    programmeCode: 'OUT-2026-0001',
    titleEn: 'Seasonal Preventive Hygiene & Wellness Workshop',
    titleHi: 'मौसमी स्वच्छता एवं स्वास्थ्य जागरूकता कार्यशाला',
    descriptionEn:
      'Open community education session covering hand hygiene, hydration, and home infection prevention practices. Voluntary opt-in registration only.',
    descriptionHi:
      'हाथ की स्वच्छता, जलयोजन और घरेलू संक्रमण रोकथाम पर सामुदायिक स्वास्थ्य शिक्षा सत्र। केवल स्वैच्छिक पंजीकरण।',
    programmeType: 'Health Education Workshop',
    branchId: 'branch-main',
    department: 'Preventive Care',
    eventDate: '2026-12-22',
    startTime: '10:00',
    endTime: '11:30',
    venue: 'SmartCare Main Branch — Community Hall (Ground Floor)',
    capacity: 40,
    assignedStaff: [
      {
        staffUid: 'usr-doc-demo',
        staffName: 'Dr. Ananya Mehta (Demo)',
        role: 'Doctor',
        assignmentRole: 'Lead Educator',
      },
      {
        staffUid: 'usr-recep-demo',
        staffName: 'Kavita FrontDesk (Demo)',
        role: 'Receptionist',
        assignmentRole: 'Registration Coordinator',
      },
    ],
    linkedEducationResourceIds: ['edu-res-01'],
    status: 'Published',
    requiresOutreachConsent: true,
    attendanceSummary: {
      registeredCount: 1,
      attendedCount: 0,
      cancelledCount: 0,
      noShowCount: 0,
    },
    createdByUid: 'admin-system',
    createdByName: 'Clinic Outreach Admin',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'out_prog_02',
    programmeCode: 'OUT-2026-0002',
    titleEn: 'Senior Mobility & Home Fall-Safety Awareness Camp',
    titleHi: 'वरिष्ठ नागरिक गतिशीलता एवं घरेलू सुरक्षा जागरूकता शिविर',
    descriptionEn:
      'Educational community programme for senior citizens and caregivers focusing on safe home ergonomics and mobility habits.',
    descriptionHi:
      'वरिष्ठ नागरिकों और देखभालकर्ताओं के लिए सुरक्षित घरेलू वातावरण और गतिशीलता पर जागरूकता कार्यक्रम।',
    programmeType: 'Community Awareness Programme',
    branchId: 'branch-north',
    department: 'Community Health',
    eventDate: '2026-12-28',
    startTime: '11:00',
    endTime: '12:30',
    venue: 'SmartCare North Branch — Wellness Room B',
    capacity: 30,
    assignedStaff: [
      {
        staffUid: 'usr-recep-north',
        staffName: 'Rohan NorthDesk (Demo)',
        role: 'Receptionist',
        assignmentRole: 'Event Coordinator',
      },
    ],
    linkedEducationResourceIds: [],
    status: 'Published',
    requiresOutreachConsent: true,
    attendanceSummary: {
      registeredCount: 0,
      attendedCount: 0,
      cancelledCount: 0,
      noShowCount: 0,
    },
    createdByUid: 'admin-system',
    createdByName: 'Clinic Outreach Admin',
    createdAt: '2026-12-02T09:00:00.000Z',
    updatedAt: '2026-12-02T09:00:00.000Z',
  },
];

export const INITIAL_SURVEY_RESPONSES: SurveyResponseRecord[] = [
  {
    id: 'srsp_demo_1',
    responseCode: 'RSP-2026-0001',
    templateId: 'srv_tmpl_consultation_v1',
    templateCode: 'SRV-2026-0001',
    templateVersion: 1,
    category: 'consultation_experience',
    branchId: 'branch-main',
    department: 'General Medicine',
    patientId: 'pat-1',
    patientUid: 'pat-uid-1',
    patientCode: 'SC-2026-0001',
    anonymous: false,
    consentConfirmed: true,
    consentRecordedAt: '2026-12-05T10:00:00.000Z',
    languageUsed: 'en',
    overallRating: 5,
    answers: [
      { questionId: 'q_cons_1', ratingValue: 5 },
      { questionId: 'q_cons_2', booleanValue: true },
    ],
    optionalComment: 'Clear communication and smooth visit check-in.',
    idempotencyKey: 'srv_tmpl_consultation_v1__pat-1__2026-12-05',
    submittedAt: '2026-12-05T10:00:00.000Z',
    immutableLocked: true,
  },
  {
    id: 'srsp_demo_2',
    responseCode: 'RSP-2026-0002',
    templateId: 'srv_tmpl_reception_v1',
    templateCode: 'SRV-2026-0002',
    templateVersion: 1,
    category: 'appointment_reception',
    branchId: 'branch-main',
    department: 'Front Desk',
    patientId: 'pat-2',
    patientUid: 'pat-uid-2',
    patientCode: 'SC-2026-0002',
    anonymous: true,
    consentConfirmed: true,
    consentRecordedAt: '2026-12-06T11:30:00.000Z',
    languageUsed: 'hi',
    overallRating: 2,
    answers: [
      { questionId: 'q_rec_1', ratingValue: 3 },
      { questionId: 'q_rec_2', ratingValue: 2 },
    ],
    optionalComment: 'Waiting display board could announce token updates faster.',
    idempotencyKey: 'srv_tmpl_reception_v1__pat-2__2026-12-06',
    submittedAt: '2026-12-06T11:30:00.000Z',
    immutableLocked: true,
  },
];

export const INITIAL_FEEDBACK_FOLLOWUPS: FeedbackFollowUpRecord[] = [
  {
    id: 'fup_demo_1',
    followUpCode: 'FUP-2026-0001',
    sourceType: 'survey_response',
    sourceRecordId: 'srsp_demo_2',
    sourceReferenceCode: 'RSP-2026-0002',
    branchId: 'branch-main',
    department: 'Front Desk',
    category: 'appointment_reception',
    anonymous: true,
    overallRating: 2,
    status: 'Under Review',
    communicationPreferenceChecked: true,
    patientContactAllowed: false,
    history: [
      {
        id: 'fuph_1',
        timestamp: '2026-12-06T12:00:00.000Z',
        actorUid: 'admin-system',
        actorName: 'Clinic Quality Admin',
        actorRole: 'Admin',
        action: 'Follow-up Created',
        newStatus: 'Under Review',
        notes: 'Anonymous low-rating reception response flagged for queue display workflow review (no direct patient outreach because submission is anonymous).',
      },
    ],
    createdByUid: 'admin-system',
    createdByName: 'Clinic Quality Admin',
    createdAt: '2026-12-06T12:00:00.000Z',
    updatedAt: '2026-12-06T12:00:00.000Z',
  },
];

export const INITIAL_OUTREACH_REGISTRATIONS: OutreachRegistrationRecord[] = [
  {
    id: 'oreg_out_prog_01_pat-1',
    registrationCode: 'OREG-2026-0001',
    programmeId: 'out_prog_01',
    programmeCode: 'OUT-2026-0001',
    programmeTitleEn: 'Seasonal Preventive Hygiene & Wellness Workshop',
    branchId: 'branch-main',
    patientId: 'pat-1',
    patientUid: 'pat-uid-1',
    patientCode: 'SC-2026-0001',
    patientName: 'Aarav Sharma (Demo)',
    consentConfirmedByPatient: true,
    consentSource: 'Patient Portal',
    consentTimestamp: '2026-12-04T09:30:00.000Z',
    status: 'Registered',
    registeredByUid: 'pat-uid-1',
    registeredByRole: 'Patient',
    registeredAt: '2026-12-04T09:30:00.000Z',
    updatedAt: '2026-12-04T09:30:00.000Z',
  },
];

// ============================================================================
// 4. SURVEY TEMPLATE MANAGEMENT (VERSIONED, BILINGUAL, CONSENT-AWARE)
// ============================================================================

export function createOrUpdateSurveyTemplate(params: {
  existing?: SurveyTemplateRecord | null;
  category: SurveyCategory;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  consentExplanationEn: string;
  consentExplanationHi: string;
  branchScope: string;
  department?: string;
  allowAnonymous: boolean;
  requireExplicitConsent: boolean;
  publishDate: string;
  expiryDate: string;
  status?: SurveyTemplateStatus;
  questions: SurveyQuestionDefinition[];
  changeNotes: string;
  existingCount: number;
  actor: EngagementActorContext;
  nowIso?: string;
}): { record?: SurveyTemplateRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageSurveyTemplates(params.actor)) {
    return {
      error: 'Unauthorized: Only Admin, Receptionist, or CRM-authorized staff can manage survey templates.',
    };
  }
  const branchScope = params.branchScope || 'all';
  if (branchScope !== 'all' && !canActorAccessBranch(params.actor, branchScope)) {
    return { error: 'Branch isolation error: cannot manage survey template for another branch.' };
  }

  try {
    const titleEn = assertNoUnnecessaryPhiInSurveyText(params.titleEn, 'Survey Title (English)');
    const titleHi = assertNoUnnecessaryPhiInSurveyText(params.titleHi, 'Survey Title (Hindi)');
    const descriptionEn = assertNoUnnecessaryPhiInSurveyText(params.descriptionEn, 'Description (English)');
    const descriptionHi = assertNoUnnecessaryPhiInSurveyText(params.descriptionHi, 'Description (Hindi)');
    const consentExplanationEn = assertNoUnnecessaryPhiInSurveyText(
      params.consentExplanationEn,
      'Consent Explanation (English)'
    );
    const consentExplanationHi = assertNoUnnecessaryPhiInSurveyText(
      params.consentExplanationHi,
      'Consent Explanation (Hindi)'
    );
    const changeNotes = assertNoUnnecessaryPhiInSurveyText(params.changeNotes, 'Version Change Notes');

    if (titleEn.length < 4 || titleHi.length < 3) {
      return { error: 'Both English and Hindi survey titles are required.' };
    }
    if (!params.publishDate || !params.expiryDate || params.expiryDate < params.publishDate) {
      return { error: 'Valid publish and expiry dates are required (expiry date must be on or after publish date).' };
    }
    if (!params.questions || params.questions.length === 0) {
      return { error: 'Survey template must contain at least one question.' };
    }
    if (changeNotes.length < 4) {
      return { error: 'Version change notes (at least 4 characters) are required.' };
    }

    const sanitizedQuestions: SurveyQuestionDefinition[] = params.questions.map((q, idx) => ({
      id: q.id?.trim() || `q_${Date.now()}_${idx + 1}`,
      promptEn: assertNoUnnecessaryPhiInSurveyText(q.promptEn, `Question ${idx + 1} (English)`),
      promptHi: assertNoUnnecessaryPhiInSurveyText(q.promptHi, `Question ${idx + 1} (Hindi)`),
      type: q.type,
      required: Boolean(q.required),
      ...(q.aspectKey ? { aspectKey: q.aspectKey } : {}),
    }));

    for (const q of sanitizedQuestions) {
      if (q.promptEn.length < 5 || q.promptHi.length < 3) {
        return { error: 'Every survey question requires both English and Hindi prompts.' };
      }
    }

    const nowIso = params.nowIso || new Date().toISOString();

    if (params.existing) {
      const nextVersion = params.existing.version + 1;
      const updated: SurveyTemplateRecord = {
        ...params.existing,
        category: params.category,
        titleEn,
        titleHi,
        descriptionEn,
        descriptionHi,
        consentExplanationEn,
        consentExplanationHi,
        branchScope,
        department: params.department?.trim() || undefined,
        allowAnonymous: Boolean(params.allowAnonymous),
        requireExplicitConsent: Boolean(params.requireExplicitConsent),
        publishDate: params.publishDate,
        expiryDate: params.expiryDate,
        status: params.status || params.existing.status,
        version: nextVersion,
        versionHistory: [
          ...params.existing.versionHistory,
          {
            version: nextVersion,
            updatedAt: nowIso,
            updatedByUid: params.actor.uid,
            updatedByName: params.actor.name,
            changeNotes,
            questionsCount: sanitizedQuestions.length,
          },
        ],
        questions: sanitizedQuestions,
        updatedAt: nowIso,
      };
      const audit = buildEngagementAuditRecord({
        entityType: 'survey_template',
        entityId: updated.id,
        referenceCode: updated.templateCode,
        branchId: branchScope === 'all' ? DEFAULT_BRANCH_ID : branchScope,
        action: `Survey Template Revised (v${nextVersion})`,
        actor: params.actor,
        summary: `Updated survey template ${updated.templateCode} to v${nextVersion}: ${changeNotes}`,
        nowIso,
      });
      return { record: updated, audit };
    }

    const id = makeId('srv_tmpl');
    const templateCode = makeSequenceCode('SRV', params.existingCount);
    const created: SurveyTemplateRecord = {
      id,
      templateCode,
      category: params.category,
      titleEn,
      titleHi,
      descriptionEn,
      descriptionHi,
      consentExplanationEn,
      consentExplanationHi,
      branchScope,
      department: params.department?.trim() || undefined,
      allowAnonymous: Boolean(params.allowAnonymous),
      requireExplicitConsent: Boolean(params.requireExplicitConsent),
      publishDate: params.publishDate,
      expiryDate: params.expiryDate,
      status: params.status || 'Draft',
      version: 1,
      versionHistory: [
        {
          version: 1,
          updatedAt: nowIso,
          updatedByUid: params.actor.uid,
          updatedByName: params.actor.name,
          changeNotes,
          questionsCount: sanitizedQuestions.length,
        },
      ],
      questions: sanitizedQuestions,
      createdByUid: params.actor.uid,
      createdByName: params.actor.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'survey_template',
      entityId: created.id,
      referenceCode: created.templateCode,
      branchId: branchScope === 'all' ? DEFAULT_BRANCH_ID : branchScope,
      action: 'Survey Template Created',
      actor: params.actor,
      summary: `Created survey template ${created.templateCode} (${created.category}, status=${created.status}).`,
      nowIso,
    });

    return { record: created, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to validate survey template.' };
  }
}

export function transitionSurveyTemplateStatus(params: {
  template: SurveyTemplateRecord;
  nextStatus: SurveyTemplateStatus;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: SurveyTemplateRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageSurveyTemplates(params.actor)) {
    return { error: 'Unauthorized: Cannot change survey template publication status.' };
  }
  if (
    params.template.branchScope !== 'all' &&
    !canActorAccessBranch(params.actor, params.template.branchScope)
  ) {
    return { error: 'Branch isolation error: cannot modify template from another branch.' };
  }
  const nowIso = params.nowIso || new Date().toISOString();
  const updated: SurveyTemplateRecord = {
    ...params.template,
    status: params.nextStatus,
    updatedAt: nowIso,
  };
  const audit = buildEngagementAuditRecord({
    entityType: 'survey_template',
    entityId: updated.id,
    referenceCode: updated.templateCode,
    branchId: updated.branchScope === 'all' ? DEFAULT_BRANCH_ID : updated.branchScope,
    action: `Survey Template ${params.nextStatus}`,
    actor: params.actor,
    summary: `Survey template ${updated.templateCode} (v${updated.version}) status set to ${params.nextStatus}.`,
    nowIso,
  });
  return { updated, audit };
}

export function getAvailableSurveysForPatient(
  templates: SurveyTemplateRecord[],
  patientBranchId: string | undefined,
  todayDate?: string
): SurveyTemplateRecord[] {
  const today = (todayDate || new Date().toISOString()).slice(0, 10);
  const resolvedBranch = resolveRecordBranchId(patientBranchId || DEFAULT_BRANCH_ID);
  return templates.filter((t) => {
    if (t.status !== 'Published') return false;
    if (t.publishDate > today || t.expiryDate < today) return false;
    return t.branchScope === 'all' || resolveRecordBranchId(t.branchScope) === resolvedBranch;
  });
}

// ============================================================================
// 5. SURVEY RESPONSE SUBMISSION, ANONYMOUS REDACTION & DUPLICATE PREVENTION
// ============================================================================

export function buildSurveyResponseIdempotencyKey(params: {
  templateId: string;
  templateVersion: number;
  patientId: string;
  linkedAppointmentId?: string;
  submissionDate?: string;
}): string {
  const scopePart = params.linkedAppointmentId
    ? `appt_${params.linkedAppointmentId}`
    : `day_${(params.submissionDate || new Date().toISOString()).slice(0, 10)}`;
  const raw = `srsp_${params.templateId}_v${params.templateVersion}_${params.patientId}_${scopePart}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export function submitPatientSurveyResponse(params: {
  template: SurveyTemplateRecord;
  patientId: string;
  patientUid: string;
  patientCode?: string;
  branchId: string;
  anonymous: boolean;
  consentConfirmed: boolean;
  languageUsed: 'en' | 'hi';
  overallRating: number;
  answers: SurveyQuestionAnswer[];
  optionalComment?: string;
  linkedAppointmentId?: string;
  existingResponses: SurveyResponseRecord[];
  actor: EngagementActorContext;
  nowIso?: string;
}): { record?: SurveyResponseRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!isActorActive(params.actor)) {
    return { error: 'Authentication required to submit a patient satisfaction survey.' };
  }
  if (params.actor.role !== 'Patient' || params.actor.uid !== params.patientUid) {
    return {
      error: 'Ownership violation: Only the authenticated patient may submit their own survey response.',
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const today = nowIso.slice(0, 10);

  if (params.template.status !== 'Published') {
    return { error: 'This survey is not currently published for patient responses.' };
  }
  if (params.template.publishDate > today || params.template.expiryDate < today) {
    return { error: 'This survey has expired or is outside its active response window.' };
  }
  if (params.template.requireExplicitConsent && !params.consentConfirmed) {
    return { error: 'Explicit participation consent is required before submitting this survey.' };
  }
  if (params.anonymous && !params.template.allowAnonymous) {
    return { error: 'Anonymous submissions are not enabled for this survey template.' };
  }
  if (!Number.isInteger(params.overallRating) || params.overallRating < 1 || params.overallRating > 5) {
    return { error: 'Overall satisfaction rating must be an integer between 1 and 5.' };
  }

  // Validate required questions & PHI guard on text answers
  const cleanedAnswers: SurveyQuestionAnswer[] = [];
  try {
    for (const q of params.template.questions) {
      const ans = params.answers.find((a) => a.questionId === q.id);
      if (q.required && !ans) {
        return { error: `Required survey question "${q.promptEn}" must be answered.` };
      }
      if (!ans) continue;
      if (q.type === 'rating_1_5') {
        if (!Number.isInteger(ans.ratingValue) || ans.ratingValue! < 1 || ans.ratingValue! > 5) {
          return { error: `Rating answer for "${q.promptEn}" must be an integer between 1 and 5.` };
        }
        cleanedAnswers.push({ questionId: q.id, ratingValue: ans.ratingValue });
      } else if (q.type === 'yes_no') {
        if (typeof ans.booleanValue !== 'boolean') {
          return { error: `Yes/No answer required for "${q.promptEn}".` };
        }
        cleanedAnswers.push({ questionId: q.id, booleanValue: ans.booleanValue });
      } else {
        const cleanText = assertNoUnnecessaryPhiInSurveyText(ans.textValue, q.promptEn);
        if (cleanText.length > 500) {
          return { error: 'Survey text answer cannot exceed 500 characters.' };
        }
        if (q.required && cleanText.length < 2) {
          return { error: `Please provide a response for "${q.promptEn}".` };
        }
        cleanedAnswers.push({ questionId: q.id, textValue: cleanText });
      }
    }

    const cleanComment = params.optionalComment
      ? assertNoUnnecessaryPhiInSurveyText(params.optionalComment, 'Optional Survey Comment')
      : undefined;
    if (cleanComment && cleanComment.length > 800) {
      return { error: 'Optional comment cannot exceed 800 characters.' };
    }

    const idempotencyKey = buildSurveyResponseIdempotencyKey({
      templateId: params.template.id,
      templateVersion: params.template.version,
      patientId: params.patientId,
      linkedAppointmentId: params.linkedAppointmentId,
      submissionDate: today,
    });

    const dup = params.existingResponses.find(
      (r) => r.idempotencyKey === idempotencyKey || r.id === idempotencyKey
    );
    if (dup) {
      return {
        error: `Duplicate survey submission blocked: response ${dup.responseCode} was already submitted for this survey and visit.`,
      };
    }

    const resolvedBranch = resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID);
    const responseCode = makeSequenceCode('RSP', params.existingResponses.length);
    const record: SurveyResponseRecord = {
      id: idempotencyKey,
      responseCode,
      templateId: params.template.id,
      templateCode: params.template.templateCode,
      templateVersion: params.template.version,
      category: params.template.category,
      branchId: resolvedBranch,
      ...(params.template.department ? { department: params.template.department } : {}),
      patientId: params.patientId,
      patientUid: params.patientUid,
      ...(params.patientCode ? { patientCode: params.patientCode } : {}),
      anonymous: Boolean(params.anonymous),
      consentConfirmed: Boolean(params.consentConfirmed),
      consentRecordedAt: nowIso,
      languageUsed: params.languageUsed,
      overallRating: params.overallRating,
      answers: cleanedAnswers,
      ...(cleanComment ? { optionalComment: cleanComment } : {}),
      ...(params.linkedAppointmentId ? { linkedAppointmentId: params.linkedAppointmentId } : {}),
      idempotencyKey,
      submittedAt: nowIso,
      immutableLocked: true,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'survey_response',
      entityId: record.id,
      referenceCode: record.responseCode,
      branchId: resolvedBranch,
      action: 'Survey Response Submitted',
      actor: params.actor,
      summary: `Survey ${record.templateCode} (v${record.templateVersion}) submitted (${record.anonymous ? 'anonymous' : 'identified'}, rating=${record.overallRating}/5).`,
      nowIso,
    });

    return { record, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to submit survey response.' };
  }
}

export function redactSurveyResponseForStaff(response: SurveyResponseRecord): SurveyResponseRecord {
  if (!response.anonymous) return response;
  return {
    ...response,
    patientId: 'ANONYMOUS',
    patientUid: 'anonymous',
    patientCode: 'Anonymous',
  };
}

export function filterSurveyResponsesForActor(
  responses: SurveyResponseRecord[],
  actor: EngagementActorContext | null | undefined,
  branchFilter = 'all'
): SurveyResponseRecord[] {
  if (!canActorViewSurveysAndFeedback(actor)) return [];

  return responses
    .filter((r) => {
      const resolvedBranch = resolveRecordBranchId(r.branchId);
      if (branchFilter !== 'all' && resolvedBranch !== branchFilter) return false;
      if (!canActorAccessBranch(actor, resolvedBranch)) return false;
      if (actor!.role === 'Pharmacist' && !actor!.crmAuthorized) {
        return r.category === 'pharmacy_service';
      }
      return true;
    })
    .map(redactSurveyResponseForStaff);
}

export function filterSurveyResponsesForPatientPortal(
  responses: SurveyResponseRecord[],
  patientUid: string,
  patientId?: string
): SurveyResponseRecord[] {
  if (!patientUid) return [];
  return responses
    .filter((r) => r.patientUid === patientUid || (Boolean(patientId) && r.patientId === patientId))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

// ============================================================================
// 6. PATIENT EXPERIENCE FOLLOW-UP & SERVICE RECOVERY (APPEND-ONLY)
// ============================================================================

export function createFeedbackFollowUp(params: {
  sourceType: 'patient_feedback' | 'survey_response';
  sourceRecordId: string;
  sourceReferenceCode: string;
  branchId: string;
  department?: string;
  category: SurveyCategory | 'general_feedback';
  patientId?: string;
  patientUid?: string;
  patientCode?: string;
  anonymous: boolean;
  overallRating: number;
  initialNotes: string;
  patientConsents?: PatientConsentRecord[];
  patientPreferences?: PatientCommunicationPreferences | null;
  existingFollowUps: FeedbackFollowUpRecord[];
  actor: EngagementActorContext;
  nowIso?: string;
}): { record?: FeedbackFollowUpRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageFeedbackFollowUp(params.actor, params.category)) {
    return { error: 'Unauthorized: Role lacks permission to initiate feedback service recovery follow-up.' };
  }
  const resolvedBranch = resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID);
  if (!canActorAccessBranch(params.actor, resolvedBranch)) {
    return { error: 'Branch isolation error: cannot create follow-up for another branch.' };
  }
  const dup = params.existingFollowUps.find(
    (f) => f.sourceType === params.sourceType && f.sourceRecordId === params.sourceRecordId
  );
  if (dup) {
    return { error: `Follow-up ${dup.followUpCode} already exists for ${params.sourceReferenceCode}.` };
  }

  const cleanNotes = (params.initialNotes || '').trim();
  if (cleanNotes.length < 5) {
    return { error: 'Initial follow-up review notes (at least 5 characters) are required.' };
  }

  // Respect anonymity and patient communication preferences
  let patientContactAllowed = false;
  if (!params.anonymous && params.patientUid) {
    const recallStatus = getPatientConsentStatus(
      params.patientConsents || [],
      params.patientUid,
      'recall_outreach_calls'
    );
    const prefs = normalizePatientCommunicationPreferences(
      params.patientPreferences,
      params.patientUid,
      params.patientId,
      params.patientCode
    );
    patientContactAllowed = recallStatus !== 'Withdrawn' && prefs.appointmentReminders;
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const id = makeId('fup');
  const followUpCode = makeSequenceCode('FUP', params.existingFollowUps.length);

  const initialEntry: FeedbackFollowUpHistoryEntry = {
    id: makeId('fuph'),
    timestamp: nowIso,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: 'Follow-up Initiated',
    newStatus: 'Under Review',
    notes: cleanNotes,
  };

  const record: FeedbackFollowUpRecord = {
    id,
    followUpCode,
    sourceType: params.sourceType,
    sourceRecordId: params.sourceRecordId,
    sourceReferenceCode: params.sourceReferenceCode,
    branchId: resolvedBranch,
    ...(params.department ? { department: params.department } : {}),
    category: params.category,
    ...(!params.anonymous && params.patientId ? { patientId: params.patientId } : {}),
    ...(!params.anonymous && params.patientUid ? { patientUid: params.patientUid } : {}),
    ...(!params.anonymous && params.patientCode ? { patientCode: params.patientCode } : {}),
    anonymous: params.anonymous,
    overallRating: params.overallRating,
    status: 'Under Review',
    communicationPreferenceChecked: true,
    patientContactAllowed,
    history: [initialEntry],
    createdByUid: params.actor.uid,
    createdByName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'feedback_followup',
    entityId: record.id,
    referenceCode: record.followUpCode,
    branchId: resolvedBranch,
    action: 'Feedback Follow-up Created',
    actor: params.actor,
    summary: `Opened service recovery follow-up ${record.followUpCode} for ${record.sourceReferenceCode} without modifying original feedback.`,
    nowIso,
  });

  return { record, audit };
}

export function updateFeedbackFollowUpWorkflow(params: {
  followUp: FeedbackFollowUpRecord;
  nextStatus: FeedbackFollowUpStatus;
  notes: string;
  assignedToUid?: string;
  assignedToName?: string;
  assignedToRole?: StaffRole;
  serviceRecoveryTaskId?: string;
  serviceRecoveryTaskCode?: string;
  escalatedComplaintId?: string;
  escalatedComplaintNumber?: string;
  resolutionSummary?: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: FeedbackFollowUpRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageFeedbackFollowUp(params.actor, params.followUp.category)) {
    return { error: 'Unauthorized: Role cannot update feedback follow-up records.' };
  }
  if (!canActorAccessBranch(params.actor, params.followUp.branchId)) {
    return { error: 'Branch isolation error: cannot update follow-up from another branch.' };
  }
  const cleanNotes = (params.notes || '').trim();
  if (cleanNotes.length < 4) {
    return { error: 'Action notes (at least 4 characters) are required for the append-only follow-up history.' };
  }
  if (params.nextStatus === 'Resolved' && (!params.resolutionSummary || params.resolutionSummary.trim().length < 5)) {
    return { error: 'Resolution summary (at least 5 characters) is required to mark follow-up Resolved.' };
  }
  if (params.nextStatus === 'Escalated to Complaint' && !params.escalatedComplaintId) {
    return { error: 'Linked complaint reference is required when escalating to Complaint Management.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const historyEntry: FeedbackFollowUpHistoryEntry = {
    id: makeId('fuph'),
    timestamp: nowIso,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action:
      params.nextStatus === 'Follow-up Assigned'
        ? 'Follow-up Assigned'
        : params.nextStatus === 'Escalated to Complaint'
        ? 'Escalated to Complaint Management'
        : `Status Updated to ${params.nextStatus}`,
    previousStatus: params.followUp.status,
    newStatus: params.nextStatus,
    notes: cleanNotes,
  };

  const updated: FeedbackFollowUpRecord = {
    ...params.followUp,
    status: params.nextStatus,
    ...(params.assignedToUid
      ? {
          assignedToUid: params.assignedToUid,
          assignedToName: params.assignedToName,
          assignedToRole: params.assignedToRole,
        }
      : {}),
    ...(params.serviceRecoveryTaskId
      ? {
          serviceRecoveryTaskId: params.serviceRecoveryTaskId,
          serviceRecoveryTaskCode: params.serviceRecoveryTaskCode,
        }
      : {}),
    ...(params.escalatedComplaintId
      ? {
          escalatedComplaintId: params.escalatedComplaintId,
          escalatedComplaintNumber: params.escalatedComplaintNumber,
        }
      : {}),
    ...(params.resolutionSummary?.trim()
      ? { resolutionSummary: params.resolutionSummary.trim() }
      : {}),
    history: [...params.followUp.history, historyEntry],
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'feedback_followup',
    entityId: updated.id,
    referenceCode: updated.followUpCode,
    branchId: updated.branchId,
    action: historyEntry.action,
    actor: params.actor,
    summary: `Follow-up ${updated.followUpCode} moved ${params.followUp.status} -> ${updated.status}.`,
    nowIso,
  });

  return { updated, audit };
}

export function acknowledgeFeedbackFollowUpByPatient(params: {
  followUp: FeedbackFollowUpRecord;
  acknowledgementNote: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: FeedbackFollowUpRecord; audit?: EngagementAuditRecord; error?: string } {
  if (
    params.actor.role !== 'Patient' ||
    !params.followUp.patientUid ||
    params.followUp.patientUid !== params.actor.uid
  ) {
    return { error: 'Ownership violation: Only the linked patient may acknowledge this service recovery follow-up.' };
  }
  if (params.followUp.anonymous) {
    return { error: 'Anonymous feedback follow-ups cannot be linked back to a patient identity.' };
  }
  const cleanNote = (params.acknowledgementNote || 'Patient acknowledged clinic follow-up response.').trim();
  const nowIso = params.nowIso || new Date().toISOString();

  const historyEntry: FeedbackFollowUpHistoryEntry = {
    id: makeId('fuph'),
    timestamp: nowIso,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: 'Patient',
    action: 'Patient Acknowledged',
    previousStatus: params.followUp.status,
    newStatus: 'Patient Acknowledged',
    notes: cleanNote,
  };

  const updated: FeedbackFollowUpRecord = {
    ...params.followUp,
    status: 'Patient Acknowledged',
    patientAcknowledgedAt: nowIso,
    patientAcknowledgementNote: cleanNote,
    history: [...params.followUp.history, historyEntry],
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'feedback_followup',
    entityId: updated.id,
    referenceCode: updated.followUpCode,
    branchId: updated.branchId,
    action: 'Patient Acknowledged Follow-up',
    actor: params.actor,
    summary: `Patient acknowledged follow-up ${updated.followUpCode}.`,
    nowIso,
  });

  return { updated, audit };
}

export function filterFeedbackFollowUpsForActor(
  followUps: FeedbackFollowUpRecord[],
  actor: EngagementActorContext | null | undefined,
  branchFilter = 'all'
): FeedbackFollowUpRecord[] {
  if (!canActorViewSurveysAndFeedback(actor)) return [];
  return followUps.filter((f) => {
    const resolvedBranch = resolveRecordBranchId(f.branchId);
    if (branchFilter !== 'all' && resolvedBranch !== branchFilter) return false;
    if (!canActorAccessBranch(actor, resolvedBranch)) return false;
    if (actor!.role === 'Pharmacist' && !actor!.crmAuthorized) {
      return f.category === 'pharmacy_service';
    }
    return true;
  });
}

// ============================================================================
// 7. LOYALTY PROGRAMME GOVERNANCE (NON-CASH, NON-TRANSFERABLE, NON-CLINICAL)
// ============================================================================

export function normalizeGovernedLoyaltyConfig(config: LoyaltyProgramConfig): LoyaltyProgramConfig {
  return {
    ...config,
    lifecycleStatus:
      config.lifecycleStatus || (config.enabled ? 'Active' : 'Paused'),
    nonCashOnly: config.nonCashOnly !== false,
    nonTransferable: config.nonTransferable !== false,
    eligibleActivities:
      config.eligibleActivities && config.eligibleActivities.length > 0
        ? config.eligibleActivities
        : DEFAULT_GOVERNED_LOYALTY_RULES,
    prohibitedClinicalIncentivesNotice:
      config.prohibitedClinicalIncentivesNotice ||
      SATISFACTION_OUTREACH_DISCLOSURES.nonCashLoyaltyNotice,
  };
}

export function updateGovernedLoyaltyPolicy(params: {
  currentConfig: LoyaltyProgramConfig;
  programName: string;
  lifecycleStatus: LoyaltyProgrammeLifecycleStatus;
  expiryDays: number;
  eligibleActivities: LoyaltyEarningRule[];
  termsAndConditions: string;
  nonCashOnly: boolean;
  nonTransferable: boolean;
  pausedOrClosedReason?: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: LoyaltyProgramConfig; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorConfigureLoyaltyPolicy(params.actor)) {
    return { error: 'Unauthorized: Only a Clinic Admin may configure loyalty programme governance policies.' };
  }
  if (!params.nonCashOnly || !params.nonTransferable) {
    return {
      error:
        'Governance restriction: Loyalty points must remain strictly non-cash and non-transferable. Cash-equivalent rewards and financial liabilities are prohibited.',
    };
  }
  if (!Number.isInteger(params.expiryDays) || params.expiryDays < 30 || params.expiryDays > 3650) {
    return { error: 'Expiry policy must be an integer between 30 and 3650 days.' };
  }
  if (
    (params.lifecycleStatus === 'Paused' || params.lifecycleStatus === 'Closed') &&
    (!params.pausedOrClosedReason || params.pausedOrClosedReason.trim().length < 5)
  ) {
    return { error: `A governance reason (at least 5 characters) is required when setting programme status to ${params.lifecycleStatus}.` };
  }

  try {
    const programName = assertNonClinicalNonCashLoyaltyText(params.programName, 'Programme Name');
    const terms = assertNonClinicalNonCashLoyaltyText(params.termsAndConditions, 'Programme Terms');
    if (programName.length < 4 || terms.length < 10) {
      return { error: 'Valid programme name and transparent terms & conditions are required.' };
    }

    const sanitizedRules: LoyaltyEarningRule[] = params.eligibleActivities.map((rule) => {
      const labelEn = assertNonClinicalNonCashLoyaltyText(rule.labelEn, 'Loyalty Earning Rule (EN)');
      const labelHi = assertNonClinicalNonCashLoyaltyText(rule.labelHi, 'Loyalty Earning Rule (HI)');
      if (!Number.isInteger(rule.pointsAwarded) || rule.pointsAwarded < 0 || rule.pointsAwarded > 500) {
        throw new Error('Points per rule must be an integer between 0 and 500.');
      }
      if (!Number.isInteger(rule.maxAwardsPerMonth) || rule.maxAwardsPerMonth < 1 || rule.maxAwardsPerMonth > 12) {
        throw new Error('Monthly cap per rule must be an integer between 1 and 12.');
      }
      return {
        ...rule,
        labelEn,
        labelHi,
        nonClinicalVerified: true,
      };
    });

    const nowIso = params.nowIso || new Date().toISOString();
    const updated: LoyaltyProgramConfig = {
      ...params.currentConfig,
      enabled: params.lifecycleStatus === 'Active',
      lifecycleStatus: params.lifecycleStatus,
      nonCashOnly: true,
      nonTransferable: true,
      programName,
      expiryDays: params.expiryDays,
      eligibleActivities: sanitizedRules,
      prohibitedClinicalIncentivesNotice: SATISFACTION_OUTREACH_DISCLOSURES.nonCashLoyaltyNotice,
      termsAndConditions: terms,
      pausedReason:
        params.lifecycleStatus === 'Paused' || params.lifecycleStatus === 'Closed'
          ? params.pausedOrClosedReason?.trim()
          : undefined,
      closedAt: params.lifecycleStatus === 'Closed' ? nowIso : params.currentConfig.closedAt,
      updatedAt: nowIso,
      updatedByUid: params.actor.uid,
      updatedByName: params.actor.name,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'loyalty_policy',
      entityId: 'default_loyalty_policy',
      referenceCode: 'LOY-POLICY',
      branchId: DEFAULT_BRANCH_ID,
      action: `Loyalty Policy Updated (${params.lifecycleStatus})`,
      actor: params.actor,
      summary: `Loyalty policy "${updated.programName}" updated (status=${params.lifecycleStatus}, nonCashOnly=true, expiryDays=${updated.expiryDays}).`,
      nowIso,
    });

    return { updated, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to update loyalty policy.' };
  }
}

export function awardGovernedLoyaltyPoints(params: {
  patientId: string;
  patientUid?: string;
  patientName: string;
  branchId: string;
  activityCategory: Exclude<LoyaltyEligibleActivityCategory, 'admin_manual_correction'>;
  referenceId: string;
  explanation: string;
  config: LoyaltyProgramConfig;
  existingEntries: LoyaltyLedgerEntry[];
  actor: EngagementActorContext;
  nowIso?: string;
}): { entry?: LoyaltyLedgerEntry; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorAwardGovernedLoyaltyPoints(params.actor)) {
    return { error: 'Unauthorized: Role cannot issue loyalty points.' };
  }
  const resolvedBranch = resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID);
  if (!canActorAccessBranch(params.actor, resolvedBranch)) {
    return { error: 'Branch isolation error: cannot award points for another branch.' };
  }

  const governed = normalizeGovernedLoyaltyConfig(params.config);
  if (governed.lifecycleStatus !== 'Active' || !governed.enabled) {
    return {
      error: `Loyalty programme is currently ${governed.lifecycleStatus || 'Paused'} and cannot issue new points.`,
    };
  }
  if (!governed.nonCashOnly || !governed.nonTransferable) {
    return { error: 'Loyalty programme must enforce non-cash, non-transferable governance rules.' };
  }

  const rule = (governed.eligibleActivities || []).find(
    (r) => r.activityCategory === params.activityCategory && r.enabled
  );
  if (!rule || rule.pointsAwarded <= 0) {
    return { error: `No active non-clinical loyalty rule enabled for activity "${params.activityCategory}".` };
  }

  try {
    const cleanExplanation = assertNonClinicalNonCashLoyaltyText(
      params.explanation,
      'Loyalty Award Explanation'
    );
    if (cleanExplanation.length < 5) {
      return { error: 'Transparent points earning explanation (at least 5 characters) is required.' };
    }

    const cleanRef = params.referenceId.trim();
    if (!cleanRef) {
      return { error: 'Source activity reference ID is required to prevent duplicate transactions.' };
    }

    const idempotencyKey = `loy_${params.patientId}_${params.activityCategory}_${cleanRef}`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);

    const dup = params.existingEntries.find(
      (e) => e.idempotencyKey === idempotencyKey || e.id === idempotencyKey
    );
    if (dup) {
      return {
        error: `Duplicate loyalty transaction prevented: ${dup.entryCode} already recorded for reference ${cleanRef}.`,
      };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const monthPrefix = nowIso.slice(0, 7);
    const sameMonthAwards = params.existingEntries.filter(
      (e) =>
        e.patientId === params.patientId &&
        e.type === 'Earned' &&
        e.activityCategory === params.activityCategory &&
        e.createdAt.startsWith(monthPrefix)
    ).length;
    if (sameMonthAwards >= rule.maxAwardsPerMonth) {
      return {
        error: `Monthly cap reached (${rule.maxAwardsPerMonth}/month) for "${rule.labelEn}".`,
      };
    }

    const summary = computePatientLoyaltySummary(params.patientId, params.existingEntries);
    const balanceAfter = summary.currentBalance + rule.pointsAwarded;
    const expiresAt = new Date(
      (Date.parse(nowIso) || Date.now()) + governed.expiryDays * 24 * 60 * 60 * 1000
    ).toISOString();

    const entry: LoyaltyLedgerEntry = {
      id: idempotencyKey,
      entryCode: makeSequenceCode('LOY', params.existingEntries.length),
      patientId: params.patientId,
      ...(params.patientUid ? { patientUid: params.patientUid } : {}),
      patientName: params.patientName,
      branchId: resolvedBranch,
      type: 'Earned',
      activityCategory: params.activityCategory,
      pointsDelta: rule.pointsAwarded,
      balanceAfter,
      reason: `${rule.labelEn}: ${cleanExplanation} (Non-cash appreciation points; no cash value)`,
      ...(params.activityCategory === 'community_outreach_participation'
        ? { linkedOutreachProgrammeId: cleanRef }
        : params.activityCategory === 'optional_feedback_participation'
        ? { linkedSurveyResponseId: cleanRef }
        : { linkedVisitId: cleanRef }),
      nonCashConfirmed: true,
      expiresAt,
      authorizedByUid: params.actor.uid,
      authorizedByName: params.actor.name,
      authorizedByRole: (params.actor.role === 'Patient' ? 'Receptionist' : params.actor.role) as StaffRole,
      idempotencyKey,
      createdAt: nowIso,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'loyalty_ledger',
      entityId: entry.id,
      referenceCode: entry.entryCode,
      branchId: resolvedBranch,
      action: 'Non-Cash Loyalty Points Awarded',
      actor: params.actor,
      summary: `Issued +${entry.pointsDelta} non-cash appreciation points (${entry.entryCode}) for ${rule.labelEn}.`,
      nowIso,
    });

    return { entry, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to award governed loyalty points.' };
  }
}

export function adjustGovernedLoyaltyPoints(params: {
  patientId: string;
  patientUid?: string;
  patientName: string;
  branchId: string;
  pointsDelta: number;
  reason: string;
  idempotencyKey?: string;
  config: LoyaltyProgramConfig;
  existingEntries: LoyaltyLedgerEntry[];
  actor: EngagementActorContext;
  nowIso?: string;
}): { entry?: LoyaltyLedgerEntry; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorConfigureLoyaltyPolicy(params.actor)) {
    return { error: 'Unauthorized: Only a Clinic Admin may record manual loyalty point corrections.' };
  }
  if (!Number.isInteger(params.pointsDelta) || params.pointsDelta === 0) {
    return { error: 'Manual loyalty correction must be a non-zero integer.' };
  }

  const governed = normalizeGovernedLoyaltyConfig(params.config);
  if (governed.lifecycleStatus === 'Closed' && params.pointsDelta > 0) {
    return { error: 'Cannot add new loyalty points after the programme has been closed.' };
  }

  try {
    const cleanReason = assertNonClinicalNonCashLoyaltyText(params.reason, 'Manual Adjustment Reason');
    if (cleanReason.length < 5) {
      return { error: 'Adjustment explanation (at least 5 characters) is required.' };
    }

    const summary = computePatientLoyaltySummary(params.patientId, params.existingEntries);
    const balanceAfter = summary.currentBalance + params.pointsDelta;
    if (balanceAfter < 0) {
      return {
        error: `Negative balance protection: balance (${summary.currentBalance}) cannot drop below zero.`,
      };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    const idem = params.idempotencyKey?.trim()
      ? params.idempotencyKey.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
      : makeId('loy_adj');

    if (params.existingEntries.some((e) => e.id === idem || e.idempotencyKey === idem)) {
      return { error: 'Duplicate manual loyalty adjustment transaction blocked.' };
    }

    const entry: LoyaltyLedgerEntry = {
      id: idem,
      entryCode: makeSequenceCode('LOY-ADJ', params.existingEntries.length),
      patientId: params.patientId,
      ...(params.patientUid ? { patientUid: params.patientUid } : {}),
      patientName: params.patientName,
      branchId: resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID),
      type: 'Adjusted',
      activityCategory: 'admin_manual_correction',
      pointsDelta: params.pointsDelta,
      balanceAfter,
      reason: `Authorized Admin Correction: ${cleanReason}`,
      nonCashConfirmed: true,
      authorizedByUid: params.actor.uid,
      authorizedByName: params.actor.name,
      authorizedByRole: 'Admin',
      idempotencyKey: idem,
      createdAt: nowIso,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'loyalty_ledger',
      entityId: entry.id,
      referenceCode: entry.entryCode,
      branchId: entry.branchId,
      action: 'Loyalty Manual Adjustment',
      actor: params.actor,
      summary: `Manual adjustment of ${entry.pointsDelta > 0 ? '+' : ''}${entry.pointsDelta} points (${entry.entryCode}): ${cleanReason}`,
      nowIso,
    });

    return { entry, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to record loyalty adjustment.' };
  }
}

export function filterLoyaltyLedgerForPatientPortal(
  entries: LoyaltyLedgerEntry[],
  patientId: string,
  patientUid?: string
): { entries: LoyaltyLedgerEntry[]; summary: PatientLoyaltySummary } {
  if (!patientId && !patientUid) {
    return {
      entries: [],
      summary: {
        patientId: '',
        currentBalance: 0,
        totalEarned: 0,
        totalRedeemed: 0,
        totalExpired: 0,
        lastActivityAt: null,
      },
    };
  }
  const own = entries
    .filter(
      (e) =>
        (Boolean(patientId) && e.patientId === patientId) ||
        (Boolean(patientUid) && e.patientUid === patientUid)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    entries: own,
    summary: computePatientLoyaltySummary(patientId || own[0]?.patientId || '', own),
  };
}

// ============================================================================
// 8. CONSENT-BASED COMMUNITY OUTREACH & EVENT REGISTRATION
// ============================================================================

export function evaluateOutreachConsentEligibility(params: {
  patientUid: string;
  purpose: Extract<
    ConsentPurpose,
    'community_outreach_events' | 'promotional_outreach' | 'satisfaction_survey_invitations'
  >;
  consents: PatientConsentRecord[];
  preferences?: PatientCommunicationPreferences | null;
}): {
  allowed: boolean;
  consentStatus: 'Granted' | 'Withdrawn' | 'Not Recorded';
  preferenceEnabled: boolean;
  preferredChannel: ConsentChannel;
  suppressionReason?: string;
} {
  const consentStatus = getPatientConsentStatus(params.consents, params.patientUid, params.purpose);
  const prefs = normalizePatientCommunicationPreferences(params.preferences, params.patientUid);
  const preferredChannel: ConsentChannel = prefs.outreachPreferredChannel || 'In-App Portal';

  const preferenceEnabled =
    params.purpose === 'community_outreach_events'
      ? Boolean(prefs.communityOutreachUpdates)
      : params.purpose === 'promotional_outreach'
      ? Boolean(prefs.promotionalOutreach)
      : Boolean(prefs.surveyInvitations);

  if (consentStatus === 'Withdrawn') {
    return {
      allowed: false,
      consentStatus,
      preferenceEnabled,
      preferredChannel,
      suppressionReason: `Suppressed: patient explicitly withdrew "${params.purpose}" consent.`,
    };
  }
  if (consentStatus !== 'Granted') {
    return {
      allowed: false,
      consentStatus,
      preferenceEnabled,
      preferredChannel,
      suppressionReason: `Suppressed: explicit opt-in consent for "${params.purpose}" has not been granted.`,
    };
  }
  if (!preferenceEnabled) {
    return {
      allowed: false,
      consentStatus,
      preferenceEnabled,
      preferredChannel,
      suppressionReason: `Suppressed: patient disabled the "${params.purpose}" communication preference.`,
    };
  }

  return {
    allowed: true,
    consentStatus,
    preferenceEnabled,
    preferredChannel,
  };
}

export function createOrUpdateOutreachProgramme(params: {
  existing?: OutreachProgrammeRecord | null;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  programmeType: OutreachProgrammeType;
  branchId: string;
  department: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  capacity: number;
  assignedStaff: OutreachVolunteerAssignment[];
  linkedEducationResourceIds?: string[];
  status?: OutreachProgrammeStatus;
  existingCount: number;
  actor: EngagementActorContext;
  nowIso?: string;
}): { record?: OutreachProgrammeRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageOutreachProgrammes(params.actor)) {
    return { error: 'Unauthorized: Role cannot create or manage community outreach programmes.' };
  }
  const resolvedBranch = resolveRecordBranchId(params.branchId || DEFAULT_BRANCH_ID);
  if (!canActorAccessBranch(params.actor, resolvedBranch)) {
    return { error: 'Branch isolation error: cannot manage outreach programme for another branch.' };
  }

  try {
    const titleEn = assertNoUnnecessaryPhiInSurveyText(params.titleEn, 'Programme Title (EN)');
    const titleHi = assertNoUnnecessaryPhiInSurveyText(params.titleHi, 'Programme Title (HI)');
    const descriptionEn = assertNoUnnecessaryPhiInSurveyText(params.descriptionEn, 'Description (EN)');
    const descriptionHi = assertNoUnnecessaryPhiInSurveyText(params.descriptionHi, 'Description (HI)');
    const venue = assertNoUnnecessaryPhiInSurveyText(params.venue, 'Venue');
    const department = params.department.trim();

    if (titleEn.length < 4 || titleHi.length < 3) {
      return { error: 'Both English and Hindi outreach programme titles are required.' };
    }
    if (venue.length < 3 || department.length < 2) {
      return { error: 'Department and event venue are required.' };
    }
    if (!params.eventDate || !params.startTime || !params.endTime) {
      return { error: 'Event date, start time, and end time are required.' };
    }
    if (!Number.isInteger(params.capacity) || params.capacity < 1 || params.capacity > 2000) {
      return { error: 'Event capacity must be an integer between 1 and 2000.' };
    }

    const nowIso = params.nowIso || new Date().toISOString();
    if (params.existing) {
      if (params.existing.status === 'Completed' || params.existing.status === 'Archived') {
        return { error: `Cannot edit a ${params.existing.status.toLowerCase()} outreach programme.` };
      }
      const updated: OutreachProgrammeRecord = {
        ...params.existing,
        titleEn,
        titleHi,
        descriptionEn,
        descriptionHi,
        programmeType: params.programmeType,
        branchId: resolvedBranch,
        department,
        eventDate: params.eventDate,
        startTime: params.startTime,
        endTime: params.endTime,
        venue,
        capacity: params.capacity,
        assignedStaff: params.assignedStaff,
        linkedEducationResourceIds: params.linkedEducationResourceIds || [],
        status: params.status || params.existing.status,
        updatedAt: nowIso,
      };
      const audit = buildEngagementAuditRecord({
        entityType: 'outreach_programme',
        entityId: updated.id,
        referenceCode: updated.programmeCode,
        branchId: resolvedBranch,
        action: 'Outreach Programme Updated',
        actor: params.actor,
        summary: `Updated community outreach programme ${updated.programmeCode} (${updated.titleEn}).`,
        nowIso,
      });
      return { record: updated, audit };
    }

    const record: OutreachProgrammeRecord = {
      id: makeId('out_prog'),
      programmeCode: makeSequenceCode('OUT', params.existingCount),
      titleEn,
      titleHi,
      descriptionEn,
      descriptionHi,
      programmeType: params.programmeType,
      branchId: resolvedBranch,
      department,
      eventDate: params.eventDate,
      startTime: params.startTime,
      endTime: params.endTime,
      venue,
      capacity: params.capacity,
      assignedStaff: params.assignedStaff,
      linkedEducationResourceIds: params.linkedEducationResourceIds || [],
      status: params.status || 'Draft',
      requiresOutreachConsent: true,
      attendanceSummary: {
        registeredCount: 0,
        attendedCount: 0,
        cancelledCount: 0,
        noShowCount: 0,
      },
      createdByUid: params.actor.uid,
      createdByName: params.actor.name,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'outreach_programme',
      entityId: record.id,
      referenceCode: record.programmeCode,
      branchId: resolvedBranch,
      action: 'Outreach Programme Created',
      actor: params.actor,
      summary: `Created outreach programme ${record.programmeCode} (${record.programmeType}) at ${record.venue}.`,
      nowIso,
    });

    return { record, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to save community outreach programme.' };
  }
}

export function transitionOutreachProgrammeStatus(params: {
  programme: OutreachProgrammeRecord;
  nextStatus: OutreachProgrammeStatus;
  registrations: OutreachRegistrationRecord[];
  completionReviewNotes?: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: OutreachProgrammeRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!canActorManageOutreachProgrammes(params.actor)) {
    return { error: 'Unauthorized: Role cannot update community outreach programme status.' };
  }
  if (!canActorAccessBranch(params.actor, params.programme.branchId)) {
    return { error: 'Branch isolation error: cannot modify outreach programme from another branch.' };
  }
  if (params.nextStatus === 'Completed' && (!params.completionReviewNotes || params.completionReviewNotes.trim().length < 5)) {
    return { error: 'Completion review notes (at least 5 characters) are required to complete a programme.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const progRegs = params.registrations.filter((r) => r.programmeId === params.programme.id);
  const attendanceSummary = {
    registeredCount: progRegs.filter((r) => r.status === 'Registered' || r.status === 'Attended').length,
    attendedCount: progRegs.filter((r) => r.status === 'Attended').length,
    cancelledCount: progRegs.filter((r) => r.status === 'Cancelled').length,
    noShowCount: progRegs.filter((r) => r.status === 'No-Show').length,
    recordedAt: nowIso,
    recordedByName: params.actor.name,
  };

  const updated: OutreachProgrammeRecord = {
    ...params.programme,
    status: params.nextStatus,
    attendanceSummary,
    ...(params.nextStatus === 'Completed'
      ? {
          completionReviewNotes: params.completionReviewNotes!.trim(),
          completedAt: nowIso,
          completedByUid: params.actor.uid,
          completedByName: params.actor.name,
        }
      : {}),
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'outreach_programme',
    entityId: updated.id,
    referenceCode: updated.programmeCode,
    branchId: updated.branchId,
    action: `Outreach Programme ${params.nextStatus}`,
    actor: params.actor,
    summary: `Programme ${updated.programmeCode} status updated to ${params.nextStatus} (attended=${attendanceSummary.attendedCount}).`,
    nowIso,
  });

  return { updated, audit };
}

export function registerPatientForOutreachProgramme(params: {
  programme: OutreachProgrammeRecord;
  patientId: string;
  patientUid: string;
  patientCode?: string;
  patientName: string;
  consentConfirmedByPatient: boolean;
  consentSource: PrivacyPreferenceUpdateSource;
  patientConsents?: PatientConsentRecord[];
  existingRegistrations: OutreachRegistrationRecord[];
  actor: EngagementActorContext;
  nowIso?: string;
}): { registration?: OutreachRegistrationRecord; audit?: EngagementAuditRecord; error?: string } {
  if (!isActorActive(params.actor)) {
    return { error: 'Authentication required for outreach registration.' };
  }
  if (params.programme.status !== 'Published') {
    return { error: 'Patients can only be registered for Published community outreach programmes.' };
  }

  // Strict consent enforcement: NEVER automatically register patients without explicit patient consent
  if (!params.consentConfirmedByPatient) {
    return {
      error:
        'Consent required: Patients cannot be automatically registered for community outreach events without their explicit consent.',
    };
  }

  if (params.actor.role === 'Patient') {
    if (params.actor.uid !== params.patientUid) {
      return { error: 'Ownership violation: Patients may only register themselves for outreach events.' };
    }
  } else {
    if (!canActorManageOutreachProgrammes(params.actor)) {
      return { error: 'Unauthorized: Staff role cannot register patients for community outreach events.' };
    }
    if (!canActorAccessBranch(params.actor, params.programme.branchId)) {
      return { error: 'Branch isolation error: cannot register patients for another branch event.' };
    }
    // If staff registers on patient's documented request, check that outreach consent was NOT withdrawn
    const outreachConsentStatus = getPatientConsentStatus(
      params.patientConsents || [],
      params.patientUid,
      'community_outreach_events'
    );
    if (outreachConsentStatus === 'Withdrawn') {
      return {
        error:
          'Consent suppression guard: Patient has withdrawn community outreach consent and cannot be registered by staff.',
      };
    }
  }

  // Duplicate active registration prevention
  const deterministicId = `oreg_${params.programme.id}_${params.patientId}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);

  const existing = params.existingRegistrations.find(
    (r) =>
      (r.id === deterministicId ||
        (r.programmeId === params.programme.id && r.patientId === params.patientId)) &&
      r.status !== 'Cancelled'
  );
  if (existing) {
    return {
      error: `Duplicate registration prevented: patient is already registered (${existing.registrationCode}).`,
    };
  }

  const activeCount = params.existingRegistrations.filter(
    (r) => r.programmeId === params.programme.id && (r.status === 'Registered' || r.status === 'Attended')
  ).length;
  if (activeCount >= params.programme.capacity) {
    return { error: 'This community outreach programme has reached its maximum capacity.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const registration: OutreachRegistrationRecord = {
    id: deterministicId,
    registrationCode: makeSequenceCode('OREG', params.existingRegistrations.length),
    programmeId: params.programme.id,
    programmeCode: params.programme.programmeCode,
    programmeTitleEn: params.programme.titleEn,
    branchId: params.programme.branchId,
    patientId: params.patientId,
    patientUid: params.patientUid,
    ...(params.patientCode ? { patientCode: params.patientCode } : {}),
    patientName: params.patientName,
    consentConfirmedByPatient: true,
    consentSource: params.consentSource,
    consentTimestamp: nowIso,
    status: 'Registered',
    registeredByUid: params.actor.uid,
    registeredByRole: params.actor.role,
    registeredAt: nowIso,
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'outreach_registration',
    entityId: registration.id,
    referenceCode: registration.registrationCode,
    branchId: params.programme.branchId,
    action: 'Outreach Event Registration Confirmed',
    actor: params.actor,
    summary: `Consent-confirmed registration ${registration.registrationCode} for ${params.programme.programmeCode} (source=${params.consentSource}).`,
    nowIso,
  });

  return { registration, audit };
}

export function updateOutreachRegistrationStatus(params: {
  registration: OutreachRegistrationRecord;
  nextStatus: OutreachRegistrationStatus;
  cancellationReason?: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: OutreachRegistrationRecord; audit?: EngagementAuditRecord; error?: string } {
  if (params.actor.role === 'Patient') {
    if (params.actor.uid !== params.registration.patientUid) {
      return { error: 'Ownership violation: Patients can only cancel their own event registrations.' };
    }
    if (params.nextStatus !== 'Cancelled') {
      return { error: 'Patients may only cancel their registration; attendance is recorded by event coordinators.' };
    }
  } else {
    if (!canActorManageOutreachProgrammes(params.actor)) {
      return { error: 'Unauthorized: Role cannot update outreach registration attendance.' };
    }
    if (!canActorAccessBranch(params.actor, params.registration.branchId)) {
      return { error: 'Branch isolation error: cannot update registrations for another branch.' };
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const updated: OutreachRegistrationRecord = {
    ...params.registration,
    status: params.nextStatus,
    ...(params.nextStatus === 'Attended' || params.nextStatus === 'No-Show'
      ? {
          attendanceMarkedAt: nowIso,
          attendanceMarkedByUid: params.actor.uid,
        }
      : {}),
    ...(params.nextStatus === 'Cancelled' && params.cancellationReason?.trim()
      ? { cancellationReason: params.cancellationReason.trim().slice(0, 250) }
      : {}),
    updatedAt: nowIso,
  };

  const audit = buildEngagementAuditRecord({
    entityType: 'outreach_registration',
    entityId: updated.id,
    referenceCode: updated.registrationCode,
    branchId: updated.branchId,
    action: `Registration ${params.nextStatus}`,
    actor: params.actor,
    summary: `Registration ${updated.registrationCode} updated to ${params.nextStatus}.`,
    nowIso,
  });

  return { updated, audit };
}

export function submitOutreachPostEventFeedback(params: {
  registration: OutreachRegistrationRecord;
  rating: number;
  comment?: string;
  actor: EngagementActorContext;
  nowIso?: string;
}): { updated?: OutreachRegistrationRecord; audit?: EngagementAuditRecord; error?: string } {
  if (params.actor.role !== 'Patient' || params.actor.uid !== params.registration.patientUid) {
    return { error: 'Ownership violation: Only the registered patient may submit post-event feedback.' };
  }
  if (params.registration.status === 'Cancelled') {
    return { error: 'Cannot submit post-event feedback for a cancelled registration.' };
  }
  if (params.registration.postEventFeedback) {
    return { error: 'Post-event feedback has already been submitted for this registration.' };
  }
  if (!Number.isInteger(params.rating) || params.rating < 1 || params.rating > 5) {
    return { error: 'Event feedback rating must be an integer between 1 and 5.' };
  }

  try {
    const cleanComment = params.comment
      ? assertNoUnnecessaryPhiInSurveyText(params.comment, 'Post-Event Feedback')
      : undefined;
    const nowIso = params.nowIso || new Date().toISOString();

    const updated: OutreachRegistrationRecord = {
      ...params.registration,
      postEventFeedback: {
        rating: params.rating,
        ...(cleanComment ? { comment: cleanComment.slice(0, 500) } : {}),
        submittedAt: nowIso,
      },
      updatedAt: nowIso,
    };

    const audit = buildEngagementAuditRecord({
      entityType: 'outreach_registration',
      entityId: updated.id,
      referenceCode: updated.registrationCode,
      branchId: updated.branchId,
      action: 'Post-Event Feedback Submitted',
      actor: params.actor,
      summary: `Post-event feedback recorded for ${updated.programmeCode} (rating=${params.rating}/5).`,
      nowIso,
    });

    return { updated, audit };
  } catch (err: any) {
    return { error: err?.message || 'Failed to submit post-event feedback.' };
  }
}

export function filterOutreachProgrammesForActor(
  programmes: OutreachProgrammeRecord[],
  actor: EngagementActorContext | null | undefined,
  branchFilter = 'all'
): OutreachProgrammeRecord[] {
  if (!canActorViewOutreachProgrammes(actor)) return [];
  return programmes.filter((p) => {
    const resolved = resolveRecordBranchId(p.branchId);
    if (branchFilter !== 'all' && resolved !== branchFilter) return false;
    return canActorAccessBranch(actor, resolved);
  });
}

export function filterOutreachRegistrationsForPatientPortal(
  registrations: OutreachRegistrationRecord[],
  patientUid: string,
  patientId?: string
): OutreachRegistrationRecord[] {
  if (!patientUid) return [];
  return registrations
    .filter((r) => r.patientUid === patientUid || (Boolean(patientId) && r.patientId === patientId))
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
}

// ============================================================================
// 9. PRIVACY-SAFE AGGREGATE ANALYTICS & ZERO-PII CSV EXPORT
// ============================================================================

function computePrivacyGuardedSlice(
  key: string,
  label: string,
  ratings: number[],
  minGroupSize: number
): SatisfactionAnalyticsSlice {
  const count = ratings.length;
  if (count === 0) {
    return { key, label, responseCount: 0, suppressedForPrivacy: false, averageRating: null };
  }
  if (count < minGroupSize) {
    return { key, label, responseCount: count, suppressedForPrivacy: true, averageRating: null };
  }
  const avg = Number((ratings.reduce((sum, r) => sum + r, 0) / count).toFixed(2));
  return { key, label, responseCount: count, suppressedForPrivacy: false, averageRating: avg };
}

export function computeSatisfactionOutreachAnalytics(params: {
  templates: SurveyTemplateRecord[];
  responses: SurveyResponseRecord[];
  patientFeedback?: PatientFeedbackRecord[];
  followUps: FeedbackFollowUpRecord[];
  loyaltyConfig: LoyaltyProgramConfig;
  loyaltyLedger: LoyaltyLedgerEntry[];
  programmes: OutreachProgrammeRecord[];
  registrations: OutreachRegistrationRecord[];
  consents: PatientConsentRecord[];
  preferences?: PatientCommunicationPreferences[];
  actor: EngagementActorContext | null | undefined;
  branchScope?: string;
  minGroupSize?: number;
}): SatisfactionOutreachAnalyticsSummary | null {
  if (!canActorViewSurveysAndFeedback(params.actor) && !canActorViewOutreachProgrammes(params.actor)) {
    return null;
  }

  const minGroupSize = Math.max(3, params.minGroupSize ?? MIN_ANALYTICS_GROUP_SIZE);
  const branchScope = params.branchScope || 'all';
  const matchBranch = (bId?: string) => {
    const resolved = resolveRecordBranchId(bId || DEFAULT_BRANCH_ID);
    if (!canActorAccessBranch(params.actor, resolved)) return false;
    return branchScope === 'all' || resolved === branchScope;
  };

  const scopedTemplates = params.templates.filter(
    (t) => t.branchScope === 'all' || matchBranch(t.branchScope)
  );
  const scopedResponses = filterSurveyResponsesForActor(params.responses, params.actor, branchScope);
  const scopedFollowUps = filterFeedbackFollowUpsForActor(params.followUps, params.actor, branchScope);
  const scopedLedger = params.loyaltyLedger.filter((l) => matchBranch(l.branchId));
  const scopedProgrammes = filterOutreachProgrammesForActor(params.programmes, params.actor, branchScope);
  const scopedRegistrations = params.registrations.filter((r) => matchBranch(r.branchId));

  const overallRatings = scopedResponses.map((r) => r.overallRating);
  const overallSlice = computePrivacyGuardedSlice('overall', 'Overall', overallRatings, minGroupSize);

  const categories: SurveyCategory[] = [
    'consultation_experience',
    'appointment_reception',
    'pharmacy_service',
    'laboratory_diagnostic',
    'overall_clinic',
  ];
  const byCategory: SatisfactionAnalyticsSlice[] = categories.map((cat) => {
    const ratings = scopedResponses.filter((r) => r.category === cat).map((r) => r.overallRating);
    return computePrivacyGuardedSlice(cat, SURVEY_CATEGORY_LABELS[cat].en, ratings, minGroupSize);
  });

  const branchIds = Array.from(new Set(scopedResponses.map((r) => resolveRecordBranchId(r.branchId))));
  const byBranch: SatisfactionAnalyticsSlice[] = branchIds.map((bId) => {
    const ratings = scopedResponses
      .filter((r) => resolveRecordBranchId(r.branchId) === bId)
      .map((r) => r.overallRating);
    return computePrivacyGuardedSlice(bId, bId, ratings, minGroupSize);
  });

  // Loyalty summary
  const governedLoyalty = normalizeGovernedLoyaltyConfig(params.loyaltyConfig);
  const totalEarnedPoints = scopedLedger
    .filter((e) => e.type === 'Earned')
    .reduce((sum, e) => sum + Math.max(0, e.pointsDelta), 0);
  const totalAdjustedPointsNet = scopedLedger
    .filter((e) => e.type === 'Adjusted')
    .reduce((sum, e) => sum + e.pointsDelta, 0);
  const totalExpiredPoints = scopedLedger
    .filter((e) => e.type === 'Expired')
    .reduce((sum, e) => sum + Math.abs(e.pointsDelta), 0);
  const activeMemberCount = new Set(scopedLedger.map((e) => e.patientId)).size;

  // Event feedback with minimum group-size threshold
  const eventRatings = scopedRegistrations
    .map((r) => r.postEventFeedback?.rating)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const eventFeedbackSlice = computePrivacyGuardedSlice(
    'event_feedback',
    'Outreach Event Feedback',
    eventRatings,
    minGroupSize
  );

  // Consent statistics
  const communityOutreachGrantedCount = params.consents.filter(
    (c) => c.purpose === 'community_outreach_events' && c.status === 'Granted'
  ).length;
  const promotionalOutreachGrantedCount = params.consents.filter(
    (c) => c.purpose === 'promotional_outreach' && c.status === 'Granted'
  ).length;
  const outreachWithdrawnCount = params.consents.filter(
    (c) =>
      (c.purpose === 'community_outreach_events' || c.purpose === 'promotional_outreach') &&
      c.status === 'Withdrawn'
  ).length;
  const surveyInvitationOptInCount = (params.preferences || []).filter(
    (p) => p.surveyInvitations === true
  ).length;

  return {
    branchScope,
    minGroupSizeThreshold: minGroupSize,
    totalPublishedSurveys: scopedTemplates.filter((t) => t.status === 'Published').length,
    totalSurveyResponses: scopedResponses.length,
    anonymousResponsesCount: scopedResponses.filter((r) => r.anonymous).length,
    overallAverageRating: overallSlice.averageRating,
    overallSuppressedForPrivacy: overallSlice.suppressedForPrivacy,
    byCategory,
    byBranch,
    serviceRecovery: {
      totalFollowUps: scopedFollowUps.length,
      openCount: scopedFollowUps.filter((f) => f.status !== 'Resolved').length,
      escalatedToComplaintsCount: scopedFollowUps.filter((f) => Boolean(f.escalatedComplaintId)).length,
      acknowledgedByPatientCount: scopedFollowUps.filter((f) => Boolean(f.patientAcknowledgedAt)).length,
      resolvedCount: scopedFollowUps.filter((f) => f.status === 'Resolved').length,
    },
    loyalty: {
      lifecycleStatus: governedLoyalty.lifecycleStatus || 'Active',
      nonCashOnly: Boolean(governedLoyalty.nonCashOnly),
      totalEarnedPoints,
      totalAdjustedPointsNet,
      totalExpiredPoints,
      activeMemberCount,
      ledgerEntryCount: scopedLedger.length,
    },
    outreach: {
      totalProgrammes: scopedProgrammes.length,
      publishedProgrammes: scopedProgrammes.filter((p) => p.status === 'Published').length,
      completedProgrammes: scopedProgrammes.filter((p) => p.status === 'Completed').length,
      totalRegistrations: scopedRegistrations.filter((r) => r.status !== 'Cancelled').length,
      totalAttended: scopedRegistrations.filter((r) => r.status === 'Attended').length,
      eventFeedbackCount: eventFeedbackSlice.responseCount,
      eventFeedbackAverage: eventFeedbackSlice.averageRating,
      eventFeedbackSuppressed: eventFeedbackSlice.suppressedForPrivacy,
    },
    consent: {
      communityOutreachGrantedCount,
      promotionalOutreachGrantedCount,
      outreachWithdrawnCount,
      surveyInvitationOptInCount,
    },
    governanceNotices: {
      noStaffPunitiveRankingNotice: SATISFACTION_OUTREACH_DISCLOSURES.noStaffPunitiveRankingNotice,
      privacyThresholdNotice: SATISFACTION_OUTREACH_DISCLOSURES.privacyThresholdNotice,
      nonCashLoyaltyNotice: SATISFACTION_OUTREACH_DISCLOSURES.nonCashLoyaltyNotice,
      consentSeparationNotice: SATISFACTION_OUTREACH_DISCLOSURES.consentSeparationNotice,
    },
  };
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportSatisfactionOutreachZeroPiiCsv(
  summary: SatisfactionOutreachAnalyticsSummary
): string {
  const header = ['Section', 'Metric', 'Value', 'PrivacyStatus'];
  const rows: Array<[string, string, string | number, string]> = [
    ['Governance', 'Branch Scope', summary.branchScope, 'Aggregate Only — Zero PII'],
    ['Governance', 'Minimum Group Size Threshold', summary.minGroupSizeThreshold, 'Enforced'],
    ['Governance', 'Staff Punitive Ranking', 'Disabled by Policy', 'Service-Area Aggregate Only'],
    ['Surveys', 'Published Surveys', summary.totalPublishedSurveys, 'Aggregate'],
    ['Surveys', 'Total Survey Responses', summary.totalSurveyResponses, 'Aggregate'],
    ['Surveys', 'Anonymous Responses', summary.anonymousResponsesCount, 'Aggregate'],
    [
      'Surveys',
      'Overall Satisfaction Average (1-5)',
      summary.overallSuppressedForPrivacy
        ? `SUPPRESSED (<${summary.minGroupSizeThreshold} responses)`
        : summary.overallAverageRating ?? 'N/A',
      summary.overallSuppressedForPrivacy ? 'Suppressed for Privacy' : 'Published Aggregate',
    ],
    ...summary.byCategory.map((c): [string, string, string | number, string] => [
      'Survey Category',
      `${c.label} (n=${c.responseCount})`,
      c.suppressedForPrivacy
        ? `SUPPRESSED (<${summary.minGroupSizeThreshold} responses)`
        : c.averageRating ?? 'N/A',
      c.suppressedForPrivacy ? 'Suppressed for Privacy' : 'Aggregate',
    ]),
    ['Service Recovery', 'Total Follow-Ups', summary.serviceRecovery.totalFollowUps, 'Aggregate'],
    ['Service Recovery', 'Open Follow-Ups', summary.serviceRecovery.openCount, 'Aggregate'],
    [
      'Service Recovery',
      'Escalated to Complaints',
      summary.serviceRecovery.escalatedToComplaintsCount,
      'Aggregate',
    ],
    [
      'Service Recovery',
      'Patient Acknowledged',
      summary.serviceRecovery.acknowledgedByPatientCount,
      'Aggregate',
    ],
    ['Service Recovery', 'Resolved Follow-Ups', summary.serviceRecovery.resolvedCount, 'Aggregate'],
    ['Loyalty', 'Programme Status', summary.loyalty.lifecycleStatus, 'Non-Cash & Non-Transferable'],
    ['Loyalty', 'Total Non-Cash Points Issued', summary.loyalty.totalEarnedPoints, 'Aggregate'],
    ['Loyalty', 'Net Manual Adjustments', summary.loyalty.totalAdjustedPointsNet, 'Aggregate'],
    ['Loyalty', 'Expired Points', summary.loyalty.totalExpiredPoints, 'Aggregate'],
    ['Loyalty', 'Active Members', summary.loyalty.activeMemberCount, 'Aggregate'],
    ['Community Outreach', 'Published Programmes', summary.outreach.publishedProgrammes, 'Aggregate'],
    ['Community Outreach', 'Completed Programmes', summary.outreach.completedProgrammes, 'Aggregate'],
    ['Community Outreach', 'Consent-Confirmed Registrations', summary.outreach.totalRegistrations, 'Aggregate'],
    ['Community Outreach', 'Total Attended', summary.outreach.totalAttended, 'Aggregate'],
    [
      'Community Outreach',
      `Event Feedback Average (n=${summary.outreach.eventFeedbackCount})`,
      summary.outreach.eventFeedbackSuppressed
        ? `SUPPRESSED (<${summary.minGroupSizeThreshold} responses)`
        : summary.outreach.eventFeedbackAverage ?? 'N/A',
      summary.outreach.eventFeedbackSuppressed ? 'Suppressed for Privacy' : 'Aggregate',
    ],
    ['Consent', 'Community Outreach Opt-Ins', summary.consent.communityOutreachGrantedCount, 'Aggregate'],
    ['Consent', 'Promotional Outreach Opt-Ins', summary.consent.promotionalOutreachGrantedCount, 'Aggregate'],
    ['Consent', 'Outreach Consents Withdrawn', summary.consent.outreachWithdrawnCount, 'Aggregate'],
    ['Consent', 'Survey Invitation Opt-Ins', summary.consent.surveyInvitationOptInCount, 'Aggregate'],
  ];

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
