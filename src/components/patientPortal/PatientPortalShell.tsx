import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { ThemeModeButton } from '../common/ThemeModeButton';
import { PatientOutreachLoyaltyPanel } from './PatientOutreachLoyaltyPanel';
import {
  Appointment,
  AdrReactionType,
  AdrSeverity,
  AllergyCategory,
  AllergySeverity,
  ComplaintPriority,
  ComplaintRelatedServiceType,
  ConsentChannel,
  ConsentPurpose,
  ConsentStatus,
  Consultation,
  CorrectionField,
  DiagnosticResultRecord,
  FeedbackExperienceAspect,
  ImagingReportRecord,
  Invoice,
  MedicalCertificateRecord,
  CertificateVerificationView,
  MonitoringMeasurementType,
  PatientCommunicationPreferences,
  PatientDataRequestType,
  PatientEducationPortalResourceView,
  PatientPortalNavTab,
  PatientPrivacyPreferences,
  EducationContentCategory,
  AssistanceDocumentRef,
  PaymentSupportType,
  DocumentCategory,
  InsurancePolicyType,
  InsuranceDependentRelationship,
} from '../../types/clinic';
import {
  canPatientApplyForProgram,
  formatPaise,
  getInvoiceFinancialBreakdownPaise,
  isProgramApplicableForPatient,
  toPaise as faToPaise,
} from '../../lib/financialAssistance';
import {
  INSURANCE_DECISION_DISCLOSURE,
  INSURANCE_DEPENDENT_RELATIONSHIPS,
  INSURANCE_POLICY_TYPES,
  INSURANCE_VERIFICATION_DISCLOSURE,
  formatInsurancePaise,
  toPaise as insToPaise,
} from '../../lib/insuranceClaims';
import {
  EMERGENCY_PROTOCOL_NOTICE,
  IN_APP_COMMUNICATION_NOTICE,
  NO_LIVE_TRACKING_NOTICE,
  formatPaiseToInr,
} from '../../lib/transportCoordination';
import { INSURANCE_PATIENT_UPLOADABLE_CATEGORIES } from '../../lib/patientDocuments';
import { resolveRecordBranchId } from '../../lib/branchIsolation';
import { FEEDBACK_ASPECT_LABELS } from '../../lib/serviceQuality';
import {
  computeDoctorAvailableSlots,
  detectUrlCrossPatientSpoof,
  evaluateAppointmentCancellation,
} from '../../lib/patientPortal';
import {
  CONSENT_PURPOSE_CATALOG,
  doesPatientPreferenceAllowNotification,
  getPatientConsentStatus,
  normalizePatientCommunicationPreferences,
} from '../../lib/communicationConsent';
import {
  DATA_PRIVACY_DISCLOSURE,
  DATA_REQUEST_TYPE_CATALOG,
  createDefaultPatientPrivacyPreferences,
  evaluateCareContinuityOnConsentWithdrawal,
} from '../../lib/dataPrivacy';
import { PatientPortalFollowUpView } from '../../lib/followUpCare';
import { PrescriptionPrintModal } from '../consultations/PrescriptionPrintModal';
import { DiagnosticReportPrintModal } from '../laboratory/DiagnosticReportPrintModal';
import { ImagingReportPrintModal } from '../radiology/ImagingReportPrintModal';
import { InvoiceModal } from '../billing/InvoiceModal';
import { CertificatePrintModal } from '../certificates/CertificatePrintModal';
import { PatientJourneyTimelineModal } from '../appointments/PatientJourneyPanel';
import { getVisibleInstructionsForAppointment } from '../../lib/patientJourney';
import { PatientVisitSummarySection } from './PatientVisitSummarySection';
import { PatientSafetyAlertBanner } from '../safety/PatientSafetyAlertBanner';
import {
  EDUCATION_CONTENT_CATEGORIES,
  PATIENT_EDUCATION_DISCLOSURES,
  buildManualPreventiveNavigationTarget,
  resolveLocalizedEducationFields,
} from '../../lib/patientEducation';
import { ChronicTrendChart } from '../patients/ChronicTrendChart';
import {
  aggregateLongitudinalPatientObservations,
  buildChronicTrendSeries,
  MEASUREMENT_METADATA,
} from '../../lib/chronicDisease';
import { useNetwork } from '../../context/NetworkContext';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';
import { OfflineScreen } from '../pwa/OfflineScreen';
import {
  formatBytesCompact,
} from '../../lib/patientDocuments';
import {
  Activity,
  LayoutDashboard,
  Calendar,
  Stethoscope,
  FileText,
  Receipt,
  User,
  Bell,
  LogOut,
  Sun,
  Moon,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Printer,
  Eye,
  Plus,
  X,
  Phone,
  MapPin,
  HeartPulse,
  Send,
  Loader2,
  Menu,
  ShieldCheck,
  Lock,
  History,
  SlidersHorizontal,
  FolderOpen,
  Download,
  FileCheck2,
  FlaskConical,
  Scan,
  Scissors,
  Share2,
  Target,
  Check,
  Syringe,
  Star,
  MessageSquareWarning,
  RotateCcw,
  Award,
  AlertOctagon,
  Route,
  ClipboardCheck,
  CalendarClock,
  BookOpen,
  Bookmark,
  Globe,
  BadgeIndianRupee,
  Info,
  Truck,
  HeartHandshake,
} from 'lucide-react';

const NAV_ITEMS: { id: PatientPortalNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'consultations', label: 'Consultations', icon: Stethoscope },
  { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
  { id: 'lab_reports', label: 'Lab Reports', icon: FlaskConical },
  { id: 'radiology', label: 'Radiology & Imaging', icon: Scan },
  { id: 'procedures', label: 'Procedures & Surgery', icon: Scissors },
  { id: 'vaccinations', label: 'Vaccinations', icon: Syringe },
  { id: 'care_plans', label: 'Care Plans', icon: HeartPulse },
  { id: 'health_education', label: 'Health Education & Care', icon: BookOpen },
  { id: 'chronic_care', label: 'Chronic Care & Vitals', icon: Activity },
  { id: 'safety_notices', label: 'Safety Notices', icon: AlertOctagon },
  { id: 'referrals', label: 'Specialist Referrals', icon: Share2 },
  { id: 'transport', label: 'Medical Transport', icon: Truck },
  { id: 'allergies_adr', label: 'Allergies & ADRs', icon: ShieldAlert },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
  { id: 'certificates', label: 'Medical Certificates', icon: Award },
  { id: 'billing', label: 'Invoices & Payments', icon: Receipt },
  { id: 'financial_assistance', label: 'Financial Assistance & Plans', icon: BadgeIndianRupee },
  { id: 'insurance', label: 'Insurance & Claims', icon: ShieldCheck },
  { id: 'feedback_complaints', label: 'Feedback & Complaints', icon: Star },
  { id: 'outreach_loyalty', label: 'Surveys, Loyalty & Outreach', icon: HeartHandshake },
  { id: 'privacy_rights', label: 'Privacy & Data Rights', icon: ShieldCheck },
  { id: 'profile', label: 'Profile & Corrections', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

export const PatientPortalShell: React.FC = () => {
  const {
    patientAccount,
    firebaseUser,
    isDemoPatient,
    logout,
  } = useAuth();
  const {
    clinicSettings,
    branches,
    doctors,
    appointments,
    appointmentSlots,
    myPatientRecord,
    patientScopedAppointments,
    patientScopedConsultations,
    patientScopedInvoices,
    patientScopedPayments,
    patientScopedRefunds,
    patientScopedFollowUps,
    patientScopedNotifications,
    patientCorrectionRequests,
    patientLoading,
    refreshPatientWorkspace,
    bookPatientPortalAppointment,
    bookFollowUpFromPatientPortal,
    requestPatientAppointmentCancellation,
    patientVisitInstructions,
    requestPatientAppointmentReschedule,
    getPatientJourneyTimeline,
    checkPostVisitFeedbackEligibility,
    updateOwnPatientContact,
    submitPatientCorrectionRequest,
    markPatientNotificationRead,
    markAllPatientNotificationsRead,
    myPatientCommPreferences,
    patientConsents,
    patientConsentHistory,
    patientScopedDocuments,
    patientScopedLabResults,
    patientScopedImagingAppointments,
    patientScopedImagingReports,
    patientScopedReferrals,
    patientScopedCarePlans,
    patientScopedProcedures,
    procedureCatalogue,
    patientScopedVaccinations,
    vaccineCatalogue,
    feedbackConfig,
    complaintCategories,
    patientScopedFeedback,
    patientScopedComplaints,
    submitPatientFeedback,
    submitPatientComplaint,
    submitPatientComplaintClarification,
    reopenPatientComplaint,
    documentStorageStatus,
    downloadPatientDocument,
    recordDocumentViewEvent,
    patientScopedCertificates,
    downloadCertificatePdf,
    verifyCertificateReference,
    updatePatientCommunicationPreferences,
    recordPatientConsentChange,
    myPatientPrivacyPreferences,
    savePatientPrivacyPrefs,
    patientScopedDataRequests,
    submitPatientDataAccessRequest,
    patientScopedDisclosures,
    recordPatientPurposeConsent,
    patientScopedAllergies,
    patientScopedAdrs,
    createPatientAllergy,
    reportAdverseDrugReaction,
    patientScopedChronicConditions,
    patientScopedMonitoringPlans,
    patientScopedChronicReviews,
    patientScopedSelfMeasurements,
    patientScopedSafetyNotices,
    submitPatientSelfMeasurement,
    patientScopedVisitSummaries,
    patientScopedEducationResources,
    patientScopedEducationShares,
    patientScopedEducationBookmarks,
    patientScopedEducationFeedback,
    patientScopedPreventiveProgrammes,
    patientScopedPreventiveParticipations,
    patientScopedPreventiveReminders,
    acknowledgePatientEducationShare,
    recordPatientEducationBookmarkOrView,
    submitPatientEducationResourceFeedback,
    setVoluntaryPreventiveParticipation,
    markPreventiveReminderRead,
    financialAssistancePrograms,
    financialAssistanceApplications,
    paymentSupportRecords,
    submitFinancialAssistanceApplication,
    submitFinancialAssistanceDraft,
    withdrawFinancialAssistanceApplication,
    submitAdditionalApplicationInfo,
    createPaymentSupportPlan,
    insuranceProviders,
    patientInsuranceProfiles,
    insurancePreAuths,
    insuranceClaims,
    insuranceSettlements,
    createPatientInsuranceProfile,
    uploadInsurancePrivateDocument,
    attachDocumentToInsuranceEntity,
    raiseOrRespondInsuranceQuery,
    transportRequests,
    formatDate,
    formatDateTime,
    formatCurrency,
    getClinicToday,
  } = useData();
  const { t, language, setLanguage } = useLanguage();
  const { isOffline } = useNetwork();
  const isLiveOffline = !(isDemoPatient || !firebaseUser) && isOffline;

  const [activeTab, setActiveTab] = useState<PatientPortalNavTab>('dashboard');
  const [selectedLabResult, setSelectedLabResult] = useState<DiagnosticResultRecord | null>(null);
  const [selectedImagingReport, setSelectedImagingReport] = useState<ImagingReportRecord | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const activePatientTabRef = useRef<HTMLButtonElement>(null);

  // Lock background page scroll while mobile drawer is open + close on Escape
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  // Auto-close mobile drawer on resize to desktop
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileNavOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Scroll active tab into view inside sidebar nav
  useEffect(() => {
    const timer = window.setTimeout(() => {
      activePatientTabRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeTab, mobileNavOpen]);

  // Modals
  const [selectedRxConsultation, setSelectedRxConsultation] = useState<Consultation | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  // Booking form state
  const activeDoctors = useMemo(() => doctors.filter((d) => d.active), [doctors]);
  const [bookDoctor, setBookDoctor] = useState(activeDoctors[0]?.name || '');
  const [bookDate, setBookDate] = useState(() => getClinicToday());
  const [bookTime, setBookTime] = useState('');
  const [bookType, setBookType] = useState<Appointment['type']>('Consultation');
  const [bookSymptoms, setBookSymptoms] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const portalBookingSubmittingRef = useRef(false);
  const portalBookingIdempotencyKeyRef = useRef<string>(
    `portal_apt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );
  const [bookingNotice, setBookingNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Follow-up slot booking state (Patient Portal)
  const [portalFollowUpTarget, setPortalFollowUpTarget] =
    useState<PatientPortalFollowUpView | null>(null);
  const [portalFuDate, setPortalFuDate] = useState('');
  const [portalFuTime, setPortalFuTime] = useState('');
  const [portalFuBusy, setPortalFuBusy] = useState(false);
  const [portalFuError, setPortalFuError] = useState<string | null>(null);
  const portalFuIdemRef = useRef<string>(
    `portal_fu_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );

  // Cancellation & Phase 75 Journey / Reschedule request state
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [journeyAppointmentId, setJourneyAppointmentId] = useState<string | null>(null);
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleBusy, setRescheduleBusy] = useState(false);

  // Contact edit state
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEcName, setEditEcName] = useState('');
  const [editEcRel, setEditEcRel] = useState('');
  const [editEcPhone, setEditEcPhone] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactNotice, setContactNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Correction request state
  const [corrField, setCorrField] = useState<CorrectionField>('allergies');
  const [corrValue, setCorrValue] = useState('');

  // Certificate portal state
  const [portalPrintCert, setPortalPrintCert] = useState<MedicalCertificateRecord | null>(null);
  const [portalVerifyRef, setPortalVerifyRef] = useState('');
  const [portalVerifyCode, setPortalVerifyCode] = useState('');
  const [portalVerifyResult, setPortalVerifyResult] = useState<CertificateVerificationView | null>(null);
  const [portalVerifyBusy, setPortalVerifyBusy] = useState(false);
  const [portalVerifyError, setPortalVerifyError] = useState<string | null>(null);
  const [portalCertError, setPortalCertError] = useState<string | null>(null);
  const [corrReason, setCorrReason] = useState('');
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrNotice, setCorrNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Phase 29: Patient notification preferences & unbundled consent state
  const [notifSubTab, setNotifSubTab] = useState<'alerts' | 'preferences' | 'history'>('alerts');
  const [notifReadFilter, setNotifReadFilter] = useState<'all' | 'unread'>('all');
  const [prefBusyKey, setPrefBusyKey] = useState<string | null>(null);
  const [prefNotice, setPrefNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [consentBusyPurpose, setConsentBusyPurpose] = useState<ConsentPurpose | null>(null);
  const [consentNotice, setConsentNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [consentChannels, setConsentChannels] = useState<Record<ConsentPurpose, ConsentChannel>>({
    appointment_followup_reminders: 'In-App Portal',
    prescription_billing_notices: 'In-App Portal',
    general_clinic_announcements: 'In-App Portal',
    recall_outreach_calls: 'Phone Outreach',
    patient_portal_access: 'In-App Portal',
    telemedicine_participation: 'In-App Portal',
    external_record_sharing: 'In-App Portal',
    medical_document_sharing: 'In-App Portal',
    community_outreach_events: 'In-App Portal',
    promotional_outreach: 'In-App Portal',
    satisfaction_survey_invitations: 'In-App Portal',
  });

  // Phase 71: Privacy & Data Rights portal state
  const [privPrefChannels, setPrivPrefChannels] = useState<
    PatientPrivacyPreferences['communicationChannels']
  >({
    inAppPortal: true,
    smsUpdates: false,
    emailUpdates: false,
    phoneOutreach: false,
  });
  const [privPrefFeatures, setPrivPrefFeatures] = useState<
    PatientPrivacyPreferences['portalFeatures']
  >({
    digitalLabReports: true,
    telemedicineEnabled: false,
    patientFeedbackEnabled: true,
    appointmentHistoryExport: true,
  });
  const [privExternalSharing, setPrivExternalSharing] = useState(false);
  const [privEffectiveDate, setPrivEffectiveDate] = useState(() => getClinicToday());
  const [privPrefReason, setPrivPrefReason] = useState('');
  const [privPrefBusy, setPrivPrefBusy] = useState(false);
  const [privPrefNotice, setPrivPrefNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [darType, setDarType] = useState<PatientDataRequestType>('record_copy');
  const [darCategories, setDarCategories] = useState('Consultations, Lab Reports');
  const [darDesc, setDarDesc] = useState('');
  const [darBusy, setDarBusy] = useState(false);
  const [darNotice, setDarNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Phase 30: Patient Portal documents download state
  const [docDownloadBusyId, setDocDownloadBusyId] = useState<string | null>(null);
  const [docDownloadNotice, setDocDownloadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Phase 45: Patient-reported Allergy & Suspected ADR state
  const [ptAlgSubstance, setPtAlgSubstance] = useState('');
  const [ptAlgCategory, setPtAlgCategory] = useState<AllergyCategory>('Medication');
  const [ptAlgSeverity, setPtAlgSeverity] = useState<AllergySeverity>('Moderate');
  const [ptAlgReaction, setPtAlgReaction] = useState('');
  const [ptAlgDateFirst, setPtAlgDateFirst] = useState('');
  const [ptAlgBusy, setPtAlgBusy] = useState(false);
  const [ptAlgNotice, setPtAlgNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [ptAdrMedicine, setPtAdrMedicine] = useState('');
  const [ptAdrType, setPtAdrType] = useState<AdrReactionType>('Type B (Idiosyncratic / Allergic)');
  const [ptAdrSeverity, setPtAdrSeverity] = useState<AdrSeverity>('Moderate');
  const [ptAdrOnsetDate, setPtAdrOnsetDate] = useState(() => getClinicToday());
  const [ptAdrDescription, setPtAdrDescription] = useState('');
  const [ptAdrBusy, setPtAdrBusy] = useState(false);
  const [ptAdrNotice, setPtAdrNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Phase 46: Chronic Care & Patient Self-Reported Home Vitals state
  const [portalChronicMetric, setPortalChronicMetric] = useState<MonitoringMeasurementType>(
    'blood_pressure_systolic'
  );
  const [portalIncludeHomeTrend, setPortalIncludeHomeTrend] = useState<boolean>(true);
  const [homeMeasureType, setHomeMeasureType] = useState<MonitoringMeasurementType>(
    'blood_pressure_systolic'
  );
  const [homeConditionId, setHomeConditionId] = useState<string>('');
  const [homeValue, setHomeValue] = useState<string>('');
  const [homeSecondaryValue, setHomeSecondaryValue] = useState<string>('');
  const [homeRecordedDate, setHomeRecordedDate] = useState<string>(() => getClinicToday());
  const [homeNotes, setHomeNotes] = useState<string>('');
  const [homeSubmitBusy, setHomeSubmitBusy] = useState<boolean>(false);
  const [homeSubmitNotice, setHomeSubmitNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Phase 42: Feedback & Complaints portal state
  const [qualityTab, setQualityTab] = useState<'feedback' | 'complaints'>('feedback');
  const [fbAppointmentId, setFbAppointmentId] = useState<string>('');
  const [fbInvoiceId, setFbInvoiceId] = useState<string>('');
  const [fbAspects, setFbAspects] = useState<Partial<Record<FeedbackExperienceAspect, number>>>({});
  const [fbComments, setFbComments] = useState<string>('');
  const [fbSubmitting, setFbSubmitting] = useState<boolean>(false);
  const [fbNotice, setFbNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeComplaintCategories = useMemo(
    () => complaintCategories.filter((c) => c.active),
    [complaintCategories]
  );
  const [cmpCategoryId, setCmpCategoryId] = useState<string>('');
  const [cmpPriority, setCmpPriority] = useState<ComplaintPriority>('Medium');
  const [cmpServiceType, setCmpServiceType] = useState<ComplaintRelatedServiceType>('General');
  const [cmpAppointmentId, setCmpAppointmentId] = useState<string>('');
  const [cmpReferenceId, setCmpReferenceId] = useState<string>('');
  const [cmpDescription, setCmpDescription] = useState<string>('');
  const [cmpSubmitting, setCmpSubmitting] = useState<boolean>(false);
  const [cmpNotice, setCmpNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [clarificationDrafts, setClarificationDrafts] = useState<Record<string, string>>({});
  const [reopenDrafts, setReopenDrafts] = useState<Record<string, string>>({});
  const [cmpBusyId, setCmpBusyId] = useState<string | null>(null);

  // Phase 89: Patient Health Education & Voluntary Preventive Care state
  const [eduSearch, setEduSearch] = useState('');
  const [eduCategoryFilter, setEduCategoryFilter] = useState<EducationContentCategory | 'all'>('all');
  const [eduSavedOnly, setEduSavedOnly] = useState(false);
  const [eduReaderLang, setEduReaderLang] = useState<'en' | 'hi'>(language === 'hi' ? 'hi' : 'en');
  const [eduSelectedArticle, setEduSelectedArticle] =
    useState<PatientEducationPortalResourceView | null>(null);
  const [eduBusy, setEduBusy] = useState(false);
  const [eduNotice, setEduNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [eduFbHelpful, setEduFbHelpful] = useState(true);
  const [eduFbUnderstandable, setEduFbUnderstandable] = useState(true);
  const [eduFbAccessible, setEduFbAccessible] = useState(true);
  const [eduFbAcknowledged, setEduFbAcknowledged] = useState(true);
  const [eduFbSuggestions, setEduFbSuggestions] = useState('');

  // Phase 90: Financial Assistance & Payment Support portal state
  const [faSubTab, setFaSubTab] = useState<'programmes' | 'applications' | 'paymentSupport'>('programmes');
  const [faNotice, setFaNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [faApplyProgramId, setFaApplyProgramId] = useState<string | null>(null);
  const [faRequestedRupees, setFaRequestedRupees] = useState('');
  const [faRequestedReason, setFaRequestedReason] = useState('');
  const [faDocType, setFaDocType] = useState('Income Declaration / Clinic Form');
  const [faDocTitle, setFaDocTitle] = useState('');
  const [faDocsList, setFaDocsList] = useState<AssistanceDocumentRef[]>([]);
  const [faApplyBusy, setFaApplyBusy] = useState(false);

  const [faInfoTargetId, setFaInfoTargetId] = useState<string | null>(null);
  const [faInfoDocType, setFaInfoDocType] = useState('Supporting Verification Note');
  const [faInfoDocTitle, setFaInfoDocTitle] = useState('');
  const [faInfoNotes, setFaInfoNotes] = useState('');
  const [faInfoBusy, setFaInfoBusy] = useState(false);

  const [faWithdrawTargetId, setFaWithdrawTargetId] = useState<string | null>(null);
  const [faWithdrawReason, setFaWithdrawReason] = useState('');
  const [faWithdrawBusy, setFaWithdrawBusy] = useState(false);

  const [faPlanInvoiceId, setFaPlanInvoiceId] = useState<string | null>(null);
  const [faPlanType, setFaPlanType] = useState<PaymentSupportType>('Partial Payment Plan');
  const [faPlanDownRupees, setFaPlanDownRupees] = useState('0');
  const [faPlanInstallments, setFaPlanInstallments] = useState(3);
  const [faPlanFrequency, setFaPlanFrequency] = useState<'Weekly' | 'Bi-weekly' | 'Monthly'>('Monthly');
  const [faPlanExtDate, setFaPlanExtDate] = useState('');
  const [faPlanReason, setFaPlanReason] = useState('');
  const [faPlanBusy, setFaPlanBusy] = useState(false);

  // Phase 91: Patient Insurance & Claims portal state
  const [insNotice, setInsNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [insBusy, setInsBusy] = useState(false);
  const [insProviderId, setInsProviderId] = useState('');
  const [insPolicyNumber, setInsPolicyNumber] = useState('');
  const [insPolicyType, setInsPolicyType] = useState<InsurancePolicyType>('Family Floater');
  const [insStartDate, setInsStartDate] = useState(() => getClinicToday());
  const [insExpiryDate, setInsExpiryDate] = useState('2027-03-31');
  const [insCoverageRupees, setInsCoverageRupees] = useState('300000');
  const [insHolderName, setInsHolderName] = useState('');
  const [insRel, setInsRel] = useState<InsuranceDependentRelationship>('Self');
  const [insUploadCategory, setInsUploadCategory] = useState<DocumentCategory>('Insurance Policy Document');
  const [insUploadFile, setInsUploadFile] = useState<File | null>(null);
  const [insUploadProfileId, setInsUploadProfileId] = useState<string>('');
  const [insQueryDrafts, setInsQueryDrafts] = useState<Record<string, string>>({});

  const scaleOptions = useMemo(() => {
    const out: number[] = [];
    for (let i = feedbackConfig.ratingScaleMin; i <= feedbackConfig.ratingScaleMax; i++) {
      out.push(i);
    }
    return out;
  }, [feedbackConfig.ratingScaleMin, feedbackConfig.ratingScaleMax]);

  const existingFeedbackForSelectedAppt = useMemo(
    () =>
      fbAppointmentId
        ? patientScopedFeedback.find(
            (f) => f.appointmentId === fbAppointmentId && f.status !== 'Archived'
          ) || null
        : null,
    [fbAppointmentId, patientScopedFeedback]
  );

  // Sync contact inputs when patient record loads
  useEffect(() => {
    if (myPatientRecord) {
      setEditPhone(myPatientRecord.phone || '');
      setEditAddress(myPatientRecord.address || '');
      setEditEcName(myPatientRecord.emergencyContact?.name || '');
      setEditEcRel(myPatientRecord.emergencyContact?.relationship || '');
      setEditEcPhone(myPatientRecord.emergencyContact?.phone || '');
    }
  }, [myPatientRecord]);

  useEffect(() => {
    if (!bookDoctor && activeDoctors.length > 0) {
      setBookDoctor(activeDoctors[0].name);
    }
  }, [activeDoctors, bookDoctor]);

  const spoofCheck = useMemo(() => {
    if (typeof window === 'undefined') return { spoofed: false };
    return detectUrlCrossPatientSpoof(
      window.location.search,
      myPatientRecord?.id,
      myPatientRecord?.patientId
    );
  }, [myPatientRecord?.id, myPatientRecord?.patientId]);

  const selectedDocObj = useMemo(
    () => activeDoctors.find((d) => d.name === bookDoctor) || activeDoctors[0],
    [activeDoctors, bookDoctor]
  );

  const slotComputation = useMemo(() => {
    return computeDoctorAvailableSlots({
      doctor: selectedDocObj,
      date: bookDate,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
  }, [
    selectedDocObj,
    bookDate,
    clinicSettings,
    isDemoPatient,
    appointments,
    patientScopedAppointments,
    appointmentSlots,
  ]);

  const portalFollowUpDocObj = useMemo(() => {
    if (!portalFollowUpTarget) return undefined;
    return (
      activeDoctors.find((d) => d.name === portalFollowUpTarget.doctorName) ||
      doctors.find((d) => d.name === portalFollowUpTarget.doctorName) ||
      activeDoctors[0]
    );
  }, [portalFollowUpTarget, activeDoctors, doctors]);

  const portalFollowUpSlots = useMemo(() => {
    if (!portalFollowUpTarget || !portalFuDate) {
      return { slots: [], closedReason: undefined };
    }
    return computeDoctorAvailableSlots({
      doctor: portalFollowUpDocObj,
      date: portalFuDate,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
  }, [
    portalFollowUpTarget,
    portalFollowUpDocObj,
    portalFuDate,
    clinicSettings,
    isDemoPatient,
    appointments,
    patientScopedAppointments,
    appointmentSlots,
  ]);

  const rescheduleTargetAppointment = useMemo(
    () => patientScopedAppointments.find((a) => a.id === rescheduleTargetId) || null,
    [patientScopedAppointments, rescheduleTargetId]
  );

  const rescheduleDocObj = useMemo(() => {
    if (!rescheduleTargetAppointment) return undefined;
    return (
      activeDoctors.find((d) => d.name === rescheduleTargetAppointment.doctorName) ||
      doctors.find((d) => d.name === rescheduleTargetAppointment.doctorName)
    );
  }, [rescheduleTargetAppointment, activeDoctors, doctors]);

  const rescheduleSlotComputation = useMemo(() => {
    if (!rescheduleTargetAppointment || !rescheduleDate) {
      return { slots: [], closedReason: undefined };
    }
    return computeDoctorAvailableSlots({
      doctor: rescheduleDocObj,
      date: rescheduleDate,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
  }, [
    rescheduleTargetAppointment,
    rescheduleDocObj,
    rescheduleDate,
    clinicSettings,
    isDemoPatient,
    appointments,
    patientScopedAppointments,
    appointmentSlots,
  ]);

  const ownPatientUid = patientAccount?.uid || '';

  const effectivePrivacyPrefs = useMemo(
    () =>
      myPatientPrivacyPreferences ||
      createDefaultPatientPrivacyPreferences({
        patientUid: ownPatientUid || 'patient-self',
        patientDocId: myPatientRecord?.id || patientAccount?.linkedPatientDocId || 'pat-self',
        patientCode: myPatientRecord?.patientId || patientAccount?.linkedPatientId,
        branchId: myPatientRecord?.branchId || 'branch-main',
        actorName: myPatientRecord?.name || patientAccount?.name || 'Patient',
      }),
    [
      myPatientPrivacyPreferences,
      ownPatientUid,
      myPatientRecord?.id,
      myPatientRecord?.patientId,
      myPatientRecord?.branchId,
      myPatientRecord?.name,
      patientAccount?.linkedPatientDocId,
      patientAccount?.linkedPatientId,
      patientAccount?.name,
    ]
  );

  useEffect(() => {
    setPrivPrefChannels({ ...effectivePrivacyPrefs.communicationChannels });
    setPrivPrefFeatures({ ...effectivePrivacyPrefs.portalFeatures });
    setPrivExternalSharing(effectivePrivacyPrefs.externalProviderSharing);
  }, [
    effectivePrivacyPrefs.currentVersion,
    effectivePrivacyPrefs.externalProviderSharing,
    effectivePrivacyPrefs.communicationChannels,
    effectivePrivacyPrefs.portalFeatures,
  ]);

  const effectiveCommPrefs = useMemo(
    () =>
      normalizePatientCommunicationPreferences(
        myPatientCommPreferences,
        ownPatientUid,
        myPatientRecord?.id || patientAccount?.linkedPatientDocId,
        myPatientRecord?.patientId || patientAccount?.linkedPatientId
      ),
    [
      myPatientCommPreferences,
      ownPatientUid,
      myPatientRecord?.id,
      myPatientRecord?.patientId,
      patientAccount?.linkedPatientDocId,
      patientAccount?.linkedPatientId,
    ]
  );

  const ownConsents = useMemo(
    () => patientConsents.filter((c) => c.patientUid === ownPatientUid),
    [patientConsents, ownPatientUid]
  );

  const ownConsentHistory = useMemo(
    () =>
      patientConsentHistory
        .filter((h) => h.patientUid === ownPatientUid)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [patientConsentHistory, ownPatientUid]
  );

  const visiblePatientNotifs = useMemo(() => {
    return patientScopedNotifications.filter((n) =>
      doesPatientPreferenceAllowNotification(n, effectiveCommPrefs, ownConsents)
    );
  }, [patientScopedNotifications, effectiveCommPrefs, ownConsents]);

  const filteredPatientNotifs = useMemo(() => {
    if (!ownPatientUid) return visiblePatientNotifs;
    if (notifReadFilter === 'unread') {
      return visiblePatientNotifs.filter((n) => !n.readByUids.includes(ownPatientUid));
    }
    return visiblePatientNotifs;
  }, [visiblePatientNotifs, notifReadFilter, ownPatientUid]);

  const unreadNotifsCount = useMemo(() => {
    if (!ownPatientUid) return 0;
    return visiblePatientNotifs.filter((n) => !n.readByUids.includes(ownPatientUid)).length;
  }, [visiblePatientNotifs, ownPatientUid]);

  const clinicToday = getClinicToday();
  const upcomingAppointments = useMemo(
    () =>
      patientScopedAppointments.filter(
        (a) => a.status !== 'Cancelled' && a.status !== 'Completed' && a.date >= clinicToday
      ),
    [patientScopedAppointments, clinicToday]
  );

  const billingTotals = useMemo(() => {
    const billed = patientScopedInvoices
      .filter((inv) => inv.status !== 'Cancelled' && inv.paymentStatus !== 'Cancelled')
      .reduce((sum, inv) => sum + inv.grandTotal, 0);
    const paid = patientScopedInvoices
      .filter((inv) => inv.status !== 'Cancelled' && inv.paymentStatus !== 'Cancelled')
      .reduce(
        (sum, inv) =>
          sum +
          (inv.paidAmount !== undefined
            ? inv.paidAmount
            : inv.paymentStatus === 'Paid'
            ? inv.grandTotal
            : 0),
        0
      );
    const refunded = patientScopedRefunds
      .filter((r) => r.status === 'Approved')
      .reduce((sum, r) => sum + r.amount, 0);
    return {
      billed,
      paid,
      due: Math.max(0, billed - paid),
      refunded,
    };
  }, [patientScopedInvoices, patientScopedRefunds]);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portalBookingSubmittingRef.current || bookingBusy) return;
    if (!selectedDocObj || !bookTime) {
      setBookingNotice({ type: 'err', text: 'Please select an available time slot.' });
      return;
    }
    portalBookingSubmittingRef.current = true;
    setBookingBusy(true);
    setBookingNotice(null);
    try {
      const created = await bookPatientPortalAppointment({
        doctorName: selectedDocObj.name,
        department: selectedDocObj.department,
        date: bookDate,
        time: bookTime,
        type: bookType,
        symptoms: bookSymptoms,
        idempotencyKey: portalBookingIdempotencyKeyRef.current,
      });
      portalBookingIdempotencyKeyRef.current = `portal_apt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      setBookingNotice({
        type: 'ok',
        text: `Appointment booked with ${created.doctorName} on ${formatDate(created.date)} at ${created.time} (Token #${created.tokenNumber}).`,
      });
      setBookTime('');
      setBookSymptoms('');
    } catch (err: any) {
      setBookingNotice({ type: 'err', text: err?.message || 'Unable to book appointment.' });
    } finally {
      portalBookingSubmittingRef.current = false;
      setBookingBusy(false);
    }
  };

  const handleConfirmCancel = async (appointmentId: string) => {
    setCancelBusy(true);
    setBookingNotice(null);
    try {
      await requestPatientAppointmentCancellation(appointmentId, cancelReason);
      setCancelTargetId(null);
      setCancelReason('');
      setBookingNotice({
        type: 'ok',
        text: 'Cancellation request sent to clinic reception for confirmation.',
      });
    } catch (err: any) {
      setBookingNotice({ type: 'err', text: err?.message || 'Cancellation failed.' });
    } finally {
      setCancelBusy(false);
    }
  };

  const handleSubmitRescheduleRequest = async (appointmentId: string) => {
    setRescheduleBusy(true);
    setBookingNotice(null);
    try {
      await requestPatientAppointmentReschedule({
        appointmentId,
        requestedDate: rescheduleDate,
        requestedTime: rescheduleTime,
        reason: rescheduleReason,
      });
      setRescheduleTargetId(null);
      setRescheduleDate('');
      setRescheduleTime('');
      setRescheduleReason('');
      setBookingNotice({
        type: 'ok',
        text: 'Reschedule request sent to clinic reception for approval.',
      });
    } catch (err: any) {
      setBookingNotice({
        type: 'err',
        text: err?.message || 'Unable to submit reschedule request.',
      });
    } finally {
      setRescheduleBusy(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactBusy(true);
    setContactNotice(null);
    try {
      await updateOwnPatientContact({
        phone: editPhone,
        address: editAddress,
        emergencyContact: {
          name: editEcName,
          relationship: editEcRel,
          phone: editEcPhone,
        },
      });
      setContactNotice({ type: 'ok', text: 'Your contact & emergency details have been updated.' });
    } catch (err: any) {
      setContactNotice({ type: 'err', text: err?.message || 'Unable to update contact details.' });
    } finally {
      setContactBusy(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCorrBusy(true);
    setCorrNotice(null);
    try {
      const currentVal =
        corrField === 'name'
          ? myPatientRecord?.name
          : corrField === 'age'
          ? String(myPatientRecord?.age ?? '')
          : corrField === 'gender'
          ? myPatientRecord?.gender
          : corrField === 'bloodGroup'
          ? myPatientRecord?.bloodGroup
          : corrField === 'allergies'
          ? myPatientRecord?.allergies.join(', ')
          : corrField === 'chronicConditions'
          ? (myPatientRecord?.chronicConditions || []).join(', ')
          : '';
      await submitPatientCorrectionRequest({
        fieldName: corrField,
        currentValue: currentVal,
        requestedValue: corrValue,
        reason: corrReason,
      });
      setCorrValue('');
      setCorrReason('');
      setCorrNotice({
        type: 'ok',
        text: 'Correction request submitted to clinic reception for verification.',
      });
    } catch (err: any) {
      setCorrNotice({ type: 'err', text: err?.message || 'Failed to submit correction request.' });
    } finally {
      setCorrBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row overflow-x-clip transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-600 focus:text-white focus:text-xs focus:font-semibold shadow-lg"
      >
        Skip to main content
      </a>

      {/* Patient-Only Sidebar Navigation */}
      <aside
        aria-label="Patient portal navigation"
        className={`fixed top-0 left-0 h-[100dvh] max-h-[100dvh] z-50 lg:z-30 w-[min(16rem,85vw)] lg:w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-in-out lg:translate-x-0 print:hidden ${
          mobileNavOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                {clinicSettings.clinicName}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Patient Portal
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-600"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {myPatientRecord?.name || patientAccount?.name}
          </div>
          <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400 mt-0.5">
            ID: {myPatientRecord?.patientId || patientAccount?.linkedPatientId || 'Verified'}
          </div>
        </div>

        <nav aria-label="Patient portal navigation" className="flex-1 min-h-0 p-3 space-y-1 overflow-y-auto overflow-x-hidden sidebar-scroll overscroll-contain">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={isActive ? activePatientTabRef : undefined}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-2 min-h-[40px] lg:min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums shrink-0 ${
                      isActive ? 'bg-white text-teal-700' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {unreadNotifsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-[10px] text-slate-500 dark:text-slate-400">
            {isDemoPatient || !firebaseUser
              ? 'Demo Patient Sandbox (Local Only)'
              : 'Verified Firebase Patient Session'}
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden print:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 print:pl-0">
        <header className="fixed top-0 right-0 left-0 lg:left-64 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate leading-none">
              {NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Patient Portal'}
            </h1>
            <div className="hidden sm:inline-flex shrink-0">
              <NetworkStatusPill isDemoMode={isDemoPatient || !firebaseUser} compact />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:inline-flex shrink-0">
              <PWAInstallButton />
            </div>
            <button
              type="button"
              onClick={() => refreshPatientWorkspace()}
              disabled={patientLoading || isLiveOffline}
              className="inline-flex items-center justify-center h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Refresh records"
              aria-label="Refresh records"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${patientLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <div className="relative inline-flex items-center h-9 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 sm:px-2 shrink-0">
              <select
                aria-label="Language selector"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
                className="text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
              >
                <option value="en" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">EN</option>
                <option value="hi" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">हिंदी</option>
              </select>
            </div>

            <ThemeModeButton align="right" />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 pt-[76px] sm:pt-[84px] px-3 sm:px-5 lg:px-6 pb-8 max-w-6xl w-full mx-auto min-w-0 space-y-5 focus:outline-hidden print:pt-4">
          <NetworkStatusBanner isDemoMode={isDemoPatient || !firebaseUser} />

          {isLiveOffline && !myPatientRecord && !patientLoading && (
            <OfflineScreen
              title="Internet Connection Required for Patient Portal"
              subtitle="Live appointments, approved prescriptions, and billing statements require an active internet connection."
              onRetry={() => void refreshPatientWorkspace()}
              onSignOut={() => void logout()}
            />
          )}

          {spoofCheck.spoofed && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Cross-Patient Access Blocked</span>
                <span>
                  Request for external patient identifier ({spoofCheck.attemptedId}) was denied. Only records linked to your verified Patient ID ({myPatientRecord?.patientId}) are accessible.
                </span>
              </div>
            </div>
          )}

          {/* DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    Welcome Back
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {myPatientRecord?.name || patientAccount?.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Patient ID: <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{myPatientRecord?.patientId}</span> · Age {myPatientRecord?.age}y ({myPatientRecord?.gender}) · Blood Group <span className="font-mono font-bold">{myPatientRecord?.bloodGroup}</span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Book Appointment</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('prescriptions')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    View Prescriptions
                  </button>
                </div>
              </div>

              {(patientScopedAllergies.length > 0 ||
                patientScopedAdrs.length > 0 ||
                (myPatientRecord && myPatientRecord.allergies.length > 0)) && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      <strong>Allergy &amp; ADR Summary:</strong>{' '}
                      {patientScopedAllergies.length > 0 ? (
                        <>
                          {patientScopedAllergies.filter((a) => a.status === 'Doctor Verified').length} Doctor Verified ·{' '}
                          {patientScopedAllergies.filter(
                            (a) =>
                              a.status === 'Patient Reported' ||
                              a.status === 'Pending Doctor Review' ||
                              a.status === 'Unconfirmed'
                          ).length}{' '}
                          Pending/Patient-Reported
                          {patientScopedAdrs.length > 0 ? ` · ${patientScopedAdrs.length} ADR report(s)` : ''}
                        </>
                      ) : (
                        myPatientRecord?.allergies.join(', ')
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('allergies_adr')}
                    className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Review Allergies &amp; ADRs
                  </button>
                </div>
              )}

              <PatientSafetyAlertBanner
                patientId={myPatientRecord?.id}
                contextLabel="Patient Portal Overview"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Upcoming Visits</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">
                    {upcomingAppointments.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {upcomingAppointments[0]
                      ? `Next: ${formatDate(upcomingAppointments[0].date)} (${upcomingAppointments[0].time})`
                      : 'No upcoming visits'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Approved Prescriptions</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-teal-600 dark:text-teal-400">
                    {patientScopedConsultations.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Doctor-signed prescriptions only
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Invoices Total</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">
                    {formatCurrency(billingTotals.billed)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Paid: {formatCurrency(billingTotals.paid)}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Balance Due</div>
                  <div
                    className={`text-2xl font-bold font-mono mt-1 ${
                      billingTotals.due > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(billingTotals.due)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {patientScopedPayments.length} payment receipt(s)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Recent Approved Consultations */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Latest Approved Prescriptions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('prescriptions')}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {patientScopedConsultations.slice(0, 3).map((con) => (
                    <div
                      key={con.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {con.diagnosis}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {con.doctorName} · {formatDate(con.date)} · {con.prescriptions.length} medication(s)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedRxConsultation(con)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View Rx</span>
                      </button>
                    </div>
                  ))}
                  {patientScopedConsultations.length === 0 && (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No approved prescriptions on file yet. Draft consultation notes stay hidden until signed by your doctor.
                    </p>
                  )}
                </div>

                {/* Recent Invoices */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Recent Invoices
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('billing')}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {patientScopedInvoices.slice(0, 3).map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDate(inv.date)} · {inv.paymentStatus}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {formatCurrency(inv.grandTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Invoice</span>
                        </button>
                      </div>
                    </div>
                  ))}
                  {patientScopedInvoices.length === 0 && (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No invoices recorded for your patient profile yet.
                    </p>
                  )}
                </div>
              </div>

              {/* Doctor-Approved Follow-up Recommendations */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Doctor-Recommended Follow-ups ({patientScopedFollowUps.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Only follow-up care plans signed by your doctor appear here.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Manage in Appointments
                  </button>
                </div>

                {patientScopedFollowUps.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {patientScopedFollowUps.map((fu) => (
                      <div
                        key={fu.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2.5 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {fu.doctorName} · {fu.department}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                fu.status === 'Overdue'
                                  ? 'bg-rose-100 text-rose-700'
                                  : fu.status === 'Scheduled'
                                  ? 'bg-blue-100 text-blue-700'
                                  : fu.status === 'Completed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {fu.status}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                            Recommended Date: {formatDate(fu.recommendedDate)}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">{fu.reason}</p>
                        </div>

                        {fu.status === 'Scheduled' && fu.scheduledDate ? (
                          <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                            Booked for {formatDate(fu.scheduledDate)} at {fu.scheduledTime}
                          </div>
                        ) : (
                          (fu.status === 'Pending' || fu.status === 'Overdue') && (
                            <button
                              type="button"
                              disabled={isLiveOffline}
                              onClick={() => {
                                setPortalFuError(null);
                                setPortalFollowUpTarget(fu);
                                setPortalFuDate(
                                  fu.recommendedDate >= clinicToday ? fu.recommendedDate : clinicToday
                                );
                                setPortalFuTime('');
                                portalFuIdemRef.current = `portal_fu_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                              }}
                              className="self-start px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Book Follow-up Slot
                            </button>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3 text-center">
                    No active doctor-recommended follow-ups on file.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* APPOINTMENTS TAB */}
          {activeTab === 'appointments' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              {/* Book New Appointment */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Book New Appointment
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Live clinic schedule & zero-double-booking slot lock
                  </p>
                </div>

                {bookingNotice && (
                  <div
                    className={`p-3 rounded-lg text-xs border ${
                      bookingNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {bookingNotice.text}
                  </div>
                )}

                <form onSubmit={handleBookAppointment} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Attending Doctor</label>
                    <select
                      value={bookDoctor}
                      onChange={(e) => {
                        setBookDoctor(e.target.value);
                        setBookTime('');
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {activeDoctors.map((docItem) => (
                        <option key={docItem.id} value={docItem.name}>
                          {docItem.name} — {docItem.department} ({formatCurrency(docItem.consultationFee)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Date</label>
                      <input
                        type="date"
                        min={clinicToday}
                        value={bookDate}
                        onChange={(e) => {
                          setBookDate(e.target.value);
                          setBookTime('');
                        }}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Visit Type</label>
                      <select
                        value={bookType}
                        onChange={(e) => setBookType(e.target.value as Appointment['type'])}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="Consultation">Consultation</option>
                        <option value="General Checkup">General Checkup</option>
                        <option value="Follow-up">Follow-up</option>
                        <option value="Vaccination">Vaccination</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1.5">Available Time Slots</label>
                    {slotComputation.closedReason ? (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px]">
                        {slotComputation.closedReason}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-1">
                        {slotComputation.slots.map((slot) => (
                          <button
                            key={slot.slotId}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setBookTime(slot.time)}
                            className={`py-1.5 px-2 rounded-md border font-mono text-[11px] transition-colors ${
                              !slot.available
                                ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 line-through cursor-not-allowed'
                                : bookTime === slot.time
                                ? 'bg-teal-600 border-teal-600 text-white font-bold cursor-pointer'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer'
                            }`}
                          >
                            {slot.time}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Reason / Symptoms</label>
                    <textarea
                      rows={2}
                      value={bookSymptoms}
                      onChange={(e) => setBookSymptoms(e.target.value)}
                      placeholder="Brief reason for your visit"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || bookingBusy || !bookTime || Boolean(slotComputation.closedReason)}
                    className="w-full py-2.5 px-4 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bookingBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                    <span>Confirm Appointment Slot</span>
                  </button>
                </form>
              </div>

              {/* My Appointments & Approved Follow-ups */}
              <div className="lg:col-span-3 space-y-5">
                {patientScopedFollowUps.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Doctor-Recommended Follow-ups ({patientScopedFollowUps.length})
                    </h2>
                    <div className="space-y-2.5">
                      {patientScopedFollowUps.map((fu) => (
                        <div
                          key={fu.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {fu.doctorName} · {fu.department}
                            </div>
                            <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                              Recommended: {formatDate(fu.recommendedDate)} · Status: {fu.status}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {fu.reason}
                            </div>
                            {fu.scheduledDate && (
                              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                                Scheduled: {formatDate(fu.scheduledDate)} {fu.scheduledTime || ''}
                              </div>
                            )}
                          </div>
                          {(fu.status === 'Pending' || fu.status === 'Overdue') && (
                            <button
                              type="button"
                              disabled={isLiveOffline}
                              onClick={() => {
                                setPortalFuError(null);
                                setPortalFollowUpTarget(fu);
                                setPortalFuDate(
                                  fu.recommendedDate >= clinicToday ? fu.recommendedDate : clinicToday
                                );
                                setPortalFuTime('');
                                portalFuIdemRef.current = `portal_fu_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
                              }}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Book Follow-up Slot
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    My Appointments ({patientScopedAppointments.length})
                  </h2>

                  <div className="space-y-3">
                  {patientScopedAppointments.map((apt) => {
                    const policy = evaluateAppointmentCancellation(apt, clinicToday);
                    const visibleInstructions = getVisibleInstructionsForAppointment({
                      instructions: patientVisitInstructions,
                      branchId: apt.branchId,
                      department: apt.department,
                      doctorName: apt.doctorName,
                      appointmentType: apt.type,
                    });
                    const feedbackEligibility = checkPostVisitFeedbackEligibility(apt.id);
                    const canRequestReschedule =
                      apt.status === 'Scheduled' &&
                      !apt.cancellationRequested &&
                      apt.rescheduleRequest?.status !== 'Pending Clinic Approval';

                    return (
                      <div
                        key={apt.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {apt.doctorName} · <span className="text-teal-600 dark:text-teal-400">{apt.department}</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {formatDate(apt.date)} at {apt.time} · Token #{apt.tokenNumber} · {apt.type}
                              {apt.assignedRoomNumber ? ` · Room ${apt.assignedRoomNumber}` : ''}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {apt.confirmationStatus && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  apt.confirmationStatus === 'Confirmed'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : apt.confirmationStatus === 'Declined'
                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {apt.confirmationStatus}
                              </span>
                            )}
                            {apt.rescheduleRequest && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                                Reschedule: {apt.rescheduleRequest.status}
                              </span>
                            )}
                            {apt.cancellationRequested && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                Cancellation Requested
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                apt.status === 'Completed'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : apt.status === 'Paused'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : apt.status === 'Cancelled'
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              }`}
                            >
                              {apt.status}
                            </span>
                          </div>
                        </div>

                        {apt.symptoms && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            Reason: {apt.symptoms}
                          </div>
                        )}

                        {visibleInstructions.length > 0 && apt.status !== 'Cancelled' && (
                          <div className="p-2.5 rounded-lg bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-800 space-y-1.5">
                            <div className="text-[11px] font-bold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>Clinic Preparation Instructions</span>
                            </div>
                            {visibleInstructions.map((inst) => (
                              <div key={inst.id} className="text-[11px] text-slate-700 dark:text-slate-300">
                                <span className="font-semibold">{inst.title}:</span> {inst.content}
                                {inst.checklistItems.length > 0 && (
                                  <ul className="list-disc pl-4 mt-0.5 text-slate-600 dark:text-slate-400">
                                    {inst.checklistItems.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {feedbackEligibility.eligible && (
                          <div className="p-2.5 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-indigo-800 dark:text-indigo-200">
                              Visit completed. Share optional service feedback for your care experience.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFbAppointmentId(apt.id);
                                setActiveTab('feedback_complaints');
                              }}
                              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Give Feedback
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setJourneyAppointmentId(apt.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                          >
                            <Route className="w-3.5 h-3.5" />
                            <span>View Journey Timeline</span>
                          </button>

                          {canRequestReschedule && rescheduleTargetId !== apt.id && (
                            <button
                              type="button"
                              disabled={isLiveOffline}
                              onClick={() => {
                                setRescheduleTargetId(apt.id);
                                setRescheduleDate(apt.date >= clinicToday ? apt.date : clinicToday);
                                setRescheduleTime('');
                                setRescheduleReason('');
                                setCancelTargetId(null);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>Request Reschedule</span>
                            </button>
                          )}

                          {policy.allowed && cancelTargetId !== apt.id && (
                            <button
                              type="button"
                              disabled={isLiveOffline}
                              onClick={() => {
                                setCancelTargetId(apt.id);
                                setCancelReason('');
                                setRescheduleTargetId(null);
                              }}
                              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Request Cancellation
                            </button>
                          )}
                        </div>

                        {rescheduleTargetId === apt.id && (
                          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                              Request Reschedule (Subject to Clinic Reception Approval)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                  Preferred Date
                                </label>
                                <input
                                  type="date"
                                  min={clinicToday}
                                  value={rescheduleDate}
                                  onChange={(e) => {
                                    setRescheduleDate(e.target.value);
                                    setRescheduleTime('');
                                  }}
                                  className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                  Reason
                                </label>
                                <input
                                  type="text"
                                  value={rescheduleReason}
                                  onChange={(e) => setRescheduleReason(e.target.value)}
                                  placeholder="Why do you need to reschedule?"
                                  className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-semibold text-slate-500 mb-1">
                                Available Time Slots
                              </div>
                              {rescheduleSlotComputation.closedReason ? (
                                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                  {rescheduleSlotComputation.closedReason}
                                </p>
                              ) : (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-28 overflow-y-auto">
                                  {rescheduleSlotComputation.slots.map((slot) => (
                                    <button
                                      key={slot.slotId}
                                      type="button"
                                      disabled={!slot.available}
                                      onClick={() => setRescheduleTime(slot.time)}
                                      className={`py-1 px-2 rounded border font-mono text-[10px] ${
                                        !slot.available
                                          ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 line-through cursor-not-allowed'
                                          : rescheduleTime === slot.time
                                          ? 'bg-indigo-600 border-indigo-600 text-white font-bold cursor-pointer'
                                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 cursor-pointer'
                                      }`}
                                    >
                                      {slot.time}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setRescheduleTargetId(null)}
                                className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isLiveOffline ||
                                  rescheduleBusy ||
                                  !rescheduleTime ||
                                  !rescheduleReason.trim()
                                }
                                onClick={() => handleSubmitRescheduleRequest(apt.id)}
                                className="px-2.5 py-1 rounded bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {rescheduleBusy ? 'Sending...' : 'Submit Reschedule Request'}
                              </button>
                            </div>
                          </div>
                        )}

                        {cancelTargetId === apt.id && (
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                            <input
                              type="text"
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              placeholder="Reason for cancellation request"
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setCancelTargetId(null)}
                                className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={isLiveOffline || cancelBusy}
                                onClick={() => handleConfirmCancel(apt.id)}
                                className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                {cancelBusy ? 'Submitting...' : 'Submit Cancellation Request'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {patientScopedAppointments.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No appointments found for your patient record yet.
                    </div>
                  )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CONSULTATIONS TAB */}
          {activeTab === 'consultations' && (
            <div className="space-y-4">
              <PatientVisitSummarySection
                summaries={patientScopedVisitSummaries}
                formatDate={formatDate}
                onSelectLabReport={(res) => setSelectedLabResult(res)}
                onSelectImagingReport={(rep) => setSelectedImagingReport(rep)}
              />

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Approved Consultation History ({patientScopedConsultations.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing finalized consultations signed & approved by your attending physician.
                </p>
              </div>

              {patientScopedConsultations.map((con) => (
                <div
                  key={con.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {con.diagnosis}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Doctor Approved
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {con.doctorName} · Visit Date: <span className="font-mono">{formatDate(con.date)}</span> · Follow-up: {con.followUpDays} days
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRxConsultation(con)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Open Prescription</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 block">BP</span>
                      <span className="font-bold">{con.vitals.bloodPressure}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Pulse</span>
                      <span className="font-bold">{con.vitals.pulse} bpm</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Temp</span>
                      <span className="font-bold">{con.vitals.temperature}°F</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Weight</span>
                      <span className="font-bold">{con.vitals.weight} kg</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">SpO₂</span>
                      <span className="font-bold text-teal-600 dark:text-teal-400">{con.vitals.spo2}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Chief Complaints
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">{con.chiefComplaints}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Doctor Advice
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">{con.clinicalNotes}</p>
                    </div>
                  </div>
                </div>
              ))}

              {patientScopedConsultations.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No approved consultation summaries are available for your record yet.
                </div>
              )}
            </div>
          )}

          {/* PRESCRIPTIONS TAB */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Doctor-Approved Prescriptions ({patientScopedConsultations.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Draft or unapproved prescriptions remain locked until signed by your attending physician.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedConsultations.map((con) => (
                  <div
                    key={con.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            Rx #{con.id} · {formatDate(con.date)}
                          </div>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                            {con.diagnosis}
                          </h3>
                          <div className="text-[11px] text-slate-500">{con.doctorName}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Approved
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {con.prescriptions.map((rx, idx) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {rx.medicineName} <span className="font-mono text-slate-400">({rx.dosage})</span>
                              </div>
                              <div className="text-[11px] text-slate-500">{rx.instructions}</div>
                            </div>
                            <div className="text-right font-mono text-[11px] text-teal-700 dark:text-teal-400 shrink-0">
                              {rx.frequency} · {rx.duration}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRxConsultation(con)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Preview & Print Prescription (A4)</span>
                    </button>
                  </div>
                ))}
              </div>

              {patientScopedConsultations.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No doctor-approved prescriptions found yet.
                </div>
              )}
            </div>
          )}

          {/* LAB REPORTS TAB (Doctor Verified & Released Only) */}
          {activeTab === 'lab_reports' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-teal-600" />
                  <span>Doctor-Verified Diagnostic Reports ({patientScopedLabResults.length})</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only completed diagnostic reports verified and released by your attending physician
                  appear here. Preliminary or unverified laboratory outputs remain locked.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedLabResults.map((res) => (
                  <div
                    key={res.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            {res.reportNumber} · {res.orderNumber} · Sample {res.sampleId}
                          </div>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                            Doctor-Verified Laboratory Report
                          </h3>
                          <div className="text-[11px] text-slate-500">
                            Verified by {res.verifiedByName || 'Attending Physician'} ·{' '}
                            {res.verifiedAt ? formatDateTime(res.verifiedAt) : formatDate(res.updatedAt)}
                            {res.isAmended ? ` · Amended Rev #${res.revisionNumber}` : ''}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                          {res.isAmended ? `Verified (Rev #${res.revisionNumber})` : 'Verified'}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {res.entries.slice(0, 4).map((entry, idx) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {entry.parameterName}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {entry.referenceRangeConfigured
                                  ? `Ref: ${entry.configuredRefText || `${entry.configuredRefMin ?? ''}–${entry.configuredRefMax ?? ''}`}`
                                  : 'Reference range not configured'}
                              </div>
                            </div>
                            <div className="text-right font-mono font-bold text-slate-900 dark:text-white">
                              {entry.value} {entry.unit || ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedLabResult(res)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Preview &amp; Print Report (A4)</span>
                    </button>
                  </div>
                ))}
              </div>

              {patientScopedLabResults.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No verified diagnostic reports have been released to your portal yet.
                </div>
              )}
            </div>
          )}

          {/* RADIOLOGY & IMAGING TAB (Own Scheduled Appointments + Verified & Released Reports Only) */}
          {activeTab === 'radiology' && (
            <div className="space-y-5">
              {/* Scheduled Imaging Appointments & Prep Instructions */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-600" />
                    <span>My Scheduled Imaging Appointments ({patientScopedImagingAppointments.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review your scheduled scan times, imaging locations, and patient preparation instructions.
                  </p>
                </div>

                {patientScopedImagingAppointments.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {patientScopedImagingAppointments.map((apt) => (
                      <div
                        key={apt.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-slate-900 dark:text-white">
                              {apt.appointmentNumber} · {apt.modality}
                            </div>
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              {apt.studySummary}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {branches.find((b) => b.id === apt.branchId)?.name || apt.branchId}
                              {apt.assignedFacility ? ` · ${apt.assignedFacility}` : ''}
                              {apt.roomOrUnit ? ` · ${apt.roomOrUnit}` : ''}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                            {apt.status}
                          </span>
                        </div>

                        <div className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          {formatDate(apt.scheduledDate)} · {apt.scheduledTime} ({apt.durationMinutes} min)
                        </div>

                        <div className="p-2.5 rounded-lg bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/60">
                          <div className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-400">
                            Preparation Instructions
                          </div>
                          <p className="text-slate-700 dark:text-slate-200 mt-0.5">
                            {apt.preparationInstructions}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No active imaging appointments scheduled for your profile.
                  </p>
                )}
              </div>

              {/* Doctor-Verified & Released Imaging Reports */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Scan className="w-4 h-4 text-teal-600" />
                    <span>Released Radiology &amp; Imaging Reports ({patientScopedImagingReports.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Only verified imaging reports explicitly released by your physician appear here. Drafts and internal staff notes remain hidden.
                  </p>
                </div>

                {docDownloadNotice && (
                  <div
                    className={`p-3 rounded-lg text-xs border flex items-center justify-between ${
                      docDownloadNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <span>{docDownloadNotice.text}</span>
                    <button
                      type="button"
                      onClick={() => setDocDownloadNotice(null)}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {patientScopedImagingReports.map((rpt) => (
                    <div
                      key={rpt.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                              {rpt.reportNumber} · {rpt.orderNumber} · {rpt.modality}
                            </div>
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                              {rpt.studySummary}
                            </h3>
                            <div className="text-[11px] text-slate-500">
                              Verified by {rpt.verifiedByName || 'Attending Physician'} ·{' '}
                              {rpt.verifiedAt ? formatDateTime(rpt.verifiedAt) : formatDate(rpt.updatedAt)}
                              {rpt.isAmended ? ` · Amended Rev #${rpt.revisionNumber}` : ''}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                            {rpt.isAmended ? `Verified (Rev #${rpt.revisionNumber})` : 'Verified'}
                          </span>
                        </div>

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <div>
                            <strong className="text-slate-600 dark:text-slate-300">Findings:</strong>{' '}
                            <span>{rpt.findings}</span>
                          </div>
                          <div>
                            <strong className="text-slate-600 dark:text-slate-300">Impression:</strong>{' '}
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {rpt.impression}
                            </span>
                          </div>
                        </div>

                        {(rpt.attachments?.length || 0) > 0 && (
                          <div className="space-y-1">
                            <div className="text-[10px] font-bold uppercase text-slate-400">
                              Approved Report Attachments
                            </div>
                            {(rpt.attachments || []).map((att) => (
                              <div
                                key={att.documentId}
                                className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-700"
                              >
                                <span className="truncate font-mono text-[11px]">
                                  {att.originalFilename} ({formatBytesCompact(att.fileSizeBytes)})
                                </span>
                                <button
                                  type="button"
                                  disabled={docDownloadBusyId === att.documentId}
                                  onClick={async () => {
                                    setDocDownloadNotice(null);
                                    setDocDownloadBusyId(att.documentId);
                                    try {
                                      await recordDocumentViewEvent(att.documentId);
                                      const result = await downloadPatientDocument(att.documentId);
                                      const copyBytes = new Uint8Array(result.bytes.byteLength);
                                      copyBytes.set(result.bytes);
                                      const blob = new Blob([copyBytes], { type: result.mimeType });
                                      const url = URL.createObjectURL(blob);
                                      const a = document.createElement('a');
                                      a.href = url;
                                      a.download = result.filename;
                                      document.body.appendChild(a);
                                      a.click();
                                      a.remove();
                                      URL.revokeObjectURL(url);
                                      setDocDownloadNotice({
                                        type: 'ok',
                                        text: `Verified SHA-256 integrity & downloaded "${result.filename}".`,
                                      });
                                    } catch (err: any) {
                                      setDocDownloadNotice({
                                        type: 'err',
                                        text: err?.message || 'Unable to download imaging attachment.',
                                      });
                                    } finally {
                                      setDocDownloadBusyId(null);
                                    }
                                  }}
                                  className="px-2 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Download</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedImagingReport(rpt)}
                        className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Preview &amp; Print Imaging Report (A4)</span>
                      </button>
                    </div>
                  ))}
                </div>

                {patientScopedImagingReports.length === 0 && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No verified radiology reports have been released to your portal yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* PROCEDURES & SURGERY TAB (Phase 40) */}
          {activeTab === 'procedures' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Scissors className="w-4 h-4 text-teal-600" />
                      <span>Procedures &amp; Minor Surgeries ({patientScopedProcedures.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Doctor-authorized clinical procedures, pre-operative preparation guidelines, informed consent status, and post-procedure recovery instructions.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedProcedures.map((proc) => {
                  const catItem = procedureCatalogue.find((c) => c.id === proc.catalogueItemId);
                  const prepInstructions = catItem?.preparationInstructions || 'Please follow standard fasting and medication guidance as discussed with your attending doctor.';
                  const completedChecks = proc.checklist.filter((item) => item.completed).length;

                  return (
                    <div
                      key={proc.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                              {proc.procedureNumber} · {proc.category}
                            </span>
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                              {proc.procedureName}
                            </h3>
                            <div className="text-[11px] text-slate-500">
                              Dr. {proc.doctorName} · {proc.department}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              proc.status === 'Completed'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : proc.status === 'In Progress'
                                ? 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                                : proc.status === 'Approved'
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                                : proc.status === 'Cancelled'
                                ? 'bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                : 'bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300'
                            }`}
                          >
                            {proc.status}
                          </span>
                        </div>

                        {/* Scheduled Timing & Duration */}
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <div>
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {formatDateTime(proc.scheduledDateTime)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Estimated Duration: {proc.estimatedDurationMinutes} minutes
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Pre-Procedure Preparation Guidelines */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
                          <div className="font-semibold text-amber-900 dark:text-amber-200 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Preparation Instructions</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px]">
                            {prepInstructions}
                          </p>
                        </div>

                        {/* Informed Consent Status */}
                        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
                          <span className="text-slate-600 dark:text-slate-400 font-medium">Informed Consent Status:</span>
                          {proc.consentObtained ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Obtained {proc.consentObtainedAt ? `(${formatDate(proc.consentObtainedAt)})` : ''}
                            </span>
                          ) : proc.consentRequired ? (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Pending Acknowledgement at Desk
                            </span>
                          ) : (
                            <span className="text-slate-500 font-medium">Standard Consent on File</span>
                          )}
                        </div>

                        {/* Safety Checklist Status */}
                        <div className="text-[11px] text-slate-500 flex items-center justify-between px-1">
                          <span>Clinical Safety Checklist:</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {completedChecks} of {proc.checklist.length} items verified
                          </span>
                        </div>

                        {/* Post-Procedure Care & Follow-Up (Released only when procedure is completed) */}
                        {proc.documentation && (
                          <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 space-y-1.5">
                            <div className="font-semibold text-emerald-900 dark:text-emerald-200 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Post-Procedure Care Guidance</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                              {proc.documentation.postProcedureInstructions}
                            </p>
                            {proc.documentation.followUpRecommendations && (
                              <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium pt-1 border-t border-emerald-100 dark:border-emerald-900/40">
                                <strong>Follow-up:</strong> {proc.documentation.followUpRecommendations}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {patientScopedProcedures.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No scheduled clinical procedures or minor surgeries recorded for your profile.
                </div>
              )}
            </div>
          )}

          {/* VACCINATIONS TAB (Phase 41) */}
          {activeTab === 'vaccinations' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Syringe className="w-4 h-4 text-teal-600" />
                      <span>Immunization &amp; Vaccination Records ({patientScopedVaccinations.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Verified immunization dose schedule, administered vaccine batch references, informed consent records, and doctor-recommended next dose follow-ups.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedVaccinations.map((vac) => {
                  const catItem = vaccineCatalogue.find((c) => c.id === vac.catalogueItemId);
                  return (
                    <div
                      key={vac.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            {vac.vaccinationNumber} · Dose {vac.doseNumber} of {vac.totalDosesInSeries}
                          </span>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                            {vac.vaccineName}
                          </h3>
                          <div className="text-[11px] text-slate-500">
                            {vac.targetDisease}
                            {vac.doctorName ? ` · Dr. ${vac.doctorName}` : ''}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${
                            vac.status === 'Administered'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                              : vac.status === 'Confirmed'
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                              : vac.status === 'Missed'
                              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                              : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {vac.status}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                        <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-medium">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {vac.status === 'Administered' && vac.administeredAt
                              ? `Administered on ${formatDateTime(vac.administeredAt)}`
                              : `Scheduled for ${formatDateTime(vac.scheduledDateTime)}`}
                          </span>
                        </div>
                        {catItem?.manufacturer && (
                          <div className="text-slate-500">
                            Manufacturer: {vac.manufacturer || catItem.manufacturer}
                          </div>
                        )}
                      </div>

                      {vac.status === 'Administered' && (
                        <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 space-y-1 text-[11px]">
                          <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                            Immunization Verification Details
                          </div>
                          <div className="font-mono text-slate-700 dark:text-slate-300">
                            Lot/Batch: {vac.batchNumber || '—'} · Exp: {vac.batchExpiryDate || '—'}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300">
                            Site &amp; Route: {vac.administrationSite || '—'} ({vac.route || '—'})
                          </div>
                          {vac.authorizedByDoctorName && (
                            <div className="text-slate-600 dark:text-slate-300">
                              Authorized By: {vac.authorizedByDoctorName}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-400 font-medium">
                          Informed Consent:
                        </span>
                        {vac.consentWithdrawn ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            Withdrawn
                          </span>
                        ) : vac.consentObtained ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Recorded ({vac.consentAcknowledgedBy || 'On file'})
                          </span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            Pending Consent at Clinic
                          </span>
                        )}
                      </div>

                      {vac.nextDoseRecommended && vac.nextDoseRecommendedDate && (
                        <div className="p-3 rounded-lg bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 space-y-1 text-[11px]">
                          <div className="font-semibold text-teal-900 dark:text-teal-200">
                            Doctor Recommended Dose {vac.nextDoseNumber}:{' '}
                            {formatDate(vac.nextDoseRecommendedDate)}
                          </div>
                          {vac.nextDoseDoctorNotes && (
                            <div className="text-slate-600 dark:text-slate-300">
                              {vac.nextDoseDoctorNotes}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {patientScopedVaccinations.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No released immunization or vaccination records available for your profile.
                </div>
              )}
            </div>
          )}

          {/* CARE PLANS TAB (Phase 39) */}
          {activeTab === 'care_plans' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-teal-600" />
                      <span>Clinical Care &amp; Treatment Plans ({patientScopedCarePlans.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Doctor-approved longitudinal treatment plans, therapeutic objectives, lifestyle guidance, and scheduled review milestones.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {patientScopedCarePlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                          {plan.carePlanNumber} · {plan.department}
                        </div>
                        <h3 className="font-bold text-base text-slate-900 dark:text-white mt-0.5">
                          Care Plan Managed by Dr. {plan.doctorName}
                        </h3>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Initiated: {formatDate(plan.creationDate)} · Next Scheduled Review: <span className="font-semibold text-slate-700 dark:text-slate-300">{formatDate(plan.plannedReviewDate)}</span>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold self-start sm:self-center ${
                          plan.status === 'Active'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : plan.status === 'Completed'
                            ? 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {plan.status}
                      </span>
                    </div>

                    {/* Treatment Objectives */}
                    <div className="space-y-2">
                      <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs">
                        <Target className="w-3.5 h-3.5 text-teal-600" />
                        <span>Treatment Objectives ({plan.objectives.length})</span>
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {plan.objectives.map((obj) => (
                          <div
                            key={obj.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-medium text-slate-900 dark:text-white text-xs">
                                {obj.title}
                              </span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                obj.status === 'Achieved'
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                  : obj.status === 'Pending'
                                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                  : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                              }`}>
                                {obj.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Target Date: {obj.targetDate ? formatDate(obj.targetDate) : 'Ongoing'}
                            </div>
                            {obj.description && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 italic">
                                {obj.description}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Care Instructions & Lifestyle Guidance */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-lg bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100 dark:border-teal-900/50 space-y-1">
                        <div className="font-semibold text-teal-900 dark:text-teal-200 text-[11px] uppercase tracking-wider">
                          Doctor-Approved Care Instructions
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                          {plan.careInstructions}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 space-y-1">
                        <div className="font-semibold text-indigo-900 dark:text-indigo-200 text-[11px] uppercase tracking-wider">
                          Lifestyle &amp; Self-Care Guidance
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                          {plan.lifestyleGuidance}
                        </p>
                      </div>
                    </div>

                    {/* Doctor-Approved Progress History */}
                    {plan.progressUpdates.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <h4 className="font-semibold text-slate-900 dark:text-white text-xs">
                          Care Plan Progress Notes ({plan.progressUpdates.length})
                        </h4>
                        <div className="space-y-2">
                          {plan.progressUpdates.map((upd) => (
                            <div
                              key={upd.id}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {upd.goalProgressSummary || upd.reviewNotes}
                                </span>
                                <div className="text-[10px] text-slate-500">
                                  Recorded on {formatDate(upd.recordedAt)} by {upd.recordedByName}
                                </div>
                              </div>
                              <span className="font-bold text-teal-600 dark:text-teal-400 text-xs shrink-0 font-mono">
                                {upd.completionStatus}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {patientScopedCarePlans.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No active clinical care plans have been prescribed for your profile.
                </div>
              )}
            </div>
          )}

          {/* CHRONIC CARE & HOME VITALS TAB (Phase 46) */}
          {activeTab === 'chronic_care' && (() => {
            const portalObservations = myPatientRecord
              ? aggregateLongitudinalPatientObservations({
                  patientId: myPatientRecord.id,
                  patientCode: myPatientRecord.patientId,
                  consultations: patientScopedConsultations,
                  diagnosticResults: patientScopedLabResults,
                  selfMeasurements: patientScopedSelfMeasurements,
                  portalMode: true,
                })
              : [];
            const portalTrendSeries = buildChronicTrendSeries({
              observations: portalObservations,
              measurementType: portalChronicMetric,
              includePatientReported: portalIncludeHomeTrend,
            });
            return (
              <div className="space-y-5">
                {/* Summary Header + Trust Boundary Notice */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="w-4 h-4 text-teal-600" />
                        <span>Chronic Condition Monitoring &amp; Home Vitals</span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Doctor-confirmed monitoring conditions, care guidance, scheduled clinical reviews, and your self-reported home measurements.
                      </p>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Home measurements you record are permanently tagged as <strong>Patient Reported · Unverified</strong> until reviewed by your doctor during a clinic consultation or follow-up. Only verified doctor &amp; laboratory findings alter clinical diagnoses or medications.
                    </span>
                  </div>
                </div>

                {/* Doctor-Confirmed Chronic Conditions (Portal Released Only, No Internal Notes) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4 text-teal-600" />
                    <span>Confirmed Chronic Conditions ({patientScopedChronicConditions.length})</span>
                  </h3>
                  {patientScopedChronicConditions.length === 0 ? (
                    <p className="text-slate-500">
                      No doctor-confirmed chronic conditions have been published to your patient portal.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {patientScopedChronicConditions.map((cond) => (
                        <div
                          key={cond.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-mono text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                                {cond.conditionReference} · {cond.category}
                              </span>
                              <div className="font-bold text-sm text-slate-900 dark:text-white">
                                {cond.conditionName}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                              {cond.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            Recorded: {formatDate(cond.dateRecorded)}
                            {cond.verifiedByDoctorName ? ` · Verified by Dr. ${cond.verifiedByDoctorName}` : ''}
                            {cond.reviewDate ? ` · Review Date: ${formatDate(cond.reviewDate)}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Longitudinal Trend Chart */}
                <div className="space-y-3">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          'blood_pressure_systolic',
                          'blood_glucose',
                          'lab_hba1c',
                          'lab_tsh',
                          'weight',
                          'bmi',
                          'pulse',
                          'spo2',
                        ] as MonitoringMeasurementType[]
                      ).map((mType) => (
                        <button
                          key={mType}
                          type="button"
                          onClick={() => setPortalChronicMetric(mType)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            portalChronicMetric === mType
                              ? 'bg-slate-900 dark:bg-teal-600 text-white border-slate-900 dark:border-teal-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {MEASUREMENT_METADATA[mType].label
                            .replace(' (Laboratory)', '')
                            .replace(' (Systolic / Diastolic)', '')}
                        </button>
                      ))}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={portalIncludeHomeTrend}
                        onChange={(e) => setPortalIncludeHomeTrend(e.target.checked)}
                      />
                      <span>Include my unverified home readings</span>
                    </label>
                  </div>

                  <ChronicTrendChart
                    series={portalTrendSeries}
                    primaryColor={MEASUREMENT_METADATA[portalChronicMetric].chartColor}
                    secondaryColor={MEASUREMENT_METADATA[portalChronicMetric].secondaryColor}
                  />
                </div>

                {/* Doctor Monitoring Plans & Reviews */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-teal-600" />
                      <span>Doctor Monitoring Instructions ({patientScopedMonitoringPlans.length})</span>
                    </h3>
                    {patientScopedMonitoringPlans.length === 0 ? (
                      <p className="text-slate-500">No monitoring instructions published yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {patientScopedMonitoringPlans.map((plan) => (
                          <div
                            key={plan.id}
                            className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                {plan.planReference} · v{plan.versionNumber}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                {plan.reviewFrequency}
                              </span>
                            </div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {plan.conditionName} — Dr. {plan.doctorName}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong>Objectives:</strong> {plan.objectives}
                            </div>
                            <div className="p-2.5 rounded bg-teal-50/60 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/60 text-[11px] text-slate-700 dark:text-slate-200">
                              {plan.doctorInstructions}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              Planned Follow-Up: {plan.plannedFollowUpDate ? formatDate(plan.plannedFollowUpDate) : 'As scheduled'}
                              {plan.linkedCarePlanNumber ? ` · Linked Care Plan: ${plan.linkedCarePlanNumber}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-teal-600" />
                      <span>Scheduled &amp; Completed Reviews ({patientScopedChronicReviews.length})</span>
                    </h3>
                    {patientScopedChronicReviews.length === 0 ? (
                      <p className="text-slate-500">No monitoring reviews scheduled yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {patientScopedChronicReviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {rev.reviewReference} · {formatDate(rev.scheduledDate)}
                                {rev.scheduledTime ? ` at ${rev.scheduledTime}` : ''}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  rev.status === 'Completed'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : rev.status === 'Missed'
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                }`}
                              >
                                {rev.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              {rev.conditionName} · Dr. {rev.doctorName}
                            </div>
                            {rev.objectiveProgressSummary && (
                              <div className="text-[11px] text-slate-700 dark:text-slate-200">
                                <strong>Progress Summary:</strong> {rev.objectiveProgressSummary}
                              </div>
                            )}
                            {rev.nextReviewDate && (
                              <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                                Next Recommended Review: {formatDate(rev.nextReviewDate)}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Submit Home Measurement (Patient Reported · Unverified) + History */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setHomeSubmitNotice(null);
                      const numericVal = Number(homeValue);
                      const numericSec =
                        homeMeasureType === 'blood_pressure_systolic' && homeSecondaryValue.trim()
                          ? Number(homeSecondaryValue)
                          : undefined;
                      if (!Number.isFinite(numericVal) || numericVal <= 0) {
                        setHomeSubmitNotice({
                          type: 'err',
                          text: 'Please enter a valid positive measurement reading.',
                        });
                        return;
                      }
                      setHomeSubmitBusy(true);
                      try {
                        const created = await submitPatientSelfMeasurement({
                          conditionId: homeConditionId || undefined,
                          measurementType: homeMeasureType,
                          value: numericVal,
                          secondaryValue: numericSec,
                          recordedAt: `${homeRecordedDate}T08:00:00`,
                          patientNotes: homeNotes || undefined,
                        });
                        setHomeValue('');
                        setHomeSecondaryValue('');
                        setHomeNotes('');
                        setHomeSubmitNotice({
                          type: 'ok',
                          text: `Recorded ${created.measurementReference} as "Patient Reported · Unverified" for doctor review.`,
                        });
                      } catch (err: any) {
                        setHomeSubmitNotice({
                          type: 'err',
                          text: err?.message || 'Unable to submit home measurement.',
                        });
                      } finally {
                        setHomeSubmitBusy(false);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-teal-600" />
                      <span>Submit Home Measurement (Patient Reported)</span>
                    </h3>

                    {homeSubmitNotice && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] ${
                          homeSubmitNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {homeSubmitNotice.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold mb-1">Measurement Type *</label>
                        <select
                          value={homeMeasureType}
                          onChange={(e) =>
                            setHomeMeasureType(e.target.value as MonitoringMeasurementType)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="blood_pressure_systolic">Blood Pressure (mmHg)</option>
                          <option value="blood_glucose">Blood Glucose (mg/dL)</option>
                          <option value="weight">Body Weight (kg)</option>
                          <option value="pulse">Pulse Rate (bpm)</option>
                          <option value="temperature">Temperature (°F)</option>
                          <option value="spo2">Oxygen Saturation SpO₂ (%)</option>
                          <option value="peak_flow">Peak Expiratory Flow (L/min)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Date Recorded *</label>
                        <input
                          type="date"
                          max={clinicToday}
                          required
                          value={homeRecordedDate}
                          onChange={(e) => setHomeRecordedDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold mb-1">
                          {homeMeasureType === 'blood_pressure_systolic'
                            ? 'Systolic BP (mmHg) *'
                            : `Value (${MEASUREMENT_METADATA[homeMeasureType].unit}) *`}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.1"
                          required
                          value={homeValue}
                          onChange={(e) => setHomeValue(e.target.value)}
                          placeholder={homeMeasureType === 'blood_pressure_systolic' ? 'e.g. 128' : 'Enter reading'}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                        />
                      </div>
                      {homeMeasureType === 'blood_pressure_systolic' ? (
                        <div>
                          <label className="block font-semibold mb-1">Diastolic BP (mmHg) *</label>
                          <input
                            type="number"
                            step="any"
                            min="0.1"
                            required
                            value={homeSecondaryValue}
                            onChange={(e) => setHomeSecondaryValue(e.target.value)}
                            placeholder="e.g. 82"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block font-semibold mb-1">Related Condition (optional)</label>
                          <select
                            value={homeConditionId}
                            onChange={(e) => setHomeConditionId(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          >
                            <option value="">General Home Reading</option>
                            {patientScopedChronicConditions.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.conditionName} ({c.conditionReference})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Home Context / Notes (optional)</label>
                      <input
                        type="text"
                        value={homeNotes}
                        onChange={(e) => setHomeNotes(e.target.value)}
                        placeholder="e.g. Fasting morning check, seated 5 min"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isLiveOffline || homeSubmitBusy}
                      className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{homeSubmitBusy ? 'Saving...' : 'Submit Patient-Reported Reading'}</span>
                    </button>
                  </form>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <History className="w-4 h-4 text-teal-600" />
                      <span>My Home Readings ({patientScopedSelfMeasurements.length})</span>
                    </h3>
                    {patientScopedSelfMeasurements.length === 0 ? (
                      <p className="text-slate-500">No self-reported home readings submitted yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {patientScopedSelfMeasurements.map((msr) => (
                          <div
                            key={msr.id}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {msr.secondaryValue !== undefined
                                  ? `${msr.value}/${msr.secondaryValue} ${msr.unit}`
                                  : `${msr.value} ${msr.unit}`}{' '}
                                <span className="font-normal text-slate-500">({msr.label})</span>
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  msr.reviewStatus === 'Reviewed by Doctor (Patient Reported)'
                                    ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                                    : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {msr.reviewStatus}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {msr.measurementReference} · {formatDate(msr.recordedDate)} · {msr.provenance}
                            </div>
                            {msr.patientNotes && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                Note: {msr.patientNotes}
                              </div>
                            )}
                            {msr.doctorNote && (
                              <div className="text-[11px] text-teal-700 dark:text-teal-300">
                                Doctor Note ({msr.reviewedByDoctorName || 'Physician'}): {msr.doctorNote}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* DOCTOR-APPROVED SAFETY NOTICES TAB (Phase 47) */}
          {activeTab === 'safety_notices' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertOctagon className="w-4 h-4 text-teal-600" />
                  <span>Doctor-Approved Safety &amp; Follow-Up Notices ({patientScopedSafetyNotices.length})</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Contains only safety follow-up guidance explicitly approved and published for you by your attending physician. Internal staff observations and clinical review records are kept confidential.
                </p>
              </div>

              {patientScopedSafetyNotices.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                  <ShieldCheck className="w-7 h-7 text-teal-600 mx-auto mb-2" />
                  No active doctor-published safety instructions are currently listed on your portal.
                </div>
              ) : (
                <div className="space-y-3">
                  {patientScopedSafetyNotices.map((notice) => (
                    <div
                      key={notice.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {notice.safetyReference}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            {notice.status}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            Published by {notice.doctorName}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatDate(notice.releasedAt)}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                        {notice.patientInstructionsText}
                      </p>
                      {notice.nextReviewDate && (
                        <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                          Recommended Clinic Review Date: {formatDate(notice.nextReviewDate)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SPECIALIST REFERRALS TAB (Phase 38) */}
          {activeTab === 'referrals' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-teal-600" />
                      <span>Specialist &amp; Clinical Referrals ({patientScopedReferrals.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Doctor-authorized clinical specialist referrals, destination coordinates, requested services, and specialist assessment outcomes.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedReferrals.map((ref) => (
                  <div
                    key={ref.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            {ref.referralNumber} · {ref.priority} Priority
                          </span>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                            {ref.destinationDepartment}
                            {ref.destinationSpecialistName ? ` (${ref.destinationSpecialistName})` : ''}
                          </h3>
                          <div className="text-[11px] text-slate-500">
                            Referred by Dr. {ref.referringDoctorName} on {formatDate(ref.referralDate)}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-[10px] font-semibold shrink-0">
                          {ref.status}
                        </span>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1">
                        <div className="text-[10px] uppercase font-semibold text-slate-500">Requested Service</div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {ref.requestedService}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                          <strong>Clinical Reason:</strong> {ref.clinicalReason}
                        </div>
                      </div>

                      {ref.followUpInstructions && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 p-2.5 rounded bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40">
                          <strong>Doctor's Instructions:</strong> {ref.followUpInstructions}
                        </div>
                      )}

                      {ref.outcome && (
                        <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 space-y-1">
                          <div className="font-semibold text-emerald-900 dark:text-emerald-200 text-[11px] uppercase tracking-wider">
                            Specialist Outcome &amp; Recommendations
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 text-[11px]">
                            {ref.outcome.assessmentSummary}
                          </p>
                          {ref.outcome.recommendations && (
                            <p className="text-emerald-800 dark:text-emerald-300 text-[11px] font-medium pt-1">
                              <strong>Recommendations:</strong> {ref.outcome.recommendations}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {patientScopedReferrals.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No clinical specialist referrals recorded for your profile.
                </div>
              )}
            </div>
          )}

          {/* DOCUMENTS TAB */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-teal-600" />
                      <span>Doctor-Approved Medical Documents ({patientScopedDocuments.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Only active documents explicitly approved by your physician appear here. File integrity is verified with SHA-256 checksums upon download.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                    {documentStorageStatus.providerLabel}
                  </span>
                </div>

                {!documentStorageStatus.configured && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                    {documentStorageStatus.notes}
                  </div>
                )}

                {docDownloadNotice && (
                  <div
                    className={`p-3 rounded-lg text-xs border flex items-center justify-between ${
                      docDownloadNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <span>{docDownloadNotice.text}</span>
                    <button
                      type="button"
                      onClick={() => setDocDownloadNotice(null)}
                      className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedDocuments.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
                            {docItem.category}
                          </span>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5 break-all">
                            {docItem.originalFilename}
                          </h3>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            Uploaded: {formatDateTime(docItem.uploadedAt)} · {formatBytesCompact(docItem.fileSizeBytes)}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                          Approved
                        </span>
                      </div>

                      {docItem.notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                          {docItem.notes}
                        </p>
                      )}

                      <div className="text-[11px] text-slate-500 space-y-0.5 font-mono">
                        <div>Approved by: {docItem.patientApprovedByName || docItem.uploadedByName}</div>
                        <div className="flex items-center gap-1">
                          <FileCheck2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>SHA-256: {docItem.sha256Checksum.slice(0, 16)}…</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={docDownloadBusyId === docItem.id}
                      onClick={async () => {
                        setDocDownloadNotice(null);
                        setDocDownloadBusyId(docItem.id);
                        try {
                          await recordDocumentViewEvent(docItem.id);
                          const result = await downloadPatientDocument(docItem.id);
                          const copyBytes = new Uint8Array(result.bytes.byteLength);
                          copyBytes.set(result.bytes);
                          const blob = new Blob([copyBytes], { type: result.mimeType });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = result.filename;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                          URL.revokeObjectURL(url);
                          setDocDownloadNotice({
                            type: 'ok',
                            text: `Verified SHA-256 integrity & downloaded "${result.filename}".`,
                          });
                        } catch (err: any) {
                          setDocDownloadNotice({
                            type: 'err',
                            text: err?.message || 'Unable to verify or download document.',
                          });
                        } finally {
                          setDocDownloadBusyId(null);
                        }
                      }}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {docDownloadBusyId === docItem.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Verify Checksum &amp; Download</span>
                    </button>
                  </div>
                ))}
              </div>

              {patientScopedDocuments.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No doctor-approved medical documents have been shared to your portal yet.
                </div>
              )}
            </div>
          )}

          {/* MEDICAL CERTIFICATES TAB (Phase 43) */}
          {activeTab === 'certificates' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Award className="w-4 h-4 text-teal-600" />
                      <span>My Medical Certificates &amp; Clinical Documents ({patientScopedCertificates.length})</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Doctor-authorized issued and revoked certificates linked to your patient record. You can view, print preview, or download SHA-256 verified PDF copies.
                    </p>
                  </div>
                </div>
              </div>

              {portalCertError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
                  <span>{portalCertError}</span>
                  <button
                    type="button"
                    onClick={() => setPortalCertError(null)}
                    className="font-semibold underline cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedCertificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            {cert.certificateReference}
                          </span>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                            {cert.customDocumentTitle || cert.certificateType}
                          </h3>
                          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            Issued: {cert.issueDate} · Dr. {cert.doctorName}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                            cert.status === 'Issued'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          }`}
                        >
                          {cert.status}
                        </span>
                      </div>

                      <p className="text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg line-clamp-3">
                        {cert.clinicalStatements}
                      </p>

                      <div className="text-[11px] text-slate-500 font-mono">
                        Verification Code: <strong className="text-slate-800 dark:text-slate-200">{cert.verificationCode}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setPortalPrintCert(cert)}
                        className="flex-1 py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-teal-600" />
                        <span>Print Preview</span>
                      </button>
                      {cert.status === 'Issued' && (
                        <button
                          type="button"
                          onClick={async () => {
                            setPortalCertError(null);
                            try {
                              const result = await downloadCertificatePdf(cert.id);
                              const copyBytes = new Uint8Array(result.bytes.byteLength);
                              copyBytes.set(result.bytes);
                              const blob = new Blob([copyBytes], { type: result.mimeType });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = result.filename;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              URL.revokeObjectURL(url);
                            } catch (err: any) {
                              setPortalCertError(err?.message || 'Failed to download certificate PDF.');
                            }
                          }}
                          className="flex-1 py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {patientScopedCertificates.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No medical certificates have been issued to your patient profile yet.
                </div>
              )}

              {/* Reference Verification Quick Widget */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Verify Any Certificate Reference
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={portalVerifyRef}
                    onChange={(e) => setPortalVerifyRef(e.target.value)}
                    placeholder="CERT-2026-XXXX"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono uppercase"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    value={portalVerifyCode}
                    onChange={(e) => setPortalVerifyCode(e.target.value.toUpperCase())}
                    placeholder="Verification Code"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono uppercase"
                  />
                  <button
                    type="button"
                    disabled={portalVerifyBusy}
                    onClick={async () => {
                      setPortalVerifyError(null);
                      setPortalVerifyResult(null);
                      setPortalVerifyBusy(true);
                      try {
                        const res = await verifyCertificateReference({
                          certificateReference: portalVerifyRef,
                          verificationCode: portalVerifyCode,
                        });
                        setPortalVerifyResult(res);
                      } catch (err: any) {
                        setPortalVerifyError(err?.message || 'Verification failed.');
                      } finally {
                        setPortalVerifyBusy(false);
                      }
                    }}
                    className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {portalVerifyBusy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Verify Code</span>
                  </button>
                </div>
                {portalVerifyError && <div className="text-xs text-rose-600">{portalVerifyError}</div>}
                {portalVerifyResult && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1 font-mono">
                    <div>Status: <strong>{portalVerifyResult.validityStatus}</strong></div>
                    <div>Reference: {portalVerifyResult.certificateReference} · {portalVerifyResult.certificateType}</div>
                    <div>Clinic: {portalVerifyResult.clinicName} · {portalVerifyResult.branchName}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BILLING / INVOICES / PAYMENTS / REFUNDS TAB */}
          {activeTab === 'billing' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Billed</div>
                  <div className="text-xl font-bold font-mono mt-1">{formatCurrency(billingTotals.billed)}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Paid</div>
                  <div className="text-xl font-bold font-mono mt-1 text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(billingTotals.paid)}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Outstanding Balance</div>
                  <div className="text-xl font-bold font-mono mt-1 text-amber-600 dark:text-amber-400">
                    {formatCurrency(billingTotals.due)}
                  </div>
                </div>
              </div>

              {/* Invoices Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
                  My Invoices ({patientScopedInvoices.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                        <th className="py-2.5 px-4">Invoice #</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Total</th>
                        <th className="py-2.5 px-4">Paid</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {patientScopedInvoices.map((inv) => {
                        const breakdown = getInvoiceFinancialBreakdownPaise(inv);
                        const paidAmt = breakdown.paidPaise / 100;
                        const activePlan = paymentSupportRecords.find(
                          (p) =>
                            p.id === inv.paymentSupportId ||
                            (p.invoiceId === inv.id && (p.status === 'Active' || p.status === 'Requested'))
                        );
                        const canReqPlan =
                          inv.status !== 'Cancelled' &&
                          inv.paymentStatus !== 'Cancelled' &&
                          breakdown.balanceDuePaise > 0 &&
                          !activePlan &&
                          !inv.hasActivePaymentSupport;
                        return (
                          <tr key={inv.id}>
                            <td className="py-2.5 px-4 font-mono font-bold">
                              <div>{inv.invoiceNumber}</div>
                              {breakdown.subsidyPaise > 0 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 text-[10px] font-medium">
                                  Subsidy -{formatPaise(breakdown.subsidyPaise)}
                                </span>
                              )}
                              {(activePlan || inv.hasActivePaymentSupport) && (
                                <span className="inline-block mt-0.5 ml-1 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[10px] font-medium">
                                  {activePlan ? `${activePlan.supportCode} (${activePlan.status})` : 'Pay Plan'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-slate-500">{formatDate(inv.date)}</td>
                            <td className="py-2.5 px-4 font-mono font-semibold">
                              {breakdown.subsidyPaise > 0 && (
                                <div className="text-[10px] text-slate-400 line-through">
                                  {formatCurrency(breakdown.grossTotalPaise / 100)}
                                </div>
                              )}
                              <div>{formatCurrency(inv.grandTotal)}</div>
                            </td>
                            <td className="py-2.5 px-4 font-mono text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(paidAmt)}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                                {inv.paymentStatus} ({inv.paymentMode})
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right space-x-1.5">
                              {canReqPlan && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFaPlanInvoiceId(inv.id);
                                    setFaSubTab('paymentSupport');
                                    setActiveTab('financial_assistance');
                                  }}
                                  className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CalendarClock className="w-3 h-3" />
                                  <span>Pay Plan</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(inv)}
                                className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Print</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {patientScopedInvoices.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No invoices recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Payment History & Refunds */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">Payment Receipts ({patientScopedPayments.length})</h3>
                  {patientScopedPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono font-semibold">{pay.paymentId}</div>
                        <div className="text-[11px] text-slate-500">
                          {pay.invoiceNumber || pay.invoiceId} · {pay.paymentMode} · {formatDateTime(pay.timestamp)}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(pay.amount)}
                      </div>
                    </div>
                  ))}
                  {patientScopedPayments.length === 0 && (
                    <p className="text-slate-500 py-4 text-center">No payments recorded yet.</p>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">Refunds & Credit Notes ({patientScopedRefunds.length})</h3>
                  {patientScopedRefunds.map((ref) => (
                    <div
                      key={ref.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono font-semibold">{ref.refundNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          {ref.invoiceNumber} · {ref.reason}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold">{formatCurrency(ref.amount)}</div>
                        <span className="text-[10px] font-semibold text-slate-500">{ref.status}</span>
                      </div>
                    </div>
                  ))}
                  {patientScopedRefunds.length === 0 && (
                    <p className="text-slate-500 py-4 text-center">No refund records on file.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PROFILE & CORRECTIONS TAB */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Verified Clinical Summary + Editable Contact */}
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Verified Clinical Demographics
                      </h2>
                      <p className="text-[11px] text-slate-500">Read-only fields verified by SmartCare Clinic</p>
                    </div>
                    <HeartPulse className="w-5 h-5 text-teal-600" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Patient ID</span>
                      <span className="font-mono font-bold">{myPatientRecord?.patientId}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Full Name</span>
                      <span className="font-semibold">{myPatientRecord?.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Age / Gender</span>
                      <span>{myPatientRecord?.age}y / {myPatientRecord?.gender}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Blood Group</span>
                      <span className="font-mono font-bold">{myPatientRecord?.bloodGroup}</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Recorded Allergies</span>
                    <span>
                      {myPatientRecord?.allergies.length
                        ? myPatientRecord.allergies.join(', ')
                        : 'None recorded'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Chronic Conditions</span>
                    <span>
                      {myPatientRecord?.chronicConditions?.length
                        ? myPatientRecord.chronicConditions.join(', ')
                        : 'None recorded'}
                    </span>
                  </div>
                </div>

                {/* Permitted Contact Update Form */}
                <form
                  onSubmit={handleSaveContact}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Update Permitted Contact Information
                  </h3>

                  {contactNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        contactNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {contactNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" /> Mobile Phone *
                    </label>
                    <input
                      type="text"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> Residential Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Emergency Contact *</label>
                      <input
                        type="text"
                        required
                        value={editEcName}
                        onChange={(e) => setEditEcName(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Relationship</label>
                      <input
                        type="text"
                        value={editEcRel}
                        onChange={(e) => setEditEcRel(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Emergency Phone *</label>
                      <input
                        type="text"
                        required
                        value={editEcPhone}
                        onChange={(e) => setEditEcPhone(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || contactBusy}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {contactBusy ? 'Saving...' : 'Save Contact Details'}
                  </button>
                </form>
              </div>

              {/* Correction Request Form + History */}
              <div className="space-y-4">
                <form
                  onSubmit={handleSubmitCorrection}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Request Protected Field Correction
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Clinical & identity fields require clinic staff verification before changing.
                    </p>
                  </div>

                  {corrNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        corrNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {corrNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">Field to Correct</label>
                    <select
                      value={corrField}
                      onChange={(e) => setCorrField(e.target.value as CorrectionField)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="name">Legal Name</option>
                      <option value="age">Age</option>
                      <option value="gender">Gender</option>
                      <option value="bloodGroup">Blood Group</option>
                      <option value="allergies">Allergies (comma-separated)</option>
                      <option value="chronicConditions">Chronic Conditions (comma-separated)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Corrected Value *</label>
                    <input
                      type="text"
                      required
                      value={corrValue}
                      onChange={(e) => setCorrValue(e.target.value)}
                      placeholder="Enter accurate value"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Supporting Reason *</label>
                    <textarea
                      rows={2}
                      required
                      value={corrReason}
                      onChange={(e) => setCorrReason(e.target.value)}
                      placeholder="Briefly explain why this record needs updating"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || corrBusy}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{corrBusy ? 'Submitting...' : 'Submit Correction Request'}</span>
                  </button>
                </form>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">
                    Submitted Correction Requests ({patientCorrectionRequests.length})
                  </h3>
                  {patientCorrectionRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold capitalize">{req.fieldName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            req.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-700'
                              : req.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Requested: <strong>{req.requestedValue}</strong>
                      </div>
                      {req.reviewNotes && (
                        <div className="text-[11px] text-slate-500">Staff note: {req.reviewNotes}</div>
                      )}
                    </div>
                  ))}
                  {patientCorrectionRequests.length === 0 && (
                    <p className="text-slate-500 py-3 text-center">No correction requests submitted.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* FEEDBACK & COMPLAINTS TAB (PHASE 42) */}
          {activeTab === 'feedback_complaints' && (
            <div className="space-y-4">
              {/* Sub-tab toggle */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQualityTab('feedback')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      qualityTab === 'feedback'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>Service Feedback ({patientScopedFeedback.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQualityTab('complaints')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      qualityTab === 'complaints'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <MessageSquareWarning className="w-3.5 h-3.5" />
                    <span>Complaints &amp; Support ({patientScopedComplaints.length})</span>
                  </button>
                </div>
                <span className="text-[11px] text-slate-500 px-2">
                  No unnecessary medical details required · Privacy isolated
                </span>
              </div>

              {/* FEEDBACK SUB-VIEW */}
              {qualityTab === 'feedback' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setFbSubmitting(true);
                      setFbNotice(null);
                      try {
                        const created = await submitPatientFeedback({
                          appointmentId: fbAppointmentId || undefined,
                          invoiceId: fbInvoiceId || undefined,
                          aspectRatings: fbAspects,
                          comments: fbComments,
                        });
                        setFbAspects({});
                        setFbComments('');
                        setFbAppointmentId('');
                        setFbInvoiceId('');
                        setFbNotice({
                          type: 'ok',
                          text: `Thank you! Feedback ${created.feedbackNumber} (${created.overallRating}/${created.ratingScaleMax}) recorded.`,
                        });
                      } catch (err: any) {
                        setFbNotice({
                          type: 'err',
                          text: err?.message || 'Unable to submit feedback.',
                        });
                      } finally {
                        setFbSubmitting(false);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                  >
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Share Clinic Service Feedback
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Rate on a {feedbackConfig.ratingScaleMin} to {feedbackConfig.ratingScaleMax}{' '}
                        scale. Your feedback helps improve scheduling, waiting room, reception, and pharmacy service.
                      </p>
                    </div>

                    {fbNotice && (
                      <div
                        className={`p-2.5 rounded-lg border ${
                          fbNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {fbNotice.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-medium mb-1">
                          Appointment (Optional)
                        </label>
                        <select
                          value={fbAppointmentId}
                          onChange={(e) => setFbAppointmentId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="">General Clinic Visit</option>
                          {patientScopedAppointments.map((apt) => (
                            <option key={apt.id} value={apt.id}>
                              {formatDate(apt.date)} · {apt.doctorName} ({apt.status})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">
                          Invoice Ref (Optional)
                        </label>
                        <select
                          value={fbInvoiceId}
                          onChange={(e) => setFbInvoiceId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="">None</option>
                          {patientScopedInvoices.map((inv) => (
                            <option key={inv.id} value={inv.id}>
                              {inv.invoiceNumber} ({formatDate(inv.date)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {existingFeedbackForSelectedAppt && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] ${
                          existingFeedbackForSelectedAppt.correctionEnabled
                            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {existingFeedbackForSelectedAppt.correctionEnabled
                          ? `Correction workflow enabled by Admin for ${existingFeedbackForSelectedAppt.feedbackNumber}. You may submit an updated rating.`
                          : `Feedback (${existingFeedbackForSelectedAppt.feedbackNumber}) has already been recorded for this appointment. Contact clinic administration if a correction is needed.`}
                      </div>
                    )}

                    <div className="space-y-3">
                      {(Object.keys(FEEDBACK_ASPECT_LABELS) as FeedbackExperienceAspect[]).map(
                        (aspect) => {
                          const selectedVal = fbAspects[aspect];
                          return (
                            <div
                              key={aspect}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800"
                            >
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {FEEDBACK_ASPECT_LABELS[aspect]}
                                {aspect === 'overall_experience' ? ' *' : ''}
                              </span>
                              <div className="flex items-center gap-1 flex-wrap">
                                {scaleOptions.map((val) => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() =>
                                      setFbAspects((prev) => ({ ...prev, [aspect]: val }))
                                    }
                                    className={`w-7 h-7 rounded-md border font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
                                      selectedVal === val
                                        ? 'bg-teal-600 border-teal-600 text-white font-bold'
                                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                                    }`}
                                  >
                                    {val}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>

                    {feedbackConfig.allowOptionalComments && (
                      <div>
                        <label className="block font-medium mb-1">
                          Written Comments (Optional, max {feedbackConfig.maxCommentLength} chars)
                        </label>
                        <textarea
                          rows={3}
                          maxLength={feedbackConfig.maxCommentLength}
                          value={fbComments}
                          onChange={(e) => setFbComments(e.target.value)}
                          placeholder="Share non-clinical experience feedback (wait time, desk courtesy, pharmacy turnaround)..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={
                        isLiveOffline ||
                        fbSubmitting ||
                        !fbAspects.overall_experience ||
                        Boolean(
                          existingFeedbackForSelectedAppt &&
                            !existingFeedbackForSelectedAppt.correctionEnabled
                        )
                      }
                      className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{fbSubmitting ? 'Submitting...' : 'Submit Feedback'}</span>
                    </button>
                  </form>

                  {/* Submitted Feedback History */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Submitted Feedback ({patientScopedFeedback.length})
                    </h3>
                    {patientScopedFeedback.length === 0 ? (
                      <div className="py-10 text-center text-slate-500">
                        You have not submitted service feedback yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {patientScopedFeedback.map((fb) => (
                          <div key={fb.id} className="py-3 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                                {fb.feedbackNumber} · {fb.overallRating}/{fb.ratingScaleMax}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500">
                                {formatDate(fb.submissionDate)} · {fb.status}
                              </span>
                            </div>
                            {fb.comments && (
                              <p className="text-slate-600 dark:text-slate-300">{fb.comments}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* COMPLAINTS SUB-VIEW */}
              {qualityTab === 'complaints' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setCmpSubmitting(true);
                      setCmpNotice(null);
                      const chosenCat = cmpCategoryId || activeComplaintCategories[0]?.id || '';
                      try {
                        const created = await submitPatientComplaint({
                          categoryId: chosenCat,
                          priority: cmpPriority,
                          relatedServiceType: cmpServiceType,
                          relatedAppointmentId: cmpAppointmentId || undefined,
                          relatedReferenceId: cmpReferenceId || undefined,
                          description: cmpDescription,
                        });
                        setCmpDescription('');
                        setCmpReferenceId('');
                        setCmpAppointmentId('');
                        setCmpNotice({
                          type: 'ok',
                          text: `Complaint ${created.complaintNumber} registered under "${created.categoryName}".`,
                        });
                      } catch (err: any) {
                        setCmpNotice({
                          type: 'err',
                          text: err?.message || 'Unable to submit complaint.',
                        });
                      } finally {
                        setCmpSubmitting(false);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 text-xs"
                  >
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Submit a Service Complaint
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Track status updates, respond to clinic clarification questions, and view resolution details.
                      </p>
                    </div>

                    {cmpNotice && (
                      <div
                        className={`p-2.5 rounded-lg border ${
                          cmpNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {cmpNotice.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-medium mb-1">Complaint Category *</label>
                        <select
                          value={cmpCategoryId || activeComplaintCategories[0]?.id || ''}
                          onChange={(e) => {
                            setCmpCategoryId(e.target.value);
                            const cat = activeComplaintCategories.find(
                              (c) => c.id === e.target.value
                            );
                            if (cat) setCmpPriority(cat.defaultPriority);
                          }}
                          required
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          {activeComplaintCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Urgency / Priority</label>
                        <select
                          value={cmpPriority}
                          onChange={(e) => setCmpPriority(e.target.value as ComplaintPriority)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                          <option value="Urgent">Urgent</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">Service Area</label>
                        <select
                          value={cmpServiceType}
                          onChange={(e) =>
                            setCmpServiceType(e.target.value as ComplaintRelatedServiceType)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="General">General</option>
                          <option value="Appointment">Appointment</option>
                          <option value="Reception">Reception</option>
                          <option value="Pharmacy">Pharmacy</option>
                          <option value="Billing">Billing</option>
                          <option value="Laboratory">Laboratory</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium mb-1">
                          Related Appointment (Optional)
                        </label>
                        <select
                          value={cmpAppointmentId}
                          onChange={(e) => setCmpAppointmentId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="">None</option>
                          {patientScopedAppointments.map((apt) => (
                            <option key={apt.id} value={apt.id}>
                              {formatDate(apt.date)} · {apt.doctorName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-medium mb-1">
                        Description * (10–1500 chars; avoid sensitive medical history)
                      </label>
                      <textarea
                        rows={4}
                        required
                        minLength={10}
                        maxLength={1500}
                        value={cmpDescription}
                        onChange={(e) => setCmpDescription(e.target.value)}
                        placeholder="Describe what happened, date/counter location, and how our team can assist..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isLiveOffline || cmpSubmitting || cmpDescription.trim().length < 10}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{cmpSubmitting ? 'Submitting...' : 'Submit Complaint'}</span>
                    </button>
                  </form>

                  {/* Patient Complaint Tracker (Zero Internal Staff Notes) */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Complaints &amp; Resolution Progress ({patientScopedComplaints.length})
                    </h3>
                    {patientScopedComplaints.length === 0 ? (
                      <div className="py-10 text-center text-slate-500">
                        No complaints registered under your account.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {patientScopedComplaints.map((cmp) => {
                          const canReply = cmp.status !== 'Resolved' && cmp.status !== 'Closed';
                          const canReopen = cmp.status === 'Resolved' || cmp.status === 'Closed';
                          return (
                            <div
                              key={cmp.id}
                              className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                                  {cmp.complaintNumber} · {cmp.categoryName}
                                </div>
                                <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                  {cmp.status} ({cmp.priority})
                                </span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300">{cmp.description}</p>
                              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                                Submitted: {formatDate(cmp.submissionDate)}
                                {cmp.assignedToName ? ` · Desk: ${cmp.assignedToRole || 'Clinic Team'}` : ''}
                              </div>

                              {/* Patient-visible responses only */}
                              {cmp.patientResponses.length > 0 && (
                                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                                  {cmp.patientResponses.map((resp) => (
                                    <div
                                      key={resp.id}
                                      className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                                    >
                                      <div className="flex justify-between text-slate-500 mb-0.5">
                                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                                          {resp.authorDisplayName}
                                        </span>
                                        <span className="font-mono tabular-nums">
                                          {formatDateTime(resp.createdAt)}
                                        </span>
                                      </div>
                                      <p className="text-slate-700 dark:text-slate-200">
                                        {resp.message}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {cmp.resolutionSummary && (
                                <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200">
                                  <strong>Resolution:</strong> {cmp.resolutionSummary}
                                </div>
                              )}

                              {canReply && (
                                <div className="flex gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={clarificationDrafts[cmp.id] || ''}
                                    onChange={(e) =>
                                      setClarificationDrafts((prev) => ({
                                        ...prev,
                                        [cmp.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      cmp.status === 'Waiting for Patient'
                                        ? 'Reply to clinic clarification question...'
                                        : 'Add clarification details...'
                                    }
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      isLiveOffline ||
                                      cmpBusyId === cmp.id ||
                                      (clarificationDrafts[cmp.id] || '').trim().length < 3
                                    }
                                    onClick={async () => {
                                      setCmpBusyId(cmp.id);
                                      try {
                                        await submitPatientComplaintClarification({
                                          complaintId: cmp.id,
                                          message: clarificationDrafts[cmp.id] || '',
                                        });
                                        setClarificationDrafts((prev) => ({
                                          ...prev,
                                          [cmp.id]: '',
                                        }));
                                        setCmpNotice({
                                          type: 'ok',
                                          text: `Clarification added to ${cmp.complaintNumber}.`,
                                        });
                                      } catch (err: any) {
                                        setCmpNotice({
                                          type: 'err',
                                          text: err?.message || 'Unable to submit reply.',
                                        });
                                      } finally {
                                        setCmpBusyId(null);
                                      }
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Reply
                                  </button>
                                </div>
                              )}

                              {canReopen && (
                                <div className="flex gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={reopenDrafts[cmp.id] || ''}
                                    onChange={(e) =>
                                      setReopenDrafts((prev) => ({
                                        ...prev,
                                        [cmp.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Reason to reopen resolved/closed complaint..."
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      isLiveOffline ||
                                      cmpBusyId === cmp.id ||
                                      (reopenDrafts[cmp.id] || '').trim().length < 5
                                    }
                                    onClick={async () => {
                                      setCmpBusyId(cmp.id);
                                      try {
                                        await reopenPatientComplaint({
                                          complaintId: cmp.id,
                                          reason: reopenDrafts[cmp.id] || '',
                                        });
                                        setReopenDrafts((prev) => ({ ...prev, [cmp.id]: '' }));
                                        setCmpNotice({
                                          type: 'ok',
                                          text: `Complaint ${cmp.complaintNumber} reopened.`,
                                        });
                                      } catch (err: any) {
                                        setCmpNotice({
                                          type: 'err',
                                          text: err?.message || 'Unable to reopen complaint.',
                                        });
                                      } finally {
                                        setCmpBusyId(null);
                                      }
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reopen</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PATIENT ALLERGIES & ADVERSE DRUG REACTIONS TAB (PHASE 45) */}
          {activeTab === 'allergies_adr' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Important Clinical Safety Policy</strong>
                  <span>
                    Allergies or suspected drug reactions you submit here are marked as <strong>Patient Reported / Unverified</strong> until reviewed and confirmed by a SmartCare Clinic doctor. Doctor-verified allergies are locked read-only for your medication safety—use &ldquo;Request Correction&rdquo; if an edit is needed.
                  </span>
                </div>
              </div>

              {/* Section 1: Recorded Allergies + Patient Submission Form */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Your Allergy Records ({patientScopedAllergies.length})
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Distinguishes Doctor-verified clinical allergies from self-reported entries.
                      </p>
                    </div>
                  </div>

                  {patientScopedAllergies.length === 0 ? (
                    <div className="py-8 text-center text-slate-500">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1" />
                      No structured allergies recorded on your profile.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {patientScopedAllergies.map((alg) => {
                        const isVerified = alg.status === 'Doctor Verified';
                        const isRuledOut =
                          alg.status === 'Ruled Out' || alg.status === 'Resolved or Inactive';
                        return (
                          <div
                            key={alg.id}
                            className={`p-3 rounded-lg border space-y-1.5 ${
                              isVerified
                                ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                                : isRuledOut
                                ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 opacity-80'
                                : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[10px] text-slate-500">
                                    {alg.allergyReference}
                                  </span>
                                  <span className="font-bold text-slate-900 dark:text-white text-xs">
                                    {alg.substance}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px]">
                                    {alg.category} · {alg.severity}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                  Reaction: {alg.reportedReaction}
                                  {alg.dateFirstReported ? ` · First noticed: ${alg.dateFirstReported}` : ''}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 flex items-center gap-1 ${
                                  isVerified
                                    ? 'bg-rose-600 text-white'
                                    : isRuledOut
                                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                                    : 'bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200'
                                }`}
                              >
                                {isVerified && <Lock className="w-3 h-3" />}
                                <span>{alg.status}</span>
                              </span>
                            </div>

                            {isVerified ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-rose-200/70 dark:border-rose-900/60 text-[11px]">
                                <span className="text-rose-800 dark:text-rose-200">
                                  Clinically verified by {alg.verifiedByDoctorName || 'Clinic Doctor'} (Read-only)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCorrField('allergies');
                                    setCorrValue(alg.substance);
                                    setActiveTab('profile');
                                  }}
                                  className="text-teal-700 dark:text-teal-300 font-semibold hover:underline cursor-pointer"
                                >
                                  Request Correction
                                </button>
                              </div>
                            ) : (
                              !isRuledOut && (
                                <div className="text-[11px] text-amber-800 dark:text-amber-300 pt-1 border-t border-amber-200/70 dark:border-amber-900/60">
                                  Unverified — awaiting physician clinical evaluation.
                                </div>
                              )
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Submit Patient-Reported Allergy Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPtAlgBusy(true);
                    setPtAlgNotice(null);
                    try {
                      const created = await createPatientAllergy({
                        substance: ptAlgSubstance,
                        category: ptAlgCategory,
                        severity: ptAlgSeverity,
                        reportedReaction: ptAlgReaction,
                        dateFirstReported: ptAlgDateFirst || undefined,
                        source: 'Patient Reported',
                      });
                      setPtAlgSubstance('');
                      setPtAlgReaction('');
                      setPtAlgDateFirst('');
                      setPtAlgNotice({
                        type: 'ok',
                        text: `Submitted ${created.allergyReference} (${created.substance}) as Patient Reported. Our doctors will review it on your next visit.`,
                      });
                    } catch (err: any) {
                      setPtAlgNotice({
                        type: 'err',
                        text: err?.message || 'Unable to submit allergy report.',
                      });
                    } finally {
                      setPtAlgBusy(false);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Report an Allergy (Patient Reported)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Let your care team know about medicine, food, or environmental sensitivities.
                    </p>
                  </div>

                  {ptAlgNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        ptAlgNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {ptAlgNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">Substance / Medicine Name *</label>
                    <input
                      type="text"
                      required
                      value={ptAlgSubstance}
                      onChange={(e) => setPtAlgSubstance(e.target.value)}
                      placeholder="e.g. Penicillin, Ibuprofen, Peanuts"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Category *</label>
                      <select
                        value={ptAlgCategory}
                        onChange={(e) => setPtAlgCategory(e.target.value as AllergyCategory)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Medication">Medication</option>
                        <option value="Food">Food</option>
                        <option value="Environmental">Environmental</option>
                        <option value="Biological / Vaccine">Biological / Vaccine</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Severity *</label>
                      <select
                        value={ptAlgSeverity}
                        onChange={(e) => setPtAlgSeverity(e.target.value as AllergySeverity)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Unknown">Unknown</option>
                        <option value="Mild">Mild</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Severe">Severe</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">What reaction occurred? *</label>
                    <input
                      type="text"
                      required
                      value={ptAlgReaction}
                      onChange={(e) => setPtAlgReaction(e.target.value)}
                      placeholder="e.g. Skin rash, itching, swelling, breathing difficulty"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Approximate First Date (Optional)</label>
                    <input
                      type="date"
                      value={ptAlgDateFirst}
                      onChange={(e) => setPtAlgDateFirst(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || ptAlgBusy}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{ptAlgBusy ? 'Submitting...' : 'Submit Allergy Report'}</span>
                  </button>
                </form>
              </div>

              {/* Section 2: Suspected Adverse Drug Reactions (ADRs) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Adverse Drug Reaction Reports ({patientScopedAdrs.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Side effects or suspected medication reactions reported by you or clinic staff.
                    </p>
                  </div>

                  {patientScopedAdrs.length === 0 ? (
                    <div className="py-8 text-center text-slate-500">
                      No adverse drug reactions reported.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {patientScopedAdrs.map((adr) => (
                        <div
                          key={adr.id}
                          className="p-3 rounded-lg border border-purple-200/80 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-slate-500">
                                {adr.adrReference}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {adr.suspectedMedicine}
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200 text-[10px] font-semibold">
                              {adr.resolutionStatus}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700 dark:text-slate-300">
                            {adr.reactionDescription}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono flex flex-wrap items-center gap-2">
                            <span>Onset: {adr.reportedOnsetDate}</span>
                            <span>· Severity: {adr.severity}</span>
                            {adr.convertedToVerifiedAllergy && (
                              <span className="text-rose-700 dark:text-rose-300 font-sans font-semibold">
                                · Confirmed as Verified Allergy
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit Suspected ADR Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPtAdrBusy(true);
                    setPtAdrNotice(null);
                    try {
                      const created = await reportAdverseDrugReaction({
                        suspectedMedicine: ptAdrMedicine,
                        reactionType: ptAdrType,
                        severity: ptAdrSeverity,
                        reportedOnsetDate: ptAdrOnsetDate,
                        reactionDescription: ptAdrDescription,
                      });
                      setPtAdrMedicine('');
                      setPtAdrDescription('');
                      setPtAdrNotice({
                        type: 'ok',
                        text: `Suspected reaction ${created.adrReference} submitted for physician review.`,
                      });
                    } catch (err: any) {
                      setPtAdrNotice({
                        type: 'err',
                        text: err?.message || 'Unable to submit ADR report.',
                      });
                    } finally {
                      setPtAdrBusy(false);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Report Suspected Drug Reaction (ADR)
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Report an unexpected side effect after taking a prescribed or dispensed medicine. Seek urgent emergency care if experiencing breathing trouble or severe swelling.
                    </p>
                  </div>

                  {ptAdrNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        ptAdrNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {ptAdrNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">Suspected Medicine *</label>
                    <input
                      type="text"
                      required
                      value={ptAdrMedicine}
                      onChange={(e) => setPtAdrMedicine(e.target.value)}
                      placeholder="Name of medicine suspected of causing the reaction"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Reaction Type</label>
                      <select
                        value={ptAdrType}
                        onChange={(e) => setPtAdrType(e.target.value as AdrReactionType)}
                        className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Type B (Idiosyncratic / Allergic)">Allergic / Unexpected</option>
                        <option value="Type A (Dose-dependent / Predictable)">Side Effect / Dose-Related</option>
                        <option value="Type D (Delayed)">Delayed Reaction</option>
                        <option value="Unknown">Not Sure</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Severity *</label>
                      <select
                        value={ptAdrSeverity}
                        onChange={(e) => setPtAdrSeverity(e.target.value as AdrSeverity)}
                        className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Mild">Mild</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Severe">Severe</option>
                        <option value="Life-Threatening">Life-Threatening</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Onset Date *</label>
                      <input
                        type="date"
                        required
                        value={ptAdrOnsetDate}
                        onChange={(e) => setPtAdrOnsetDate(e.target.value)}
                        className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Symptoms &amp; Reaction Description *</label>
                    <textarea
                      rows={2}
                      required
                      value={ptAdrDescription}
                      onChange={(e) => setPtAdrDescription(e.target.value)}
                      placeholder="Describe symptoms and when they started relative to taking the medicine..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || ptAdrBusy}
                    className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{ptAdrBusy ? 'Submitting...' : 'Submit Suspected ADR'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* PRIVACY PREFERENCES, PURPOSE CONSENTS & DATA RIGHTS TAB (PHASE 71) */}
          {activeTab === 'privacy_rights' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Your Clinic Privacy Preferences &amp; Data Rights
                  </div>
                  <p>
                    {DATA_PRIVACY_DISCLOSURE.complianceBoundary} Withdrawing optional portal, announcement, or external sharing consent never blocks emergency care or legally retained clinical documentation.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Centralized Privacy Preferences */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!myPatientRecord) {
                      setPrivPrefNotice({
                        type: 'err',
                        text: 'Verified linked patient record required to update preferences.',
                      });
                      return;
                    }
                    setPrivPrefBusy(true);
                    setPrivPrefNotice(null);
                    try {
                      const saved = await savePatientPrivacyPrefs({
                        patientUid: ownPatientUid,
                        patientDocId: myPatientRecord.id,
                        patientCode: myPatientRecord.patientId,
                        branchId: myPatientRecord.branchId || 'branch-main',
                        source: 'Patient Portal',
                        effectiveDate: privEffectiveDate,
                        reason:
                          privPrefReason.trim() || 'Patient self-service privacy preference update',
                        communicationChannels: privPrefChannels,
                        portalFeatures: privPrefFeatures,
                        externalProviderSharing: privExternalSharing,
                      });
                      setPrivPrefReason('');
                      setPrivPrefNotice({
                        type: 'ok',
                        text: `Saved centralized privacy preferences (Version ${saved.currentVersion}).`,
                      });
                    } catch (err: any) {
                      setPrivPrefNotice({
                        type: 'err',
                        text: err?.message || 'Unable to save privacy preferences.',
                      });
                    } finally {
                      setPrivPrefBusy(false);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <SlidersHorizontal className="w-4 h-4 text-teal-600" />
                        <span>Centralized Privacy Preferences</span>
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Version v{effectivePrivacyPrefs.currentVersion} · Last updated {formatDateTime(effectivePrivacyPrefs.updatedAt)}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono">
                      {effectivePrivacyPrefs.source}
                    </span>
                  </div>

                  {privPrefNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        privPrefNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {privPrefNotice.text}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Permitted Communication Channels
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['inAppPortal', 'In-App Portal'],
                          ['smsUpdates', 'SMS Updates'],
                          ['emailUpdates', 'Email Updates'],
                          ['phoneOutreach', 'Phone Outreach'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={privPrefChannels[key]}
                            disabled={isLiveOffline || privPrefBusy}
                            onChange={(e) =>
                              setPrivPrefChannels((prev) => ({ ...prev, [key]: e.target.checked }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Optional Portal &amp; Sharing Features
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['digitalLabReports', 'Digital Lab Viewing'],
                          ['telemedicineEnabled', 'Telemedicine Participation'],
                          ['patientFeedbackEnabled', 'Feedback Surveys'],
                          ['appointmentHistoryExport', 'Self Visit Summary Export'],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(privPrefFeatures?.[key])}
                            disabled={isLiveOffline || privPrefBusy}
                            onChange={(e) =>
                              setPrivPrefFeatures((prev) => ({ ...prev, [key]: e.target.checked }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={privExternalSharing}
                        disabled={isLiveOffline || privPrefBusy}
                        onChange={(e) => setPrivExternalSharing(e.target.checked)}
                      />
                      <span>
                        <span className="font-semibold block text-slate-900 dark:text-white">
                          External Specialist / Provider Sharing Opt-In
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Only you can enable this preference. Clinic staff cannot silently turn this on for you.
                        </span>
                      </span>
                    </label>

                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>Account Security &amp; Access Alerts</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Always Locked On
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Effective Date</label>
                      <input
                        type="date"
                        value={privEffectiveDate}
                        onChange={(e) => setPrivEffectiveDate(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Update Reason (Optional)</label>
                      <input
                        type="text"
                        value={privPrefReason}
                        onChange={(e) => setPrivPrefReason(e.target.value)}
                        placeholder="Reason for change..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || privPrefBusy}
                    className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {privPrefBusy ? 'Saving Version...' : 'Save Centralized Privacy Preferences'}
                  </button>

                  {effectivePrivacyPrefs.history.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-teal-600" />
                        <span>Preference History ({effectivePrivacyPrefs.history.length})</span>
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {[...effectivePrivacyPrefs.history].reverse().map((v) => (
                          <div
                            key={v.version}
                            className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                          >
                            <div className="flex justify-between font-semibold">
                              <span>
                                v{v.version} · {v.source}
                              </span>
                              <span className="font-mono text-slate-400">
                                {formatDateTime(v.recordedAt)}
                              </span>
                            </div>
                            <div className="text-slate-500">{v.reason}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </form>

                {/* Submit Patient Data Access Request */}
                <div className="space-y-5">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!myPatientRecord) {
                        setDarNotice({
                          type: 'err',
                          text: 'Linked patient profile required to submit a request.',
                        });
                        return;
                      }
                      setDarBusy(true);
                      setDarNotice(null);
                      try {
                        const created = await submitPatientDataAccessRequest({
                          patientUid: ownPatientUid,
                          patientDocId: myPatientRecord.id,
                          patientCode: myPatientRecord.patientId,
                          patientLabel: `Patient ${myPatientRecord.patientId}`,
                          branchId: myPatientRecord.branchId || 'branch-main',
                          requestType: darType,
                          requestedCategories: darCategories
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                          description: darDesc,
                        });
                        setDarDesc('');
                        setDarNotice({
                          type: 'ok',
                          text: `Submitted request ${created.requestCode} (Target review by ${formatDate(created.targetDeadlineDate)}).`,
                        });
                      } catch (err: any) {
                        setDarNotice({
                          type: 'err',
                          text: err?.message || 'Unable to submit data access request.',
                        });
                      } finally {
                        setDarBusy(false);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 text-xs"
                  >
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <FileCheck2 className="w-4 h-4 text-teal-600" />
                        <span>Submit Data Access or Correction Request</span>
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Duplicate open requests of the same type are prevented automatically. Clinical clarifications require Doctor addendum review.
                      </p>
                    </div>

                    {darNotice && (
                      <div
                        className={`p-2.5 rounded-lg border ${
                          darNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {darNotice.text}
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold mb-1">Request Type</label>
                      <select
                        value={darType}
                        onChange={(e) => setDarType(e.target.value as PatientDataRequestType)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        {DATA_REQUEST_TYPE_CATALOG.map((item) => (
                          <option key={item.type} value={item.type}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {DATA_REQUEST_TYPE_CATALOG.find((t) => t.type === darType)?.description}
                      </p>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Data Categories</label>
                      <input
                        type="text"
                        value={darCategories}
                        onChange={(e) => setDarCategories(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Request Details *</label>
                      <textarea
                        required
                        rows={3}
                        value={darDesc}
                        onChange={(e) => setDarDesc(e.target.value)}
                        placeholder="Describe your request clearly (minimum 10 characters)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isLiveOffline || darBusy}
                      className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {darBusy ? 'Submitting...' : 'Submit Privacy Request'}
                    </button>
                  </form>

                  {/* My Requests & Disclosures */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Privacy Requests ({patientScopedDataRequests.length})
                    </h3>
                    {patientScopedDataRequests.length === 0 ? (
                      <div className="text-slate-500 py-4 text-center">
                        No data access or correction requests submitted yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {patientScopedDataRequests.map((req) => (
                          <div key={req.id} className="py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {req.requestCode}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold">
                                {req.status}
                              </span>
                            </div>
                            <div className="text-slate-600 dark:text-slate-300">
                              {DATA_REQUEST_TYPE_CATALOG.find((t) => t.type === req.requestType)?.label} · SLA Target: {formatDate(req.targetDeadlineDate)}
                            </div>
                            {req.decisionReason && (
                              <div className="text-[11px] text-slate-500">
                                Decision note: {req.decisionReason}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <h4 className="font-bold text-slate-900 dark:text-white">
                        Controlled Disclosures Involving Your Record ({patientScopedDisclosures.length})
                      </h4>
                      {patientScopedDisclosures.length === 0 ? (
                        <div className="text-slate-500 text-[11px]">
                          No external disclosures recorded for your profile.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {patientScopedDisclosures.map((d) => (
                            <div
                              key={d.id}
                              className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                            >
                              <div className="flex justify-between font-semibold">
                                <span>
                                  {d.disclosureCode} · {d.recipientLabel}
                                </span>
                                <span>{d.approvalStatus}</span>
                              </div>
                              <div className="text-slate-500">
                                Purpose: {d.disclosurePurpose} · Basis: {d.consentOrLegalBasisRef}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Purpose-Based Unbundled Consents */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Purpose-Based Consent Registry ({CONSENT_PURPOSE_CATALOG.length} Unbundled Purposes)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Each purpose is independent and never preselected. Care continuity and emergency treatment are never blocked when optional consent is withdrawn.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CONSENT_PURPOSE_CATALOG.map((item) => {
                    const existing = ownConsents.find((c) => c.purpose === item.purpose);
                    const status: ConsentStatus | 'Not Recorded' = existing
                      ? existing.status
                      : 'Not Recorded';
                    const ch = consentChannels[item.purpose] || existing?.channel || item.defaultChannel;
                    const careImpact = evaluateCareContinuityOnConsentWithdrawal(item.purpose);
                    return (
                      <div
                        key={item.purpose}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500">{item.description}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold shrink-0">
                            {status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {status === 'Withdrawn'
                            ? `${careImpact.affectedOptionalFeature} (emergency care unaffected)`
                            : existing
                              ? `Version v${existing.version || 1} · ${existing.channel}`
                              : 'Not recorded yet'}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <select
                            value={ch}
                            disabled={isLiveOffline}
                            onChange={(e) =>
                              setConsentChannels((prev) => ({
                                ...prev,
                                [item.purpose]: e.target.value as ConsentChannel,
                              }))
                            }
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                          >
                            <option value="In-App Portal">In-App Portal</option>
                            <option value="Phone Outreach">Phone Outreach</option>
                            <option value="In-Person Desk">In-Person Desk</option>
                          </select>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={isLiveOffline || status === 'Granted'}
                              onClick={() =>
                                myPatientRecord &&
                                void recordPatientPurposeConsent({
                                  patientUid: ownPatientUid,
                                  patientDocId: myPatientRecord.id,
                                  patientCode: myPatientRecord.patientId,
                                  patientName: myPatientRecord.name,
                                  purpose: item.purpose,
                                  channel: ch,
                                  action: 'Granted',
                                  source: 'Patient Portal',
                                })
                              }
                              className="px-2.5 py-1 rounded bg-teal-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                            >
                              Grant
                            </button>
                            <button
                              type="button"
                              disabled={isLiveOffline || status === 'Withdrawn'}
                              onClick={() =>
                                myPatientRecord &&
                                void recordPatientPurposeConsent({
                                  patientUid: ownPatientUid,
                                  patientDocId: myPatientRecord.id,
                                  patientCode: myPatientRecord.patientId,
                                  patientName: myPatientRecord.name,
                                  purpose: item.purpose,
                                  channel: ch,
                                  action: 'Withdrawn',
                                  source: 'Patient Portal',
                                  withdrawalReason: 'Patient opted out via Patient Portal',
                                })
                              }
                              className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                            >
                              Withdraw
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 89: PATIENT HEALTH EDUCATION & VOLUNTARY PREVENTIVE CARE TAB */}
          {activeTab === 'health_education' && (
            <div className="space-y-5">
              {/* Awareness Boundary Header */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                    <span>Health Education Library &amp; Voluntary Preventive Care</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {PATIENT_EDUCATION_DISCLOSURES.noAiClinicalDecisionNotice}
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shrink-0 self-start">
                  <button
                    type="button"
                    onClick={() => setEduReaderLang('en')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                      eduReaderLang === 'en'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setEduReaderLang('hi')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                      eduReaderLang === 'hi'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    हिंदी
                  </button>
                </div>
              </div>

              {eduNotice && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                    eduNotice.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  <span>{eduNotice.text}</span>
                  <button
                    type="button"
                    onClick={() => setEduNotice(null)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Guides Shared by Your Care Team */}
              {patientScopedEducationShares.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Shared by Your Clinic Care Team ({patientScopedEducationShares.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Educational guides personally shared during your clinic visits or follow-ups
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {patientScopedEducationShares.map((share) => {
                      const guide = patientScopedEducationResources.find(
                        (r) => r.id === share.resourceId
                      );
                      return (
                        <div
                          key={share.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {eduReaderLang === 'hi' && share.resourceTitleHi
                                ? share.resourceTitleHi
                                : share.resourceTitleEn}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              <span className="font-mono tabular-nums">{share.shareCode}</span> ·
                              Shared by {share.sharedByName} ({share.sharedFromContext}) ·{' '}
                              <span className="font-mono tabular-nums">
                                {formatDateTime(share.sharedAt)}
                              </span>
                            </div>
                            {share.patientSafeNote && (
                              <div className="text-[11px] text-teal-700 dark:text-teal-300">
                                Clinic Note: {share.patientSafeNote}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {guide && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setEduSelectedArticle(guide);
                                  try {
                                    await recordPatientEducationBookmarkOrView({
                                      resourceId: guide.id,
                                      incrementView: true,
                                    });
                                  } catch {
                                    // View count failure does not block reading
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Read Guide
                              </button>
                            )}
                            {share.status === 'Acknowledged' ? (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Acknowledged
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isLiveOffline || eduBusy}
                                onClick={async () => {
                                  setEduBusy(true);
                                  setEduNotice(null);
                                  try {
                                    await acknowledgePatientEducationShare(share.id);
                                    setEduNotice({
                                      type: 'ok',
                                      text: 'Thank you — receipt of this guide has been acknowledged.',
                                    });
                                  } catch (err: any) {
                                    setEduNotice({
                                      type: 'err',
                                      text: err?.message || 'Unable to acknowledge share.',
                                    });
                                  } finally {
                                    setEduBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                              >
                                Acknowledge
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Consent-Aware Clinic Preventive Reminders */}
              {patientScopedPreventiveReminders.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Preventive Wellness Reminders ({patientScopedPreventiveReminders.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {PATIENT_EDUCATION_DISCLOSURES.nonDiagnosticReminderNotice}
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {patientScopedPreventiveReminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {rem.title}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">{rem.message}</p>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            {rem.reminderCode} · {formatDate(rem.scheduledDate)} · {rem.deliveryStatus}
                          </div>
                        </div>
                        {rem.deliveryStatus === 'In-App Created' && (
                          <button
                            type="button"
                            disabled={isLiveOffline}
                            onClick={() => void markPreventiveReminderRead(rem.id)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Voluntary Preventive Care Programmes */}
              {patientScopedPreventiveProgrammes.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Voluntary Preventive Care Awareness Programmes (
                      {patientScopedPreventiveProgrammes.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {PATIENT_EDUCATION_DISCLOSURES.voluntaryParticipationNotice}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {patientScopedPreventiveProgrammes.map((prog) => {
                      const participation = patientScopedPreventiveParticipations.find(
                        (p) => p.programmeId === prog.id
                      );
                      const isParticipating = participation?.status === 'Participating';
                      const navTarget = buildManualPreventiveNavigationTarget(prog);

                      return (
                        <div
                          key={prog.id}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono tabular-nums">{prog.programCode}</span>
                              <span aria-hidden="true">·</span>
                              <span>{prog.category}</span>
                              {isParticipating && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                    Participating (Voluntary)
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                              {eduReaderLang === 'hi' && prog.titleHi.trim()
                                ? prog.titleHi
                                : prog.titleEn}
                            </h4>
                            <p className="text-slate-600 dark:text-slate-300">
                              {eduReaderLang === 'hi' && prog.descriptionHi.trim()
                                ? prog.descriptionHi
                                : prog.descriptionEn}
                            </p>
                            <div className="text-[11px] text-slate-500">
                              {prog.eligibilitySummary} · {formatDate(prog.startDate)} –{' '}
                              {formatDate(prog.endDate)}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                            <button
                              type="button"
                              disabled={isLiveOffline || eduBusy}
                              onClick={async () => {
                                setEduBusy(true);
                                setEduNotice(null);
                                try {
                                  await setVoluntaryPreventiveParticipation({
                                    programmeId: prog.id,
                                    action: isParticipating ? 'Withdrawn' : 'Participating',
                                    withdrawReason: isParticipating
                                      ? 'Patient opted out voluntarily in Patient Portal'
                                      : undefined,
                                  });
                                  setEduNotice({
                                    type: 'ok',
                                    text: isParticipating
                                      ? `Withdrawn from ${prog.titleEn}. You can rejoin anytime.`
                                      : `Voluntarily opted in to ${prog.titleEn}.`,
                                  });
                                } catch (err: any) {
                                  setEduNotice({
                                    type: 'err',
                                    text: err?.message || 'Unable to update participation.',
                                  });
                                } finally {
                                  setEduBusy(false);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                                isParticipating
                                  ? 'border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                  : 'bg-teal-600 hover:bg-teal-500 text-white'
                              }`}
                            >
                              {isParticipating ? 'Withdraw Opt-In' : 'Join Voluntarily'}
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveTab(navTarget.module)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium cursor-pointer whitespace-nowrap"
                            >
                              {eduReaderLang === 'hi' ? navTarget.labelHi : navTarget.labelEn}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Searchable Bilingual Published Guides Library */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Doctor-Approved Health Guides ({patientScopedEducationResources.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Only clinically reviewed and published clinic resources appear here.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={eduSearch}
                      onChange={(e) => setEduSearch(e.target.value)}
                      placeholder="Search health topics (EN / हिंदी)..."
                      className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg min-w-48"
                    />
                    <select
                      value={eduCategoryFilter}
                      onChange={(e) =>
                        setEduCategoryFilter(e.target.value as EducationContentCategory | 'all')
                      }
                      className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="all">All Categories</option>
                      {EDUCATION_CONTENT_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {eduReaderLang === 'hi' ? c.labelHi : c.labelEn}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setEduSavedOnly(!eduSavedOnly)}
                      className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        eduSavedOnly
                          ? 'bg-teal-600 border-teal-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Bookmarked</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const q = eduSearch.trim().toLowerCase();
                  const visibleGuides = patientScopedEducationResources.filter((g) => {
                    if (eduCategoryFilter !== 'all' && g.category !== eduCategoryFilter) return false;
                    const bm = patientScopedEducationBookmarks.find(
                      (b) => b.resourceId === g.id
                    );
                    if (eduSavedOnly && !bm?.bookmarked) return false;
                    if (!q) return true;
                    return (
                      g.titleEn.toLowerCase().includes(q) ||
                      g.titleHi.toLowerCase().includes(q) ||
                      g.summaryEn.toLowerCase().includes(q) ||
                      g.summaryHi.toLowerCase().includes(q) ||
                      g.topics.some((tp) => tp.toLowerCase().includes(q))
                    );
                  });

                  if (visibleGuides.length === 0) {
                    return (
                      <div className="py-10 text-center text-slate-500">
                        No published health education guides match your current filter.
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {visibleGuides.map((guide) => {
                        const loc = resolveLocalizedEducationFields(guide, eduReaderLang);
                        const bm = patientScopedEducationBookmarks.find(
                          (b) => b.resourceId === guide.id
                        );
                        const hasFeedback = patientScopedEducationFeedback.some(
                          (f) => f.resourceId === guide.id
                        );

                        return (
                          <div
                            key={guide.id}
                            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3 bg-white dark:bg-slate-900"
                          >
                            <div className="space-y-1.5">
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                                <span>{guide.category}</span>
                                <span aria-hidden="true">·</span>
                                <span>{guide.contentType}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  v{guide.versionNumber}
                                </span>
                                {guide.approvedByDoctorName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-teal-700 dark:text-teal-400">
                                      Reviewed by {guide.approvedByDoctorName}
                                    </span>
                                  </>
                                )}
                              </div>

                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                {loc.title}
                              </h4>
                              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                {loc.summary}
                              </p>
                              {guide.ageGroupGuidance && (
                                <div className="text-[11px] text-slate-400">
                                  Audience: {guide.ageGroupGuidance}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setEduSelectedArticle(guide);
                                    setEduFbSuggestions('');
                                    try {
                                      await recordPatientEducationBookmarkOrView({
                                        resourceId: guide.id,
                                        incrementView: true,
                                      });
                                    } catch {
                                      // ignore transient view log error
                                    }
                                  }}
                                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  Read Full Guide
                                </button>
                                <button
                                  type="button"
                                  disabled={isLiveOffline}
                                  onClick={() =>
                                    void recordPatientEducationBookmarkOrView({
                                      resourceId: guide.id,
                                      toggleBookmark: true,
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                                    bm?.bookmarked
                                      ? 'border-teal-600 text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  <Bookmark className="w-3.5 h-3.5" />
                                  <span>{bm?.bookmarked ? 'Saved' : 'Save'}</span>
                                </button>
                              </div>
                              {hasFeedback && (
                                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                  Feedback Shared
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* PHASE 90: FINANCIAL ASSISTANCE & PAYMENT SUPPORT TAB */}
          {activeTab === 'financial_assistance' && (() => {
            const patId = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
            const patCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || patId;
            const patBranch = resolveRecordBranchId(myPatientRecord?.branchId || 'branch-main');
            const applicablePrograms = financialAssistancePrograms.filter(
              (prog) => isProgramApplicableForPatient(prog, patBranch, clinicToday).applicable
            );
            const activeApplications = financialAssistanceApplications.filter((a) =>
              ['Draft', 'Submitted', 'Under Review', 'More Information Required'].includes(a.status)
            );
            const totalApprovedCreditPaise = financialAssistanceApplications
              .filter((a) => a.status === 'Approved' || a.status === 'Partially Approved')
              .reduce((sum, a) => sum + (a.remainingApprovedAmountPaise || 0), 0);
            const activePaymentPlans = paymentSupportRecords.filter((p) => p.status === 'Active');
            const eligiblePlanInvoices = patientScopedInvoices.filter((inv) => {
              const bd = getInvoiceFinancialBreakdownPaise(inv);
              const hasExisting = paymentSupportRecords.some(
                (p) => p.invoiceId === inv.id && (p.status === 'Active' || p.status === 'Requested' || p.status === 'Under Review')
              );
              return (
                inv.status !== 'Cancelled' &&
                inv.paymentStatus !== 'Cancelled' &&
                bd.balanceDuePaise > 0 &&
                !hasExisting
              );
            });
            const selectedApplyProg = faApplyProgramId
              ? applicablePrograms.find((p) => p.id === faApplyProgramId) || null
              : null;
            const selectedPlanInvoice = faPlanInvoiceId
              ? patientScopedInvoices.find((i) => i.id === faPlanInvoiceId) || null
              : null;

            const handlePortalApplySubmit = async (asDraft: boolean) => {
              if (!selectedApplyProg || faApplyBusy) return;
              setFaNotice(null);
              const reqPaise = faToPaise(faRequestedRupees);
              if (reqPaise <= 0) {
                setFaNotice({ type: 'err', text: 'Please enter a requested amount greater than ₹0.00.' });
                return;
              }
              setFaApplyBusy(true);
              try {
                await submitFinancialAssistanceApplication({
                  patientId: patId,
                  patientUid: ownPatientUid,
                  patientCode: patCode,
                  patientName: myPatientRecord?.name || patientAccount?.name || 'Patient',
                  patientPhone: myPatientRecord?.phone || '',
                  branchId: patBranch,
                  programId: selectedApplyProg.id,
                  requestedAmountPaise: reqPaise,
                  requestedReason: faRequestedReason.trim(),
                  documents: faDocsList,
                  isDraft: asDraft,
                });
                setFaApplyProgramId(null);
                setFaRequestedRupees('');
                setFaRequestedReason('');
                setFaDocsList([]);
                setFaSubTab('applications');
                setFaNotice({
                  type: 'ok',
                  text: asDraft
                    ? 'Financial assistance application saved as Draft.'
                    : 'Financial assistance application submitted for clinic review.',
                });
              } catch (err: unknown) {
                setFaNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to submit assistance application.',
                });
              } finally {
                setFaApplyBusy(false);
              }
            };

            const handlePortalSubmitDraft = async (appId: string) => {
              setFaNotice(null);
              try {
                await submitFinancialAssistanceDraft(appId);
                setFaNotice({ type: 'ok', text: 'Draft application submitted for human review.' });
              } catch (err: unknown) {
                setFaNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to submit draft.',
                });
              }
            };

            const handlePortalInfoSubmit = async (e: React.FormEvent) => {
              e.preventDefault();
              if (!faInfoTargetId || faInfoBusy) return;
              setFaNotice(null);
              setFaInfoBusy(true);
              try {
                const docs: AssistanceDocumentRef[] = faInfoDocTitle.trim()
                  ? [
                      {
                        id: `doc-${Date.now()}`,
                        docType: faInfoDocType,
                        title: faInfoDocTitle.trim(),
                        verified: false,
                        notes: 'Uploaded by patient via portal (reference only)',
                      },
                    ]
                  : [];
                await submitAdditionalApplicationInfo(faInfoTargetId, docs, faInfoNotes.trim());
                setFaInfoTargetId(null);
                setFaInfoDocTitle('');
                setFaInfoNotes('');
                setFaNotice({
                  type: 'ok',
                  text: 'Additional information submitted. Your application is back under review.',
                });
              } catch (err: unknown) {
                setFaNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to submit additional info.',
                });
              } finally {
                setFaInfoBusy(false);
              }
            };

            const handlePortalWithdrawSubmit = async (e: React.FormEvent) => {
              e.preventDefault();
              if (!faWithdrawTargetId || faWithdrawBusy) return;
              setFaNotice(null);
              setFaWithdrawBusy(true);
              try {
                await withdrawFinancialAssistanceApplication(
                  faWithdrawTargetId,
                  faWithdrawReason.trim() || 'Withdrawn by patient via portal'
                );
                setFaWithdrawTargetId(null);
                setFaWithdrawReason('');
                setFaNotice({ type: 'ok', text: 'Application withdrawn.' });
              } catch (err: unknown) {
                setFaNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to withdraw application.',
                });
              } finally {
                setFaWithdrawBusy(false);
              }
            };

            const handlePortalPaymentSupportSubmit = async (e: React.FormEvent) => {
              e.preventDefault();
              if (!selectedPlanInvoice || faPlanBusy) return;
              setFaNotice(null);
              setFaPlanBusy(true);
              try {
                const bd = getInvoiceFinancialBreakdownPaise(selectedPlanInvoice);
                await createPaymentSupportPlan({
                  patientId: patId,
                  patientUid: ownPatientUid,
                  patientCode: patCode,
                  patientName: myPatientRecord?.name || patientAccount?.name || 'Patient',
                  branchId: resolveRecordBranchId(selectedPlanInvoice.branchId || patBranch),
                  invoiceId: selectedPlanInvoice.id,
                  invoiceNumber: selectedPlanInvoice.invoiceNumber,
                  supportType: faPlanType,
                  reason: faPlanReason.trim(),
                  originalInvoiceAmountPaise: bd.grossTotalPaise,
                  subsidizedPayablePaise: bd.balanceDuePaise,
                  downPaymentPaise: faToPaise(faPlanDownRupees),
                  originalDueDate: selectedPlanInvoice.date,
                  extendedDueDate: faPlanExtDate || undefined,
                  numberOfInstallments: faPlanType === 'Partial Payment Plan' ? faPlanInstallments : undefined,
                  frequency: faPlanType === 'Partial Payment Plan' ? faPlanFrequency : undefined,
                });
                setFaPlanInvoiceId(null);
                setFaPlanReason('');
                setFaPlanDownRupees('0');
                setFaPlanExtDate('');
                setFaSubTab('paymentSupport');
                setFaNotice({
                  type: 'ok',
                  text: 'Payment support request submitted for clinic finance review.',
                });
              } catch (err: unknown) {
                setFaNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Unable to submit payment support request.',
                });
              } finally {
                setFaPlanBusy(false);
              }
            };

            return (
              <div className="space-y-5">
                {/* Governance Disclaimer */}
                <div className="rounded-xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/30 p-3.5 flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
                  <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{t.financialAssistance.title}</p>
                    <p className="text-[11px] text-teal-800/90 dark:text-teal-300 mt-0.5">
                      {t.financialAssistance.disclaimerBanner}
                    </p>
                  </div>
                </div>

                {/* KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] text-slate-500 uppercase font-semibold">
                      {t.financialAssistance.activeProgrammes}
                    </div>
                    <div className="text-xl font-bold font-mono mt-1">{applicablePrograms.length}</div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] text-slate-500 uppercase font-semibold">
                      My Open Applications
                    </div>
                    <div className="text-xl font-bold font-mono mt-1 text-blue-600 dark:text-blue-400">
                      {activeApplications.length}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] text-slate-500 uppercase font-semibold">
                      Available Subsidy Credit
                    </div>
                    <div className="text-xl font-bold font-mono mt-1 text-teal-600 dark:text-teal-400">
                      {formatPaise(totalApprovedCreditPaise)}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <div className="text-[11px] text-slate-500 uppercase font-semibold">
                      {t.financialAssistance.activePaymentPlans}
                    </div>
                    <div className="text-xl font-bold font-mono mt-1 text-emerald-600 dark:text-emerald-400">
                      {activePaymentPlans.length}
                    </div>
                  </div>
                </div>

                {faNotice && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      faNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {faNotice.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{faNotice.text}</span>
                  </div>
                )}

                {/* Sub-tabs */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFaSubTab('programmes')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      faSubTab === 'programmes'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.financialAssistance.programmesTab} ({applicablePrograms.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFaSubTab('applications')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      faSubTab === 'applications'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    My Applications ({financialAssistanceApplications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFaSubTab('paymentSupport')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      faSubTab === 'paymentSupport'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.financialAssistance.paymentSupportTab} ({paymentSupportRecords.length})
                  </button>
                </div>

                {/* SUB-TAB 1: ACTIVE PROGRAMMES */}
                {faSubTab === 'programmes' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {applicablePrograms.map((prog) => {
                        const applyCheck = canPatientApplyForProgram(
                          patId,
                          prog.id,
                          financialAssistanceApplications
                        );
                        return (
                          <div
                            key={prog.id}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="font-mono text-[10px] text-teal-700 dark:text-teal-400 font-semibold">
                                  {prog.code} · {prog.category}
                                </span>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                  {prog.name}
                                </h3>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                {prog.assistanceType} · Cap {formatPaise(prog.maxAssistanceLimitPaise)}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300">{prog.description}</p>
                            {prog.eligibilityCriteria.length > 0 && (
                              <div>
                                <div className="text-[10px] font-semibold uppercase text-slate-400 mb-1">
                                  Clinic Eligibility Criteria
                                </div>
                                <ul className="list-disc list-inside text-[11px] text-slate-500 space-y-0.5">
                                  {prog.eligibilityCriteria.map((c, idx) => (
                                    <li key={idx}>{c}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {prog.requiredDocumentTypes.length > 0 && (
                              <div className="text-[11px] text-slate-500">
                                <span className="font-semibold">Supporting Docs: </span>
                                {prog.requiredDocumentTypes.join(', ')}
                              </div>
                            )}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                              <span className="text-[11px] text-slate-400 font-mono">
                                Effective: {formatDate(prog.effectiveStartDate)}
                                {prog.effectiveEndDate ? ` – ${formatDate(prog.effectiveEndDate)}` : ''}
                              </span>
                              {applyCheck.allowed ? (
                                <button
                                  type="button"
                                  disabled={isLiveOffline}
                                  onClick={() => {
                                    setFaApplyProgramId(prog.id);
                                    setFaRequestedRupees(String(prog.maxAssistanceLimitPaise / 100));
                                    setFaRequestedReason('');
                                    setFaDocsList([]);
                                    setFaNotice(null);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold text-[11px] cursor-pointer disabled:opacity-45"
                                >
                                  Apply for Assistance
                                </button>
                              ) : (
                                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                  Active Application Exists
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {applicablePrograms.length === 0 && (
                        <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                          No active financial assistance programmes are currently configured for your branch.
                        </div>
                      )}
                    </div>

                    {selectedApplyProg && (
                      <div className="bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-800 rounded-xl p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                          <h4 className="font-bold text-sm">
                            Apply: {selectedApplyProg.name} ({selectedApplyProg.code})
                          </h4>
                          <button
                            type="button"
                            onClick={() => setFaApplyProgramId(null)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold mb-1">
                              Requested Assistance Amount (₹) *
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              value={faRequestedRupees}
                              onChange={(e) => setFaRequestedRupees(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                            />
                            <span className="text-[10px] text-slate-400">
                              Programme max cap: {formatPaise(selectedApplyProg.maxAssistanceLimitPaise)}
                            </span>
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">
                              Attach Document Reference (do not enter raw Aadhaar/PAN numbers)
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <select
                                value={faDocType}
                                onChange={(e) => setFaDocType(e.target.value)}
                                className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                              >
                                <option value="Income Declaration / Clinic Form">Income Declaration</option>
                                <option value="Medical Estimate / Prescription">Medical Estimate</option>
                                <option value="Clinical Hardship Note">Hardship Note</option>
                                <option value="Other Clinic Reference">Other Reference</option>
                              </select>
                              <input
                                type="text"
                                value={faDocTitle}
                                onChange={(e) => setFaDocTitle(e.target.value)}
                                placeholder="e.g. Clinic Income Declaration Form"
                                className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!faDocTitle.trim()) return;
                                  setFaDocsList((prev) => [
                                    ...prev,
                                    {
                                      id: `doc-${Date.now()}`,
                                      docType: faDocType,
                                      title: faDocTitle.trim(),
                                      verified: false,
                                    },
                                  ]);
                                  setFaDocTitle('');
                                }}
                                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                              >
                                Add Ref
                              </button>
                            </div>
                          </div>
                        </div>
                        {faDocsList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {faDocsList.map((d) => (
                              <span
                                key={d.id}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] inline-flex items-center gap-1"
                              >
                                <span>{d.title}</span>
                                <button
                                  type="button"
                                  onClick={() => setFaDocsList((prev) => prev.filter((x) => x.id !== d.id))}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                        <div>
                          <label className="block font-semibold mb-1">
                            Reason for Request (minimum 5 characters) *
                          </label>
                          <textarea
                            rows={2}
                            value={faRequestedReason}
                            onChange={(e) => setFaRequestedReason(e.target.value)}
                            placeholder="Briefly explain financial assistance need..."
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            disabled={faApplyBusy || isLiveOffline}
                            onClick={() => handlePortalApplySubmit(true)}
                            className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg font-semibold cursor-pointer"
                          >
                            {t.financialAssistance.saveDraftBtn}
                          </button>
                          <button
                            type="button"
                            disabled={faApplyBusy || isLiveOffline}
                            onClick={() => handlePortalApplySubmit(false)}
                            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-semibold cursor-pointer"
                          >
                            {faApplyBusy ? 'Submitting...' : t.financialAssistance.submitApplicationBtn}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB 2: MY APPLICATIONS */}
                {faSubTab === 'applications' && (
                  <div className="space-y-3">
                    {financialAssistanceApplications.map((app) => {
                      const canSubmitDraft = app.status === 'Draft';
                      const needsInfo = app.status === 'More Information Required';
                      const canWithdraw =
                        ['Draft', 'Submitted', 'Under Review', 'More Information Required'].includes(
                          app.status
                        ) && app.utilizedAmountPaise === 0;
                      return (
                        <div
                          key={app.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {app.applicationNumber}
                              </span>{' '}
                              · <span className="font-semibold">{app.programName}</span>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {app.category} · Submitted {formatDate(app.submittedAt.split('T')[0])}
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">
                              {app.status}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg font-mono">
                            <div>
                              <span className="text-[10px] text-slate-400 block font-sans">Requested</span>
                              {formatPaise(app.requestedAmountPaise)}
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block font-sans">Approved</span>
                              <span className="text-teal-600 dark:text-teal-400 font-bold">
                                {formatPaise(app.approvedAmountPaise)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block font-sans">Utilized</span>
                              {formatPaise(app.utilizedAmountPaise)}
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block font-sans">Remaining</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                {formatPaise(app.remainingApprovedAmountPaise)}
                              </span>
                            </div>
                          </div>
                          {app.moreInfoRequestedNotes && (
                            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
                              <span className="font-semibold">Clinic Information Request: </span>
                              {app.moreInfoRequestedNotes}
                            </div>
                          )}
                          {(app.rejectionReason || app.partialApprovalReason) && (
                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                              <span className="font-semibold">Decision Reason: </span>
                              {app.rejectionReason || app.partialApprovalReason}
                            </div>
                          )}
                          {app.decision?.specialConditions && (
                            <div className="text-[11px] text-slate-500">
                              <span className="font-semibold">Conditions: </span>
                              {app.decision.specialConditions}
                              {app.decision.validUntil ? ` (Valid until ${formatDate(app.decision.validUntil)})` : ''}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {canSubmitDraft && (
                              <button
                                type="button"
                                disabled={isLiveOffline}
                                onClick={() => handlePortalSubmitDraft(app.id)}
                                className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold text-[11px] cursor-pointer"
                              >
                                {t.financialAssistance.submitDraftBtn}
                              </button>
                            )}
                            {needsInfo && (
                              <button
                                type="button"
                                disabled={isLiveOffline}
                                onClick={() => {
                                  setFaInfoTargetId(app.id);
                                  setFaInfoDocTitle('');
                                  setFaInfoNotes('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold text-[11px] cursor-pointer"
                              >
                                {t.financialAssistance.provideInfoBtn}
                              </button>
                            )}
                            {canWithdraw && (
                              <button
                                type="button"
                                disabled={isLiveOffline}
                                onClick={() => {
                                  setFaWithdrawTargetId(app.id);
                                  setFaWithdrawReason('');
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px] cursor-pointer"
                              >
                                {t.financialAssistance.withdrawBtn}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {financialAssistanceApplications.length === 0 && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                        You have not submitted any financial assistance applications yet.
                      </div>
                    )}

                    {faInfoTargetId && (
                      <form
                        onSubmit={handlePortalInfoSubmit}
                        className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold">Provide Requested Information</h4>
                          <button type="button" onClick={() => setFaInfoTargetId(null)}>
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold mb-1">Document Type</label>
                            <input
                              type="text"
                              value={faInfoDocType}
                              onChange={(e) => setFaInfoDocType(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Document Title / Reference</label>
                            <input
                              type="text"
                              value={faInfoDocTitle}
                              onChange={(e) => setFaInfoDocTitle(e.target.value)}
                              placeholder="e.g. Updated Expense Statement"
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Response Notes *</label>
                          <textarea
                            rows={2}
                            required
                            value={faInfoNotes}
                            onChange={(e) => setFaInfoNotes(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setFaInfoTargetId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={faInfoBusy}
                            className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                          >
                            {faInfoBusy ? 'Submitting...' : 'Submit Info'}
                          </button>
                        </div>
                      </form>
                    )}

                    {faWithdrawTargetId && (
                      <form
                        onSubmit={handlePortalWithdrawSubmit}
                        className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-xl p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold">Withdraw Financial Assistance Application</h4>
                          <button type="button" onClick={() => setFaWithdrawTargetId(null)}>
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={faWithdrawReason}
                          onChange={(e) => setFaWithdrawReason(e.target.value)}
                          placeholder="Optional reason for withdrawal"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setFaWithdrawTargetId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                          >
                            Keep Application
                          </button>
                          <button
                            type="submit"
                            disabled={faWithdrawBusy}
                            className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
                          >
                            {faWithdrawBusy ? 'Withdrawing...' : 'Confirm Withdrawal'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* SUB-TAB 3: PAYMENT SUPPORT PLANS & INVOICES */}
                {faSubTab === 'paymentSupport' && (
                  <div className="space-y-4">
                    {eligiblePlanInvoices.length > 0 && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
                        <h3 className="font-bold text-sm">
                          Unpaid Invoices Eligible for Payment Support ({eligiblePlanInvoices.length})
                        </h3>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {eligiblePlanInvoices.map((inv) => {
                            const bd = getInvoiceFinancialBreakdownPaise(inv);
                            return (
                              <div
                                key={inv.id}
                                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div>
                                  <span className="font-mono font-bold">{inv.invoiceNumber}</span> ·{' '}
                                  <span className="text-slate-500">{formatDate(inv.date)}</span>
                                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                    Gross {formatPaise(bd.grossTotalPaise)}
                                    {bd.subsidyPaise > 0 ? ` · Subsidy -${formatPaise(bd.subsidyPaise)}` : ''} · Net{' '}
                                    {formatPaise(bd.netPatientPayablePaise)} · Balance{' '}
                                    <span className="font-bold text-amber-600 dark:text-amber-400">
                                      {formatPaise(bd.balanceDuePaise)}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={isLiveOffline}
                                  onClick={() => {
                                    setFaPlanInvoiceId(inv.id);
                                    setFaPlanReason('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold text-[11px] cursor-pointer self-start sm:self-auto"
                                >
                                  {t.financialAssistance.newPaymentSupportBtn}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {selectedPlanInvoice && (
                      <form
                        onSubmit={handlePortalPaymentSupportSubmit}
                        className="bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 rounded-xl p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                          <h4 className="font-bold text-sm">
                            Request Payment Support · {selectedPlanInvoice.invoiceNumber}
                          </h4>
                          <button type="button" onClick={() => setFaPlanInvoiceId(null)}>
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold mb-1">Support Type *</label>
                            <select
                              value={faPlanType}
                              onChange={(e) => setFaPlanType(e.target.value as PaymentSupportType)}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            >
                              <option value="Partial Payment Plan">Partial Payment Plan</option>
                              <option value="Payment Deferral">Payment Deferral</option>
                              <option value="Due Date Extension">Due Date Extension</option>
                            </select>
                          </div>
                          {faPlanType === 'Partial Payment Plan' ? (
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block font-semibold mb-1">Down (₹)</label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={faPlanDownRupees}
                                  onChange={(e) => setFaPlanDownRupees(e.target.value)}
                                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold mb-1">Count</label>
                                <input
                                  type="number"
                                  min="2"
                                  max="12"
                                  value={faPlanInstallments}
                                  onChange={(e) => setFaPlanInstallments(Number(e.target.value))}
                                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold mb-1">Freq</label>
                                <select
                                  value={faPlanFrequency}
                                  onChange={(e) =>
                                    setFaPlanFrequency(e.target.value as 'Weekly' | 'Bi-weekly' | 'Monthly')
                                  }
                                  className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                >
                                  <option value="Weekly">Weekly</option>
                                  <option value="Bi-weekly">Bi-weekly</option>
                                  <option value="Monthly">Monthly</option>
                                </select>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <label className="block font-semibold mb-1">Requested Extended Due Date *</label>
                              <input
                                type="date"
                                required
                                value={faPlanExtDate}
                                onChange={(e) => setFaPlanExtDate(e.target.value)}
                                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Reason (min 5 characters) *</label>
                          <textarea
                            rows={2}
                            required
                            value={faPlanReason}
                            onChange={(e) => setFaPlanReason(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setFaPlanInvoiceId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={faPlanBusy}
                            className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
                          >
                            {faPlanBusy ? 'Submitting...' : 'Submit Plan Request'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Payment Support Records */}
                    <div className="space-y-3">
                      {paymentSupportRecords.map((plan) => (
                        <div
                          key={plan.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold">{plan.supportCode}</span> ·{' '}
                              <span className="font-semibold">{plan.supportType}</span> (Invoice #
                              {plan.invoiceNumber})
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Payable {formatPaise(plan.subsidizedPayablePaise)} · Down{' '}
                                {formatPaise(plan.downPaymentPaise)} · Remaining{' '}
                                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                  {formatPaise(plan.remainingBalancePaise)}
                                </span>
                                {plan.extendedDueDate ? ` · Due ${formatDate(plan.extendedDueDate)}` : ''}
                              </div>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">
                              {plan.status}
                            </span>
                          </div>
                          {plan.rejectionReason && (
                            <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px]">
                              Reason: {plan.rejectionReason}
                            </div>
                          )}
                          {plan.installments.length > 0 && (
                            <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-lg">
                              <table className="w-full text-left text-[11px]">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                                    <th className="py-1.5 px-3">#</th>
                                    <th className="py-1.5 px-3">Due Date</th>
                                    <th className="py-1.5 px-3">Amount</th>
                                    <th className="py-1.5 px-3">Status</th>
                                    <th className="py-1.5 px-3">Receipt</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {plan.installments.map((inst) => (
                                    <tr key={inst.installmentNumber}>
                                      <td className="py-1.5 px-3 font-mono">{inst.installmentNumber}</td>
                                      <td className="py-1.5 px-3 font-mono">{formatDate(inst.dueDate)}</td>
                                      <td className="py-1.5 px-3 font-mono">{formatPaise(inst.amountPaise)}</td>
                                      <td className="py-1.5 px-3 font-semibold">{inst.status}</td>
                                      <td className="py-1.5 px-3 font-mono text-slate-500">
                                        {inst.receiptNumber || '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))}
                      {paymentSupportRecords.length === 0 && (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                          No payment support plans recorded yet.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* PHASE 91: PATIENT INSURANCE, PRE-AUTHORIZATIONS & CLAIMS PORTAL TAB */}
          {activeTab === 'insurance' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-600" />
                  <span>My Health Insurance, Pre-Authorizations &amp; Claims</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {INSURANCE_VERIFICATION_DISCLOSURE} {INSURANCE_DECISION_DISCLOSURE}
                </p>
              </div>

              {insNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                    insNotice.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                  }`}
                >
                  <span>{insNotice.text}</span>
                  <button type="button" onClick={() => setInsNotice(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Existing Patient Insurance Profiles */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Registered Insurance Profiles ({patientInsuranceProfiles.length})
                </h3>
                {patientInsuranceProfiles.map((prof) => (
                  <div
                    key={prof.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {prof.profileCode}
                        </span>{' '}
                        ·{' '}
                        <span className="font-semibold text-teal-700 dark:text-teal-400">
                          {prof.verificationStatus}
                        </span>
                        <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                          {prof.providerName} {prof.tpaName ? `(${prof.tpaName})` : ''}
                        </div>
                        <div className="text-slate-500">
                          Policy Ref: <span className="font-mono">{prof.policyReferenceMasked}</span> · {prof.policyType} · Valid until {formatDate(prof.policyExpiryDate)}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-slate-500">Recorded Limit</div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">
                          {formatInsurancePaise(prof.recordedCoverageLimitPaise)}
                        </div>
                      </div>
                    </div>
                    {prof.documentRefs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {prof.documentRefs.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await downloadPatientDocument(d.documentId);
                                const blob = new Blob([new Uint8Array(res.bytes)], { type: res.mimeType });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = res.record.sanitizedFilename || res.filename || d.sanitizedFilename;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                              } catch (err: any) {
                                setInsNotice({
                                  type: 'err',
                                  text: err?.message || 'Unable to download document.',
                                });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-teal-600" />
                            <span>{d.category}: {d.sanitizedFilename}</span>
                            <Download className="w-3 h-3 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {patientInsuranceProfiles.length === 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center text-xs text-slate-500">
                    No insurance profiles linked to your account yet. Submit your policy details below for clinic verification.
                  </div>
                )}
              </div>

              {/* Submit Policy Details & Upload Private Policy Document */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (insBusy || isLiveOffline) return;
                    setInsBusy(true);
                    setInsNotice(null);
                    try {
                      const created = await createPatientInsuranceProfile({
                        providerId: insProviderId || insuranceProviders[0]?.id || '',
                        policyNumber: insPolicyNumber,
                        policyType: insPolicyType,
                        policyStartDate: insStartDate,
                        policyExpiryDate: insExpiryDate,
                        recordedCoverageLimitPaise: insToPaise(Number(insCoverageRupees || 0)),
                        policyholderName: insHolderName || myPatientRecord?.name || 'Self',
                        dependentRelationship: insRel,
                        submitForReview: true,
                      });
                      setInsNotice({
                        type: 'ok',
                        text: `Submitted insurance profile ${created.profileCode} (${created.policyReferenceMasked}) for clinic review.`,
                      });
                      setInsPolicyNumber('');
                    } catch (err: any) {
                      setInsNotice({ type: 'err', text: err?.message || 'Failed to submit insurance profile.' });
                    } finally {
                      setInsBusy(false);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Submit Insurance Policy for Verification
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Insurance Provider *</label>
                      <select
                        required
                        value={insProviderId || insuranceProviders[0]?.id || ''}
                        onChange={(e) => setInsProviderId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {insuranceProviders.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Policy / Member Number *</label>
                      <input
                        required
                        value={insPolicyNumber}
                        onChange={(e) => setInsPolicyNumber(e.target.value)}
                        placeholder="e.g. POL-904821"
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Policy Type *</label>
                      <select
                        value={insPolicyType}
                        onChange={(e) => setInsPolicyType(e.target.value as InsurancePolicyType)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {INSURANCE_POLICY_TYPES.map((pt) => (
                          <option key={pt} value={pt}>
                            {pt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Relationship *</label>
                      <select
                        value={insRel}
                        onChange={(e) => setInsRel(e.target.value as InsuranceDependentRelationship)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {INSURANCE_DEPENDENT_RELATIONSHIPS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Start Date *</label>
                      <input
                        type="date"
                        required
                        value={insStartDate}
                        onChange={(e) => setInsStartDate(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Expiry Date *</label>
                      <input
                        type="date"
                        required
                        value={insExpiryDate}
                        onChange={(e) => setInsExpiryDate(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Policyholder Name *</label>
                      <input
                        required
                        value={insHolderName || myPatientRecord?.name || ''}
                        onChange={(e) => setInsHolderName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Coverage Limit (₹) *</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={insCoverageRupees}
                        onChange={(e) => setInsCoverageRupees(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isLiveOffline || insBusy || insuranceProviders.length === 0}
                      className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Submit Insurance Profile
                    </button>
                  </div>
                </form>

                {/* Upload Permitted Private Policy / Card / Query Document */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!insUploadFile || insBusy || isLiveOffline) return;
                    setInsBusy(true);
                    setInsNotice(null);
                    try {
                      const targetProfId = insUploadProfileId || patientInsuranceProfiles[0]?.id;
                      const uploaded = await uploadInsurancePrivateDocument({
                        category: insUploadCategory,
                        file: insUploadFile,
                      });
                      if (targetProfId) {
                        await attachDocumentToInsuranceEntity({
                          entityType: 'Profile',
                          entityId: targetProfId,
                          document: uploaded,
                        });
                      }
                      setInsNotice({
                        type: 'ok',
                        text: `Uploaded private document "${uploaded.sanitizedFilename}" securely.`,
                      });
                      setInsUploadFile(null);
                    } catch (err: any) {
                      setInsNotice({ type: 'err', text: err?.message || 'Upload failed.' });
                    } finally {
                      setInsBusy(false);
                    }
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Upload Private Policy / Member Card / Query Document
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Uploaded files are stored privately with SHA-256 checksums and visible only to you and authorized clinic insurance reviewers.
                  </p>
                  <div>
                    <label className="block font-semibold mb-1">Link to Profile</label>
                    <select
                      value={insUploadProfileId || patientInsuranceProfiles[0]?.id || ''}
                      onChange={(e) => setInsUploadProfileId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {patientInsuranceProfiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.profileCode} — {p.providerName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Permitted Document Type *</label>
                    <select
                      value={insUploadCategory}
                      onChange={(e) => setInsUploadCategory(e.target.value as DocumentCategory)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {INSURANCE_PATIENT_UPLOADABLE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">File (PDF, PNG, JPEG, WEBP — max 10MB) *</label>
                    <input
                      type="file"
                      required
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => setInsUploadFile(e.target.files?.[0] || null)}
                      className="w-full text-xs"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isLiveOffline || insBusy || !insUploadFile}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Upload Private Document
                    </button>
                  </div>
                </form>
              </div>

              {/* Pre-Authorizations & Claims Status */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  My Pre-Authorizations &amp; Claims ({insurancePreAuths.length} Pre-Auths · {insuranceClaims.length} Claims)
                </h3>
                {insurancePreAuths.map((pa) => (
                  <div
                    key={pa.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        Pre-Auth {pa.preAuthNumber} · {pa.status}
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {pa.requestedServiceSummary} ({pa.providerName})
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div>Estimated: {formatInsurancePaise(pa.estimatedCostPaise)}</div>
                      <div className="font-bold text-teal-700 dark:text-teal-400">
                        Authorized: {formatInsurancePaise(pa.authorizedAmountPaise)}
                      </div>
                    </div>
                  </div>
                ))}

                {insuranceClaims.map((clm) => (
                  <div
                    key={clm.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          Claim {clm.claimNumber} ({clm.claimType}) · {clm.status}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          Invoice #{clm.invoiceNumber} · {clm.providerName}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-right tabular-nums">
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Approved</div>
                          <div className="font-bold text-teal-700 dark:text-teal-400">
                            {formatInsurancePaise(clm.approvedAmountPaise)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Settled</div>
                          <div className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatInsurancePaise(clm.settledAmountPaise)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 uppercase">Est. Patient Balance</div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {formatInsurancePaise(clm.patientPayablePaise)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {clm.queries
                      .filter((q) => q.status === 'Open')
                      .map((q) => (
                        <div
                          key={q.id}
                          className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2"
                        >
                          <div className="font-bold text-amber-900 dark:text-amber-200">
                            Insurer Query Requires Clarification: {q.queryMessage}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={insQueryDrafts[q.id] || ''}
                              onChange={(e) =>
                                setInsQueryDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              placeholder="Enter clarification response for the clinic & insurer..."
                              className="flex-1 px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={insBusy || isLiveOffline || !(insQueryDrafts[q.id] || '').trim()}
                              onClick={async () => {
                                setInsBusy(true);
                                try {
                                  await raiseOrRespondInsuranceQuery({
                                    entityType: 'Claim',
                                    entityId: clm.id,
                                    mode: 'respond',
                                    queryId: q.id,
                                    message: insQueryDrafts[q.id],
                                  });
                                  setInsQueryDrafts((prev) => ({ ...prev, [q.id]: '' }));
                                  setInsNotice({
                                    type: 'ok',
                                    text: `Clarification submitted on claim ${clm.claimNumber}.`,
                                  });
                                } catch (err: any) {
                                  setInsNotice({
                                    type: 'err',
                                    text: err?.message || 'Unable to submit query response.',
                                  });
                                } finally {
                                  setInsBusy(false);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer disabled:opacity-45"
                            >
                              Submit Response
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                ))}

                {insuranceSettlements.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Confirmed Insurer Settlement Remittances
                    </div>
                    {insuranceSettlements.map((s) => (
                      <div key={s.id} className="flex justify-between tabular-nums py-1 border-t border-slate-100 dark:border-slate-800">
                        <span>
                          {s.settlementCode} · Claim {s.claimNumber} ({formatDate(s.settlementDate)})
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatInsurancePaise(s.settlementAmountPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PHASE 92: PATIENT PORTAL MEDICAL TRANSPORT TAB (OWN RECORDS ONLY) */}
          {activeTab === 'transport' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Truck className="w-4 h-4 text-teal-600" />
                      <span>{t.patientTransport.portalTabLabel}</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Read-only coordination updates for clinic-arranged patient transport and ambulance pickups.
                    </p>
                  </div>
                  <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {transportRequests.length} {transportRequests.length === 1 ? 'Trip' : 'Trips'}
                  </span>
                </div>

                {/* Mandatory Safety & Non-Live Tracking Disclosures */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{EMERGENCY_PROTOCOL_NOTICE}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                    <div className="space-y-1">
                      <div>{NO_LIVE_TRACKING_NOTICE}</div>
                      <div>{IN_APP_COMMUNICATION_NOTICE}</div>
                    </div>
                  </div>
                </div>
              </div>

              {transportRequests.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
                  <Truck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No transport requests scheduled for your profile.
                  </p>
                  <p className="text-xs text-slate-500">
                    Contact the clinic reception desk if you require wheelchair, stretcher, or ambulance transport coordination for an upcoming visit.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {transportRequests.map((tr) => (
                    <div
                      key={tr.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {tr.transportCode}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold text-[11px]">
                              {tr.status}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                              {tr.purpose}
                            </span>
                            {tr.emergencyLinked && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold text-[11px]">
                                Emergency Coordination
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono mt-1">
                            Scheduled: {formatDateTime(tr.scheduledDateTime)} · Mobility: {tr.mobilityRequirement}
                            {tr.requiresWheelchair ? ' · Wheelchair' : ''}
                            {tr.requiresStretcher ? ' · Stretcher' : ''}
                            {tr.requiresOxygen ? ' · Oxygen Support' : ''}
                          </div>
                        </div>
                        {tr.chargeable && (
                          <div className="text-right font-mono tabular-nums">
                            <div className="text-[10px] text-slate-500 uppercase">
                              Transport Charge ({tr.billingStatus})
                            </div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {formatPaiseToInr(tr.finalCostPaise > 0 ? tr.finalCostPaise : tr.estimatedCostPaise)}
                            </div>
                            {tr.invoiceNumber && (
                              <div className="text-[10px] text-teal-700 dark:text-teal-400">
                                Invoice: {tr.invoiceNumber}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Pickup Location
                          </div>
                          <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                            <span>{tr.pickupLocation}</span>
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Destination
                          </div>
                          <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                            <span>{tr.destinationLocation}</span>
                          </div>
                        </div>
                      </div>

                      {tr.assignedProviderName && (
                        <div className="p-3 rounded-xl border border-teal-200/70 dark:border-teal-800/60 bg-teal-50/40 dark:bg-teal-950/20 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              Assigned Vehicle &amp; Provider: {tr.assignedProviderName}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                              {tr.assignedVehicleRef ? `Vehicle ${tr.assignedVehicleRef}` : 'Vehicle pending confirmation'}
                              {tr.assignedDriverName ? ` · Driver: ${tr.assignedDriverName}` : ''}
                              {tr.assignedDriverPhone ? ` (${tr.assignedDriverPhone})` : ''}
                            </div>
                          </div>
                          {tr.attendantInfo && (
                            <span className="text-[11px] text-slate-600 dark:text-slate-300">
                              Attendant: {tr.attendantInfo}
                            </span>
                          )}
                        </div>
                      )}

                      {tr.cancellationOrFailureReason && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200">
                          <strong>Cancellation / Failure Update:</strong> {tr.cancellationOrFailureReason}
                        </div>
                      )}

                      {tr.statusHistory && tr.statusHistory.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Status Timeline (Manually Updated by Clinic Desk)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {tr.statusHistory.map((step, idx) => (
                              <span
                                key={`${tr.id}-st-${idx}`}
                                className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]"
                              >
                                {step.newStatus} · {step.timestamp.slice(0, 16).replace('T', ' ')}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PHASE 93: SURVEYS, LOYALTY & COMMUNITY OUTREACH TAB */}
          {activeTab === 'outreach_loyalty' && <PatientOutreachLoyaltyPanel />}

          {/* NOTIFICATIONS, PREFERENCES & CONSENT TAB */}
          {activeTab === 'notifications' && (
            <div className="space-y-4">
              {/* Sub-tab header bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNotifSubTab('alerts')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      notifSubTab === 'alerts'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Notifications ({visiblePatientNotifs.length})</span>
                    {unreadNotifsCount > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 rounded bg-teal-500 text-white text-[10px] font-mono tabular-nums">
                        {unreadNotifsCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifSubTab('preferences')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      notifSubTab === 'preferences'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Preferences &amp; Consent</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifSubTab('history')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      notifSubTab === 'history'
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Consent History ({ownConsentHistory.length})</span>
                  </button>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 px-2 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Essential account-security alerts always enabled</span>
                </div>
              </div>

              {/* SUB-TAB 1: IN-APP NOTIFICATIONS */}
              {notifSubTab === 'alerts' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Portal Notifications ({filteredPatientNotifs.length})
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Filtered by your communication preferences and consent choices. Clinical details are never exposed in previews.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                        <button
                          type="button"
                          onClick={() => setNotifReadFilter('all')}
                          className={`px-2.5 py-1 font-medium cursor-pointer ${
                            notifReadFilter === 'all'
                              ? 'bg-slate-900 text-white dark:bg-teal-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotifReadFilter('unread')}
                          className={`px-2.5 py-1 font-medium cursor-pointer ${
                            notifReadFilter === 'unread'
                              ? 'bg-slate-900 text-white dark:bg-teal-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Unread ({unreadNotifsCount})
                        </button>
                      </div>
                      {unreadNotifsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllPatientNotificationsRead()}
                          className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>

                  {!effectiveCommPrefs.generalAnnouncements && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Optional general clinic announcements are currently off (not preselected).
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifSubTab('preferences')}
                        className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                      >
                        Manage Preferences &amp; Consent
                      </button>
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPatientNotifs.map((notif) => {
                      const isRead = ownPatientUid
                        ? notif.readByUids.includes(ownPatientUid)
                        : true;
                      const isEssential = Boolean(
                        notif.isEssentialSecurity || notif.type === 'patient_link_approved'
                      );
                      return (
                        <div
                          key={notif.id}
                          className={`py-3.5 px-3 rounded-lg transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                            isRead
                              ? 'opacity-80'
                              : 'bg-teal-50/40 dark:bg-teal-950/20'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {!isRead && (
                                <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />
                              )}
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {notif.title}
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                · {notif.type.replace(/_/g, ' ')}
                                {isEssential ? ' · Essential Security' : ''}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {notif.message}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDateTime(notif.createdAt)}
                            </span>
                            {!isRead && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markPatientNotificationRead(notif.id);
                                }}
                                className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-teal-600 hover:text-white text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Mark Read
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {filteredPatientNotifs.length === 0 && (
                      <div className="py-10 text-center text-xs text-slate-500">
                        <CheckCircle2 className="w-6 h-6 text-teal-500 mx-auto mb-1" />
                        No notifications match this view.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-TAB 2: PATIENT NOTIFICATION PREFERENCES & UNBUNDLED CONSENTS */}
              {notifSubTab === 'preferences' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Category Notification Preferences */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          In-App Notification Preferences
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Enable or disable optional in-app portal notification categories. Changes take effect immediately.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('privacy_rights')}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline shrink-0 cursor-pointer"
                      >
                        Privacy &amp; Data Rights &rarr;
                      </button>
                    </div>

                    {prefNotice && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs ${
                          prefNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {prefNotice.text}
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(
                        [
                          {
                            key: 'appointmentReminders',
                            label: 'Appointment Reminders',
                            desc: 'Upcoming appointment times, schedule changes, and token alerts.',
                          },
                          {
                            key: 'followUpReminders',
                            label: 'Follow-up Reminders',
                            desc: 'Doctor-recommended follow-up dates and portal scheduling reminders.',
                          },
                          {
                            key: 'prescriptionReady',
                            label: 'Prescription-Ready Notifications',
                            desc: 'Alerts when an approved consultation prescription is ready.',
                          },
                          {
                            key: 'billingAndPayment',
                            label: 'Billing & Payment Notifications',
                            desc: 'New clinic invoices, receipt confirmations, and refund updates.',
                          },
                          {
                            key: 'generalAnnouncements',
                            label: 'General Clinic Announcements',
                            desc: 'Optional clinic holiday hours & wellness announcements (requires explicit consent).',
                          },
                        ] as Array<{
                          key: keyof Pick<
                            PatientCommunicationPreferences,
                            | 'appointmentReminders'
                            | 'followUpReminders'
                            | 'prescriptionReady'
                            | 'billingAndPayment'
                            | 'generalAnnouncements'
                          >;
                          label: string;
                          desc: string;
                        }>
                      ).map((item) => {
                        const enabled = effectiveCommPrefs[item.key];
                        const isBusy = prefBusyKey === item.key;
                        return (
                          <div
                            key={item.key}
                            className="py-3 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {item.desc}
                              </div>
                              {item.key === 'generalAnnouncements' &&
                                enabled &&
                                getPatientConsentStatus(
                                  ownConsents,
                                  ownPatientUid,
                                  'general_clinic_announcements'
                                ) !== 'Granted' && (
                                  <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                                    Also grant &ldquo;General Clinic Announcements&rdquo; consent on the right to receive announcements.
                                  </div>
                                )}
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={enabled}
                              disabled={isLiveOffline || isBusy}
                              onClick={async () => {
                                setPrefBusyKey(item.key);
                                setPrefNotice(null);
                                try {
                                  await updatePatientCommunicationPreferences({
                                    [item.key]: !enabled,
                                  });
                                  setPrefNotice({
                                    type: 'ok',
                                    text: `${item.label} ${!enabled ? 'enabled' : 'disabled'}.`,
                                  });
                                } catch (err: any) {
                                  setPrefNotice({
                                    type: 'err',
                                    text: err?.message || 'Unable to update preference.',
                                  });
                                } finally {
                                  setPrefBusyKey(null);
                                }
                              }}
                              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                                enabled
                                  ? 'bg-teal-600 text-white border-teal-600'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {isBusy ? 'Saving...' : enabled ? 'Enabled' : 'Disabled'}
                            </button>
                          </div>
                        );
                      })}

                      {/* Essential Account Security - Locked Enabled */}
                      <div className="py-3 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-800/40 px-2.5 rounded-lg mt-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <span>Account &amp; Verification Security</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Portal linking, verification, and account access alerts cannot be disabled.
                          </div>
                        </div>
                        <span className="shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>Always Enabled</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Unbundled Explicit Optional Consents */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-teal-600" />
                        <span>Explicit Communication Consents</span>
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Each consent purpose is independent and never preselected. Booking an appointment never grants promotional or announcement consent.
                      </p>
                    </div>

                    {consentNotice && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs ${
                          consentNotice.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {consentNotice.text}
                      </div>
                    )}

                    <div className="space-y-3">
                      {CONSENT_PURPOSE_CATALOG.map((item) => {
                        const existing = ownConsents.find((c) => c.purpose === item.purpose);
                        const status: ConsentStatus | 'Not Recorded' = existing
                          ? existing.status
                          : 'Not Recorded';
                        const selectedChannel =
                          consentChannels[item.purpose] || existing?.channel || item.defaultChannel;
                        const busy = consentBusyPurpose === item.purpose;

                        const handleConsentAction = async (nextAction: ConsentStatus) => {
                          if (!patientAccount || !myPatientRecord) {
                            setConsentNotice({
                              type: 'err',
                              text: 'Verified linked patient record required to change consent.',
                            });
                            return;
                          }
                          setConsentBusyPurpose(item.purpose);
                          setConsentNotice(null);
                          try {
                            await recordPatientConsentChange({
                              patientUid: ownPatientUid,
                              patientDocId: myPatientRecord.id,
                              patientCode: myPatientRecord.patientId,
                              patientName: myPatientRecord.name,
                              purpose: item.purpose,
                              channel: selectedChannel,
                              action: nextAction,
                            });
                            setConsentNotice({
                              type: 'ok',
                              text: `${item.title}: consent ${nextAction.toLowerCase()} via ${selectedChannel}.`,
                            });
                          } catch (err: any) {
                            setConsentNotice({
                              type: 'err',
                              text: err?.message || 'Unable to update consent.',
                            });
                          } finally {
                            setConsentBusyPurpose(null);
                          }
                        };

                        return (
                          <div
                            key={item.purpose}
                            className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {item.title}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {item.description}
                                </p>
                              </div>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                                  status === 'Granted'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : status === 'Withdrawn'
                                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {status}
                              </span>
                            </div>

                            {existing && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                Channel: {existing.channel}
                                {existing.grantedAt ? ` · Granted: ${formatDateTime(existing.grantedAt)}` : ''}
                                {existing.withdrawnAt ? ` · Withdrawn: ${formatDateTime(existing.withdrawnAt)}` : ''}
                                {` · By: ${existing.responsibleActorType} (${existing.responsibleName})`}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-1.5">
                                <label className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Channel:
                                </label>
                                <select
                                  value={selectedChannel}
                                  disabled={busy || isLiveOffline}
                                  onChange={(e) =>
                                    setConsentChannels((prev) => ({
                                      ...prev,
                                      [item.purpose]: e.target.value as ConsentChannel,
                                    }))
                                  }
                                  className="px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px]"
                                >
                                  <option value="In-App Portal">In-App Portal</option>
                                  <option value="Phone Outreach">Phone Outreach</option>
                                  <option value="In-Person Desk">In-Person Desk</option>
                                </select>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy || isLiveOffline || status === 'Granted'}
                                  onClick={() => handleConsentAction('Granted')}
                                  className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                                >
                                  {busy ? 'Saving...' : 'Grant Consent'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || isLiveOffline || status === 'Withdrawn'}
                                  onClick={() => handleConsentAction('Withdrawn')}
                                  className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                                >
                                  Withdraw Consent
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB 3: PATIENT CONSENT AUDIT HISTORY */}
              {notifSubTab === 'history' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Your Consent Change History ({ownConsentHistory.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Permanent append-only record of your consent grants and withdrawals.
                    </p>
                  </div>

                  {ownConsentHistory.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No consent changes recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ownConsentHistory.map((entry) => {
                        const catalogItem = CONSENT_PURPOSE_CATALOG.find(
                          (c) => c.purpose === entry.purpose
                        );
                        return (
                          <div
                            key={entry.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {catalogItem?.title || entry.purpose}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {entry.previousStatus} &rarr;{' '}
                                <span
                                  className={
                                    entry.action === 'Granted'
                                      ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                                      : 'font-semibold text-rose-700 dark:text-rose-300'
                                  }
                                >
                                  {entry.action}
                                </span>{' '}
                                · {entry.channel} · By {entry.responsibleActorType} ({entry.responsibleName})
                              </div>
                              {entry.notes && (
                                <div className="text-[11px] text-slate-500 italic">
                                  Note: {entry.notes}
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                              {formatDateTime(entry.timestamp)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Patient Follow-up Slot Booking Modal */}
      {portalFollowUpTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Book Follow-up Slot
                </h3>
                <p className="text-[11px] text-slate-500">
                  {portalFollowUpTarget.doctorName} · {portalFollowUpTarget.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !portalFuBusy && setPortalFollowUpTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (portalFuBusy || !portalFuTime) return;
                setPortalFuBusy(true);
                setPortalFuError(null);
                try {
                  const res = await bookFollowUpFromPatientPortal({
                    followUpId: portalFollowUpTarget.id,
                    date: portalFuDate,
                    time: portalFuTime,
                    idempotencyKey: portalFuIdemRef.current,
                  });
                  setPortalFollowUpTarget(null);
                  setBookingNotice({
                    type: 'ok',
                    text: `Follow-up booked with ${res.appointment.doctorName} on ${formatDate(res.appointment.date)} at ${res.appointment.time} (Token #${res.appointment.tokenNumber}).`,
                  });
                  setActiveTab('appointments');
                } catch (err: any) {
                  setPortalFuError(err?.message || 'Unable to book follow-up slot.');
                } finally {
                  setPortalFuBusy(false);
                }
              }}
              className="p-5 space-y-3.5"
            >
              {portalFuError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {portalFuError}
                </div>
              )}

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Doctor&apos;s Note (Read-Only)
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  {portalFollowUpTarget.reason}
                </div>
                <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                  Recommended: {formatDate(portalFollowUpTarget.recommendedDate)}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Select Date *</label>
                <input
                  type="date"
                  min={clinicToday}
                  value={portalFuDate}
                  onChange={(e) => {
                    setPortalFuDate(e.target.value);
                    setPortalFuTime('');
                  }}
                  required
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Available Time Slots *</label>
                {portalFollowUpSlots.closedReason ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px]">
                    {portalFollowUpSlots.closedReason}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-1">
                    {portalFollowUpSlots.slots.map((slot) => (
                      <button
                        key={slot.slotId}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setPortalFuTime(slot.time)}
                        className={`py-1.5 px-2 rounded-md border font-mono text-[11px] ${
                          !slot.available
                            ? 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 line-through cursor-not-allowed'
                            : portalFuTime === slot.time
                            ? 'bg-teal-600 border-teal-600 text-white font-bold cursor-pointer'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPortalFollowUpTarget(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isLiveOffline ||
                    portalFuBusy ||
                    !portalFuTime ||
                    Boolean(portalFollowUpSlots.closedReason)
                  }
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {portalFuBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Follow-up Slot</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Read-only Printable A4 Prescription Modal */}
      <PrescriptionPrintModal
        consultation={selectedRxConsultation}
        patient={myPatientRecord}
        isOpen={!!selectedRxConsultation}
        onClose={() => setSelectedRxConsultation(null)}
      />

      {/* Read-only Printable A4 Doctor-Verified Lab Report Modal */}
      <DiagnosticReportPrintModal
        result={selectedLabResult}
        isOpen={!!selectedLabResult}
        onClose={() => setSelectedLabResult(null)}
        hideInternalNotes
      />

      {/* Read-only Printable A4 Doctor-Verified Radiology Report Modal */}
      <ImagingReportPrintModal
        report={selectedImagingReport}
        isOpen={!!selectedImagingReport}
        onClose={() => setSelectedImagingReport(null)}
        isPatientView
      />

      {/* Read-only Printable Tax Invoice Modal */}
      <InvoiceModal
        invoice={selectedInvoice}
        isOpen={!!selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

      {/* Read-only Printable A4 Certificate Modal */}
      <CertificatePrintModal
        certificate={portalPrintCert}
        isOpen={!!portalPrintCert}
        onClose={() => setPortalPrintCert(null)}
      />

      {/* Unified Patient Journey Timeline Modal (Own-Record Protected, Phase 75) */}
      <PatientJourneyTimelineModal
        timeline={journeyAppointmentId ? getPatientJourneyTimeline(journeyAppointmentId) : null}
        onClose={() => setJourneyAppointmentId(null)}
      />

      {/* Phase 89: Full Bilingual Patient Education Guide Reader & Accessibility Feedback Modal */}
      {eduSelectedArticle && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {eduSelectedArticle.resourceCode} · v{eduSelectedArticle.versionNumber} ·{' '}
                  {eduSelectedArticle.category}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {resolveLocalizedEducationFields(eduSelectedArticle, eduReaderLang).title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEduReaderLang(eduReaderLang === 'en' ? 'hi' : 'en')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{eduReaderLang === 'en' ? 'हिंदी में पढ़ें' : 'Read in English'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEduSelectedArticle(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <div className="space-y-3">
                <p className="text-slate-600 dark:text-slate-300 font-medium">
                  {resolveLocalizedEducationFields(eduSelectedArticle, eduReaderLang).summary}
                </p>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 whitespace-pre-line leading-relaxed text-slate-800 dark:text-slate-200">
                  {resolveLocalizedEducationFields(eduSelectedArticle, eduReaderLang).content}
                </div>
                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <div>
                    Clinically Reviewed by:{' '}
                    <strong>{eduSelectedArticle.approvedByDoctorName || 'Clinic Physician'}</strong>{' '}
                    {eduSelectedArticle.effectiveDate ? `· Effective ${formatDate(eduSelectedArticle.effectiveDate)}` : ''}
                  </div>
                  <div>{eduSelectedArticle.nonClinicalDisclaimer}</div>
                </div>
              </div>

              {/* Optional Non-Clinical Helpfulness & Accessibility Feedback */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (eduBusy || isLiveOffline) return;
                  setEduBusy(true);
                  setEduNotice(null);
                  try {
                    await submitPatientEducationResourceFeedback({
                      resourceId: eduSelectedArticle.id,
                      helpful: eduFbHelpful,
                      languageUnderstandable: eduFbUnderstandable,
                      accessible: eduFbAccessible,
                      acknowledged: eduFbAcknowledged,
                      suggestions: eduFbSuggestions.trim() || undefined,
                      preferredLanguage: eduReaderLang,
                    });
                    setEduFbSuggestions('');
                    setEduNotice({
                      type: 'ok',
                      text: 'Thank you! Your readability and accessibility feedback has been saved.',
                    });
                  } catch (err: any) {
                    setEduNotice({
                      type: 'err',
                      text: err?.message || 'Unable to save feedback.',
                    });
                  } finally {
                    setEduBusy(false);
                  }
                }}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3"
              >
                <div className="font-bold text-slate-900 dark:text-white">
                  Was this health guide clear and accessible? (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eduFbHelpful}
                      onChange={(e) => setEduFbHelpful(e.target.checked)}
                    />
                    <span>I found this guide helpful</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eduFbUnderstandable}
                      onChange={(e) => setEduFbUnderstandable(e.target.checked)}
                    />
                    <span>Language was clear &amp; easy to understand</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eduFbAccessible}
                      onChange={(e) => setEduFbAccessible(e.target.checked)}
                    />
                    <span>Formatting &amp; layout were accessible</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eduFbAcknowledged}
                      onChange={(e) => setEduFbAcknowledged(e.target.checked)}
                    />
                    <span>I acknowledge this is general awareness info</span>
                  </label>
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={eduFbSuggestions}
                  onChange={(e) => setEduFbSuggestions(e.target.value)}
                  placeholder="Optional suggestion to make this guide clearer..."
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isLiveOffline || eduBusy}
                    className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Submit Readability Feedback
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
