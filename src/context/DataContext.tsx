import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  limit,
  where,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db, testConnection } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { useNetwork } from './NetworkContext';
import {
  isLikelyNetworkError,
  reportConnectivityFailure,
  reportConnectivitySuccess,
} from '../lib/connectivity';
import { toPaise, fromPaise, getInvoicePaidPaise, isCancelledInvoice } from '../lib/financeMath';
import { daysBetweenIso } from '../lib/analyticsEngine';
import {
  Patient,
  Medicine,
  MedicineBatch,
  Invoice,
  PaymentRecord,
  BillingRefund,
  PaymentMode,
  VerificationStatus,
  Appointment,
  Consultation,
  PrescriptionRecord,
  Supplier,
  PurchaseOrder,
  PurchaseReceipt,
  PurchaseInvoice,
  SupplierPayment,
  PurchaseReturn,
  SupplierLedgerEntry,
  POStatus,
  Expense,
  ExpenseStatus,
  ExpenseApproval,
  ExpenseApprovalPolicy,
  SalaryPayment,
  StaffMember,
  StaffInvitation,
  StaffRole,
  UserProfile,
  RoleModulePermissions,
  RolePermissionsMatrix,
  ClinicModuleId,
  PermissionAction,
  AuditLog,
  AuditResult,
  ClinicSettings,
  ClinicBranch,
  BranchStockTransfer,
  DepartmentSetting,
  DoctorSetting,
  AppPreferences,
  AppNotification,
  NotificationType,
  NotificationCategory,
  BackupCategory,
  BackupFileFormat,
  BackupRecord,
  BiReportId,
  ReportExportAuditRecord,
  PatientAccount,
  PatientLinkRequest,
  PatientCorrectionRequest,
  AppointmentSlotRecord,
  PrescriptionApprovalStatus,
  DoctorDayScheduleInterval,
  DispensingRecord,
  DispensingItemRecord,
  StockMovementRecord,
  MedicineReturnCondition,
  MedicineReturnItem,
  RxDispensingStatus,
  BatchDeductionAllocation,
  InvoiceItem,
  StaffDutySchedule,
  StaffAttendanceRecord,
  StaffLeaveRequest,
  FollowUpRecommendation,
  FollowUpRecallAttempt,
  RecallMethod,
  RecallOutcome,
  FollowUpStatus,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  PatientConsentHistoryEntry,
  CommunicationHistoryRecord,
  ConsentPurpose,
  ConsentChannel,
  ConsentStatus,
  DocumentCategory,
  DocumentAccessClassification,
  PatientDocumentRecord,
  PatientDocumentAuditEvent,
  DocumentStorageRuntimeStatus,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  DiagnosticOrder,
  DiagnosticOrderPriority,
  DiagnosticSample,
  DiagnosticSampleType,
  DiagnosticSampleStatus,
  DiagnosticResultRecord,
  LabProcessingStatus,
  DiagnosticQcConfig,
  DiagnosticQcRecord,
  QcReviewStatus,
  CriticalBasis,
  CriticalResultAlert,
  CriticalEscalationPolicy,
  ImagingModality,
  ImagingOrderPriority,
  ImagingWorkflowStatus,
  ImagingTestCatalogItem,
  ImagingOrder,
  ImagingAppointment,
  ImagingReportRecord,
  TelemedicineSessionRecord,
  TelemedicineConsentRecord,
  SpecialistDirectoryEntry,
  ClinicalReferralRecord,
  ReferralPriority,
  ReferralStatus,
  ClinicalCarePlanRecord,
  CarePlanStatus,
  CarePlanProgressRecord,
  CarePlanObjectiveStatus,
  ClinicalProcedureRecord,
  ProcedureCatalogueItem,
  ProcedureStatus,
  VaccineCatalogueItem,
  VaccinationRecord,
  VaccinationDoseStatus,
  VaccineAdministrationRoute,
  FeedbackConfig,
  FeedbackExperienceAspect,
  PatientFeedbackRecord,
  ComplaintCategoryConfig,
  ComplaintEscalationPolicy,
  ComplaintPriority,
  ComplaintRelatedServiceType,
  ComplaintStatus,
  PatientComplaintRecord,
  PatientComplaintPortalView,
  ComplaintInternalNoteRecord,
  AccountStatus,
  CertificateType,
  CertificateTemplateConfig,
  MedicalCertificateRecord,
  CertificateVerificationRecord,
  CertificateVerificationView,
  ExternalMedicalRecord,
  ExternalRecordCategory,
  ExternalRecordFacilityType,
  ExternalRecordConsentMethod,
  ExternalRecordImportStatus,
  ExternalRecordHistoryEntry,
  ExternalRecordReconciliationReview,
  ReconciledMedication,
  ReconciledFinding,
  AllergyCategory,
  AllergySeverity,
  AllergyVerificationStatus,
  AllergyInfoSource,
  AllergyHistoryEntry,
  PatientAllergyRecord,
  AdrSeverity,
  AdrResolutionStatus,
  AdrReactionType,
  AdrReportingSource,
  AdrHistoryEntry,
  AdverseDrugReactionRecord,
  PrescriptionAllergyWarning,
  AllergyCheckResult,
  AllergyWarningAcknowledgement,
  ChronicConditionCategory,
  ChronicConditionStatus,
  ChronicConditionRecord,
  MonitoringMeasurementType,
  DoctorMonitoringPlanRecord,
  ChronicReviewStatus,
  ChronicReviewRecord,
  PatientSelfMeasurementRecord,
} from '../types/clinic';
import {
  INITIAL_PATIENTS,
  INITIAL_MEDICINES,
  INITIAL_INVOICES,
  INITIAL_PAYMENTS,
  INITIAL_REFUNDS,
  INITIAL_APPOINTMENTS,
  INITIAL_CONSULTATIONS,
  INITIAL_SUPPLIERS,
  INITIAL_PURCHASES,
  INITIAL_EXPENSES,
  INITIAL_EXPENSE_APPROVALS,
  INITIAL_SALARY_PAYMENTS,
  INITIAL_SUPPLIER_PAYMENTS,
  INITIAL_STAFF,
  INITIAL_INVITATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DUTY_SCHEDULES,
  INITIAL_ATTENDANCE_RECORDS,
  INITIAL_LEAVE_REQUESTS,
  INITIAL_FOLLOW_UPS,
  INITIAL_FOLLOW_UP_RECALLS,
  INITIAL_PATIENT_COMM_PREFERENCES,
  INITIAL_PATIENT_CONSENTS,
  INITIAL_PATIENT_CONSENT_HISTORY,
  INITIAL_COMMUNICATION_HISTORY,
  DEMO_SEED_DOCUMENT_LABELS,
  INITIAL_PATIENT_DOCUMENTS,
  INITIAL_PATIENT_DOCUMENT_EVENTS,
  INITIAL_DIAGNOSTIC_TESTS,
  INITIAL_DIAGNOSTIC_PACKAGES,
  INITIAL_DIAGNOSTIC_ORDERS,
  INITIAL_DIAGNOSTIC_SAMPLES,
  INITIAL_DIAGNOSTIC_RESULTS,
  INITIAL_DIAGNOSTIC_QC_CONFIGS,
  INITIAL_DIAGNOSTIC_QC_RECORDS,
  INITIAL_CRITICAL_RESULT_ALERTS,
  INITIAL_CRITICAL_ESCALATION_POLICY,
  INITIAL_IMAGING_TESTS,
  INITIAL_IMAGING_ORDERS,
  INITIAL_IMAGING_APPOINTMENTS,
  INITIAL_IMAGING_REPORTS,
  INITIAL_SPECIALIST_DIRECTORY,
  INITIAL_CLINICAL_REFERRALS,
  INITIAL_CLINICAL_CARE_PLANS,
  INITIAL_PROCEDURE_CATALOGUE,
  INITIAL_CLINICAL_PROCEDURES,
  INITIAL_VACCINE_BATCHES,
  INITIAL_VACCINE_CATALOGUE,
  INITIAL_VACCINATION_RECORDS,
  INITIAL_FEEDBACK_CONFIG,
  INITIAL_COMPLAINT_CATEGORIES,
  INITIAL_COMPLAINT_ESCALATION_POLICIES,
  INITIAL_PATIENT_FEEDBACK,
  INITIAL_PATIENT_COMPLAINTS,
  INITIAL_CERTIFICATE_TEMPLATES,
  INITIAL_MEDICAL_CERTIFICATES,
  INITIAL_CERTIFICATE_VERIFICATIONS,
  INITIAL_EXTERNAL_RECORDS,
  INITIAL_PATIENT_ALLERGIES,
  INITIAL_ADRS,
  INITIAL_CHRONIC_CONDITIONS,
  INITIAL_MONITORING_PLANS,
  INITIAL_CHRONIC_REVIEWS,
  INITIAL_SELF_MEASUREMENTS,
} from '../data/mockData';
import {
  validateShiftOverlap,
  processStaffCheckIn,
  processStaffCheckOut,
  applyAttendanceCorrection,
  validateStaffLeaveRequest,
  isDoctorAvailableForAppointment,
} from '../lib/staffOperations';
import {
  cloneDefaultRolePermissions,
  normalizeRolePermissions,
} from '../lib/permissions';
import { createAuditLogRecord } from '../lib/auditLogger';
import {
  assertAdminActor,
  assertNoSelfDeactivation,
  assertNotLastAdminLoss,
  canUserPerformAction,
  sanitizeAdminPermissionsFloor,
  summarizePermissionChanges,
} from '../lib/staffGuards';
import {
  appendAuditLogInFirestore,
  appendBackupHistoryInFirestore,
  appendReportExportAuditInFirestore,
  createNotificationInFirestore,
  listAllStaff,
  listAuditLogsFromFirestore,
  listBackupHistoryFromFirestore,
  listNotificationsFromFirestore,
  listStaffInvitationsFromFirestore,
  listStaffMembersFromFirestore,
  loadClinicalConfigFromFirestore,
  loadClinicDefaultPreferencesFromFirestore,
  loadClinicSettingsFromFirestore,
  loadRolePermissionsFromFirestore,
  loadUserPreferencesFromFirestore,
  markNotificationReadInFirestore,
  queryAnalyticsWindowFromFirestore,
  saveClinicalConfigInFirestore,
  saveClinicDefaultPreferencesInFirestore,
  saveClinicSettingsInFirestore,
  saveRolePermissionsInFirestore,
  saveStaffInvitationInFirestore,
  saveStaffMemberInFirestore,
  saveUserPreferencesInFirestore,
  updateStaffRoleAndStatus,
  updateStaffBranchAssignment,
  updateStaffLabAuthorization,
  listPatientAccountsFromFirestore,
  listMyPatientLinkRequestsFromFirestore,
  listAllPatientLinkRequestsFromFirestore,
  submitPatientLinkRequestInFirestore,
  approvePatientLinkInFirestore,
  rejectPatientLinkInFirestore,
  updatePatientPortalAccessStatusInFirestore,
  loadPatientScopedWorkspaceFromFirestore,
  updateOwnPatientContactInFirestore,
  createPatientSlotAndAppointmentInFirestore,
  syncSlotLockFromStaffAppointment,
  requestAppointmentCancellationInFirestore,
  submitPatientCorrectionRequestInFirestore,
  listAllCorrectionRequestsFromFirestore,
  reviewCorrectionRequestInFirestore,
  savePatientCommPreferencesInFirestore,
  listPatientCommPreferencesForStaffFromFirestore,
  savePatientConsentChangeInFirestore,
  listPatientConsentsForStaffFromFirestore,
  listPatientConsentHistoryForStaffFromFirestore,
  createCommunicationHistoryInFirestore,
  listCommunicationHistoryFromFirestore,
  markCommunicationHistoryStatusInFirestore,
  correctCommunicationMetadataInFirestore,
  listPatientDocumentsForStaffFromFirestore,
  createPatientDocumentWithAuditInFirestore,
  updatePatientDocumentWithAuditInFirestore,
  appendDocumentAuditEventInFirestore,
  listDocumentAuditEventsForStaffFromFirestore,
  exportClinicCollectionsPaginatedFromFirestore,
  executeStagedRestoreBatchesInFirestore,
  listDiagnosticCatalogFromFirestore,
  upsertDiagnosticTestInFirestore,
  upsertDiagnosticPackageInFirestore,
  listDiagnosticOrdersFromFirestore,
  createDiagnosticOrderInFirestore,
  updateDiagnosticOrderInFirestore,
  listDiagnosticSamplesFromFirestore,
  upsertDiagnosticSampleWithOrderSyncInFirestore,
  listDiagnosticResultsFromFirestore,
  saveDiagnosticResultWithOrderSyncInFirestore,
  listDiagnosticQcConfigsFromFirestore,
  upsertDiagnosticQcConfigInFirestore,
  listDiagnosticQcRecordsFromFirestore,
  upsertDiagnosticQcRecordInFirestore,
  listCriticalResultAlertsFromFirestore,
  upsertCriticalResultAlertWithResultSyncInFirestore,
  loadLabSafetyPolicyFromFirestore,
  saveLabSafetyPolicyInFirestore,
  listImagingTestsFromFirestore,
  upsertImagingTestInFirestore,
  listImagingOrdersFromFirestore,
  createImagingOrderInFirestore,
  updateImagingOrderInFirestore,
  listImagingAppointmentsFromFirestore,
  upsertImagingAppointmentWithOrderSyncInFirestore,
  listImagingReportsFromFirestore,
  saveImagingReportWithOrderSyncInFirestore,
  listSpecialistDirectoryFromFirestore,
  upsertSpecialistDirectoryEntryInFirestore,
  listClinicalReferralsFromFirestore,
  createClinicalReferralInFirestore,
  updateClinicalReferralInFirestore,
  listClinicalCarePlansFromFirestore,
  createClinicalCarePlanInFirestore,
  updateClinicalCarePlanInFirestore,
  listClinicalProceduresFromFirestore,
  createClinicalProcedureInFirestore,
  updateClinicalProcedureInFirestore,
  listProcedureCatalogueFromFirestore,
  saveProcedureCatalogueItemInFirestore,
  listVaccineCatalogueFromFirestore,
  saveVaccineCatalogueItemInFirestore,
  listVaccinationRecordsFromFirestore,
  createVaccinationRecordInFirestore,
  updateVaccinationRecordInFirestore,
  administerVaccinationInFirestore,
  toggleBatchRecallOrQuarantineInFirestore,
  loadFeedbackConfigFromFirestore,
  saveFeedbackConfigInFirestore,
  listComplaintCategoriesFromFirestore,
  saveComplaintCategoryInFirestore,
  listComplaintEscalationPoliciesFromFirestore,
  saveComplaintEscalationPolicyInFirestore,
  listPatientFeedbackFromFirestore,
  savePatientFeedbackInFirestore,
  listPatientComplaintsFromFirestore,
  createPatientComplaintInFirestore,
  updatePatientComplaintInFirestore,
  listComplaintInternalNotesFromFirestore,
  createComplaintInternalNoteInFirestore,
  listCertificateTemplatesFromFirestore,
  saveCertificateTemplateInFirestore,
  listMedicalCertificatesFromFirestore,
  createMedicalCertificateDraftInFirestore,
  updateMedicalCertificateInFirestore,
  issueCertificateWithVerificationInFirestore,
  replaceCertificateWithVerificationInFirestore,
  revokeCertificateWithVerificationInFirestore,
  getCertificateVerificationFromFirestore,
  listExternalRecordsFromFirestore,
  createExternalRecordInFirestore,
  updateExternalRecordInFirestore,
  createPatientAllergyInFirestore,
  updatePatientAllergyInFirestore,
  listPatientAllergiesFromFirestore,
  createAdrInFirestore,
  updateAdrInFirestore,
  listAdrsFromFirestore,
  confirmAdrWithAllergyInFirestore,
  createChronicConditionInFirestore,
  updateChronicConditionInFirestore,
  listChronicConditionsFromFirestore,
  createMonitoringPlanInFirestore,
  updateMonitoringPlanInFirestore,
  listMonitoringPlansFromFirestore,
  createChronicReviewInFirestore,
  updateChronicReviewInFirestore,
  listChronicReviewsFromFirestore,
  createSelfMeasurementInFirestore,
  updateSelfMeasurementInFirestore,
  listSelfMeasurementsFromFirestore,
  CLINIC_ID,
} from '../lib/firestore';
import {
  ReferralActor,
  validateSpecialistDirectoryInput,
  buildClinicalReferralRecord,
  transitionReferralStatus,
  recordReferralOutcome as recordReferralOutcomeInDomain,
  attachDocumentToReferral,
  linkAppointmentToReferral,
  redactReferralForRole,
  filterReferralsForPatient,
} from '../lib/referrals';
import {
  CarePlanActor,
  buildClinicalCarePlanRecord,
  transitionCarePlanStatus,
  addCarePlanProgressUpdate,
  amendCarePlanRecord,
  filterCarePlansForPatient,
  redactCarePlanForRole,
} from '../lib/carePlans';
import {
  ProcedureActor,
  buildClinicalProcedureRecord,
  validateProcedureCatalogueItem,
  filterProceduresForPatient,
} from '../lib/procedures';
import {
  VaccinationActor,
  validateVaccineCatalogueItem,
  approveVaccineCatalogueItem as approveVaccineCatalogueItemDomain,
  buildVaccinationScheduleRecord,
  recordVaccinationConsentChange,
  updateVaccinationChecklistItem,
  updateVaccinationStatusHelper,
  rescheduleVaccinationRecordHelper,
  validateAndRecordAdministration,
  buildVaccinationStockDeduction,
  buildVaccinationBillingPayload,
  recommendNextVaccineDose,
  amendVaccinationRecord,
  filterVaccinationsForPatient,
} from '../lib/vaccinations';
import {
  ServiceQualityActor,
  DEFAULT_FEEDBACK_CONFIG,
  DEFAULT_COMPLAINT_CATEGORIES,
  DEFAULT_ESCALATION_POLICIES,
  validateFeedbackConfigInput,
  validateComplaintCategoryInput,
  validateEscalationPolicyInput,
  buildPatientFeedbackRecord,
  enableFeedbackCorrectionHelper,
  buildPatientComplaintRecord,
  assignComplaintHelper,
  addComplaintInternalNoteHelper,
  transitionComplaintStatusHelper,
  submitPatientClarificationHelper,
  escalateComplaintHelper,
  reopenComplaintHelper,
  filterFeedbackForPatient,
  filterComplaintsForPatient,
  filterComplaintsForStaff,
  sanitizeComplaintForPatient,
  canManageComplaints,
} from '../lib/serviceQuality';
import {
  CertificateActorContext,
  DEFAULT_CERTIFICATE_TEMPLATES,
  canConfigureCertificateTemplates,
  canDoctorApproveOrIssueCertificate,
  canActorViewCertificatesModule,
  canActorViewCertificateRecord,
  canPatientViewCertificate,
  filterCertificatesForPatient,
  filterCertificatesForStaff,
  validateCertificateTemplateInput,
  createCertificateDraftHelper,
  updateCertificateDraftHelper,
  approveCertificateHelper,
  finalizeCertificateIssuanceHelper,
  createReplacementCertificateHelper,
  revokeCertificateHelper,
  hashVerificationCode,
  buildCertificateVerificationRecord,
  checkVerificationThrottle,
  verifyCertificateLookup,
  generateCertificatePdfBytes,
} from '../lib/medicalCertificates';
import {
  validateExternalRecordFile,
  validateExternalRecordIntake,
  detectDuplicateExternalRecord,
  buildExternalRecordStorageKey,
  generateExternalRecordReference,
  buildExternalRecordHistoryEntry,
  claimRecordForReviewHelper,
  acceptExternalRecordHelper,
  rejectExternalRecordHelper,
  requestClarificationHelper,
  supersedeExternalRecordHelper,
  formatExternalRecordForTimeline,
  DoctorAcceptanceInput,
} from '../lib/externalRecords';
import {
  PHARMACOLOGICAL_INGREDIENT_MAPPINGS,
  INGREDIENT_MAPPING_LIMITATION_NOTICE,
  generateAllergyReference,
  generateAdrReference,
  buildAllergyHistoryEntry,
  buildAdrHistoryEntry,
  validateAllergyRecord,
  validateAdrRecord,
  checkPrescriptionAllergies,
  verifyAllergyHelper,
  ruleOutAllergyHelper,
  updateAllergyStatusHelper,
  reviewAdrHelper,
  sanitizeAllergyForPatientPortal,
  sanitizeAdrForPatientPortal,
} from '../lib/allergySafety';
import {
  ChronicCareActor,
  PortalChronicConditionView,
  PortalMonitoringPlanView,
  PortalChronicReviewView,
  formatChronicConditionReference,
  formatMonitoringPlanReference,
  formatChronicReviewReference,
  formatSelfMeasurementReference,
  createChronicConditionHelper,
  confirmChronicConditionHelper,
  updateChronicConditionHelper,
  closeChronicConditionHelper,
  createMonitoringPlanHelper,
  amendMonitoringPlanHelper,
  scheduleChronicReviewHelper,
  transitionChronicReviewHelper,
  createPatientSelfMeasurementHelper,
  addDoctorNoteToSelfMeasurementHelper,
  sanitizeChronicConditionForPortal,
  sanitizeMonitoringPlanForPortal,
  sanitizeChronicReviewForPortal,
  filterSelfMeasurementsForPatientPortal,
  buildChronicCareNotification,
} from '../lib/chronicDisease';
import {
  buildDemoSamplePdfBytes,
  buildDocumentAuditEvent,
  buildSafeStorageObjectKey,
  canPatientViewDocument,
  canRoleApproveDocumentForPatient,
  canRoleArchiveOrRestoreDocument,
  canRoleDownloadDocument,
  canRoleOpenPatientDocuments,
  canRoleSoftDeleteDocument,
  CloudflareR2DocumentStorageAdapter,
  computeBinarySha256Hex,
  DemoMemoryDocumentStorageAdapter,
  filterDocumentsForPatientPortal,
  filterDocumentsForStaffRole,
  findDuplicatePatientDocument,
  getConfiguredR2PresignEndpoint,
  getDocumentStorageRuntimeStatus,
  normalizeAccessClassificationForUpload,
  validateDocumentUploadCandidate,
  verifyDownloadedBytesIntegrity,
} from '../lib/patientDocuments';
import {
  buildAppointmentSlotId,
  buildDoctorDayScheduleId,
  buildPrivacySafePatientNotificationText,
  computeDoctorAvailableSlots,
  evaluateAppointmentCancellation,
  isConsultationApprovedForPatient,
  isRecordOwnedByPatient,
  isValidClinicDateString,
  normalizeAppointmentTime,
  validatePermittedContactUpdate,
  parseTimeToMinutes,
  buildQueueCounterId,
  isAppointmentTimeOverlapping,
  getAppointmentCoveredSlots,
  getAppointmentCoveredSlotIds,
  planAppointmentReschedule,
} from '../lib/patientPortal';
import {
  DEFAULT_APP_PREFERENCES,
  DEFAULT_CLINIC_SETTINGS,
  formatClinicCurrency,
  formatClinicDate,
  formatClinicDateTime,
  formatClinicTime,
  getTodayInTimezone,
  isSafeLogoUrl,
} from '../lib/clinicFormatting';
import {
  canUserViewNotification,
  createSafeNotification,
  isNotificationReadByUser,
  shouldSuppressDuplicateNotification,
} from '../lib/notifications';
import {
  assertCanTransitionFollowUpStatus,
  buildFollowUpReminderNotification,
  canRoleAccessFollowUpModule,
  canRoleCreateOrApproveFollowUp,
  canRoleRecordRecallAttempt,
  canRoleScheduleFromFollowUp,
  getPatientVisibleFollowUps,
  PatientPortalFollowUpView,
  validateAndBuildRecallAttempt,
  validateAndPrepareFollowUp,
} from '../lib/followUpCare';
import {
  applyCommunicationMetadataCorrection,
  buildCommunicationHistoryRecord,
  canRoleCorrectCommunicationMetadata,
  canRoleManageAnnouncements,
  canRoleViewCommunicationHistory,
  canRoleViewConsentStatus,
  createDefaultPatientCommunicationPreferences,
  evaluatePatientCommunicationEligibility,
  filterCommunicationHistoryForRole,
  getPatientConsentStatus,
  normalizePatientCommunicationPreferences,
  prepareConsentChange,
  validateSanitizedAnnouncement,
} from '../lib/communicationConsent';
import {
  assertBackupExportAuthorized,
  BACKUP_SCHEMA_VERSION,
  BackupManifest,
  buildSanitizedBackupBundle,
  computeSha256Hex,
  convertDatasetsToCsv,
  createBackupHistoryEntry,
  DEFAULT_KNOWN_OMISSIONS,
  IMMUTABLE_BACKUP_CATEGORIES,
  RecoveryVerificationReport,
  RestoreExistingIndex,
  RestoreExecutionProgress,
  RestoreExecutionSummary,
  RestoreValidationReport,
  runRecoveryVerificationSuite,
  validateRestoreBackupJson,
} from '../lib/backupManager';
import {
  assertActivePatientForEncounter,
  assertDoctorCanApprovePrescription,
  buildConsultationDocId,
  buildConsultationRevisionUpdate,
  buildPrescriptionRecordFromConsultation,
  buildSafePatientProfileUpdate,
  detectDuplicatePatient,
  generateNextPatientCode,
  resolvePrescriptionStatusForActor,
  stripConsultationPrescriptionsToVisit,
} from '../lib/medicalRecords';
import {
  buildDeterministicPharmacyDocId,
  computeRxDispensingStatus,
  evaluateReturnItemResaleEligibility,
  getPrescribedQuantity,
  selectFefoBatchAllocations,
  validateDirectPharmacySalePolicy,
  validateMedicineReturnAndReversal,
  validatePrescriptionDispensing,
} from '../lib/pharmacyIntegrity';
import {
  DEFAULT_BRANCH_ID,
  resolveRecordBranchId,
  canStaffAccessBranch,
  canDoctorAccessPatientCrossBranch,
  filterPatientVisitsForStaff,
  canDoctorServeBranch,
  validateAppointmentBranch,
  selectFefoBatchAllocationsForBranch,
  validateAndPlanStockTransfer,
  validateBranchBillingConsistency,
  computeBranchFinancialReport,
  computeBranchOperationalMetrics,
  generateBranchMigrationPreview,
  BranchFinancialSummary,
  BranchOperationalSummary,
  BranchMigrationPreview,
} from '../lib/branchIsolation';
import {
  LabActorContext,
  canActorCancelDiagnosticOrder,
  canActorCollectSample,
  canActorCreateClinicalDiagnosticOrder,
  canActorProcessLabResults,
  canActorVerifyDiagnosticResult,
  assertNotModifyingOwnLabPermissions,
  canActorConfigureLabQc,
  canActorRecordLabQc,
  canActorReviewLabQc,
  canActorFlagCriticalResult,
  canActorAcknowledgeCriticalResult,
  canActorEscalateCriticalAlert,
  redactDiagnosticResultForRole,
  validateDiagnosticTestInput,
  buildDiagnosticOrderRecord,
  buildSampleCollectionRecord,
  validateSampleForOrderProcessing,
  buildOrUpdateDiagnosticResultRecord,
  verifyDiagnosticResultByDoctor,
  amendVerifiedDiagnosticResult,
  filterReleasedLabResultsForPatient,
  validateDiagnosticOrderForBilling,
  normalizeQcConfigInput,
  buildDiagnosticQcRecord,
  reviewDiagnosticQcRecord,
  checkActiveQcSafetyForOrder,
  evaluateConfiguredCriticalRules,
  buildCriticalResultAlert,
  acknowledgeCriticalResultAlert,
  evaluateAndEscalateCriticalAlert,
} from '../lib/laboratory';
import {
  RadiologyActor,
  canManageImagingCatalog,
  validateImagingTestInput,
  buildImagingOrderRecord,
  cancelImagingOrder as cancelImagingOrderDomain,
  buildImagingAppointmentRecord,
  rescheduleImagingAppointment as rescheduleImagingAppointmentDomain,
  updateImagingAppointmentStatus as updateImagingAppointmentStatusDomain,
  transitionImagingOrderWorkflow,
  buildOrUpdateImagingReportDraft,
  verifyImagingReportByDoctor,
  amendVerifiedImagingReport,
  attachDocumentToImagingReport,
  filterImagingAppointmentsForPatient,
  filterReleasedImagingReportsForPatient,
  redactImagingOrderForRole,
  redactImagingReportForRole,
  validateImagingOrderForBilling,
} from '../lib/radiology';
import { useLanguage } from './LanguageContext';
import { useTheme } from './ThemeContext';

const DEFAULT_EXPENSE_POLICY: ExpenseApprovalPolicy = {
  autoApproveLimit: 1000,
  accountantLimit: 25000,
  allowReceptionistSubmit: true,
  allowPharmacistSubmit: true,
  allowDoctorSubmit: true,
};

const INITIAL_BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    code: 'MAIN',
    name: 'SmartCare Central Clinic',
    address: '102, Healthcare Plaza, MG Road, New Delhi',
    phone: '+91 11 2345 6789',
    email: 'main@smartcareclinic.com',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00 AM',
    closingHours: '08:00 PM',
    active: true,
    isDefault: true,
    updatedAt: '2026-03-01',
  },
  {
    id: 'branch-north',
    code: 'NORTH',
    name: 'SmartCare North OPD & Pharmacy',
    address: '45, Ring Road, Model Town, New Delhi',
    phone: '+91 11 8765 4321',
    email: 'north@smartcareclinic.com',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00 AM',
    closingHours: '06:00 PM',
    active: true,
    isDefault: false,
    updatedAt: '2026-03-01',
  },
];

const INITIAL_DEPARTMENTS: DepartmentSetting[] = [
  {
    id: 'dept-med',
    name: 'General Internal Medicine',
    code: 'MED',
    headDoctor: 'Dr. Rajesh Sharma',
    roomRange: 'Rooms 101–103',
    description: 'Adult outpatient consultations, chronic care & metabolic clinics',
    active: true,
    updatedAt: '2026-03-01',
  },
  {
    id: 'dept-ped',
    name: 'Pediatrics & Neonatology',
    code: 'PED',
    headDoctor: 'Dr. Sneha Kulkarni',
    roomRange: 'Rooms 104–105',
    description: 'Child outpatient care & routine immunization services',
    active: true,
    updatedAt: '2026-03-01',
  },
  {
    id: 'dept-pha',
    name: 'Pharmacy & Dispensary',
    code: 'PHA',
    headDoctor: 'Priya Nair',
    roomRange: 'Ground Floor Counter',
    description: 'Licensed OPD medicine dispensing and cold-chain inventory',
    active: true,
    updatedAt: '2026-03-01',
  },
  {
    id: 'dept-opd',
    name: 'Front Desk & Patient Triage',
    code: 'OPD',
    headDoctor: 'Amit Verma',
    roomRange: 'Reception Bay',
    description: 'Registration, queue tokens, and reception billing',
    active: true,
    updatedAt: '2026-03-01',
  },
];

const INITIAL_DOCTORS: DoctorSetting[] = [
  {
    id: 'doc-1',
    staffId: 'SC-EMP-101',
    name: 'Dr. Rajesh Sharma',
    qualification: 'MBBS, MD (Internal Medicine)',
    registrationNumber: 'MMC-2018-49210',
    specialization: 'Internal Medicine & Diabetology',
    department: 'General Internal Medicine',
    consultationFee: 600,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    workingHours: '09:00 AM - 02:00 PM',
    breakTime: '01:00 PM - 01:30 PM',
    slotDurationMinutes: 15,
    maxDailyCapacity: 40,
    roomNumber: 'Room 102',
    active: true,
    updatedAt: '2026-03-01',
  },
  {
    id: 'doc-2',
    staffId: 'SC-EMP-102',
    name: 'Dr. Sneha Kulkarni',
    qualification: 'MBBS, DNB (Pediatrics)',
    registrationNumber: 'MMC-2020-61408',
    specialization: 'Pediatrics & Neonatology',
    department: 'Pediatrics & Neonatology',
    consultationFee: 700,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    workingHours: '10:00 AM - 04:00 PM',
    breakTime: '01:30 PM - 02:00 PM',
    slotDurationMinutes: 20,
    maxDailyCapacity: 30,
    roomNumber: 'Room 104',
    active: true,
    updatedAt: '2026-03-01',
  },
];

const INITIAL_NOTIFICATIONS: AppNotification[] = [
  createSafeNotification({
    id: 'notif-init-1',
    recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
    title: 'Patient Waiting in OPD Queue',
    message: 'Token #2 checked in at reception for General Internal Medicine.',
    type: 'patient_waiting',
    category: 'appointments',
    relatedRecordId: 'apt-2',
    actionModule: 'appointments',
    priority: 'normal',
  }),
  createSafeNotification({
    id: 'notif-init-2',
    recipientRoles: ['Admin', 'Pharmacist'],
    title: 'Low Medicine Stock Alert',
    message: 'Azithromycin 500mg stock is below minimum reorder threshold.',
    type: 'low_stock',
    category: 'inventory',
    relatedRecordId: 'med-3',
    actionModule: 'pharmacy',
    priority: 'high',
  }),
  createSafeNotification({
    id: 'notif-init-3',
    recipientRoles: ['Admin', 'Pharmacist'],
    title: 'Medicine Expiry Warning',
    message: 'Batch lot expiring within 90 days requires FIFO review in inventory.',
    type: 'medicine_expiry',
    category: 'inventory',
    relatedRecordId: 'med-2',
    actionModule: 'medicineInventory',
    priority: 'normal',
  }),
  createSafeNotification({
    id: 'notif-init-4',
    recipientRoles: ['Admin', 'Accountant'],
    title: 'Pending Expense Approval',
    message: 'One clinic operating expense awaits Admin/Accountant authorization.',
    type: 'pending_expense_approval',
    category: 'approvals',
    relatedRecordId: 'exp-4',
    actionModule: 'expenses',
    priority: 'normal',
  }),
  createSafeNotification({
    id: 'notif-init-5',
    recipientRoles: ['Admin', 'Accountant'],
    title: 'Pending Supplier Balance Due',
    message: 'Apollo MedSolutions Pvt Ltd has an unpaid purchase invoice balance.',
    type: 'pending_supplier_payment',
    category: 'finance',
    relatedRecordId: 'pinv-1',
    actionModule: 'suppliers',
    priority: 'normal',
  }),
  createSafeNotification({
    id: 'notif-init-6',
    recipientRoles: ['Admin'],
    title: 'Pending Staff Authorization',
    message: 'A staff onboarding request is awaiting Admin role assignment.',
    type: 'pending_staff_approval',
    category: 'approvals',
    relatedRecordId: 'inv-staff-1',
    actionModule: 'staffRoles',
    priority: 'high',
  }),
];

export interface AuditLogOptions {
  targetId?: string;
  result?: AuditResult;
  reason?: string;
  metadata?: Record<string, unknown>;
}

interface DataContextType {
  patients: Patient[];
  medicines: Medicine[];
  medicineBatches: MedicineBatch[];
  dispensings: DispensingRecord[];
  stockMovements: StockMovementRecord[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  appointments: Appointment[];
  consultations: Consultation[];
  prescriptions: PrescriptionRecord[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  purchaseReceipts: PurchaseReceipt[];
  purchaseInvoices: PurchaseInvoice[];
  supplierPayments: SupplierPayment[];
  purchaseReturns: PurchaseReturn[];
  supplierLedger: SupplierLedgerEntry[];
  expenses: Expense[];
  expenseApprovals: ExpenseApproval[];
  expensePolicy: ExpenseApprovalPolicy;
  salaryPayments: SalaryPayment[];
  staff: StaffMember[];
  staffUsers: UserProfile[];
  staffInvitations: StaffInvitation[];
  dutySchedules: StaffDutySchedule[];
  attendanceRecords: StaffAttendanceRecord[];
  leaveRequests: StaffLeaveRequest[];
  addDutySchedule: (
    data: Omit<StaffDutySchedule, 'id' | 'createdAt'>
  ) => Promise<StaffDutySchedule>;
  cancelDutySchedule: (id: string, reason?: string) => Promise<void>;
  checkInStaffAttendance: (params?: {
    staffId?: string;
    checkInTime?: string;
  }) => Promise<StaffAttendanceRecord>;
  checkOutStaffAttendance: (params?: {
    staffId?: string;
    checkOutTime?: string;
  }) => Promise<StaffAttendanceRecord>;
  correctStaffAttendance: (params: {
    attendanceId: string;
    newCheckIn?: string;
    newCheckOut?: string;
    newStatus?: StaffAttendanceRecord['status'];
    reason: string;
  }) => Promise<StaffAttendanceRecord>;
  submitStaffLeaveRequest: (
    data: Omit<StaffLeaveRequest, 'id' | 'status' | 'appliedAt'>
  ) => Promise<StaffLeaveRequest>;
  reviewStaffLeaveRequest: (params: {
    leaveId: string;
    status: 'Approved' | 'Rejected' | 'Cancelled';
    reviewNotes?: string;
  }) => Promise<StaffLeaveRequest>;
  followUps: FollowUpRecommendation[];
  followUpRecalls: FollowUpRecallAttempt[];
  createFollowUpRecommendation: (params: {
    patientId: string;
    consultationId: string;
    department: string;
    recommendedDate: string;
    reason: string;
    doctorApproved?: boolean;
    idempotencyKey?: string;
  }) => Promise<FollowUpRecommendation>;
  scheduleAppointmentFromFollowUp: (params: {
    followUpId: string;
    doctorName: string;
    department: string;
    date: string;
    time: string;
    symptoms?: string;
    fee?: number;
    idempotencyKey?: string;
  }) => Promise<{ appointment: Appointment; followUp: FollowUpRecommendation }>;
  updateFollowUpStatus: (params: {
    followUpId: string;
    status: 'Completed' | 'Cancelled';
    cancellationReason?: string;
  }) => Promise<FollowUpRecommendation>;
  recordFollowUpRecallAttempt: (params: {
    followUpId: string;
    attemptDate: string;
    method: RecallMethod;
    outcome: RecallOutcome;
    internalNotes?: string;
    idempotencyKey?: string;
  }) => Promise<FollowUpRecallAttempt>;
  rolePermissions: RolePermissionsMatrix;
  auditLogs: AuditLog[];
  logAction: (
    action: string,
    module: string,
    details: string,
    user?: string,
    options?: AuditLogOptions
  ) => Promise<void>;
  logAccessDenied: (
    module: string,
    action: string,
    targetId?: string,
    reason?: string
  ) => Promise<void>;
  canPerform: (module: ClinicModuleId, action?: PermissionAction) => boolean;
  addStaffMember: (
    data: Omit<StaffMember, 'id' | 'employeeId' | 'createdAt' | 'updatedAt'> & {
      employeeId?: string;
    }
  ) => Promise<StaffMember>;
  updateStaffMember: (id: string, updates: Partial<StaffMember>) => Promise<void>;
  deactivateStaffMember: (id: string, reason: string) => Promise<void>;
  reactivateStaffMember: (id: string, reason: string) => Promise<void>;
  inviteStaffMember: (data: {
    name: string;
    email: string;
    phone: string;
    department: string;
    designation: string;
    intendedRole: StaffRole;
    notes?: string;
  }) => Promise<StaffInvitation>;
  revokeStaffInvitation: (id: string, reason?: string) => Promise<void>;
  authorizePendingUser: (
    uid: string,
    approvedRole: StaffRole,
    decision: 'active' | 'rejected',
    reason?: string
  ) => Promise<void>;
  updateRolePermissions: (
    targetRole: StaffRole,
    updatedModules: RoleModulePermissions,
    reason?: string
  ) => Promise<void>;
  addPatient: (
    patient: Omit<Patient, 'id' | 'patientId' | 'registrationDate' | 'lastVisit'> & {
      idempotencyKey?: string;
    }
  ) => Promise<Patient>;
  updatePatientProfile: (patientDocId: string, updates: Partial<Patient>) => Promise<Patient>;
  archivePatient: (patientDocId: string, reason?: string) => Promise<Patient>;
  reactivatePatient: (patientDocId: string, reason?: string) => Promise<Patient>;
  checkDuplicatePatient: (phone: string, name: string, patientId?: string) => Patient | null;
  addPatientVisit: (
    visit: Omit<Consultation, 'id' | 'date'> & { idempotencyKey?: string }
  ) => Promise<Consultation>;
  addMedicine: (
    med: Omit<Medicine, 'id'> & { idempotencyKey?: string }
  ) => Promise<Medicine>;
  adjustMedicineStock: (
    id: string,
    amount: number,
    reason?: string,
    branchId?: string
  ) => Promise<void>;
  dispensePrescription: (params: {
    prescriptionId: string;
    lines: Array<{
      prescriptionItemIndex: number;
      medicineId: string;
      quantity: number;
    }>;
    createInvoice?: boolean;
    includeConsultationFee?: boolean;
    consultationFee?: number;
    doctorName?: string;
    paymentMode?: PaymentMode;
    paidAmount?: number;
    discountAmount?: number;
    notes?: string;
    branchId?: string;
    idempotencyKey?: string;
  }) => Promise<{
    dispensing: DispensingRecord;
    invoice?: Invoice;
    payment?: PaymentRecord;
  }>;
  addInvoice: (
    invoice: Omit<Invoice, 'id' | 'invoiceNumber' | 'date' | 'time'> & {
      overrideReason?: string;
      allowCrossBranch?: boolean;
      idempotencyKey?: string;
    }
  ) => Promise<Invoice>;
  cancelInvoice: (invoiceId: string, reason: string) => Promise<void>;
  recordInvoicePayment: (
    invoiceId: string,
    amount: number,
    paymentMode: Exclude<PaymentMode, 'Pending'>,
    transactionRef?: string,
    collectedBy?: string,
    notes?: string,
    idempotencyKey?: string
  ) => Promise<PaymentRecord>;
  createBillingRefund: (
    data: Omit<BillingRefund, 'id' | 'refundNumber' | 'date' | 'status'> & {
      returnItems?: Array<{
        invoiceItemIndex: number;
        quantity: number;
        condition: MedicineReturnCondition;
      }>;
      idempotencyKey?: string;
    },
    autoApprove?: boolean
  ) => Promise<BillingRefund>;
  reviewBillingRefund: (
    refundId: string,
    decision: 'Approved' | 'Rejected',
    actorName: string,
    notes?: string
  ) => Promise<void>;
  bookAppointment: (
    apt: Omit<Appointment, 'id' | 'tokenNumber' | 'status'> & { idempotencyKey?: string }
  ) => Promise<Appointment>;
  updateAppointmentStatus: (id: string, status: Appointment['status']) => Promise<void>;
  rescheduleAppointment: (
    appointmentId: string,
    newDate: string,
    newTime: string,
    reason?: string,
    newDoctorName?: string,
    newDoctorId?: string,
    rescheduleKey?: string,
    newBranchId?: string
  ) => Promise<Appointment>;
  addConsultation: (
    cons: Omit<Consultation, 'id' | 'date'> & {
      idempotencyKey?: string;
      allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
    }
  ) => Promise<Consultation>;
  updateConsultationRecord: (
    consultationId: string,
    updates: {
      vitals?: Consultation['vitals'];
      chiefComplaints?: string;
      diagnosis?: string;
      clinicalNotes?: string;
      followUpDays?: number;
      prescriptions?: Consultation['prescriptions'];
      prescriptionStatus?: PrescriptionApprovalStatus;
      allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
    },
    editReason: string
  ) => Promise<Consultation>;
  addExpense: (exp: Omit<Expense, 'id' | 'date'>, actorRole?: string) => Promise<Expense>;
  updateDraftExpense: (
    id: string,
    updates: Partial<Expense>,
    actorName: string,
    actorRole: string
  ) => Promise<void>;
  transitionExpenseStatus: (
    id: string,
    newStatus: ExpenseStatus,
    actorName: string,
    actorRole: string,
    reason?: string
  ) => Promise<void>;
  updateExpensePolicy: (policy: ExpenseApprovalPolicy, actorName: string) => Promise<void>;
  addSalaryPayment: (
    data: Omit<SalaryPayment, 'id' | 'paymentId' | 'netAmount' | 'createdAt'>
  ) => Promise<SalaryPayment>;
  updateReconciliationVerification: (
    sourceType:
      | 'Patient Payment'
      | 'Patient Refund'
      | 'Supplier Payment'
      | 'Operating Expense'
      | 'Staff Salary',
    sourceId: string,
    status: VerificationStatus,
    verifiedBy: string,
    bankRef?: string
  ) => Promise<void>;
  addSupplier: (
    sup: Omit<Supplier, 'id' | 'supplierId' | 'balanceDue' | 'createdAt' | 'updatedAt'>
  ) => Promise<Supplier>;
  updateSupplier: (id: string, data: Partial<Supplier>) => Promise<void>;
  addPurchaseOrder: (
    po: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'date' | 'status'>
  ) => Promise<PurchaseOrder>;
  updatePOStatus: (id: string, status: POStatus) => Promise<void>;
  receiveGoods: (
    poId: string,
    receiptData: Omit<PurchaseReceipt, 'id' | 'receiptNumber'>
  ) => Promise<PurchaseReceipt>;
  addSupplierPayment: (
    payData: Omit<SupplierPayment, 'id' | 'paymentId' | 'date'>
  ) => Promise<SupplierPayment>;
  addPurchaseReturn: (
    retData: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'date'>
  ) => Promise<PurchaseReturn>;
  lowStockMedicines: Medicine[];
  expiringMedicines: Medicine[];
  unreadAlertsCount: number;
  clinicSettings: ClinicSettings;
  branches: ClinicBranch[];
  activeBranchId: string;
  activeBranch: ClinicBranch | undefined;
  setActiveBranchId: (id: string) => void;
  departments: DepartmentSetting[];
  doctors: DoctorSetting[];
  clinicDefaultPreferences: AppPreferences;
  userPreferences: AppPreferences;
  notifications: AppNotification[];
  visibleNotifications: AppNotification[];
  unreadNotificationsCount: number;
  backupHistory: BackupRecord[];
  updateClinicSettings: (updates: ClinicSettings) => Promise<void>;
  saveDepartmentsAndDoctors: (
    nextDepts: DepartmentSetting[],
    nextDoctors: DoctorSetting[]
  ) => Promise<void>;
  saveBranches: (nextBranches: ClinicBranch[]) => Promise<void>;
  stockTransfers: BranchStockTransfer[];
  transferBranchStock: (params: {
    sourceBranchId: string;
    destinationBranchId: string;
    medicineId: string;
    batchNumber: string;
    quantity: number;
    reason?: string;
    idempotencyKey?: string;
  }) => Promise<BranchStockTransfer>;
  getBranchFinancialReport: (branchId?: string) => {
    summaries: BranchFinancialSummary[];
    consolidated: BranchFinancialSummary;
  };
  getBranchOperationalReport: (branchId?: string) => {
    summaries: BranchOperationalSummary[];
    consolidated: BranchOperationalSummary;
  };
  getBranchMigrationPreview: (defaultBranchId?: string) => BranchMigrationPreview;
  requestCrossBranchClinicalAccess: (
    patientId: string,
    recordBranchId: string
  ) => Promise<{ allowed: boolean; reason: string }>;
  updateUserPreferences: (
    prefs: AppPreferences,
    applyAsClinicDefault?: boolean
  ) => Promise<void>;
  createNotification: (params: {
    recipientUid?: string;
    recipientPatientId?: string;
    recipientRoles?: StaffRole[];
    title: string;
    message: string;
    type: NotificationType;
    category: NotificationCategory;
    relatedRecordId?: string;
    actionModule?: ClinicModuleId;
    priority?: 'normal' | 'high';
    dedupKey?: string;
    isEssentialSecurity?: boolean;
  }) => Promise<AppNotification>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  isNotificationRead: (notif: AppNotification) => boolean;
  exportClinicBackup: (
    categories: BackupCategory[],
    format: BackupFileFormat,
    onProgress?: (label: string, completed: number, total: number) => void
  ) => Promise<{
    record: BackupRecord;
    content: string;
    filename: string;
    manifest?: BackupManifest;
  }>;
  validateRestoreBundle: (rawJson: string) => Promise<RestoreValidationReport>;
  applyValidatedRestore: (
    report: RestoreValidationReport,
    confirmationText: string,
    onProgress?: (progress: RestoreExecutionProgress) => void
  ) => Promise<RestoreExecutionSummary>;
  runSafeRecoveryVerification: () => Promise<RecoveryVerificationReport>;
  formatDate: (input: string | Date) => string;
  formatTime: (input: string | Date) => string;
  formatDateTime: (input: string | Date) => string;
  formatCurrency: (amount: number) => string;
  getClinicToday: () => string;
  isFirebaseLive: boolean;
  isDemoMode: boolean;
  isOffline: boolean;
  isSyncing: boolean;
  refreshFromFirestore: () => Promise<void>;
  syncBoundedAnalyticsWindow: (startDate: string, endDate: string) => Promise<void>;
  recordReportExportAudit: (params: {
    reportId: BiReportId;
    reportTitle: string;
    format: 'CSV' | 'PDF_PRINT';
    dateRangeLabel: string;
    rowCount: number;
  }) => Promise<void>;
  // Phase 13: Patient Portal & Staff Verification Workflows
  patientAccounts: PatientAccount[];
  patientLinkRequests: PatientLinkRequest[];
  patientCorrectionRequests: PatientCorrectionRequest[];
  appointmentSlots: AppointmentSlotRecord[];
  myPatientRecord: Patient | null;
  patientScopedAppointments: Appointment[];
  patientScopedConsultations: Consultation[];
  patientScopedInvoices: Invoice[];
  patientScopedPayments: PaymentRecord[];
  patientScopedRefunds: BillingRefund[];
  patientScopedNotifications: AppNotification[];
  patientScopedFollowUps: PatientPortalFollowUpView[];
  patientLoading: boolean;
  submitPatientLinkRequest: (params: {
    claimedPatientCode?: string;
    claimedName: string;
    claimedPhone: string;
    claimedDobOrAge?: string;
    notes?: string;
  }) => Promise<PatientLinkRequest>;
  approvePatientLinkRequest: (
    requestId: string,
    patientDocId: string,
    reviewNotes?: string
  ) => Promise<void>;
  rejectPatientLinkRequest: (requestId: string, reason: string) => Promise<void>;
  updatePatientPortalAccess: (
    patientUid: string,
    status: 'active' | 'suspended' | 'unlinked',
    reason?: string
  ) => Promise<void>;
  updateOwnPatientContact: (updates: {
    phone: string;
    address: string;
    emergencyContact: { name: string; relationship: string; phone: string };
  }) => Promise<void>;
  submitPatientCorrectionRequest: (params: {
    fieldName: PatientCorrectionRequest['fieldName'];
    currentValue?: string;
    requestedValue: string;
    reason: string;
  }) => Promise<PatientCorrectionRequest>;
  reviewPatientCorrectionRequest: (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    reviewNotes: string
  ) => Promise<void>;
  bookPatientPortalAppointment: (params: {
    doctorName: string;
    department: string;
    date: string;
    time: string;
    type: Appointment['type'];
    symptoms: string;
    idempotencyKey?: string;
  }) => Promise<Appointment>;
  bookFollowUpFromPatientPortal: (params: {
    followUpId: string;
    date: string;
    time: string;
    idempotencyKey?: string;
  }) => Promise<{ appointment: Appointment; followUp: PatientPortalFollowUpView }>;
  requestPatientAppointmentCancellation: (
    appointmentId: string,
    reason: string
  ) => Promise<void>;
  setConsultationApprovalStatus: (
    consultationId: string,
    status: PrescriptionApprovalStatus,
    allergyWarningAcknowledgement?: AllergyWarningAcknowledgement
  ) => Promise<void>;
  markPatientNotificationRead: (notifId: string) => Promise<void>;
  markAllPatientNotificationsRead: () => Promise<void>;
  refreshPatientWorkspace: () => Promise<void>;
  // Phase 29: Patient Communication, Consent & Notification Preferences
  patientCommPreferencesList: PatientCommunicationPreferences[];
  myPatientCommPreferences: PatientCommunicationPreferences | null;
  patientConsents: PatientConsentRecord[];
  patientConsentHistory: PatientConsentHistoryEntry[];
  communicationHistory: CommunicationHistoryRecord[];
  visibleCommunicationHistory: CommunicationHistoryRecord[];
  updatePatientCommunicationPreferences: (
    updates: Partial<
      Pick<
        PatientCommunicationPreferences,
        | 'appointmentReminders'
        | 'followUpReminders'
        | 'prescriptionReady'
        | 'billingAndPayment'
        | 'generalAnnouncements'
      >
    >
  ) => Promise<PatientCommunicationPreferences>;
  recordPatientConsentChange: (params: {
    patientUid: string;
    patientDocId: string;
    patientCode?: string;
    patientName: string;
    purpose: ConsentPurpose;
    channel: ConsentChannel;
    action: ConsentStatus;
    notes?: string;
  }) => Promise<{ record: PatientConsentRecord; historyEntry: PatientConsentHistoryEntry }>;
  sendPatientAnnouncement: (params: {
    title: string;
    message: string;
    targetPatientUid?: string;
    priority?: 'normal' | 'high';
    dedupKey?: string;
  }) => Promise<{
    sentCount: number;
    suppressedCount: number;
    duplicateSkippedCount: number;
  }>;
  correctCommunicationHistoryMetadata: (params: {
    commId: string;
    field: 'deliveryStatus' | 'notes';
    newValue: string;
    reason: string;
  }) => Promise<CommunicationHistoryRecord>;
  // Phase 30: Patient Document Management, Attachments & Secure File Access
  patientDocuments: PatientDocumentRecord[];
  patientDocumentEvents: PatientDocumentAuditEvent[];
  patientScopedDocuments: PatientDocumentRecord[];
  documentStorageStatus: DocumentStorageRuntimeStatus;
  uploadPatientDocument: (params: {
    patientId: string;
    consultationId?: string;
    category: DocumentCategory;
    accessClassification: DocumentAccessClassification;
    patientApproved?: boolean;
    file?: File;
    filename?: string;
    mimeType?: string;
    bytes?: Uint8Array;
    notes?: string;
    idempotencyKey?: string;
  }) => Promise<{ document: PatientDocumentRecord; deduplicated?: boolean }>;
  downloadPatientDocument: (documentId: string) => Promise<{
    bytes: Uint8Array;
    filename: string;
    mimeType: string;
    sha256Verified: boolean;
    record: PatientDocumentRecord;
  }>;
  setPatientDocumentApproval: (params: {
    documentId: string;
    approved: boolean;
    reason?: string;
  }) => Promise<PatientDocumentRecord>;
  archivePatientDocument: (params: {
    documentId: string;
    reason: string;
  }) => Promise<PatientDocumentRecord>;
  restorePatientDocument: (params: {
    documentId: string;
    reason: string;
  }) => Promise<PatientDocumentRecord>;
  softDeletePatientDocument: (params: {
    documentId: string;
    reason: string;
  }) => Promise<PatientDocumentRecord>;
  recordDocumentViewEvent: (documentId: string) => Promise<void>;
  // Phase 34: Laboratory & Diagnostic Test Management
  diagnosticTests: DiagnosticTestCatalogItem[];
  diagnosticPackages: DiagnosticTestPackage[];
  diagnosticOrders: DiagnosticOrder[];
  diagnosticSamples: DiagnosticSample[];
  diagnosticResults: DiagnosticResultRecord[];
  patientScopedLabResults: DiagnosticResultRecord[];
  // Phase 35: Lab Quality Control, Critical Results & Diagnostic Safety
  diagnosticQcConfigs: DiagnosticQcConfig[];
  diagnosticQcRecords: DiagnosticQcRecord[];
  diagnosticCriticalAlerts: CriticalResultAlert[];
  criticalEscalationPolicy: CriticalEscalationPolicy;
  saveDiagnosticTest: (
    data: Omit<DiagnosticTestCatalogItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<DiagnosticTestCatalogItem>;
  saveDiagnosticPackage: (
    data: Omit<DiagnosticTestPackage, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<DiagnosticTestPackage>;
  createDiagnosticOrder: (params: {
    patientId: string;
    consultationId: string;
    selectedTestIds: string[];
    selectedPackageIds?: string[];
    clinicalReason: string;
    priority: DiagnosticOrderPriority;
    orderingBranchId?: string;
    performingBranchId?: string;
    crossBranchAuthorized?: boolean;
    idempotencyKey?: string;
  }) => Promise<DiagnosticOrder>;
  cancelDiagnosticOrder: (params: { orderId: string; reason: string }) => Promise<DiagnosticOrder>;
  collectDiagnosticSample: (params: {
    orderId: string;
    sampleType: DiagnosticSampleType;
    collectionStatus?: DiagnosticSampleStatus;
    notes?: string;
    sampleWindowHours?: number;
    expiresAt?: string;
    recollectionOfSampleId?: string;
    idempotencyKey?: string;
  }) => Promise<DiagnosticSample>;
  updateDiagnosticSampleStatus: (params: {
    sampleId: string;
    status: DiagnosticSampleStatus;
    notes: string;
  }) => Promise<DiagnosticSample>;
  saveDiagnosticLabResult: (params: {
    orderId: string;
    sampleId: string;
    processingStatus: LabProcessingStatus;
    rawEntries: Array<{
      testId: string;
      testCode: string;
      testName: string;
      parameterId: string;
      parameterName: string;
      value: string;
      unit?: string;
    }>;
    internalLabNotes?: string;
    reportSummaryNotes?: string;
    criticalFlag?: {
      criticalBasis: CriticalBasis;
      clinicalJustification: string;
    };
  }) => Promise<DiagnosticResultRecord>;
  verifyDiagnosticResult: (params: {
    resultId: string;
    releaseToPatient?: boolean;
  }) => Promise<DiagnosticResultRecord>;
  amendDiagnosticResult: (params: {
    resultId: string;
    updatedEntries: Array<{
      testId: string;
      testCode: string;
      testName: string;
      parameterId: string;
      parameterName: string;
      value: string;
      unit?: string;
    }>;
    reason: string;
    reportSummaryNotes?: string;
    reverifyImmediately?: boolean;
  }) => Promise<DiagnosticResultRecord>;
  releaseDiagnosticResultToPatient: (params: {
    resultId: string;
    released: boolean;
  }) => Promise<DiagnosticResultRecord>;
  saveDiagnosticQcConfig: (
    data: Omit<
      DiagnosticQcConfig,
      'id' | 'configuredByUid' | 'configuredByName' | 'configuredByRole' | 'configuredAt' | 'updatedAt'
    > & { id?: string }
  ) => Promise<DiagnosticQcConfig>;
  recordDiagnosticQc: (params: {
    qcConfigId: string;
    branchId: string;
    qcResult: string;
    unit?: string;
    manualStatus?: QcReviewStatus;
    failureReason?: string;
    correctiveAction?: string;
    blocksTestProcessing?: boolean;
  }) => Promise<DiagnosticQcRecord>;
  reviewDiagnosticQc: (params: {
    qcRecordId: string;
    newStatus: QcReviewStatus;
    failureReason?: string;
    correctiveAction?: string;
    blocksTestProcessing?: boolean;
    notes?: string;
  }) => Promise<DiagnosticQcRecord>;
  flagCriticalDiagnosticResult: (params: {
    resultId: string;
    criticalBasis: CriticalBasis;
    clinicalJustification: string;
  }) => Promise<CriticalResultAlert>;
  acknowledgeCriticalResult: (params: {
    alertId: string;
    acknowledgementNotes?: string;
  }) => Promise<CriticalResultAlert>;
  escalateCriticalResult: (params: {
    alertId: string;
    forceManualEscalation?: boolean;
    escalationReason?: string;
  }) => Promise<CriticalResultAlert>;
  saveCriticalEscalationPolicy: (
    policy: Omit<
      CriticalEscalationPolicy,
      'configuredByUid' | 'configuredByName' | 'configuredAt' | 'updatedAt'
    >
  ) => Promise<CriticalEscalationPolicy>;
  // Phase 36: Radiology & Imaging Management
  imagingTests: ImagingTestCatalogItem[];
  imagingOrders: ImagingOrder[];
  imagingAppointments: ImagingAppointment[];
  imagingReports: ImagingReportRecord[];
  patientScopedImagingAppointments: ImagingAppointment[];
  patientScopedImagingReports: ImagingReportRecord[];
  // Phase 37: Telemedicine & Virtual Consultation Management
  telemedicineSessions: TelemedicineSessionRecord[];
  telemedicineConsents: TelemedicineConsentRecord[];
  addTelemedicineConsent: (record: TelemedicineConsentRecord) => void;
  addTelemedicineSession: (session: TelemedicineSessionRecord) => void;
  updateTelemedicineSession: (session: TelemedicineSessionRecord) => void;
  saveImagingTest: (
    data: Omit<ImagingTestCatalogItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<ImagingTestCatalogItem>;
  createImagingOrder: (params: {
    patientId: string;
    consultationId: string;
    selectedTestIds: string[];
    clinicalIndication: string;
    priority: ImagingOrderPriority;
    orderingBranchId?: string;
    performingBranchId?: string;
    assignedFacility?: string;
    crossBranchAuthorized?: boolean;
    idempotencyKey?: string;
  }) => Promise<ImagingOrder>;
  cancelImagingOrder: (params: { orderId: string; reason: string }) => Promise<ImagingOrder>;
  scheduleImagingAppointment: (params: {
    orderId: string;
    scheduledDate: string;
    scheduledTime: string;
    durationMinutes?: number;
    roomOrUnit?: string;
    confirmImmediately?: boolean;
    notes?: string;
    idempotencyKey?: string;
  }) => Promise<ImagingAppointment>;
  rescheduleImagingAppointment: (params: {
    appointmentId: string;
    newDate: string;
    newTime: string;
    durationMinutes?: number;
    roomOrUnit?: string;
    reason: string;
  }) => Promise<ImagingAppointment>;
  updateImagingAppointmentStatus: (params: {
    appointmentId: string;
    nextStatus: 'Confirmed' | 'Cancelled';
    reason?: string;
  }) => Promise<ImagingAppointment>;
  advanceImagingWorkflow: (params: {
    orderId: string;
    nextStatus: ImagingWorkflowStatus;
    notes?: string;
  }) => Promise<ImagingOrder>;
  saveImagingReportDraft: (params: {
    orderId: string;
    findings: string;
    impression: string;
    internalTechnologistNotes?: string;
  }) => Promise<ImagingReportRecord>;
  verifyImagingReport: (params: {
    reportId: string;
    releaseToPatient: boolean;
  }) => Promise<ImagingReportRecord>;
  amendImagingReport: (params: {
    reportId: string;
    findings: string;
    impression: string;
    amendmentReason: string;
    reverifyAndKeepRelease?: boolean;
  }) => Promise<ImagingReportRecord>;
  attachImagingReportDocument: (params: {
    reportId: string;
    file: File;
    patientApproved?: boolean;
    notes?: string;
  }) => Promise<ImagingReportRecord>;
  // Phase 38: Clinical Referrals & Specialist Directory
  specialists: SpecialistDirectoryEntry[];
  referrals: ClinicalReferralRecord[];
  patientScopedReferrals: ClinicalReferralRecord[];
  saveSpecialistDirectoryEntry: (
    entry: Omit<SpecialistDirectoryEntry, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => Promise<SpecialistDirectoryEntry>;
  createReferral: (params: {
    patientId: string;
    consultationId?: string;
    destinationType?: 'Internal Specialist' | 'External Specialist' | 'Department' | 'External Facility';
    specialistId?: string;
    destinationDepartment: string;
    destinationFacilityName?: string;
    destinationBranchId?: string;
    clinicalReason: string;
    priority: ReferralPriority;
    requestedService: string;
    followUpInstructions?: string;
    idempotencyKey?: string;
    autoApprove?: boolean;
    allowDuplicateRepeatReferral?: boolean;
  }) => Promise<ClinicalReferralRecord>;
  updateReferralStatus: (params: {
    referralId: string;
    nextStatus: ReferralStatus;
    reason?: string;
    notes?: string;
  }) => Promise<ClinicalReferralRecord>;
  attachReferralDocument: (params: {
    referralId: string;
    documentId: string;
    isApprovedForSharing: boolean;
  }) => Promise<ClinicalReferralRecord>;
  linkReferralAppointment: (params: {
    referralId: string;
    appointmentId: string;
    scheduledDate?: string;
    scheduledTime?: string;
  }) => Promise<ClinicalReferralRecord>;
  recordReferralOutcome: (params: {
    referralId: string;
    specialistResponse?: string;
    summary: string;
    recommendations: string;
    followUpPlan: string;
    completionNotes?: string;
  }) => Promise<ClinicalReferralRecord>;
  // Phase 39: Clinical Care Plans
  carePlans: ClinicalCarePlanRecord[];
  patientScopedCarePlans: ClinicalCarePlanRecord[];
  saveCarePlan: (params: {
    patientId: string;
    consultationId: string;
    creationDate: string;
    plannedReviewDate: string;
    objectives: Array<{ title: string; description: string; targetDate?: string; status?: CarePlanObjectiveStatus }>;
    careInstructions: string;
    lifestyleGuidance: string;
    plannedProcedures?: string[];
    reviewMilestones?: string[];
    linkedPrescriptionIds?: string[];
    linkedAppointmentIds?: string[];
    initialStatus?: CarePlanStatus;
    idempotencyKey?: string;
    allowDuplicatePlan?: boolean;
  }) => Promise<ClinicalCarePlanRecord>;
  updateCarePlanStatus: (params: {
    carePlanId: string;
    nextStatus: CarePlanStatus;
    reason?: string;
    notes?: string;
  }) => Promise<ClinicalCarePlanRecord>;
  addCarePlanProgress: (params: {
    carePlanId: string;
    goalProgressSummary: string;
    completionStatus: CarePlanProgressRecord['completionStatus'];
    reviewNotes: string;
  }) => Promise<ClinicalCarePlanRecord>;
  amendCarePlan: (params: {
    carePlanId: string;
    updates: Partial<Pick<ClinicalCarePlanRecord, 'careInstructions' | 'lifestyleGuidance' | 'objectives' | 'plannedProcedures' | 'reviewMilestones' | 'plannedReviewDate'>>;
    changeReason: string;
  }) => Promise<ClinicalCarePlanRecord>;
  // Phase 40: Clinical Procedures & Minor Surgery
  procedures: ClinicalProcedureRecord[];
  patientScopedProcedures: ClinicalProcedureRecord[];
  procedureCatalogue: ProcedureCatalogueItem[];
  saveProcedureCatalogueItem: (item: ProcedureCatalogueItem) => Promise<void>;
  scheduleClinicalProcedure: (params: {
    procedureNumber: string;
    patientId: string;
    catalogueItemId: string;
    scheduledDateTime: string;
    department: string;
    consultationId?: string;
    branchId?: string;
  }) => Promise<ClinicalProcedureRecord>;
  approveClinicalProcedure: (procedureId: string) => Promise<ClinicalProcedureRecord>;
  updateProcedureChecklist: (params: {
    procedureId: string;
    checklistId: string;
    completed: boolean;
  }) => Promise<ClinicalProcedureRecord>;
  updateProcedureConsent: (params: {
    procedureId: string;
    consentObtained: boolean;
  }) => Promise<ClinicalProcedureRecord>;
  documentProcedure: (params: {
    procedureId: string;
    clinicalNotes: string;
    outcome: string;
    complications?: string;
    postProcedureInstructions: string;
    followUpRecommendations?: string;
  }) => Promise<ClinicalProcedureRecord>;
  updateProcedureStatus: (params: {
    procedureId: string;
    newStatus: ProcedureStatus;
    reason?: string;
  }) => Promise<ClinicalProcedureRecord>;
  rescheduleClinicalProcedure: (params: {
    procedureId: string;
    newDateTime: string;
    reason: string;
  }) => Promise<ClinicalProcedureRecord>;
  // Phase 41: Vaccination & Immunization Management
  vaccineCatalogue: VaccineCatalogueItem[];
  vaccinationRecords: VaccinationRecord[];
  patientScopedVaccinations: VaccinationRecord[];
  saveVaccineCatalogueItem: (item: VaccineCatalogueItem) => Promise<VaccineCatalogueItem>;
  approveVaccineCatalogueItem: (itemId: string) => Promise<VaccineCatalogueItem>;
  scheduleVaccination: (params: {
    patientId: string;
    catalogueItemId: string;
    doseNumber: number;
    scheduledDateTime: string;
    doctorId?: string;
    doctorName?: string;
    linkedAppointmentId?: string;
    branchId?: string;
    idempotencyKey?: string;
  }) => Promise<VaccinationRecord>;
  recordVaccinationConsent: (params: {
    recordId: string;
    action: 'Granted' | 'Withdrawn';
    acknowledgedBy: string;
    relationship: 'Self' | 'Parent' | 'Guardian';
    notes?: string;
  }) => Promise<VaccinationRecord>;
  updateVaccinationChecklist: (params: {
    recordId: string;
    itemId: string;
    verified: boolean;
    notes?: string;
  }) => Promise<VaccinationRecord>;
  administerVaccination: (params: {
    recordId: string;
    batchId: string;
    doctorAuthorizerUid?: string;
    administrationSite: string;
    route?: VaccineAdministrationRoute;
    doseVolumeMl?: string;
    screeningObservations: string;
    clinicalNotes?: string;
  }) => Promise<VaccinationRecord>;
  recommendNextDose: (params: {
    recordId: string;
    recommendedDate: string;
    notes?: string;
  }) => Promise<VaccinationRecord>;
  updateVaccinationStatus: (params: {
    recordId: string;
    nextStatus: 'Confirmed' | 'Missed' | 'Cancelled';
    reason?: string;
  }) => Promise<VaccinationRecord>;
  rescheduleVaccination: (params: {
    recordId: string;
    newScheduledDateTime: string;
    doctorId?: string;
    doctorName?: string;
  }) => Promise<VaccinationRecord>;
  amendVaccination: (params: {
    recordId: string;
    reason: string;
    newStatus?: VaccinationDoseStatus;
    clinicalNotes?: string;
  }) => Promise<VaccinationRecord>;
  billVaccinationRecord: (params: {
    recordId: string;
    paymentMode: PaymentMode;
    paidAmount?: number;
    discountAmount?: number;
    notes?: string;
  }) => Promise<{ invoice: Invoice; record: VaccinationRecord }>;
  toggleBatchRecallOrQuarantine: (params: {
    batchId: string;
    recalled?: boolean;
    quarantined?: boolean;
    recallReason?: string;
  }) => Promise<MedicineBatch>;
  // Phase 42: Patient Feedback, Complaints & Service Quality Management
  feedbackConfig: FeedbackConfig;
  complaintCategories: ComplaintCategoryConfig[];
  complaintEscalationPolicies: ComplaintEscalationPolicy[];
  patientFeedback: PatientFeedbackRecord[];
  patientComplaints: PatientComplaintRecord[];
  patientScopedFeedback: PatientFeedbackRecord[];
  patientScopedComplaints: PatientComplaintPortalView[];
  saveFeedbackConfig: (input: Partial<FeedbackConfig>) => Promise<FeedbackConfig>;
  saveComplaintCategory: (input: Partial<ComplaintCategoryConfig>) => Promise<ComplaintCategoryConfig>;
  saveComplaintEscalationPolicy: (
    input: Partial<ComplaintEscalationPolicy>
  ) => Promise<ComplaintEscalationPolicy>;
  submitPatientFeedback: (params: {
    branchId?: string;
    appointmentId?: string;
    invoiceId?: string;
    aspectRatings: Partial<Record<FeedbackExperienceAspect, number>>;
    overallRating?: number;
    comments?: string;
    idempotencyKey?: string;
  }) => Promise<PatientFeedbackRecord>;
  enableFeedbackCorrection: (params: {
    feedbackId: string;
    reason: string;
  }) => Promise<PatientFeedbackRecord>;
  markFeedbackReviewed: (feedbackId: string) => Promise<PatientFeedbackRecord>;
  submitPatientComplaint: (params: {
    branchId?: string;
    categoryId: string;
    description: string;
    priority?: ComplaintPriority;
    relatedServiceType?: ComplaintRelatedServiceType;
    relatedAppointmentId?: string;
    relatedReferenceId?: string;
    idempotencyKey?: string;
  }) => Promise<PatientComplaintPortalView>;
  assignPatientComplaint: (params: {
    complaintId: string;
    assigneeStaffId: string;
    note?: string;
  }) => Promise<PatientComplaintRecord>;
  addComplaintInternalNote: (params: {
    complaintId: string;
    note: string;
  }) => Promise<PatientComplaintRecord>;
  transitionComplaintStatus: (params: {
    complaintId: string;
    nextStatus: Exclude<ComplaintStatus, 'Submitted' | 'Reopened'>;
    patientVisibleMessage?: string;
    resolutionSummary?: string;
  }) => Promise<PatientComplaintRecord>;
  submitPatientComplaintClarification: (params: {
    complaintId: string;
    message: string;
  }) => Promise<PatientComplaintPortalView>;
  escalatePatientComplaint: (params: {
    complaintId: string;
    reason: string;
    targetPriority?: ComplaintPriority;
  }) => Promise<PatientComplaintRecord>;
  reopenPatientComplaint: (params: {
    complaintId: string;
    reason: string;
  }) => Promise<PatientComplaintRecord | PatientComplaintPortalView>;
  // Phase 43: Medical Certificates & Clinical Document Issuance
  certificateTemplates: CertificateTemplateConfig[];
  medicalCertificates: MedicalCertificateRecord[];
  patientScopedCertificates: MedicalCertificateRecord[];
  saveCertificateTemplate: (input: {
    id?: string;
    certificateType: CertificateType;
    title: string;
    description: string;
    guidanceNotes?: string;
    defaultValidityRequired?: boolean;
    requiresLeaveDates?: boolean;
    requiresConsultation?: boolean;
    active?: boolean;
  }) => Promise<CertificateTemplateConfig>;
  createCertificateDraft: (params: {
    patientId: string;
    consultationId: string;
    certificateType: CertificateType;
    customDocumentTitle?: string;
    templateId?: string;
    branchId?: string;
    issueDate: string;
    validFrom?: string;
    validUntil?: string;
    leaveFromDate?: string;
    leaveToDate?: string;
    clinicalStatements: string;
    restrictionsOrNotes?: string;
    patientPortalSummary?: string;
    initialStatus?: 'Draft' | 'Pending Doctor Approval';
    idempotencyKey?: string;
  }) => Promise<MedicalCertificateRecord>;
  updateCertificateDraft: (params: {
    certificateId: string;
    customDocumentTitle?: string;
    issueDate?: string;
    validFrom?: string;
    validUntil?: string;
    leaveFromDate?: string;
    leaveToDate?: string;
    clinicalStatements?: string;
    restrictionsOrNotes?: string;
    patientPortalSummary?: string;
    submitForApproval?: boolean;
  }) => Promise<MedicalCertificateRecord>;
  approveCertificate: (certificateId: string) => Promise<MedicalCertificateRecord>;
  issueCertificate: (params: {
    certificateId: string;
    approveAndIssue?: boolean;
  }) => Promise<MedicalCertificateRecord>;
  replaceIssuedCertificate: (params: {
    originalCertificateId: string;
    replacementReason: string;
    issueDate?: string;
    validFrom?: string;
    validUntil?: string;
    leaveFromDate?: string;
    leaveToDate?: string;
    clinicalStatements: string;
    restrictionsOrNotes?: string;
    patientPortalSummary?: string;
  }) => Promise<{ original: MedicalCertificateRecord; replacement: MedicalCertificateRecord }>;
  revokeIssuedCertificate: (params: {
    certificateId: string;
    revocationReason: string;
  }) => Promise<MedicalCertificateRecord>;
  downloadCertificatePdf: (certificateId: string) => Promise<{
    bytes: Uint8Array;
    filename: string;
    mimeType: string;
    sha256Verified: boolean;
  }>;
  verifyCertificateReference: (params: {
    certificateReference: string;
    verificationCode: string;
  }) => Promise<CertificateVerificationView>;
  // Phase 44: Medical History Import, External Records & Reconciliation
  externalMedicalRecords: ExternalMedicalRecord[];
  patientScopedExternalRecords: ExternalMedicalRecord[];
  intakeExternalRecord: (params: {
    patientId: string;
    category: ExternalRecordCategory;
    sourceOrganization: string;
    facilityType: ExternalRecordFacilityType;
    documentDate: string;
    consentMethod: ExternalRecordConsentMethod;
    intakeNotes?: string;
    file: {
      name: string;
      type: string;
      size: number;
      data: Uint8Array | ArrayBuffer;
    };
    idempotencyKey?: string;
  }) => Promise<ExternalMedicalRecord>;
  claimExternalRecordReview: (recordId: string) => Promise<ExternalMedicalRecord>;
  acceptExternalRecord: (params: {
    recordId: string;
    summary: string;
    clinicalInterpretation: string;
    reconciledDiagnoses?: string[];
    reconciledMedications?: ReconciledMedication[];
    findings?: ReconciledFinding[];
    releaseToPatientPortal?: boolean;
    notes?: string;
  }) => Promise<ExternalMedicalRecord>;
  rejectExternalRecord: (params: {
    recordId: string;
    rejectionReason: string;
  }) => Promise<ExternalMedicalRecord>;
  requestExternalRecordClarification: (params: {
    recordId: string;
    clarificationMessage: string;
  }) => Promise<ExternalMedicalRecord>;
  downloadExternalRecordDocument: (recordId: string) => Promise<{
    bytes: Uint8Array;
    filename: string;
    mimeType: string;
    sha256: string;
    sha256Verified: boolean;
  }>;
  // Phase 45: Patient Allergies & Adverse Drug Reaction (ADR) Management
  patientAllergies: PatientAllergyRecord[];
  adverseDrugReactions: AdverseDrugReactionRecord[];
  patientScopedAllergies: PatientAllergyRecord[];
  patientScopedAdrs: AdverseDrugReactionRecord[];
  createPatientAllergy: (params: {
    patientId?: string;
    substance: string;
    activeIngredients?: string[];
    category: AllergyCategory;
    reportedReaction: string;
    severity: AllergySeverity;
    dateFirstReported?: string;
    source?: AllergyInfoSource;
    initialStatus?: AllergyVerificationStatus;
    clinicalNotes?: string;
  }) => Promise<PatientAllergyRecord>;
  verifyPatientAllergy: (params: {
    allergyId: string;
    clinicalAssessment: string;
    newSeverity?: AllergySeverity;
  }) => Promise<PatientAllergyRecord>;
  ruleOutPatientAllergy: (params: {
    allergyId: string;
    ruledOutReason: string;
  }) => Promise<PatientAllergyRecord>;
  updatePatientAllergyStatus: (params: {
    allergyId: string;
    newStatus: AllergyVerificationStatus;
    reason: string;
  }) => Promise<PatientAllergyRecord>;
  amendPatientAllergy: (params: {
    allergyId: string;
    reportedReaction?: string;
    severity?: AllergySeverity;
    clinicalNotes?: string;
    reason: string;
  }) => Promise<PatientAllergyRecord>;
  reportAdverseDrugReaction: (params: {
    patientId?: string;
    suspectedMedicine: string;
    suspectedBatchNumber?: string;
    prescriptionId?: string;
    prescriptionReference?: string;
    dispensingId?: string;
    dispensingReference?: string;
    reactionDescription: string;
    reactionType?: AdrReactionType;
    severity: AdrSeverity;
    reportedOnsetDate: string;
    clinicalNotes?: string;
  }) => Promise<AdverseDrugReactionRecord>;
  reviewAdverseDrugReaction: (params: {
    adrId: string;
    status: AdrResolutionStatus;
    causality: 'Certain' | 'Probable' | 'Possible' | 'Unlikely' | 'Unclassifiable';
    clinicalNotes: string;
    convertToVerifiedAllergy?: boolean;
    allergySeverity?: AllergySeverity;
  }) => Promise<{ adr: AdverseDrugReactionRecord; newAllergy?: PatientAllergyRecord }>;
  checkPrescriptionAllergiesForPatient: (
    patientId: string,
    medicineNames: string[]
  ) => AllergyCheckResult;
  // Phase 46: Chronic Disease Registry & Longitudinal Patient Monitoring
  chronicConditions: ChronicConditionRecord[];
  monitoringPlans: DoctorMonitoringPlanRecord[];
  chronicReviews: ChronicReviewRecord[];
  patientSelfMeasurements: PatientSelfMeasurementRecord[];
  patientScopedChronicConditions: PortalChronicConditionView[];
  patientScopedMonitoringPlans: PortalMonitoringPlanView[];
  patientScopedChronicReviews: PortalChronicReviewView[];
  patientScopedSelfMeasurements: PatientSelfMeasurementRecord[];
  createChronicCondition: (params: {
    patientId: string;
    conditionName: string;
    category: ChronicConditionCategory;
    diagnosisReference?: string;
    consultationId?: string;
    dateRecorded: string;
    clinicalNotes?: string;
    reviewDate?: string;
    confirmImmediately?: boolean;
    releaseToPatientPortal?: boolean;
  }) => Promise<ChronicConditionRecord>;
  confirmChronicCondition: (params: {
    conditionId: string;
    diagnosisReference?: string;
    clinicalNotes?: string;
    reviewDate?: string;
    nextStatus?: 'Confirmed' | 'Active Monitoring';
    releaseToPatientPortal?: boolean;
    reason?: string;
  }) => Promise<ChronicConditionRecord>;
  updateChronicCondition: (params: {
    conditionId: string;
    status?: ChronicConditionStatus;
    diagnosisReference?: string;
    clinicalNotes?: string;
    reviewDate?: string;
    releaseToPatientPortal?: boolean;
    reason: string;
  }) => Promise<ChronicConditionRecord>;
  closeChronicCondition: (params: {
    conditionId: string;
    reason: string;
    clinicalNotes?: string;
  }) => Promise<ChronicConditionRecord>;
  createMonitoringPlan: (params: {
    conditionId: string;
    objectives: string;
    selectedMeasurements: MonitoringMeasurementType[];
    reviewFrequency: string;
    plannedFollowUpDate?: string;
    doctorInstructions: string;
    linkedCarePlanId?: string;
    releaseToPatientPortal?: boolean;
  }) => Promise<DoctorMonitoringPlanRecord>;
  amendMonitoringPlan: (params: {
    planId: string;
    objectives?: string;
    selectedMeasurements?: MonitoringMeasurementType[];
    reviewFrequency?: string;
    plannedFollowUpDate?: string;
    doctorInstructions?: string;
    linkedCarePlanId?: string;
    releaseToPatientPortal?: boolean;
    reason: string;
  }) => Promise<DoctorMonitoringPlanRecord>;
  scheduleChronicReview: (params: {
    conditionId: string;
    monitoringPlanId?: string;
    doctorName: string;
    doctorUid?: string;
    scheduledDate: string;
    scheduledTime?: string;
    bookLinkedAppointment?: boolean;
    department?: string;
    releaseToPatientPortal?: boolean;
    notes?: string;
  }) => Promise<ChronicReviewRecord>;
  transitionChronicReview: (params: {
    reviewId: string;
    nextStatus: ChronicReviewStatus;
    reviewFindings?: string;
    objectiveProgressSummary?: string;
    planChangesSummary?: string;
    nextReviewDate?: string;
    rescheduledDate?: string;
    rescheduledTime?: string;
    notes?: string;
  }) => Promise<ChronicReviewRecord>;
  submitPatientSelfMeasurement: (params: {
    patientId?: string;
    conditionId?: string;
    measurementType: MonitoringMeasurementType;
    value: number;
    secondaryValue?: number;
    unit?: string;
    recordedAt: string;
    patientNotes?: string;
  }) => Promise<PatientSelfMeasurementRecord>;
  reviewPatientSelfMeasurement: (params: {
    measurementId: string;
    doctorNote: string;
  }) => Promise<PatientSelfMeasurementRecord>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    isAuthenticated,
    firebaseUser,
    patientAccount,
    isPatientSession,
    isPatientActiveLinked,
    isDemoPatient,
    isDemoMode,
    isAuthLoading,
    refreshPatientAccount,
    pendingAuthAuditEvents,
    consumeAuthAuditEvents,
  } = useAuth();

  const { setLanguage } = useLanguage();
  const { setTheme } = useTheme();
  const { isOffline: networkIsOffline } = useNetwork();
  const isOffline = !isDemoMode && !isDemoPatient && networkIsOffline;

  const assertOnlineForLiveWrite = useCallback(
    (actionLabel = 'save changes') => {
      if (isDemoMode || isDemoPatient) return;
      if (
        networkIsOffline ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        throw new Error(
          `Offline Safety Mode: Cannot ${actionLabel} while offline. Live clinic and patient records require an active internet connection.`
        );
      }
    },
    [isDemoMode, isDemoPatient, networkIsOffline]
  );
  const [patients, setPatients] = useState<Patient[]>(INITIAL_PATIENTS);
  const [medicines, setMedicines] = useState<Medicine[]>(INITIAL_MEDICINES);
  const [medicineBatches, setMedicineBatches] = useState<MedicineBatch[]>(() => {
    const baseBatches = INITIAL_MEDICINES.filter((m) => m.category !== 'Vaccines').map((m) => ({
      id: `bat-${m.id}-primary`,
      medicineId: m.id,
      medicineName: m.name,
      batchNumber: m.batchNumber,
      expiryDate: m.expiryDate,
      mrp: m.mrp,
      sellingPrice: m.sellingPrice,
      purchasePrice: m.purchasePrice,
      stock: m.stock,
      unit: m.unit,
      rackLocation: m.rackLocation,
      receivedDate: '2026-03-01',
    }));
    return [...baseBatches, ...INITIAL_VACCINE_BATCHES];
  });
  const [dispensings, setDispensings] = useState<DispensingRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [refunds, setRefunds] = useState<BillingRefund[]>(INITIAL_REFUNDS);
  const [appointments, setAppointments] = useState<Appointment[]>(INITIAL_APPOINTMENTS);
  const [consultations, setConsultations] = useState<Consultation[]>(INITIAL_CONSULTATIONS);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>(() =>
    INITIAL_CONSULTATIONS.map((c) => buildPrescriptionRecordFromConsultation(c))
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(INITIAL_PURCHASES);
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES);
  const [expenseApprovals, setExpenseApprovals] =
    useState<ExpenseApproval[]>(INITIAL_EXPENSE_APPROVALS);
  const [expensePolicy, setExpensePolicy] = useState<ExpenseApprovalPolicy>(DEFAULT_EXPENSE_POLICY);
  const [salaryPayments, setSalaryPayments] = useState<SalaryPayment[]>(INITIAL_SALARY_PAYMENTS);
  const [staff, setStaff] = useState<StaffMember[]>(INITIAL_STAFF);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [staffInvitations, setStaffInvitations] =
    useState<StaffInvitation[]>(INITIAL_INVITATIONS);
  const [dutySchedules, setDutySchedules] =
    useState<StaffDutySchedule[]>(INITIAL_DUTY_SCHEDULES);
  const [attendanceRecords, setAttendanceRecords] =
    useState<StaffAttendanceRecord[]>(INITIAL_ATTENDANCE_RECORDS);
  const [leaveRequests, setLeaveRequests] =
    useState<StaffLeaveRequest[]>(INITIAL_LEAVE_REQUESTS);
  const [followUps, setFollowUps] = useState<FollowUpRecommendation[]>(INITIAL_FOLLOW_UPS);
  const [followUpRecalls, setFollowUpRecalls] =
    useState<FollowUpRecallAttempt[]>(INITIAL_FOLLOW_UP_RECALLS);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsMatrix>(() =>
    cloneDefaultRolePermissions()
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);

  // Phase 11 & 32 States
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [branches, setBranches] = useState<ClinicBranch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchIdState] = useState<string>('branch-main');
  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) || branches[0],
    [branches, activeBranchId]
  );
  const setActiveBranchId = useCallback(
    (nextId: string) => {
      if (!nextId) return;
      if (currentUser && currentUser.role !== 'Admin' && !canStaffAccessBranch(currentUser, nextId)) {
        return;
      }
      setActiveBranchIdState(nextId);
    },
    [currentUser]
  );

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role !== 'Admin' && !canStaffAccessBranch(currentUser, activeBranchId)) {
      setActiveBranchIdState(currentUser.branchId || currentUser.branchIds?.[0] || DEFAULT_BRANCH_ID);
    }
  }, [currentUser, activeBranchId]);
  const [departments, setDepartments] = useState<DepartmentSetting[]>(INITIAL_DEPARTMENTS);
  const [doctors, setDoctors] = useState<DoctorSetting[]>(INITIAL_DOCTORS);
  const [clinicDefaultPreferences, setClinicDefaultPreferences] = useState<AppPreferences>(
    DEFAULT_APP_PREFERENCES
  );
  const [userPreferences, setUserPreferences] = useState<AppPreferences>(DEFAULT_APP_PREFERENCES);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([]);
  const [stockTransfers, setStockTransfers] = useState<BranchStockTransfer[]>([]);

  const [purchaseReceipts, setPurchaseReceipts] = useState<PurchaseReceipt[]>([]);
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([
    {
      id: 'pinv-1',
      invoiceNumber: 'PINV-2026-991',
      supplierId: 'sup-1',
      supplierName: 'Apollo MedSolutions Pvt Ltd',
      poRef: 'PO-2026-0312',
      receiptRef: 'GRN-2026-088',
      date: '2026-03-02',
      items: [{ name: 'Augmentin 625', qty: 100, rate: 152 }],
      subtotal: 32960,
      discount: 500,
      taxAmount: 1840,
      freight: 500,
      grandTotal: 34800,
      paidAmount: 10300,
      outstandingAmount: 24500,
      paymentStatus: 'Partial',
    },
  ]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>(
    INITIAL_SUPPLIER_PAYMENTS
  );
  const [purchaseReturns, setPurchaseReturns] = useState<PurchaseReturn[]>([]);
  const [supplierLedger, setSupplierLedger] = useState<SupplierLedgerEntry[]>([
    {
      id: 'led-1',
      supplierId: 'sup-1',
      date: '2026-03-01',
      type: 'Opening Balance',
      referenceNumber: 'OPN-001',
      debit: 5000,
      credit: 0,
      balance: 5000,
      notes: 'Brought forward balance',
    },
    {
      id: 'led-2',
      supplierId: 'sup-1',
      date: '2026-03-02',
      type: 'Purchase Invoice',
      referenceNumber: 'PINV-2026-991',
      debit: 34800,
      credit: 0,
      balance: 39800,
      notes: 'PO-2026-0312 Inward',
    },
    {
      id: 'led-3',
      supplierId: 'sup-1',
      date: '2026-03-04',
      type: 'Payment Made',
      referenceNumber: 'PAY-8812',
      debit: 0,
      credit: 15300,
      balance: 24500,
      notes: 'Bank transfer settlement',
    },
  ]);

  const [isFirebaseLive, setIsFirebaseLive] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Phase 13 States
  const [patientAccounts, setPatientAccounts] = useState<PatientAccount[]>([
    {
      uid: 'demo-patient-pat-1',
      email: 'aarav.mehta@example.com',
      name: 'Aarav Mehta',
      status: 'active',
      linkedPatientDocId: 'pat-1',
      linkedPatientId: 'SC-2026-1041',
      approvedByName: 'Dr. Rajesh Sharma',
      approvedAt: '2026-03-01T09:00:00.000Z',
      createdAt: '2026-03-01T08:45:00.000Z',
    },
  ]);
  const [patientLinkRequests, setPatientLinkRequests] = useState<PatientLinkRequest[]>([
    {
      id: 'plink-demo-1',
      patientUid: 'demo-pending-pat-2',
      patientEmail: 'sunita.patil@example.com',
      patientName: 'Sunita Patil',
      claimedPatientCode: 'SC-2026-1042',
      claimedName: 'Sunita Patil',
      claimedPhone: '+91 97654 32180',
      claimedDobOrAge: '52',
      notes: 'Requesting portal access for follow-up lab and Rx review',
      status: 'Pending',
      createdAt: '2026-03-07T09:30:00.000Z',
    },
  ]);
  const [patientCorrectionRequests, setPatientCorrectionRequests] = useState<
    PatientCorrectionRequest[]
  >([]);
  const [appointmentSlots, setAppointmentSlots] = useState<AppointmentSlotRecord[]>(() =>
    INITIAL_APPOINTMENTS.filter((a) => a.status !== 'Cancelled').map((a) => ({
      id: buildAppointmentSlotId(a.doctorName, a.date, a.time),
      doctorName: a.doctorName,
      date: a.date,
      time: a.time,
      status: 'Booked',
      updatedAt: new Date().toISOString(),
    }))
  );
  const [myPatientRecord, setMyPatientRecord] = useState<Patient | null>(null);
  const [patientScopedAppointments, setPatientScopedAppointments] = useState<Appointment[]>([]);
  const [patientScopedConsultations, setPatientScopedConsultations] = useState<Consultation[]>([]);
  const [patientScopedInvoices, setPatientScopedInvoices] = useState<Invoice[]>([]);
  const [patientScopedPayments, setPatientScopedPayments] = useState<PaymentRecord[]>([]);
  const [patientScopedRefunds, setPatientScopedRefunds] = useState<BillingRefund[]>([]);
  const [patientScopedNotifications, setPatientScopedNotifications] = useState<AppNotification[]>(
    []
  );
  const [patientScopedFollowUps, setPatientScopedFollowUps] = useState<PatientPortalFollowUpView[]>(
    []
  );
  const [patientCommPreferencesList, setPatientCommPreferencesList] = useState<
    PatientCommunicationPreferences[]
  >([]);
  const [myPatientCommPreferences, setMyPatientCommPreferences] =
    useState<PatientCommunicationPreferences | null>(null);
  const [patientConsents, setPatientConsents] = useState<PatientConsentRecord[]>([]);
  const [patientConsentHistory, setPatientConsentHistory] = useState<
    PatientConsentHistoryEntry[]
  >([]);
  const [communicationHistory, setCommunicationHistory] = useState<CommunicationHistoryRecord[]>(
    []
  );
  const [patientDocumentsRaw, setPatientDocumentsRaw] = useState<PatientDocumentRecord[]>([]);
  const [patientDocumentEventsRaw, setPatientDocumentEventsRaw] = useState<
    PatientDocumentAuditEvent[]
  >([]);
  const [patientScopedDocumentsRaw, setPatientScopedDocumentsRaw] = useState<
    PatientDocumentRecord[]
  >([]);
  const [diagnosticTests, setDiagnosticTests] = useState<DiagnosticTestCatalogItem[]>([]);
  const [diagnosticPackages, setDiagnosticPackages] = useState<DiagnosticTestPackage[]>([]);
  const [diagnosticOrders, setDiagnosticOrders] = useState<DiagnosticOrder[]>([]);
  const [diagnosticSamples, setDiagnosticSamples] = useState<DiagnosticSample[]>([]);
  const [diagnosticResults, setDiagnosticResults] = useState<DiagnosticResultRecord[]>([]);
  const [patientScopedLabResults, setPatientScopedLabResults] = useState<DiagnosticResultRecord[]>(
    []
  );
  const [diagnosticQcConfigs, setDiagnosticQcConfigs] = useState<DiagnosticQcConfig[]>([]);
  const [diagnosticQcRecords, setDiagnosticQcRecords] = useState<DiagnosticQcRecord[]>([]);
  const [diagnosticCriticalAlerts, setDiagnosticCriticalAlerts] = useState<CriticalResultAlert[]>(
    []
  );
  const [criticalEscalationPolicy, setCriticalEscalationPolicy] =
    useState<CriticalEscalationPolicy>(INITIAL_CRITICAL_ESCALATION_POLICY);
  const [imagingTests, setImagingTests] = useState<ImagingTestCatalogItem[]>([]);
  const [imagingOrders, setImagingOrders] = useState<ImagingOrder[]>([]);
  const [imagingAppointments, setImagingAppointments] = useState<ImagingAppointment[]>([]);
  const [imagingReports, setImagingReports] = useState<ImagingReportRecord[]>([]);
  const [patientScopedImagingAppointments, setPatientScopedImagingAppointments] = useState<
    ImagingAppointment[]
  >([]);
  const [patientScopedImagingReports, setPatientScopedImagingReports] = useState<
    ImagingReportRecord[]
  >([]);
  const [telemedicineSessions, setTelemedicineSessions] = useState<TelemedicineSessionRecord[]>([]);
  const [telemedicineConsents, setTelemedicineConsents] = useState<TelemedicineConsentRecord[]>([]);

  const addTelemedicineConsent = (record: TelemedicineConsentRecord) => {
    setTelemedicineConsents((prev) => [record, ...prev]);
  };

  const addTelemedicineSession = (session: TelemedicineSessionRecord) => {
    setTelemedicineSessions((prev) => [session, ...prev]);
  };

  const updateTelemedicineSession = (session: TelemedicineSessionRecord) => {
    setTelemedicineSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
  };
  const [specialists, setSpecialists] = useState<SpecialistDirectoryEntry[]>([]);
  const [referrals, setReferrals] = useState<ClinicalReferralRecord[]>([]);

  const patientScopedReferrals = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    return filterReferralsForPatient(referrals, pid);
  }, [isPatientSession, myPatientRecord?.id, patientAccount?.linkedPatientDocId, referrals]);

  const [carePlans, setCarePlans] = useState<ClinicalCarePlanRecord[]>([]);

  const patientScopedCarePlans = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    return filterCarePlansForPatient(carePlans, pid);
  }, [isPatientSession, myPatientRecord?.id, patientAccount?.linkedPatientDocId, carePlans]);

  const [procedures, setProcedures] = useState<ClinicalProcedureRecord[]>(INITIAL_CLINICAL_PROCEDURES);
  const [procedureCatalogue, setProcedureCatalogue] = useState<ProcedureCatalogueItem[]>(INITIAL_PROCEDURE_CATALOGUE);

  const patientScopedProcedures = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    return filterProceduresForPatient(procedures, pid);
  }, [isPatientSession, myPatientRecord?.id, patientAccount?.linkedPatientDocId, procedures]);

  const [vaccineCatalogue, setVaccineCatalogue] = useState<VaccineCatalogueItem[]>(INITIAL_VACCINE_CATALOGUE);
  const [vaccinationRecords, setVaccinationRecords] = useState<VaccinationRecord[]>(INITIAL_VACCINATION_RECORDS);
  const [patientScopedVaccinationsRaw, setPatientScopedVaccinationsRaw] = useState<VaccinationRecord[]>([]);

  const patientScopedVaccinations = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedVaccinationsRaw
        : vaccinationRecords;
    return filterVaccinationsForPatient(source, pid, pCode);
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedVaccinationsRaw,
    vaccinationRecords,
  ]);

  const [feedbackConfig, setFeedbackConfig] = useState<FeedbackConfig>(INITIAL_FEEDBACK_CONFIG);
  const [complaintCategories, setComplaintCategories] = useState<ComplaintCategoryConfig[]>(
    INITIAL_COMPLAINT_CATEGORIES
  );
  const [complaintEscalationPolicies, setComplaintEscalationPolicies] = useState<
    ComplaintEscalationPolicy[]
  >(INITIAL_COMPLAINT_ESCALATION_POLICIES);
  const [patientFeedback, setPatientFeedback] = useState<PatientFeedbackRecord[]>(
    INITIAL_PATIENT_FEEDBACK
  );
  const [patientComplaints, setPatientComplaints] = useState<PatientComplaintRecord[]>(
    INITIAL_PATIENT_COMPLAINTS
  );
  const [patientScopedFeedbackRaw, setPatientScopedFeedbackRaw] = useState<
    PatientFeedbackRecord[]
  >([]);
  const [patientScopedComplaintsRaw, setPatientScopedComplaintsRaw] = useState<
    PatientComplaintPortalView[]
  >([]);

  const patientScopedFeedback = useMemo(() => {
    if (!isPatientSession) return [];
    const uid = patientAccount?.uid || firebaseUser?.uid || '';
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedFeedbackRaw
        : patientFeedback;
    return filterFeedbackForPatient(source, uid, pid);
  }, [
    isPatientSession,
    patientAccount?.uid,
    firebaseUser,
    myPatientRecord?.id,
    patientAccount?.linkedPatientDocId,
    isDemoMode,
    isDemoPatient,
    patientScopedFeedbackRaw,
    patientFeedback,
  ]);

  const patientScopedComplaints = useMemo(() => {
    if (!isPatientSession) return [];
    const uid = patientAccount?.uid || firebaseUser?.uid || '';
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      return patientScopedComplaintsRaw;
    }
    return filterComplaintsForPatient(patientComplaints, uid, pid);
  }, [
    isPatientSession,
    patientAccount?.uid,
    firebaseUser,
    myPatientRecord?.id,
    patientAccount?.linkedPatientDocId,
    isDemoMode,
    isDemoPatient,
    patientScopedComplaintsRaw,
    patientComplaints,
  ]);

  const [certificateTemplates, setCertificateTemplates] = useState<CertificateTemplateConfig[]>(
    INITIAL_CERTIFICATE_TEMPLATES
  );
  const [medicalCertificates, setMedicalCertificates] = useState<MedicalCertificateRecord[]>(
    INITIAL_MEDICAL_CERTIFICATES
  );
  const [certificateVerifications, setCertificateVerifications] = useState<
    CertificateVerificationRecord[]
  >(INITIAL_CERTIFICATE_VERIFICATIONS);
  const [patientScopedCertificatesRaw, setPatientScopedCertificatesRaw] = useState<
    MedicalCertificateRecord[]
  >([]);

  const patientScopedCertificates = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedCertificatesRaw
        : medicalCertificates;
    return filterCertificatesForPatient(source, pid, pCode);
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedCertificatesRaw,
    medicalCertificates,
  ]);

  const [externalMedicalRecords, setExternalMedicalRecords] = useState<ExternalMedicalRecord[]>(
    INITIAL_EXTERNAL_RECORDS
  );
  const [patientScopedExternalRecordsRaw, setPatientScopedExternalRecordsRaw] = useState<
    ExternalMedicalRecord[]
  >([]);

  const patientScopedExternalRecords = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedExternalRecordsRaw
        : externalMedicalRecords;
    return source.filter(
      (r) =>
        (pid && r.patientId === pid) ||
        (pCode && r.patientCode === pCode) ||
        (patientAccount?.uid && r.uploadedByUid === patientAccount.uid)
    );
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    patientAccount?.uid,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedExternalRecordsRaw,
    externalMedicalRecords,
  ]);

  const [patientAllergies, setPatientAllergies] = useState<PatientAllergyRecord[]>(
    INITIAL_PATIENT_ALLERGIES
  );
  const [adverseDrugReactions, setAdverseDrugReactions] = useState<AdverseDrugReactionRecord[]>(
    INITIAL_ADRS
  );
  const [patientScopedAllergiesRaw, setPatientScopedAllergiesRaw] = useState<PatientAllergyRecord[]>(
    []
  );
  const [patientScopedAdrsRaw, setPatientScopedAdrsRaw] = useState<AdverseDrugReactionRecord[]>([]);

  const patientScopedAllergies = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedAllergiesRaw
        : patientAllergies;
    return source
      .filter(
        (a) =>
          (pid && a.patientId === pid) ||
          (pCode && a.patientCode === pCode) ||
          (patientAccount?.uid && a.recordedByUid === patientAccount.uid)
      )
      .map(sanitizeAllergyForPatientPortal);
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    patientAccount?.uid,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedAllergiesRaw,
    patientAllergies,
  ]);

  const [chronicConditions, setChronicConditions] = useState<ChronicConditionRecord[]>(
    INITIAL_CHRONIC_CONDITIONS
  );
  const [monitoringPlans, setMonitoringPlans] = useState<DoctorMonitoringPlanRecord[]>(
    INITIAL_MONITORING_PLANS
  );
  const [chronicReviews, setChronicReviews] = useState<ChronicReviewRecord[]>(
    INITIAL_CHRONIC_REVIEWS
  );
  const [patientSelfMeasurements, setPatientSelfMeasurements] = useState<
    PatientSelfMeasurementRecord[]
  >(INITIAL_SELF_MEASUREMENTS);
  const [patientScopedChronicRaw, setPatientScopedChronicRaw] = useState<ChronicConditionRecord[]>(
    []
  );
  const [patientScopedMonPlansRaw, setPatientScopedMonPlansRaw] = useState<
    DoctorMonitoringPlanRecord[]
  >([]);
  const [patientScopedReviewsRaw, setPatientScopedReviewsRaw] = useState<ChronicReviewRecord[]>(
    []
  );
  const [patientScopedMeasurementsRaw, setPatientScopedMeasurementsRaw] = useState<
    PatientSelfMeasurementRecord[]
  >([]);

  const patientScopedChronicConditions = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient ? patientScopedChronicRaw : chronicConditions;
    return source
      .map((r) => sanitizeChronicConditionForPortal(r, pid, pCode))
      .filter((r): r is PortalChronicConditionView => Boolean(r));
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedChronicRaw,
    chronicConditions,
  ]);

  const patientScopedMonitoringPlans = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient ? patientScopedMonPlansRaw : monitoringPlans;
    return source
      .map((p) => sanitizeMonitoringPlanForPortal(p, pid, pCode))
      .filter((p): p is PortalMonitoringPlanView => Boolean(p));
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedMonPlansRaw,
    monitoringPlans,
  ]);

  const patientScopedChronicReviews = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient ? patientScopedReviewsRaw : chronicReviews;
    return source
      .map((rv) => sanitizeChronicReviewForPortal(rv, pid, pCode))
      .filter((rv): rv is PortalChronicReviewView => Boolean(rv));
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedReviewsRaw,
    chronicReviews,
  ]);

  const patientScopedSelfMeasurements = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedMeasurementsRaw
        : patientSelfMeasurements;
    return filterSelfMeasurementsForPatientPortal(source, pid, pCode);
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedMeasurementsRaw,
    patientSelfMeasurements,
  ]);

  const patientScopedAdrs = useMemo(() => {
    if (!isPatientSession) return [];
    const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
    const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
    const source =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedAdrsRaw
        : adverseDrugReactions;
    return source
      .filter(
        (r) =>
          (pid && r.patientId === pid) ||
          (pCode && r.patientCode === pCode) ||
          (patientAccount?.uid && r.reportedByUid === patientAccount.uid)
      )
      .map(sanitizeAdrForPatientPortal);
  }, [
    isPatientSession,
    myPatientRecord?.id,
    myPatientRecord?.patientId,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    patientAccount?.uid,
    firebaseUser,
    isDemoMode,
    isDemoPatient,
    patientScopedAdrsRaw,
    adverseDrugReactions,
  ]);

  const [patientLoading, setPatientLoading] = useState<boolean>(false);

  const demoDocumentStorageRef = useRef<DemoMemoryDocumentStorageAdapter | null>(null);
  if (!demoDocumentStorageRef.current) {
    const adapter = new DemoMemoryDocumentStorageAdapter();
    for (const seedDoc of INITIAL_PATIENT_DOCUMENTS) {
      const label = DEMO_SEED_DOCUMENT_LABELS[seedDoc.id] || seedDoc.id;
      adapter.seedObject(seedDoc.storageObjectKey, buildDemoSamplePdfBytes(label));
    }
    for (const extRec of INITIAL_EXTERNAL_RECORDS) {
      adapter.seedObject(
        extRec.storageObjectKey,
        buildDemoSamplePdfBytes(`Sample External Record: ${extRec.fileName}`)
      );
    }
    demoDocumentStorageRef.current = adapter;
  }

  const documentStorageStatus = useMemo(
    () => getDocumentStorageRuntimeStatus(isDemoMode || isDemoPatient || !firebaseUser),
    [isDemoMode, isDemoPatient, firebaseUser]
  );

  const canAccessPayroll =
    !isPatientSession &&
    isAuthenticated &&
    (currentUser?.role === 'Admin' || currentUser?.role === 'Accountant');
  const isAdminActor = !isPatientSession && isAuthenticated && currentUser?.role === 'Admin';
  const canReadAuditLogs =
    !isPatientSession &&
    isAuthenticated &&
    (currentUser?.role === 'Admin' || currentUser?.role === 'Accountant');

  // Consume authentication audit events emitted by AuthContext
  useEffect(() => {
    if (pendingAuthAuditEvents.length > 0) {
      const drained = consumeAuthAuditEvents();
      if (drained.length > 0) {
        setAuditLogs((prev) => {
          const seen = new Set(prev.map((l) => l.id));
          const unique = drained.filter((d) => !seen.has(d.id));
          return [...unique, ...prev];
        });
      }
    }
  }, [pendingAuthAuditEvents, consumeAuthAuditEvents]);

  // Startup connection & strict Demo vs Live Firebase isolation
  useEffect(() => {
    let isMounted = true;
    if (isAuthLoading) return;

    // Logged out: clear ALL clinical, billing, staff, and patient state for shared-device privacy
    if (!isAuthenticated) {
      setIsFirebaseLive(false);
      setIsSyncing(false);
      setPatients([]);
      setMedicines([]);
      setMedicineBatches([]);
      setDispensings([]);
      setStockMovements([]);
      setStockTransfers([]);
      setInvoices([]);
      setPayments([]);
      setRefunds([]);
      setAppointments([]);
      setConsultations([]);
      setPrescriptions([]);
      setSuppliers([]);
      setPurchases([]);
      setPurchaseReceipts([]);
      setPurchaseInvoices([]);
      setSupplierPayments([]);
      setPurchaseReturns([]);
      setSupplierLedger([]);
      setExpenses([]);
      setExpenseApprovals([]);
      setSalaryPayments([]);
      setStaff([]);
      setStaffUsers([]);
      setStaffInvitations([]);
      setAuditLogs([]);
      setNotifications([]);
      setBackupHistory([]);
      setPatientAccounts([]);
      setPatientLinkRequests([]);
      setPatientCorrectionRequests([]);
      setAppointmentSlots([]);
      setMyPatientRecord(null);
      setPatientScopedAppointments([]);
      setPatientScopedConsultations([]);
      setPatientScopedInvoices([]);
      setPatientScopedPayments([]);
      setPatientScopedRefunds([]);
      setPatientScopedNotifications([]);
      setPatientScopedFollowUps([]);
      setFollowUps([]);
      setFollowUpRecalls([]);
      setPatientCommPreferencesList([]);
      setMyPatientCommPreferences(null);
      setPatientConsents([]);
      setPatientConsentHistory([]);
      setCommunicationHistory([]);
      setPatientDocumentsRaw([]);
      setPatientDocumentEventsRaw([]);
      setPatientScopedDocumentsRaw([]);
      setDiagnosticTests([]);
      setDiagnosticPackages([]);
      setDiagnosticOrders([]);
      setDiagnosticSamples([]);
      setDiagnosticResults([]);
      setPatientScopedLabResults([]);
      setDiagnosticQcConfigs([]);
      setDiagnosticQcRecords([]);
      setDiagnosticCriticalAlerts([]);
      setCriticalEscalationPolicy(INITIAL_CRITICAL_ESCALATION_POLICY);
      setVaccineCatalogue([]);
      setVaccinationRecords([]);
      setPatientScopedVaccinationsRaw([]);
      setFeedbackConfig(DEFAULT_FEEDBACK_CONFIG);
      setComplaintCategories(DEFAULT_COMPLAINT_CATEGORIES);
      setComplaintEscalationPolicies(DEFAULT_ESCALATION_POLICIES);
      setPatientFeedback([]);
      setPatientComplaints([]);
      setPatientScopedFeedbackRaw([]);
      setPatientScopedComplaintsRaw([]);
      setCertificateTemplates(DEFAULT_CERTIFICATE_TEMPLATES);
      setMedicalCertificates([]);
      setCertificateVerifications([]);
      setPatientScopedCertificatesRaw([]);
      setCertificateTemplates(DEFAULT_CERTIFICATE_TEMPLATES);
      setMedicalCertificates([]);
      setCertificateVerifications([]);
      setPatientScopedCertificatesRaw([]);
      setPatientAllergies([]);
      setAdverseDrugReactions([]);
      setPatientScopedAllergiesRaw([]);
      setPatientScopedAdrsRaw([]);
      return;
    }

    // Strictly isolated Patient Portal hydration — NEVER touches staff collections
    if (isPatientSession) {
      async function initPatientWorkspace() {
        setPatientLoading(true);
        try {
          if (isDemoPatient) {
            setIsFirebaseLive(false);
            const demoPatient = INITIAL_PATIENTS.find((p) => p.id === 'pat-1') || INITIAL_PATIENTS[0];
            const demoUid = patientAccount?.uid || 'demo-patient-pat-1';
            if (!isMounted) return;
            setMyPatientRecord(demoPatient);
            setPatientScopedAppointments(
              INITIAL_APPOINTMENTS.filter((a) => isRecordOwnedByPatient(a.patientId, demoPatient.id, demoPatient.patientId))
            );
            setPatientScopedConsultations(
              INITIAL_CONSULTATIONS.filter((c) =>
                isConsultationApprovedForPatient(c, demoPatient.id, demoPatient.patientId)
              )
            );
            setPatientScopedInvoices(
              INITIAL_INVOICES.filter((i) => isRecordOwnedByPatient(i.patientId, demoPatient.id, demoPatient.patientId))
            );
            setPatientScopedPayments(
              INITIAL_PAYMENTS.filter((p) => isRecordOwnedByPatient(p.patientId, demoPatient.id, demoPatient.patientId))
            );
            setPatientScopedRefunds(
              INITIAL_REFUNDS.filter((r) => isRecordOwnedByPatient(r.patientId, demoPatient.id, demoPatient.patientId))
            );
            setPatientScopedFollowUps(
              getPatientVisibleFollowUps(
                INITIAL_FOLLOW_UPS,
                demoPatient.id,
                demoPatient.patientId,
                getTodayInTimezone(clinicSettings.timezone)
              )
            );
            setFollowUps([]);
            setFollowUpRecalls([]);
            setCommunicationHistory([]);
            setPatientCommPreferencesList([]);
            setPatientDocumentsRaw([]);
            setPatientDocumentEventsRaw([]);
            setPatientScopedDocumentsRaw(
              filterDocumentsForPatientPortal({
                docs: INITIAL_PATIENT_DOCUMENTS,
                patientDocId: demoPatient.id,
                patientCode: demoPatient.patientId,
              })
            );
            setPatientScopedLabResults(
              filterReleasedLabResultsForPatient(
                INITIAL_DIAGNOSTIC_RESULTS,
                demoPatient.id,
                demoPatient.patientId
              )
            );
            setVaccineCatalogue(INITIAL_VACCINE_CATALOGUE);
            setPatientScopedVaccinationsRaw(
              filterVaccinationsForPatient(
                INITIAL_VACCINATION_RECORDS,
                demoPatient.id,
                demoPatient.patientId
              )
            );
            setFeedbackConfig(INITIAL_FEEDBACK_CONFIG);
            setComplaintCategories(INITIAL_COMPLAINT_CATEGORIES);
            setComplaintEscalationPolicies(INITIAL_COMPLAINT_ESCALATION_POLICIES);
            setPatientScopedFeedbackRaw(
              filterFeedbackForPatient(INITIAL_PATIENT_FEEDBACK, demoUid, demoPatient.id)
            );
            setPatientScopedComplaintsRaw(
              filterComplaintsForPatient(INITIAL_PATIENT_COMPLAINTS, demoUid, demoPatient.id)
            );
            setCertificateTemplates(INITIAL_CERTIFICATE_TEMPLATES);
            setCertificateVerifications(INITIAL_CERTIFICATE_VERIFICATIONS);
            setPatientScopedCertificatesRaw(
              filterCertificatesForPatient(
                INITIAL_MEDICAL_CERTIFICATES,
                demoPatient.id,
                demoPatient.patientId
              )
            );
            setPatientAllergies([]);
            setAdverseDrugReactions([]);
            setPatientScopedAllergiesRaw(
              INITIAL_PATIENT_ALLERGIES.filter(
                (a) => a.patientId === demoPatient.id || a.patientCode === demoPatient.patientId
              )
            );
            setPatientScopedAdrsRaw(
              INITIAL_ADRS.filter(
                (r) => r.patientId === demoPatient.id || r.patientCode === demoPatient.patientId
              )
            );
            const initialDemoPrefs = INITIAL_PATIENT_COMM_PREFERENCES.find(
              (p) => p.patientUid === demoUid
            );
            setMyPatientCommPreferences(
              normalizePatientCommunicationPreferences(
                initialDemoPrefs,
                demoUid,
                demoPatient.id,
                demoPatient.patientId
              )
            );
            setPatientConsents(
              INITIAL_PATIENT_CONSENTS.filter((c) => c.patientUid === demoUid)
            );
            setPatientConsentHistory(
              INITIAL_PATIENT_CONSENT_HISTORY.filter((h) => h.patientUid === demoUid)
            );
            setPatientScopedNotifications([
              createSafeNotification({
                id: 'pat-notif-link-demo',
                recipientUid: demoUid,
                recipientPatientId: demoPatient.id,
                title: 'Patient Portal Verified',
                message: `Your portal account is verified for patient ID ${demoPatient.patientId}. Security alerts remain enabled.`,
                type: 'patient_link_approved',
                category: 'patient_portal',
                relatedRecordId: demoPatient.patientId,
                isEssentialSecurity: true,
              }),
              createSafeNotification({
                id: 'pat-notif-1',
                recipientUid: demoUid,
                recipientPatientId: demoPatient.id,
                title: 'Approved Prescription Available',
                message: 'Your doctor-approved prescription order from Dr. Rajesh Sharma is ready to view or print.',
                type: 'patient_prescription_ready',
                category: 'patient_portal',
                relatedRecordId: 'con-1',
              }),
              createSafeNotification({
                id: 'pat-notif-2',
                recipientUid: demoUid,
                recipientPatientId: demoPatient.id,
                title: 'Payment Receipt Recorded',
                message: 'Payment receipt for invoice INV-2026-0891 is settled and available for download.',
                type: 'patient_payment_updated',
                category: 'finance',
                relatedRecordId: 'inv-1',
              }),
              createSafeNotification({
                id: 'pat-notif-3',
                recipientUid: demoUid,
                recipientPatientId: demoPatient.id,
                title: 'Follow-up Reminder',
                message: 'Your attending physician scheduled a routine follow-up review in 14 days.',
                type: 'follow_up_reminder',
                category: 'appointments',
              }),
            ]);
            return;
          }

          if (firebaseUser && !isDemoMode) {
            setIsFirebaseLive(true);
            const myReqs = await listMyPatientLinkRequestsFromFirestore(firebaseUser.uid).catch(
              () => []
            );
            if (isMounted) setPatientLinkRequests(myReqs);

            if (isPatientActiveLinked && patientAccount?.linkedPatientDocId) {
              const [remoteClinicSettings, remoteClinicalConfig, scoped] = await Promise.all([
                loadClinicSettingsFromFirestore().catch(() => null),
                loadClinicalConfigFromFirestore().catch(() => null),
                loadPatientScopedWorkspaceFromFirestore({
                  uid: firebaseUser.uid,
                  linkedPatientDocId: patientAccount.linkedPatientDocId,
                  linkedPatientCode: patientAccount.linkedPatientId,
                }),
              ]);

              if (!isMounted) return;
              if (remoteClinicSettings) {
                setClinicSettings((prev) => ({ ...prev, ...remoteClinicSettings }));
              }
              if (remoteClinicalConfig) {
                if (Array.isArray(remoteClinicalConfig.departments) && remoteClinicalConfig.departments.length > 0) {
                  setDepartments(remoteClinicalConfig.departments);
                }
                if (Array.isArray(remoteClinicalConfig.doctors) && remoteClinicalConfig.doctors.length > 0) {
                  setDoctors(remoteClinicalConfig.doctors);
                }
                if (Array.isArray(remoteClinicalConfig.branches) && remoteClinicalConfig.branches.length > 0) {
                  setBranches(remoteClinicalConfig.branches);
                }
              }

              setMyPatientRecord(scoped.patient);
              setPatientScopedAppointments(scoped.appointments);
              setPatientScopedConsultations(
                scoped.consultations.filter((c) =>
                  isConsultationApprovedForPatient(
                    c,
                    patientAccount.linkedPatientDocId,
                    patientAccount.linkedPatientId
                  )
                )
              );
              setPatientScopedInvoices(scoped.invoices);
              setPatientScopedPayments(scoped.payments);
              setPatientScopedRefunds(scoped.refunds);
              setAppointmentSlots(scoped.slotLocks);
              setPatientCorrectionRequests(scoped.correctionRequests);
              setPatientScopedNotifications(scoped.notifications);
              setPatientScopedFollowUps(
                getPatientVisibleFollowUps(
                  scoped.followUps,
                  patientAccount.linkedPatientDocId,
                  patientAccount.linkedPatientId,
                  getTodayInTimezone(
                    remoteClinicSettings?.timezone || clinicSettings.timezone
                  )
                )
              );
              setMyPatientCommPreferences(scoped.communicationPreferences);
              setPatientConsents(scoped.consents);
              setPatientConsentHistory(scoped.consentHistory);
              setCommunicationHistory([]);
              setPatientDocumentsRaw([]);
              setPatientDocumentEventsRaw([]);
              setPatientScopedDocumentsRaw(
                filterDocumentsForPatientPortal({
                  docs: scoped.documents,
                  patientDocId: patientAccount.linkedPatientDocId,
                  patientCode: patientAccount.linkedPatientId,
                })
              );
              setPatientScopedLabResults(
                filterReleasedLabResultsForPatient(
                  scoped.labResults,
                  patientAccount.linkedPatientDocId,
                  patientAccount.linkedPatientId
                )
              );
              setPatientScopedImagingAppointments(
                filterImagingAppointmentsForPatient(
                  scoped.imagingAppointments,
                  patientAccount.linkedPatientDocId
                )
              );
              setPatientScopedImagingReports(
                filterReleasedImagingReportsForPatient(
                  scoped.imagingReports,
                  patientAccount.linkedPatientDocId
                )
              );
              setPatientScopedVaccinationsRaw(scoped.vaccinations);
              const [patVacCat, remoteFbCfg, remoteCmpCats, remoteEscPolicies] = await Promise.all([
                listVaccineCatalogueFromFirestore(100).catch(() => []),
                loadFeedbackConfigFromFirestore().catch(() => null),
                listComplaintCategoriesFromFirestore(100).catch(() => []),
                listComplaintEscalationPoliciesFromFirestore(25).catch(() => []),
              ]);
              if (isMounted && patVacCat.length > 0) {
                setVaccineCatalogue(patVacCat);
              }
              if (isMounted) {
                if (remoteFbCfg) setFeedbackConfig(remoteFbCfg);
                if (remoteCmpCats.length > 0) setComplaintCategories(remoteCmpCats);
                if (remoteEscPolicies.length > 0) setComplaintEscalationPolicies(remoteEscPolicies);
                setPatientScopedFeedbackRaw(scoped.feedback);
                setPatientScopedComplaintsRaw(scoped.complaints);
                setPatientScopedCertificatesRaw(scoped.certificates);
                setPatientScopedExternalRecordsRaw(scoped.externalRecords);
                setPatientScopedAllergiesRaw(scoped.allergies);
                setPatientScopedAdrsRaw(scoped.adverseReactions);
              }
            } else {
              setMyPatientRecord(null);
              setPatientScopedAppointments([]);
              setPatientScopedConsultations([]);
              setPatientScopedInvoices([]);
              setPatientScopedPayments([]);
              setPatientScopedRefunds([]);
              setPatientScopedNotifications([]);
              setPatientScopedFollowUps([]);
              setMyPatientCommPreferences(
                createDefaultPatientCommunicationPreferences({
                  patientUid: firebaseUser.uid,
                })
              );
              setPatientConsents([]);
              setPatientConsentHistory([]);
              setCommunicationHistory([]);
              setPatientDocumentsRaw([]);
              setPatientDocumentEventsRaw([]);
              setPatientScopedDocumentsRaw([]);
              setPatientScopedLabResults([]);
              setPatientScopedImagingAppointments([]);
              setPatientScopedImagingReports([]);
              setPatientScopedVaccinationsRaw([]);
              setPatientScopedFeedbackRaw([]);
              setPatientScopedComplaintsRaw([]);
              setPatientScopedCertificatesRaw([]);
              setPatientScopedExternalRecordsRaw([]);
              setPatientScopedAllergiesRaw([]);
              setPatientScopedAdrsRaw([]);
            }
            reportConnectivitySuccess();
          }
        } catch (err) {
          reportConnectivityFailure(err);
        } finally {
          if (isMounted) setPatientLoading(false);
        }
      }

      initPatientWorkspace();
      return () => {
        isMounted = false;
      };
    }

    // Demo Staff Preview Mode — Strictly in-memory mock data, zero Firestore reads/writes
    if (isDemoMode || !firebaseUser) {
      setIsFirebaseLive(false);
      setIsSyncing(false);
      setPatients(INITIAL_PATIENTS);
      setMedicines(INITIAL_MEDICINES);
      setMedicineBatches([
        ...INITIAL_MEDICINES.filter((m) => m.category !== 'Vaccines').map((m) => ({
          id: `bat-${m.id}-primary`,
          medicineId: m.id,
          medicineName: m.name,
          batchNumber: m.batchNumber,
          expiryDate: m.expiryDate,
          mrp: m.mrp,
          sellingPrice: m.sellingPrice,
          purchasePrice: m.purchasePrice,
          stock: m.stock,
          unit: m.unit,
          rackLocation: m.rackLocation,
          receivedDate: '2026-03-01',
          branchId: DEFAULT_BRANCH_ID,
        })),
        ...INITIAL_VACCINE_BATCHES,
      ]);
      setDispensings([]);
      setStockMovements([]);
      setStockTransfers([]);
      setInvoices(INITIAL_INVOICES);
      setPayments(INITIAL_PAYMENTS);
      setRefunds(INITIAL_REFUNDS);
      setAppointments(INITIAL_APPOINTMENTS);
      setConsultations(INITIAL_CONSULTATIONS);
      setPrescriptions(
        INITIAL_CONSULTATIONS.map((c) => buildPrescriptionRecordFromConsultation(c))
      );
      setSuppliers(INITIAL_SUPPLIERS);
      setPurchases(INITIAL_PURCHASES);
      setExpenses(INITIAL_EXPENSES);
      setExpenseApprovals(INITIAL_EXPENSE_APPROVALS);
      setSalaryPayments(INITIAL_SALARY_PAYMENTS);
      setSupplierPayments(INITIAL_SUPPLIER_PAYMENTS);
      setStaff(INITIAL_STAFF);
      setStaffUsers([]);
      setStaffInvitations(INITIAL_INVITATIONS);
      setAuditLogs(INITIAL_AUDIT_LOGS);
      setNotifications(INITIAL_NOTIFICATIONS);
      setPurchaseReceipts([]);
      setPurchaseInvoices([]);
      setPurchaseReturns([]);
      setSupplierLedger([]);
      setPatientAccounts([]);
      setPatientLinkRequests([]);
      setPatientCorrectionRequests([]);
      setAppointmentSlots([]);
      if (canRoleAccessFollowUpModule(currentUser?.role)) {
        setFollowUps(INITIAL_FOLLOW_UPS);
        setFollowUpRecalls(INITIAL_FOLLOW_UP_RECALLS);
      } else {
        setFollowUps([]);
        setFollowUpRecalls([]);
      }
      if (canRoleViewConsentStatus(currentUser?.role)) {
        setPatientCommPreferencesList(INITIAL_PATIENT_COMM_PREFERENCES);
        setPatientConsents(INITIAL_PATIENT_CONSENTS);
        setPatientConsentHistory(INITIAL_PATIENT_CONSENT_HISTORY);
      } else {
        setPatientCommPreferencesList([]);
        setPatientConsents([]);
        setPatientConsentHistory([]);
      }
      if (canRoleViewCommunicationHistory(currentUser?.role)) {
        setCommunicationHistory(INITIAL_COMMUNICATION_HISTORY);
      } else {
        setCommunicationHistory([]);
      }
      if (canRoleOpenPatientDocuments(currentUser?.role)) {
        setPatientDocumentsRaw(INITIAL_PATIENT_DOCUMENTS);
        setPatientDocumentEventsRaw(
          currentUser?.role === 'Admin' || currentUser?.role === 'Doctor'
            ? INITIAL_PATIENT_DOCUMENT_EVENTS
            : []
        );
      } else {
        setPatientDocumentsRaw([]);
        setPatientDocumentEventsRaw([]);
      }
      setPatientScopedDocumentsRaw([]);
      const demoLabActor: LabActorContext = {
        uid: currentUser?.uid || currentUser?.id || 'demo-staff',
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role,
        status: currentUser?.status || 'active',
        labAuthorized: currentUser?.labAuthorized,
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      setDiagnosticTests(INITIAL_DIAGNOSTIC_TESTS);
      setDiagnosticPackages(INITIAL_DIAGNOSTIC_PACKAGES);
      setDiagnosticOrders(
        currentUser?.role === 'Accountant' ? [] : INITIAL_DIAGNOSTIC_ORDERS
      );
      setDiagnosticSamples(
        currentUser?.role === 'Accountant' ? [] : INITIAL_DIAGNOSTIC_SAMPLES
      );
      setDiagnosticResults(
        INITIAL_DIAGNOSTIC_RESULTS.map((r) => redactDiagnosticResultForRole(r, demoLabActor)).filter(
          (r): r is DiagnosticResultRecord => Boolean(r)
        )
      );
      setDiagnosticQcConfigs(
        currentUser?.role === 'Accountant' ? [] : INITIAL_DIAGNOSTIC_QC_CONFIGS
      );
      setDiagnosticQcRecords(
        currentUser?.role === 'Accountant' ? [] : INITIAL_DIAGNOSTIC_QC_RECORDS
      );
      setDiagnosticCriticalAlerts(
        currentUser?.role === 'Accountant' ? [] : INITIAL_CRITICAL_RESULT_ALERTS
      );
      setCriticalEscalationPolicy(INITIAL_CRITICAL_ESCALATION_POLICY);
      setPatientScopedLabResults([]);
      const demoRadiologyActor: RadiologyActor = {
        uid: currentUser?.uid || currentUser?.id || 'demo-staff',
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role || 'Receptionist',
        status: currentUser?.status || 'active',
        labAuthorized: currentUser?.labAuthorized,
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      setImagingTests(INITIAL_IMAGING_TESTS);
      setImagingOrders(
        INITIAL_IMAGING_ORDERS.map((o) => redactImagingOrderForRole(o, demoRadiologyActor)).filter(
          (o): o is ImagingOrder => Boolean(o)
        )
      );
      setImagingAppointments(
        currentUser?.role === 'Accountant' ? [] : INITIAL_IMAGING_APPOINTMENTS
      );
      setImagingReports(
        INITIAL_IMAGING_REPORTS.map((r) => redactImagingReportForRole(r, demoRadiologyActor)).filter(
          (r): r is ImagingReportRecord => Boolean(r)
        )
      );
      setPatientScopedImagingAppointments([]);
      setPatientScopedImagingReports([]);
      setSpecialists(INITIAL_SPECIALIST_DIRECTORY);
      setReferrals(
        INITIAL_CLINICAL_REFERRALS.map((r) => redactReferralForRole(r, demoRadiologyActor)).filter(
          (r): r is ClinicalReferralRecord => Boolean(r)
        )
      );
      setCarePlans(
        INITIAL_CLINICAL_CARE_PLANS.map((cp) => redactCarePlanForRole(cp, demoRadiologyActor)).filter(
          (cp): cp is ClinicalCarePlanRecord => Boolean(cp)
        )
      );
      setVaccineCatalogue(INITIAL_VACCINE_CATALOGUE);
      setVaccinationRecords(
        currentUser?.role === 'Accountant' ? [] : INITIAL_VACCINATION_RECORDS
      );
      const demoQualityActor: ServiceQualityActor = {
        uid: currentUser?.uid || currentUser?.id || 'demo-staff',
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role || 'Receptionist',
        status: currentUser?.status || 'active',
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      setFeedbackConfig(INITIAL_FEEDBACK_CONFIG);
      setComplaintCategories(INITIAL_COMPLAINT_CATEGORIES);
      setComplaintEscalationPolicies(INITIAL_COMPLAINT_ESCALATION_POLICIES);
      setPatientFeedback(INITIAL_PATIENT_FEEDBACK);
      setPatientComplaints(
        filterComplaintsForStaff(INITIAL_PATIENT_COMPLAINTS, demoQualityActor).map((c) =>
          currentUser?.role === 'Accountant' ? { ...c, internalNotes: [] } : c
        )
      );
      const demoCertActor: CertificateActorContext = {
        uid: currentUser?.uid || currentUser?.id || 'demo-staff',
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role || 'Receptionist',
        status: currentUser?.status || 'active',
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      setCertificateTemplates(INITIAL_CERTIFICATE_TEMPLATES);
      setCertificateVerifications(INITIAL_CERTIFICATE_VERIFICATIONS);
      setMedicalCertificates(
        filterCertificatesForStaff(INITIAL_MEDICAL_CERTIFICATES, demoCertActor)
      );
      setPatientAllergies(
        currentUser?.role === 'Accountant' ? [] : INITIAL_PATIENT_ALLERGIES
      );
      setAdverseDrugReactions(
        currentUser?.role === 'Accountant' ? [] : INITIAL_ADRS
      );
      setPatientScopedAllergiesRaw([]);
      setPatientScopedAdrsRaw([]);
      return;
    }

    // Live Firebase Staff Session — Hydrate solely from Firestore without seeding mock data
    async function initFirestore() {
      setIsSyncing(true);
      setPatients([]);
      setMedicines([]);
      setMedicineBatches([]);
      setDispensings([]);
      setStockMovements([]);
      setStockTransfers([]);
      setInvoices([]);
      setPayments([]);
      setRefunds([]);
      setAppointments([]);
      setConsultations([]);
      setPrescriptions([]);
      setSuppliers([]);
      setPurchases([]);
      setPurchaseReceipts([]);
      setPurchaseInvoices([]);
      setPurchaseReturns([]);
      setSupplierPayments([]);
      setSupplierLedger([]);
      setExpenses([]);
      setExpenseApprovals([]);
      setSalaryPayments([]);
      setStaff([]);
      setStaffUsers([]);
      setStaffInvitations([]);
      setAuditLogs([]);
      setNotifications([]);
      setPatientAccounts([]);
      setPatientLinkRequests([]);
      setPatientCorrectionRequests([]);
      setAppointmentSlots([]);
      setFollowUps([]);
      setFollowUpRecalls([]);
      setPatientCommPreferencesList([]);
      setMyPatientCommPreferences(null);
      setPatientConsents([]);
      setPatientConsentHistory([]);
      setCommunicationHistory([]);
      setPatientDocumentsRaw([]);
      setPatientDocumentEventsRaw([]);
      setPatientScopedDocumentsRaw([]);
      setDiagnosticTests([]);
      setDiagnosticPackages([]);
      setDiagnosticOrders([]);
      setDiagnosticSamples([]);
      setDiagnosticResults([]);
      setPatientScopedLabResults([]);
      setDiagnosticQcConfigs([]);
      setDiagnosticQcRecords([]);
      setDiagnosticCriticalAlerts([]);
      setImagingTests([]);
      setImagingOrders([]);
      setImagingAppointments([]);
      setImagingReports([]);
      setPatientScopedImagingAppointments([]);
      setPatientScopedImagingReports([]);
      setVaccineCatalogue([]);
      setVaccinationRecords([]);
      setPatientScopedVaccinationsRaw([]);
      setFeedbackConfig(DEFAULT_FEEDBACK_CONFIG);
      setComplaintCategories(DEFAULT_COMPLAINT_CATEGORIES);
      setComplaintEscalationPolicies(DEFAULT_ESCALATION_POLICIES);
      setPatientFeedback([]);
      setPatientComplaints([]);
      setPatientScopedFeedbackRaw([]);
      setPatientScopedComplaintsRaw([]);
      setPatientAllergies([]);
      setAdverseDrugReactions([]);
      setPatientScopedAllergiesRaw([]);
      setPatientScopedAdrsRaw([]);

      try {
        await testConnection();

        const role = currentUser?.role;
        const canReadClinicalNotes = role === 'Admin' || role === 'Doctor';
        const canReadApprovedRx =
          canReadClinicalNotes || role === 'Pharmacist' || role === 'Receptionist';

        const [
          patSnap,
          medSnap,
          invSnap,
          paySnap,
          refSnap,
          aptSnap,
          consSnap,
          rxSnap,
          expSnap,
          eappSnap,
          supSnap,
          poSnap,
          rcptSnap,
          pinvSnap,
          spaySnap,
          pretSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'patients'), limit(100))),
          getDocs(query(collection(db, 'medicines'), limit(100))),
          getDocs(query(collection(db, 'invoices'), limit(100))),
          getDocs(query(collection(db, 'payments'), limit(100))),
          getDocs(query(collection(db, 'refunds'), limit(100))),
          getDocs(query(collection(db, 'appointments'), limit(100))),
          canReadClinicalNotes
            ? getDocs(query(collection(db, 'consultations'), limit(100)))
            : Promise.resolve(null),
          canReadApprovedRx
            ? getDocs(
                canReadClinicalNotes
                  ? query(collection(db, 'prescriptions'), limit(100))
                  : query(
                      collection(db, 'prescriptions'),
                      where('prescriptionStatus', '==', 'Approved'),
                      limit(100)
                    )
              ).catch(() => null)
            : Promise.resolve(null),
          getDocs(query(collection(db, 'expenses'), limit(100))),
          getDocs(query(collection(db, 'expenseApprovals'), limit(100))),
          getDocs(query(collection(db, 'suppliers'), limit(100))),
          getDocs(query(collection(db, 'purchases'), limit(100))),
          getDocs(query(collection(db, 'purchaseReceipts'), limit(100))),
          getDocs(query(collection(db, 'purchaseInvoices'), limit(100))),
          getDocs(query(collection(db, 'supplierPayments'), limit(100))),
          getDocs(query(collection(db, 'purchaseReturns'), limit(100))),
        ]);

        if (isMounted) {
          setPatients(patSnap.docs.map((d) => d.data() as Patient));
          setMedicines(medSnap.docs.map((d) => d.data() as Medicine));
          setInvoices(invSnap.docs.map((d) => d.data() as Invoice));
          setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
          setRefunds(refSnap.docs.map((d) => d.data() as BillingRefund));
          setAppointments(aptSnap.docs.map((d) => d.data() as Appointment));
          const hydratedConsultations = consSnap
            ? consSnap.docs.map((d) => {
                const raw = d.data() as Consultation;
                return {
                  ...raw,
                  prescriptionStatus: raw.prescriptionStatus || 'Draft',
                };
              })
            : [];
          setConsultations(hydratedConsultations);

          const rxFromStore = rxSnap
            ? rxSnap.docs.map((d) => d.data() as PrescriptionRecord)
            : [];
          if (rxFromStore.length > 0) {
            setPrescriptions(rxFromStore);
          } else if (canReadClinicalNotes && hydratedConsultations.length > 0) {
            setPrescriptions(
              hydratedConsultations.map((c) => buildPrescriptionRecordFromConsultation(c))
            );
          } else {
            setPrescriptions([]);
          }

          setExpenses(expSnap.docs.map((d) => d.data() as Expense));
          setExpenseApprovals(eappSnap.docs.map((d) => d.data() as ExpenseApproval));
          setSuppliers(supSnap.docs.map((d) => d.data() as Supplier));
          setPurchases(poSnap.docs.map((d) => d.data() as PurchaseOrder));
          setPurchaseReceipts(rcptSnap.docs.map((d) => d.data() as PurchaseReceipt));
          setPurchaseInvoices(pinvSnap.docs.map((d) => d.data() as PurchaseInvoice));
          setSupplierPayments(spaySnap.docs.map((d) => d.data() as SupplierPayment));
          setPurchaseReturns(pretSnap.docs.map((d) => d.data() as PurchaseReturn));
        }

        // Phase 13 & Phase 22: Patient portal linking, slots, batches, dispensings & stock movements
        const canReadDispensings =
          role === 'Admin' || role === 'Pharmacist' || role === 'Doctor' || role === 'Receptionist';
        const canReadStockMovements =
          role === 'Admin' || role === 'Pharmacist' || role === 'Accountant';
        const canReadFollowUps = canRoleAccessFollowUpModule(role);

        const [
          remotePatAccts,
          remoteLinkReqs,
          remoteCorrReqs,
          remoteSlots,
          remoteBatches,
          remoteDispensings,
          remoteMovements,
          remoteFollowUps,
          remoteFollowUpRecalls,
          remotePatPrefs,
          remotePatConsents,
          remotePatConsentHist,
          remoteCommHistory,
          remotePatDocuments,
          remotePatDocEvents,
          remoteBranchTransfers,
        ] = await Promise.all([
          listPatientAccountsFromFirestore(100).catch(() => []),
          listAllPatientLinkRequestsFromFirestore(100).catch(() => []),
          listAllCorrectionRequestsFromFirestore(100).catch(() => []),
          getDocs(query(collection(db, 'appointmentSlots'), limit(200)))
            .then((s) => s.docs.map((d) => d.data() as AppointmentSlotRecord))
            .catch(() => []),
          getDocs(query(collection(db, 'medicineBatches'), limit(200)))
            .then((s) => s.docs.map((d) => d.data() as MedicineBatch))
            .catch(() => []),
          canReadDispensings
            ? getDocs(query(collection(db, 'dispensings'), limit(150)))
                .then((s) => s.docs.map((d) => d.data() as DispensingRecord))
                .catch(() => [])
            : Promise.resolve([]),
          canReadStockMovements
            ? getDocs(query(collection(db, 'stockMovements'), limit(200)))
                .then((s) => s.docs.map((d) => d.data() as StockMovementRecord))
                .catch(() => [])
            : Promise.resolve([]),
          canReadFollowUps
            ? getDocs(query(collection(db, 'followUps'), limit(150)))
                .then((s) => s.docs.map((d) => d.data() as FollowUpRecommendation))
                .catch(() => [])
            : Promise.resolve([]),
          canReadFollowUps
            ? getDocs(query(collection(db, 'followUpRecalls'), limit(150)))
                .then((s) => s.docs.map((d) => d.data() as FollowUpRecallAttempt))
                .catch(() => [])
            : Promise.resolve([]),
          canRoleViewConsentStatus(role)
            ? listPatientCommPreferencesForStaffFromFirestore(150).catch(() => [])
            : Promise.resolve([]),
          canRoleViewConsentStatus(role)
            ? listPatientConsentsForStaffFromFirestore(150).catch(() => [])
            : Promise.resolve([]),
          canRoleViewConsentStatus(role)
            ? listPatientConsentHistoryForStaffFromFirestore(200).catch(() => [])
            : Promise.resolve([]),
          canRoleViewCommunicationHistory(role)
            ? listCommunicationHistoryFromFirestore(200).catch(() => [])
            : Promise.resolve([]),
          canRoleOpenPatientDocuments(role)
            ? listPatientDocumentsForStaffFromFirestore(role, 150).catch(() => [])
            : Promise.resolve([]),
          role === 'Admin' || role === 'Doctor'
            ? listDocumentAuditEventsForStaffFromFirestore(role, 200).catch(() => [])
            : Promise.resolve([]),
          canReadStockMovements
            ? getDocs(query(collection(db, 'branchTransfers'), limit(150)))
                .then((s) => s.docs.map((d) => d.data() as BranchStockTransfer))
                .catch(() => [])
            : Promise.resolve([]),
        ]);

        const [
          diagCatalog,
          remoteDiagOrders,
          remoteDiagSamples,
          remoteDiagResults,
          remoteQcConfigs,
          remoteQcRecords,
          remoteCriticalAlerts,
          remoteLabSafetyPolicy,
          remoteImagingTests,
          remoteImagingOrders,
          remoteImagingAppointments,
          remoteImagingReports,
          remoteSpecialists,
          remoteReferrals,
          remoteCarePlans,
          remoteVaccineCatalogue,
          remoteVaccinationRecords,
          remoteFeedbackConfig,
          remoteComplaintCategories,
          remoteEscalationPolicies,
          remotePatientFeedback,
          remotePatientComplaints,
          remoteComplaintNotes,
          remoteCertificateTemplates,
          remoteMedicalCertificates,
          remotePatientAllergies,
          remoteAdrs,
          remoteChronicConditions,
          remoteMonitoringPlans,
          remoteChronicReviews,
          remoteSelfMeasurements,
        ] = await Promise.all([
          listDiagnosticCatalogFromFirestore().catch(() => ({ tests: [], packages: [] })),
          listDiagnosticOrdersFromFirestore(role, 150).catch(() => []),
          listDiagnosticSamplesFromFirestore(role, 200).catch(() => []),
          listDiagnosticResultsFromFirestore({
            role,
            labAuthorized: currentUser?.labAuthorized,
            maxResults: 150,
          }).catch(() => []),
          listDiagnosticQcConfigsFromFirestore(role, currentUser?.labAuthorized, 100).catch(
            () => []
          ),
          listDiagnosticQcRecordsFromFirestore(role, currentUser?.labAuthorized, 200).catch(
            () => []
          ),
          listCriticalResultAlertsFromFirestore(role, currentUser?.labAuthorized, 150).catch(
            () => []
          ),
          loadLabSafetyPolicyFromFirestore().catch(() => null),
          listImagingTestsFromFirestore(role, 150).catch(() => []),
          listImagingOrdersFromFirestore(role, 150).catch(() => []),
          listImagingAppointmentsFromFirestore(role, 200).catch(() => []),
          listImagingReportsFromFirestore({
            role,
            labAuthorized: currentUser?.labAuthorized,
            maxResults: 150,
          }).catch(() => []),
          listSpecialistDirectoryFromFirestore(100).catch(() => []),
          listClinicalReferralsFromFirestore(role, 150).catch(() => []),
          listClinicalCarePlansFromFirestore(role, 150).catch(() => []),
          listVaccineCatalogueFromFirestore(100).catch(() => []),
          listVaccinationRecordsFromFirestore(role, 200).catch(() => []),
          loadFeedbackConfigFromFirestore().catch(() => null),
          listComplaintCategoriesFromFirestore(100).catch(() => []),
          listComplaintEscalationPoliciesFromFirestore(25).catch(() => []),
          listPatientFeedbackFromFirestore(250).catch(() => []),
          listPatientComplaintsFromFirestore(250).catch(() => []),
          listComplaintInternalNotesFromFirestore(role, 300).catch(() => []),
          listCertificateTemplatesFromFirestore(50).catch(() => []),
          listMedicalCertificatesFromFirestore(role, 250).catch(() => []),
          role !== 'Accountant'
            ? listPatientAllergiesFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
          role !== 'Accountant'
            ? listAdrsFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
          role !== 'Accountant'
            ? listChronicConditionsFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
          role !== 'Accountant'
            ? listMonitoringPlansFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
          role !== 'Accountant'
            ? listChronicReviewsFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
          role !== 'Accountant'
            ? listSelfMeasurementsFromFirestore({ maxResults: 300 }).catch(() => [])
            : Promise.resolve([]),
        ]);

        const liveLabActor: LabActorContext = {
          uid: firebaseUser?.uid || currentUser?.uid || currentUser?.id || 'system',
          name: currentUser?.name || 'Clinic Staff',
          role: currentUser?.role,
          status: currentUser?.status || 'active',
          labAuthorized: currentUser?.labAuthorized,
          branchId: currentUser?.branchId,
          branchIds: currentUser?.branchIds,
        };
        const liveRadiologyActor: RadiologyActor = {
          uid: liveLabActor.uid,
          name: liveLabActor.name,
          role: liveLabActor.role || 'Receptionist',
          status: liveLabActor.status || 'active',
          labAuthorized: liveLabActor.labAuthorized,
          branchId: liveLabActor.branchId,
          branchIds: liveLabActor.branchIds,
        };

        if (isMounted) {
          setPatientAccounts(remotePatAccts);
          setPatientLinkRequests(remoteLinkReqs);
          setPatientCorrectionRequests(remoteCorrReqs);
          setAppointmentSlots(remoteSlots);
          setMedicineBatches(remoteBatches);
          setDispensings(remoteDispensings);
          setStockMovements(remoteMovements);
          setStockTransfers(remoteBranchTransfers);
          setFollowUps(remoteFollowUps);
          setFollowUpRecalls(remoteFollowUpRecalls);
          setPatientCommPreferencesList(remotePatPrefs);
          setPatientConsents(remotePatConsents);
          setPatientConsentHistory(remotePatConsentHist);
          setCommunicationHistory(remoteCommHistory);
          setPatientDocumentsRaw(remotePatDocuments);
          setPatientDocumentEventsRaw(remotePatDocEvents);
          setDiagnosticTests(diagCatalog.tests);
          setDiagnosticPackages(diagCatalog.packages);
          setDiagnosticOrders(remoteDiagOrders);
          setDiagnosticSamples(remoteDiagSamples);
          setDiagnosticResults(
            remoteDiagResults
              .map((r) => redactDiagnosticResultForRole(r, liveLabActor))
              .filter((r): r is DiagnosticResultRecord => Boolean(r))
          );
          setDiagnosticQcConfigs(remoteQcConfigs);
          setDiagnosticQcRecords(remoteQcRecords);
          setDiagnosticCriticalAlerts(remoteCriticalAlerts);
          if (remoteLabSafetyPolicy) {
            setCriticalEscalationPolicy(remoteLabSafetyPolicy);
          }
          setImagingTests(remoteImagingTests);
          setImagingOrders(
            remoteImagingOrders
              .map((o) => redactImagingOrderForRole(o, liveRadiologyActor))
              .filter((o): o is ImagingOrder => Boolean(o))
          );
          setImagingAppointments(remoteImagingAppointments);
          setImagingReports(
            remoteImagingReports
              .map((r) => redactImagingReportForRole(r, liveRadiologyActor))
              .filter((r): r is ImagingReportRecord => Boolean(r))
          );
          setSpecialists(remoteSpecialists);
          setReferrals(
            remoteReferrals
              .map((r) => redactReferralForRole(r, liveRadiologyActor))
              .filter((r): r is ClinicalReferralRecord => Boolean(r))
          );
          setCarePlans(
            remoteCarePlans
              .map((cp) => redactCarePlanForRole(cp, liveRadiologyActor))
              .filter((cp): cp is ClinicalCarePlanRecord => Boolean(cp))
          );
          setVaccineCatalogue(remoteVaccineCatalogue);
          setVaccinationRecords(remoteVaccinationRecords);
          if (remoteFeedbackConfig) setFeedbackConfig(remoteFeedbackConfig);
          if (remoteComplaintCategories.length > 0) setComplaintCategories(remoteComplaintCategories);
          if (remoteEscalationPolicies.length > 0) {
            setComplaintEscalationPolicies(remoteEscalationPolicies);
          }
          setPatientFeedback(remotePatientFeedback);
          const notesByComplaint = new Map<string, ComplaintInternalNoteRecord[]>();
          for (const noteRec of remoteComplaintNotes) {
            const arr = notesByComplaint.get(noteRec.complaintId) || [];
            arr.push(noteRec);
            notesByComplaint.set(noteRec.complaintId, arr);
          }
          const liveQualityActor: ServiceQualityActor = {
            uid: firebaseUser?.uid || currentUser?.uid || currentUser?.id || 'system',
            name: currentUser?.name || 'Clinic Staff',
            role: currentUser?.role || 'Receptionist',
            status: currentUser?.status || 'active',
            branchId: currentUser?.branchId,
            branchIds: currentUser?.branchIds,
          };
          setPatientComplaints(
            filterComplaintsForStaff(
              remotePatientComplaints.map((c) => ({
                ...c,
                internalNotes: (notesByComplaint.get(c.id) || []).map(
                  ({ complaintId: _cid, branchId: _bid, ...noteFields }) => noteFields
                ),
              })),
              liveQualityActor
            )
          );
          if (remoteCertificateTemplates.length > 0) {
            setCertificateTemplates(remoteCertificateTemplates);
          }
          const liveCertActor: CertificateActorContext = {
            uid: liveQualityActor.uid,
            name: liveQualityActor.name,
            role: liveQualityActor.role,
            status: (liveQualityActor.status as AccountStatus) || 'active',
            branchId: liveQualityActor.branchId,
            branchIds: liveQualityActor.branchIds,
          };
          setMedicalCertificates(
            filterCertificatesForStaff(remoteMedicalCertificates, liveCertActor)
          );
          setPatientAllergies(remotePatientAllergies);
          setAdverseDrugReactions(remoteAdrs);
          setChronicConditions(remoteChronicConditions);
          setMonitoringPlans(remoteMonitoringPlans);
          setChronicReviews(remoteChronicReviews);
          setPatientSelfMeasurements(remoteSelfMeasurements);
        }

        const remoteStaff = await listStaffMembersFromFirestore(100);
        if (isMounted) {
          setStaff(remoteStaff);
        }

        const remotePerms = await loadRolePermissionsFromFirestore();
        if (remotePerms && isMounted) {
          setRolePermissions((prev) => ({
            Admin: normalizeRolePermissions('Admin', remotePerms.Admin || prev.Admin),
            Doctor: normalizeRolePermissions('Doctor', remotePerms.Doctor || prev.Doctor),
            Receptionist: normalizeRolePermissions(
              'Receptionist',
              remotePerms.Receptionist || prev.Receptionist
            ),
            Pharmacist: normalizeRolePermissions(
              'Pharmacist',
              remotePerms.Pharmacist || prev.Pharmacist
            ),
            Accountant: normalizeRolePermissions(
              'Accountant',
              remotePerms.Accountant || prev.Accountant
            ),
          }));
        }

        const [remoteClinicSettings, remoteClinicalConfig, remoteClinicPrefs] = await Promise.all([
          loadClinicSettingsFromFirestore(),
          loadClinicalConfigFromFirestore(),
          loadClinicDefaultPreferencesFromFirestore(),
        ]);

        if (isMounted && remoteClinicSettings) {
          setClinicSettings((prev) => ({ ...prev, ...remoteClinicSettings }));
        }
        if (isMounted && remoteClinicalConfig) {
          if (Array.isArray(remoteClinicalConfig.departments) && remoteClinicalConfig.departments.length > 0) {
            setDepartments(remoteClinicalConfig.departments);
          }
          if (Array.isArray(remoteClinicalConfig.doctors) && remoteClinicalConfig.doctors.length > 0) {
            setDoctors(remoteClinicalConfig.doctors);
          }
          if (Array.isArray(remoteClinicalConfig.branches) && remoteClinicalConfig.branches.length > 0) {
            setBranches(remoteClinicalConfig.branches);
          }
        }
        if (isMounted && remoteClinicPrefs) {
          setClinicDefaultPreferences((prev) => ({
            ...prev,
            ...remoteClinicPrefs,
            notificationPreferences: {
              ...prev.notificationPreferences,
              ...(remoteClinicPrefs.notificationPreferences || {}),
            },
          }));
        }

        if (isMounted) {
          setIsFirebaseLive(true);
        }
        reportConnectivitySuccess();
      } catch (err) {
        reportConnectivityFailure(err);
        console.warn('Firestore initial sync error in live mode:', err);
        if (isMounted) setIsFirebaseLive(false);
      } finally {
        if (isMounted) setIsSyncing(false);
      }
    }

    initFirestore();
    return () => {
      isMounted = false;
    };
  }, [
    isAuthLoading,
    isAuthenticated,
    isPatientSession,
    isDemoPatient,
    isDemoMode,
    isPatientActiveLinked,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
  ]);

  // Role-gated Salary Payment sync (Live Firebase only)
  useEffect(() => {
    let isMounted = true;
    if (!firebaseUser || isDemoMode || !canAccessPayroll) return;

    async function syncSalaryPayments() {
      try {
        const salSnap = await getDocs(query(collection(db, 'salaryPayments'), limit(100)));
        if (isMounted) {
          setSalaryPayments(salSnap.docs.map((d) => d.data() as SalaryPayment));
        }
      } catch {
        // Keep empty/existing state on read error
      }
    }

    syncSalaryPayments();
    return () => {
      isMounted = false;
    };
  }, [firebaseUser, isDemoMode, canAccessPayroll]);

  // Admin-gated Users, Invitations & Audit Logs hydration
  useEffect(() => {
    let isMounted = true;
    if (!firebaseUser || isDemoMode || !isAdminActor) return;

    async function syncAdminGovernance() {
      try {
        const [usersList, invitesList] = await Promise.all([
          listAllStaff(100),
          listStaffInvitationsFromFirestore(100),
        ]);
        if (isMounted) {
          setStaffUsers(usersList);
          setStaffInvitations(invitesList);
        }
      } catch {
        // Non-blocking fallback
      }
    }

    syncAdminGovernance();
    return () => {
      isMounted = false;
    };
  }, [firebaseUser, isDemoMode, isAdminActor]);

  useEffect(() => {
    let isMounted = true;
    if (!firebaseUser || isDemoMode || !canReadAuditLogs) return;

    async function syncAuditLogs() {
      try {
        const logs = await listAuditLogsFromFirestore(250);
        if (isMounted) {
          setAuditLogs((prev) => {
            const mergedMap = new Map<string, AuditLog>();
            for (const l of logs) mergedMap.set(l.id, l);
            for (const p of prev) {
              if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
            }
            return Array.from(mergedMap.values()).sort((a, b) =>
              b.timestamp.localeCompare(a.timestamp)
            );
          });
        }
      } catch {
        // Non-blocking fallback
      }
    }

    syncAuditLogs();
    return () => {
      isMounted = false;
    };
  }, [firebaseUser, isDemoMode, canReadAuditLogs]);

  // Phase 11: Sync userPreferences/{uid}, role-scoped /notifications, and Admin /backupHistory
  useEffect(() => {
    let isMounted = true;
    if (!isAuthenticated || !currentUser || isPatientSession) return;

    async function syncUserScopedPhase11() {
      const uid = currentUser!.id;
      const role = currentUser!.role;
      let resolvedPrefs: AppPreferences | null = null;

      if (firebaseUser && !isDemoMode) {
        const remotePrefs = await loadUserPreferencesFromFirestore(uid);
        if (remotePrefs) {
          resolvedPrefs = {
            ...clinicDefaultPreferences,
            ...remotePrefs,
            notificationPreferences: {
              ...clinicDefaultPreferences.notificationPreferences,
              ...(remotePrefs.notificationPreferences || {}),
            },
          };
        }
      }

      if (!resolvedPrefs) {
        try {
          const cached = localStorage.getItem(`smartcare_prefs_${uid}`);
          if (cached) {
            const parsed = JSON.parse(cached) as Partial<AppPreferences>;
            resolvedPrefs = {
              ...clinicDefaultPreferences,
              ...parsed,
              notificationPreferences: {
                ...clinicDefaultPreferences.notificationPreferences,
                ...(parsed.notificationPreferences || {}),
              },
            };
          }
        } catch {
          // ignore localStorage errors
        }
      }

      const finalPrefs = resolvedPrefs || clinicDefaultPreferences;
      if (isMounted) {
        setUserPreferences(finalPrefs);
        setLanguage(finalPrefs.defaultLanguage);
        setTheme(finalPrefs.defaultTheme);
      }

      if (firebaseUser && !isDemoMode) {
        const remoteNotifs = await listNotificationsFromFirestore(uid, role);
        if (isMounted) {
          setNotifications((prev) => {
            const map = new Map<string, AppNotification>();
            for (const n of remoteNotifs) map.set(n.id, n);
            for (const p of prev) {
              if (!map.has(p.id)) map.set(p.id, p);
            }
            return Array.from(map.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            );
          });
        }

        if (role === 'Admin') {
          const remoteBackups = await listBackupHistoryFromFirestore(100);
          if (isMounted) {
            setBackupHistory(remoteBackups);
          }
        }
      }
    }

    syncUserScopedPhase11();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, isPatientSession, currentUser?.id, currentUser?.role, firebaseUser, isDemoMode, clinicDefaultPreferences]);

  const refreshFromFirestore = async () => {
    if (!firebaseUser || isDemoMode || isPatientSession) return;
    setIsSyncing(true);
    try {
      const role = currentUser?.role;
      const canReadClinicalNotes = role === 'Admin' || role === 'Doctor';
      const canReadApprovedRx =
        canReadClinicalNotes || role === 'Pharmacist' || role === 'Receptionist';

      const [pSnap, mSnap, iSnap, paySnap, refSnap, aSnap, cSnap, rxSnap, expSnap, eappSnap, spaySnap] =
        await Promise.all([
          getDocs(query(collection(db, 'patients'), limit(100))),
          getDocs(query(collection(db, 'medicines'), limit(100))),
          getDocs(query(collection(db, 'invoices'), limit(100))),
          getDocs(query(collection(db, 'payments'), limit(100))),
          getDocs(query(collection(db, 'refunds'), limit(100))),
          getDocs(query(collection(db, 'appointments'), limit(100))),
          canReadClinicalNotes
            ? getDocs(query(collection(db, 'consultations'), limit(100)))
            : Promise.resolve(null),
          canReadApprovedRx
            ? getDocs(
                canReadClinicalNotes
                  ? query(collection(db, 'prescriptions'), limit(100))
                  : query(
                      collection(db, 'prescriptions'),
                      where('prescriptionStatus', '==', 'Approved'),
                      limit(100)
                    )
              ).catch(() => null)
            : Promise.resolve(null),
          getDocs(query(collection(db, 'expenses'), limit(100))),
          getDocs(query(collection(db, 'expenseApprovals'), limit(100))),
          getDocs(query(collection(db, 'supplierPayments'), limit(100))),
        ]);

      setPatients(pSnap.docs.map((d) => d.data() as Patient));
      setMedicines(mSnap.docs.map((d) => d.data() as Medicine));
      setInvoices(iSnap.docs.map((d) => d.data() as Invoice));
      setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      setRefunds(refSnap.docs.map((d) => d.data() as BillingRefund));
      setAppointments(aSnap.docs.map((d) => d.data() as Appointment));
      const refreshedConsultations = cSnap
        ? cSnap.docs.map((d) => {
            const raw = d.data() as Consultation;
            return { ...raw, prescriptionStatus: raw.prescriptionStatus || 'Draft' };
          })
        : [];
      setConsultations(refreshedConsultations);
      const rxFromStore = rxSnap
        ? rxSnap.docs.map((d) => d.data() as PrescriptionRecord)
        : [];
      if (rxFromStore.length > 0) {
        setPrescriptions(rxFromStore);
      } else if (canReadClinicalNotes && refreshedConsultations.length > 0) {
        setPrescriptions(
          refreshedConsultations.map((c) => buildPrescriptionRecordFromConsultation(c))
        );
      } else {
        setPrescriptions([]);
      }
      setExpenses(expSnap.docs.map((d) => d.data() as Expense));
      setExpenseApprovals(eappSnap.docs.map((d) => d.data() as ExpenseApproval));
      setSupplierPayments(spaySnap.docs.map((d) => d.data() as SupplierPayment));

      const canReadDispensings =
        role === 'Admin' || role === 'Pharmacist' || role === 'Doctor' || role === 'Receptionist';
      const canReadStockMovements =
        role === 'Admin' || role === 'Pharmacist' || role === 'Accountant';
      const canReadFollowUps = canRoleAccessFollowUpModule(role);

      const [
        remoteStaff,
        remotePatAccts,
        remoteLinkReqs,
        remoteCorrReqs,
        remoteBatches,
        remoteDispensings,
        remoteMovements,
        remoteDutySchedules,
        remoteAttendance,
        remoteLeaves,
        remoteFollowUps,
        remoteFollowUpRecalls,
        remotePatPrefs,
        remotePatConsents,
        remotePatConsentHist,
        remoteCommHistory,
        remotePatDocuments,
        remotePatDocEvents,
      ] = await Promise.all([
        listStaffMembersFromFirestore(100),
        listPatientAccountsFromFirestore(100).catch(() => []),
        listAllPatientLinkRequestsFromFirestore(100).catch(() => []),
        listAllCorrectionRequestsFromFirestore(100).catch(() => []),
        getDocs(query(collection(db, 'medicineBatches'), limit(200)))
          .then((s) => s.docs.map((d) => d.data() as MedicineBatch))
          .catch(() => []),
        canReadDispensings
          ? getDocs(query(collection(db, 'dispensings'), limit(150)))
              .then((s) => s.docs.map((d) => d.data() as DispensingRecord))
              .catch(() => [])
          : Promise.resolve([]),
        canReadStockMovements
          ? getDocs(query(collection(db, 'stockMovements'), limit(200)))
              .then((s) => s.docs.map((d) => d.data() as StockMovementRecord))
              .catch(() => [])
          : Promise.resolve([]),
        getDocs(query(collection(db, 'dutySchedules'), limit(200)))
          .then((s) => s.docs.map((d) => d.data() as StaffDutySchedule))
          .catch(() => []),
        getDocs(query(collection(db, 'staffAttendance'), limit(200)))
          .then((s) => s.docs.map((d) => d.data() as StaffAttendanceRecord))
          .catch(() => []),
        getDocs(query(collection(db, 'staffLeaves'), limit(150)))
          .then((s) => s.docs.map((d) => d.data() as StaffLeaveRequest))
          .catch(() => []),
        canReadFollowUps
          ? getDocs(query(collection(db, 'followUps'), limit(150)))
              .then((s) => s.docs.map((d) => d.data() as FollowUpRecommendation))
              .catch(() => [])
          : Promise.resolve([]),
        canReadFollowUps
          ? getDocs(query(collection(db, 'followUpRecalls'), limit(150)))
              .then((s) => s.docs.map((d) => d.data() as FollowUpRecallAttempt))
              .catch(() => [])
          : Promise.resolve([]),
        canRoleViewConsentStatus(role)
          ? listPatientCommPreferencesForStaffFromFirestore(150).catch(() => [])
          : Promise.resolve([]),
        canRoleViewConsentStatus(role)
          ? listPatientConsentsForStaffFromFirestore(150).catch(() => [])
          : Promise.resolve([]),
        canRoleViewConsentStatus(role)
          ? listPatientConsentHistoryForStaffFromFirestore(200).catch(() => [])
          : Promise.resolve([]),
        canRoleViewCommunicationHistory(role)
          ? listCommunicationHistoryFromFirestore(200).catch(() => [])
          : Promise.resolve([]),
        canRoleOpenPatientDocuments(role)
          ? listPatientDocumentsForStaffFromFirestore(role, 150).catch(() => [])
          : Promise.resolve([]),
        role === 'Admin' || role === 'Doctor'
          ? listDocumentAuditEventsForStaffFromFirestore(role, 200).catch(() => [])
          : Promise.resolve([]),
      ]);
      const [
        diagCatalog,
        remoteDiagOrders,
        remoteDiagSamples,
        remoteDiagResults,
        remoteQcConfigs,
        remoteQcRecords,
        remoteCriticalAlerts,
        remoteLabSafetyPolicy,
        remoteImagingTests,
        remoteImagingOrders,
        remoteImagingAppointments,
        remoteImagingReports,
        remoteSpecialists,
        remoteReferrals,
        remoteCarePlans,
        remoteVaccineCatalogue,
        remoteVaccinationRecords,
        remoteFeedbackConfig,
        remoteComplaintCategories,
        remoteEscalationPolicies,
        remotePatientFeedback,
        remotePatientComplaints,
        remoteComplaintNotes,
        remoteCertificateTemplates,
        remoteMedicalCertificates,
        remotePatientAllergies,
        remoteAdrs,
        remoteChronicConditions,
        remoteMonitoringPlans,
        remoteChronicReviews,
        remoteSelfMeasurements,
      ] = await Promise.all([
        listDiagnosticCatalogFromFirestore().catch(() => ({ tests: [], packages: [] })),
        listDiagnosticOrdersFromFirestore(role, 150).catch(() => []),
        listDiagnosticSamplesFromFirestore(role, 200).catch(() => []),
        listDiagnosticResultsFromFirestore({
          role,
          labAuthorized: currentUser?.labAuthorized,
          maxResults: 150,
        }).catch(() => []),
        listDiagnosticQcConfigsFromFirestore(role, currentUser?.labAuthorized, 100).catch(() => []),
        listDiagnosticQcRecordsFromFirestore(role, currentUser?.labAuthorized, 200).catch(() => []),
        listCriticalResultAlertsFromFirestore(role, currentUser?.labAuthorized, 150).catch(
          () => []
        ),
        loadLabSafetyPolicyFromFirestore().catch(() => null),
        listImagingTestsFromFirestore(role, 150).catch(() => []),
        listImagingOrdersFromFirestore(role, 150).catch(() => []),
        listImagingAppointmentsFromFirestore(role, 200).catch(() => []),
        listImagingReportsFromFirestore({
          role,
          labAuthorized: currentUser?.labAuthorized,
          maxResults: 150,
        }).catch(() => []),
        listSpecialistDirectoryFromFirestore(100).catch(() => []),
        listClinicalReferralsFromFirestore(role, 150).catch(() => []),
        listClinicalCarePlansFromFirestore(role, 150).catch(() => []),
        listVaccineCatalogueFromFirestore(100).catch(() => []),
        listVaccinationRecordsFromFirestore(role, 200).catch(() => []),
        loadFeedbackConfigFromFirestore().catch(() => null),
        listComplaintCategoriesFromFirestore(100).catch(() => []),
        listComplaintEscalationPoliciesFromFirestore(25).catch(() => []),
        listPatientFeedbackFromFirestore(250).catch(() => []),
        listPatientComplaintsFromFirestore(250).catch(() => []),
        listComplaintInternalNotesFromFirestore(role, 300).catch(() => []),
        listCertificateTemplatesFromFirestore(50).catch(() => []),
        listMedicalCertificatesFromFirestore(role, 250).catch(() => []),
        role !== 'Accountant'
          ? listPatientAllergiesFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
        role !== 'Accountant'
          ? listAdrsFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
        role !== 'Accountant'
          ? listChronicConditionsFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
        role !== 'Accountant'
          ? listMonitoringPlansFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
        role !== 'Accountant'
          ? listChronicReviewsFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
        role !== 'Accountant'
          ? listSelfMeasurementsFromFirestore({ maxResults: 300 }).catch(() => [])
          : Promise.resolve([]),
      ]);
      const refreshLabActor: LabActorContext = {
        uid: firebaseUser.uid,
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role,
        status: currentUser?.status || 'active',
        labAuthorized: currentUser?.labAuthorized,
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      const refreshRadiologyActor: RadiologyActor = {
        uid: refreshLabActor.uid,
        name: refreshLabActor.name,
        role: refreshLabActor.role || 'Receptionist',
        status: refreshLabActor.status || 'active',
        labAuthorized: refreshLabActor.labAuthorized,
        branchId: refreshLabActor.branchId,
        branchIds: refreshLabActor.branchIds,
      };
      setStaff(remoteStaff);
      setPatientAccounts(remotePatAccts);
      setPatientLinkRequests(remoteLinkReqs);
      setPatientCorrectionRequests(remoteCorrReqs);
      setMedicineBatches(remoteBatches);
      setDispensings(remoteDispensings);
      setStockMovements(remoteMovements);
      if (remoteDutySchedules.length > 0) setDutySchedules(remoteDutySchedules);
      if (remoteAttendance.length > 0) setAttendanceRecords(remoteAttendance);
      if (remoteLeaves.length > 0) setLeaveRequests(remoteLeaves);
      setFollowUps(remoteFollowUps);
      setFollowUpRecalls(remoteFollowUpRecalls);
      setPatientCommPreferencesList(remotePatPrefs);
      setPatientConsents(remotePatConsents);
      setPatientConsentHistory(remotePatConsentHist);
      setCommunicationHistory(remoteCommHistory);
      setPatientDocumentsRaw(remotePatDocuments);
      setPatientDocumentEventsRaw(remotePatDocEvents);
      setDiagnosticTests(diagCatalog.tests);
      setDiagnosticPackages(diagCatalog.packages);
      setDiagnosticOrders(remoteDiagOrders);
      setDiagnosticSamples(remoteDiagSamples);
      setDiagnosticResults(
        remoteDiagResults
          .map((r) => redactDiagnosticResultForRole(r, refreshLabActor))
          .filter((r): r is DiagnosticResultRecord => Boolean(r))
      );
      setDiagnosticQcConfigs(remoteQcConfigs);
      setDiagnosticQcRecords(remoteQcRecords);
      setDiagnosticCriticalAlerts(remoteCriticalAlerts);
      if (remoteLabSafetyPolicy) {
        setCriticalEscalationPolicy(remoteLabSafetyPolicy);
      }
      setImagingTests(remoteImagingTests);
      setImagingOrders(
        remoteImagingOrders
          .map((o) => redactImagingOrderForRole(o, refreshRadiologyActor))
          .filter((o): o is ImagingOrder => Boolean(o))
      );
      setImagingAppointments(remoteImagingAppointments);
      setImagingReports(
        remoteImagingReports
          .map((r) => redactImagingReportForRole(r, refreshRadiologyActor))
          .filter((r): r is ImagingReportRecord => Boolean(r))
      );
      setSpecialists(remoteSpecialists);
      setReferrals(
        remoteReferrals
          .map((r) => redactReferralForRole(r, refreshRadiologyActor))
          .filter((r): r is ClinicalReferralRecord => Boolean(r))
      );
      setCarePlans(
        remoteCarePlans
          .map((cp) => redactCarePlanForRole(cp, refreshRadiologyActor))
          .filter((cp): cp is ClinicalCarePlanRecord => Boolean(cp))
      );
      setVaccineCatalogue(remoteVaccineCatalogue);
      setVaccinationRecords(remoteVaccinationRecords);
      if (remoteFeedbackConfig) setFeedbackConfig(remoteFeedbackConfig);
      if (remoteComplaintCategories.length > 0) setComplaintCategories(remoteComplaintCategories);
      if (remoteEscalationPolicies.length > 0) {
        setComplaintEscalationPolicies(remoteEscalationPolicies);
      }
      setPatientFeedback(remotePatientFeedback);
      const refreshNotesMap = new Map<string, ComplaintInternalNoteRecord[]>();
      for (const noteRec of remoteComplaintNotes) {
        const arr = refreshNotesMap.get(noteRec.complaintId) || [];
        arr.push(noteRec);
        refreshNotesMap.set(noteRec.complaintId, arr);
      }
      const refreshQualityActor: ServiceQualityActor = {
        uid: firebaseUser.uid,
        name: currentUser?.name || 'Clinic Staff',
        role: currentUser?.role || 'Receptionist',
        status: currentUser?.status || 'active',
        branchId: currentUser?.branchId,
        branchIds: currentUser?.branchIds,
      };
      setPatientComplaints(
        filterComplaintsForStaff(
          remotePatientComplaints.map((c) => ({
            ...c,
            internalNotes: (refreshNotesMap.get(c.id) || []).map(
              ({ complaintId: _cid, branchId: _bid, ...noteFields }) => noteFields
            ),
          })),
          refreshQualityActor
        )
      );
      if (remoteCertificateTemplates.length > 0) {
        setCertificateTemplates(remoteCertificateTemplates);
      }
      setMedicalCertificates(
        filterCertificatesForStaff(remoteMedicalCertificates, {
          uid: firebaseUser.uid,
          name: currentUser?.name || 'Clinic Staff',
          role: currentUser?.role || 'Receptionist',
          status: currentUser?.status || 'active',
          branchId: currentUser?.branchId,
          branchIds: currentUser?.branchIds,
        })
      );
      setPatientAllergies(remotePatientAllergies);
      setAdverseDrugReactions(remoteAdrs);
      setChronicConditions(remoteChronicConditions);
      setMonitoringPlans(remoteMonitoringPlans);
      setChronicReviews(remoteChronicReviews);
      setPatientSelfMeasurements(remoteSelfMeasurements);

      if (canAccessPayroll) {
        const salSnap = await getDocs(query(collection(db, 'salaryPayments'), limit(100)));
        setSalaryPayments(salSnap.docs.map((d) => d.data() as SalaryPayment));
      }

      if (isAdminActor) {
        const [usersList, invitesList] = await Promise.all([
          listAllStaff(100),
          listStaffInvitationsFromFirestore(100),
        ]);
        setStaffUsers(usersList);
        setStaffInvitations(invitesList);
      }

      if (canReadAuditLogs) {
        const logs = await listAuditLogsFromFirestore(250);
        setAuditLogs(logs);
      }

      if (currentUser?.role) {
        const scopedNotifs = await listNotificationsFromFirestore(
          currentUser.id,
          currentUser.role
        );
        setNotifications(scopedNotifs);
        if (isAdminActor) {
          const hist = await listBackupHistoryFromFirestore(40);
          setBackupHistory(hist);
        }
      }
      reportConnectivitySuccess();
    } catch (e) {
      reportConnectivityFailure(e);
      console.warn('Refresh notice:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const lowStockMedicines = useMemo(
    () => medicines.filter((m) => m.stock <= m.reorderLevel),
    [medicines]
  );

  const expiringMedicines = useMemo(() => {
    const todayStr = getTodayInTimezone(clinicSettings.timezone);
    return medicines.filter((m) => daysBetweenIso(todayStr, m.expiryDate) <= 90);
  }, [medicines, clinicSettings.timezone]);

  const visibleNotifications = useMemo(
    () =>
      notifications.filter((n) =>
        canUserViewNotification(
          n,
          currentUser?.id,
          currentUser?.role,
          userPreferences.notificationPreferences
        )
      ),
    [notifications, currentUser?.id, currentUser?.role, userPreferences.notificationPreferences]
  );

  const unreadNotificationsCount = useMemo(
    () => visibleNotifications.filter((n) => !isNotificationReadByUser(n, currentUser?.id)).length,
    [visibleNotifications, currentUser?.id]
  );

  const visibleCommunicationHistory = useMemo(
    () => filterCommunicationHistoryForRole(communicationHistory, currentUser?.role),
    [communicationHistory, currentUser?.role]
  );

  const patientDocuments = useMemo(
    () => filterDocumentsForStaffRole(patientDocumentsRaw, currentUser?.role),
    [patientDocumentsRaw, currentUser?.role]
  );

  const patientDocumentEvents = useMemo(() => {
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Doctor') {
      return [];
    }
    return [...patientDocumentEventsRaw].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [patientDocumentEventsRaw, currentUser?.role]);

  const patientScopedDocuments = useMemo(
    () =>
      filterDocumentsForPatientPortal({
        docs: patientScopedDocumentsRaw,
        patientDocId: myPatientRecord?.id || patientAccount?.linkedPatientDocId,
        patientCode: myPatientRecord?.patientId || patientAccount?.linkedPatientId,
      }),
    [
      patientScopedDocumentsRaw,
      myPatientRecord?.id,
      myPatientRecord?.patientId,
      patientAccount?.linkedPatientDocId,
      patientAccount?.linkedPatientId,
    ]
  );

  const unreadAlertsCount = useMemo(
    () =>
      unreadNotificationsCount > 0
        ? unreadNotificationsCount
        : lowStockMedicines.length + expiringMedicines.length,
    [unreadNotificationsCount, lowStockMedicines.length, expiringMedicines.length]
  );

  const formatDate = useCallback(
    (input: string | Date) =>
      formatClinicDate(input, {
        timezone: clinicSettings.timezone,
        dateFormat: userPreferences.dateFormat,
      }),
    [clinicSettings.timezone, userPreferences.dateFormat]
  );

  const formatTime = useCallback(
    (input: string | Date) =>
      formatClinicTime(input, {
        timezone: clinicSettings.timezone,
        timeFormat: userPreferences.timeFormat,
      }),
    [clinicSettings.timezone, userPreferences.timeFormat]
  );

  const formatDateTime = useCallback(
    (input: string | Date) =>
      formatClinicDateTime(input, {
        timezone: clinicSettings.timezone,
        dateFormat: userPreferences.dateFormat,
        timeFormat: userPreferences.timeFormat,
      }),
    [clinicSettings.timezone, userPreferences.dateFormat, userPreferences.timeFormat]
  );

  const formatCurrency = useCallback(
    (amount: number) =>
      formatClinicCurrency(amount, {
        currency: clinicSettings.currency,
        currencyDisplay: userPreferences.currencyDisplay,
        numberFormat: userPreferences.numberFormat,
      }),
    [clinicSettings.currency, userPreferences.currencyDisplay, userPreferences.numberFormat]
  );

  const getClinicToday = useCallback(
    () => getTodayInTimezone(clinicSettings.timezone),
    [clinicSettings.timezone]
  );

  const resolveCurrentStaffEmployeeId = useCallback((): string => {
    if (!currentUser) return 'SC-EMP-000';
    const match = staff.find(
      (s) =>
        (s.uid && s.uid === currentUser.id) ||
        s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return match?.employeeId || 'SC-EMP-000';
  }, [currentUser, staff]);

  const logAction = useCallback(
    async (
      action: string,
      module: string,
      details: string,
      user = currentUser?.name || 'Current Staff',
      options: AuditLogOptions = {}
    ) => {
      const newLog = createAuditLogRecord({
        actorUid: firebaseUser?.uid || currentUser?.id || 'terminal-local',
        staffId: resolveCurrentStaffEmployeeId(),
        userName: user,
        userRole: currentUser?.role || 'Receptionist',
        action,
        module,
        targetId: options.targetId,
        result: options.result || 'Success',
        reason: options.reason,
        metadata: options.metadata,
        details,
      });

      setAuditLogs((prev) => [newLog, ...prev]);

      if (firebaseUser && !isDemoMode) {
        await appendAuditLogInFirestore(newLog).catch(() => {});
      }
    },
    [currentUser, firebaseUser, isDemoMode, resolveCurrentStaffEmployeeId]
  );

  const logAccessDenied = useCallback(
    async (module: string, action: string, targetId?: string, reason?: string) => {
      await logAction(
        'ACCESS_DENIED',
        module,
        `Denied ${currentUser?.role || 'Unknown'} user attempt to perform ${action} in ${module}.`,
        currentUser?.name || 'Current Staff',
        {
          targetId,
          result: 'Denied',
          reason: reason || `Role '${currentUser?.role || 'None'}' lacks permission '${module}.${action}'`,
          metadata: { deniedAction: action, deniedModule: module },
        }
      );
    },
    [currentUser, logAction]
  );

  const canPerform = useCallback(
    (module: ClinicModuleId, action: PermissionAction = 'view'): boolean => {
      return canUserPerformAction(
        rolePermissions,
        currentUser?.role,
        currentUser?.status,
        module,
        action
      );
    },
    [rolePermissions, currentUser]
  );

  // =========================================================================
  // PHASE 10: STAFF DIRECTORY, INVITATIONS, AUTHORIZATION & RBAC ACTIONS
  // =========================================================================

  const addStaffMember = async (
    data: Omit<StaffMember, 'id' | 'employeeId' | 'createdAt' | 'updatedAt'> & {
      employeeId?: string;
    }
  ): Promise<StaffMember> => {
    assertOnlineForLiveWrite('add a staff member');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'create', data.email, err.message);
      throw err;
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const duplicate = staff.find((s) => s.email.toLowerCase() === cleanEmail);
    if (duplicate) {
      throw new Error(`A staff record with email ${cleanEmail} already exists (${duplicate.employeeId}).`);
    }

    const today = new Date().toISOString().split('T')[0];
    const nextNum = 100 + staff.length + 1;
    const newMember: StaffMember = {
      ...data,
      id: `st-${Date.now()}`,
      employeeId: data.employeeId?.trim() || `SC-EMP-${nextNum}`,
      email: cleanEmail,
      createdAt: today,
      updatedAt: today,
    };

    setStaff((prev) => [newMember, ...prev]);

    await logAction(
      'STAFF_CREATED',
      'Staff & Roles',
      `Added staff profile ${newMember.name} (${newMember.employeeId}) as ${newMember.role}`,
      currentUser?.name,
      {
        targetId: newMember.employeeId,
        result: 'Success',
        metadata: { role: newMember.role, department: newMember.department },
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffMemberInFirestore(newMember);
    }

    return newMember;
  };

  const updateStaffMember = async (id: string, updates: Partial<StaffMember>): Promise<void> => {
    assertOnlineForLiveWrite('update staff details');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'edit', id, err.message);
      throw err;
    }

    const existing = staff.find((s) => s.id === id);
    if (!existing) throw new Error('Staff record not found.');

    if (updates.labAuthorized !== undefined || updates.role !== undefined) {
      assertNotModifyingOwnLabPermissions(
        currentUser?.uid || currentUser?.id,
        existing.uid,
        existing.email,
        currentUser?.email
      );
    }

    const nextRole = updates.role || existing.role;
    const nextEmploymentStatus = updates.employmentStatus || existing.employmentStatus;

    assertNotLastAdminLoss({
      targetEmail: existing.email,
      currentRole: existing.role,
      currentIsActive: existing.employmentStatus === 'Active',
      nextRole,
      nextIsActive: nextEmploymentStatus === 'Active',
      staffList: staff,
      userProfiles: staffUsers,
    });

    const today = new Date().toISOString().split('T')[0];
    const updated: StaffMember = {
      ...existing,
      ...updates,
      email: (updates.email || existing.email).trim().toLowerCase(),
      updatedAt: today,
    };

    setStaff((prev) => prev.map((s) => (s.id === id ? updated : s)));

    if (updated.uid && updates.role && updates.role !== existing.role) {
      setStaffUsers((prev) =>
        prev.map((u) => (u.uid === updated.uid ? { ...u, role: updates.role! } : u))
      );
      if (firebaseUser && !isDemoMode) {
        await updateStaffRoleAndStatus(
          updated.uid,
          updated.role,
          updated.employmentStatus === 'Active' ? 'active' : 'suspended'
        );
      }
    }

    if (
      updated.uid &&
      (updates.branchId !== undefined || updates.branchIds !== undefined)
    ) {
      const nextPrimaryBranch = updated.branchId || DEFAULT_BRANCH_ID;
      const nextBranchList =
        Array.isArray(updated.branchIds) && updated.branchIds.length > 0
          ? updated.branchIds
          : [nextPrimaryBranch];
      setStaffUsers((prev) =>
        prev.map((u) =>
          u.uid === updated.uid
            ? { ...u, branchId: nextPrimaryBranch, branchIds: nextBranchList }
            : u
        )
      );
      if (firebaseUser && !isDemoMode) {
        await updateStaffBranchAssignment(updated.uid, nextPrimaryBranch, nextBranchList);
      }
    }

    if (updated.uid && updates.labAuthorized !== undefined) {
      const nextLabAuth = Boolean(updated.labAuthorized);
      setStaffUsers((prev) =>
        prev.map((u) => (u.uid === updated.uid ? { ...u, labAuthorized: nextLabAuth } : u))
      );
      if (firebaseUser && !isDemoMode) {
        await updateStaffLabAuthorization(updated.uid, nextLabAuth);
      }
    }

    const roleChanged = updates.role && updates.role !== existing.role;
    await logAction(
      roleChanged ? 'ROLE_ASSIGNED' : 'STAFF_UPDATED',
      'Staff & Roles',
      roleChanged
        ? `Changed role for ${updated.name} (${updated.employeeId}) from ${existing.role} to ${updated.role}`
        : `Updated profile details for ${updated.name} (${updated.employeeId})`,
      currentUser?.name,
      {
        targetId: updated.employeeId,
        result: 'Success',
        metadata: {
          previousRole: existing.role,
          newRole: updated.role,
          department: updated.department,
        },
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffMemberInFirestore(updated);
    }
  };

  const deactivateStaffMember = async (id: string, reason: string): Promise<void> => {
    assertOnlineForLiveWrite('deactivate staff access');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'manage', id, err.message);
      throw err;
    }

    const existing = staff.find((s) => s.id === id);
    if (!existing) throw new Error('Staff record not found.');
    if (!reason.trim()) throw new Error('A deactivation reason is required for audit compliance.');

    assertNoSelfDeactivation(currentUser?.id, currentUser?.email, existing.uid, existing.email);
    assertNotLastAdminLoss({
      targetEmail: existing.email,
      currentRole: existing.role,
      currentIsActive: existing.employmentStatus === 'Active',
      nextRole: existing.role,
      nextIsActive: false,
      staffList: staff,
      userProfiles: staffUsers,
    });

    const today = new Date().toISOString().split('T')[0];
    const updated: StaffMember = {
      ...existing,
      employmentStatus: 'Inactive',
      status: 'Inactive',
      updatedAt: today,
    };

    setStaff((prev) => prev.map((s) => (s.id === id ? updated : s)));

    if (existing.uid) {
      setStaffUsers((prev) =>
        prev.map((u) => (u.uid === existing.uid ? { ...u, status: 'suspended' } : u))
      );
      if (firebaseUser && !isDemoMode) {
        await updateStaffRoleAndStatus(existing.uid, existing.role, 'suspended');
      }
    }

    await logAction(
      'STAFF_DEACTIVATED',
      'Staff & Roles',
      `Deactivated staff profile ${existing.name} (${existing.employeeId}). Reason: ${reason.trim()}`,
      currentUser?.name,
      {
        targetId: existing.employeeId,
        result: 'Success',
        reason: reason.trim(),
        metadata: { role: existing.role, linkedUid: existing.uid || 'none' },
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffMemberInFirestore(updated);
    }
  };

  const reactivateStaffMember = async (id: string, reason: string): Promise<void> => {
    assertOnlineForLiveWrite('reactivate staff access');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'manage', id, err.message);
      throw err;
    }

    const existing = staff.find((s) => s.id === id);
    if (!existing) throw new Error('Staff record not found.');

    const today = new Date().toISOString().split('T')[0];
    const updated: StaffMember = {
      ...existing,
      employmentStatus: 'Active',
      status: 'On Duty',
      updatedAt: today,
    };

    setStaff((prev) => prev.map((s) => (s.id === id ? updated : s)));

    if (existing.uid) {
      setStaffUsers((prev) =>
        prev.map((u) => (u.uid === existing.uid ? { ...u, status: 'active' } : u))
      );
      if (firebaseUser && !isDemoMode) {
        await updateStaffRoleAndStatus(existing.uid, existing.role, 'active');
      }
    }

    await logAction(
      'STAFF_REACTIVATED',
      'Staff & Roles',
      `Reactivated staff profile ${existing.name} (${existing.employeeId}). Reason: ${reason.trim() || 'Authorized reinstatement'}`,
      currentUser?.name,
      {
        targetId: existing.employeeId,
        result: 'Success',
        reason: reason.trim() || 'Authorized reinstatement',
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffMemberInFirestore(updated);
    }
  };

  const inviteStaffMember = async (data: {
    name: string;
    email: string;
    phone: string;
    department: string;
    designation: string;
    intendedRole: StaffRole;
    notes?: string;
  }): Promise<StaffInvitation> => {
    assertOnlineForLiveWrite('invite a staff member');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'create', data.email, err.message);
      throw err;
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const existingActiveInvite = staffInvitations.find(
      (inv) =>
        inv.email.toLowerCase() === cleanEmail &&
        (inv.status === 'Invited (Awaiting Sign-Up)' || inv.status === 'Pending Approval')
    );
    if (existingActiveInvite) {
      throw new Error(`An active onboarding invitation already exists for ${cleanEmail}.`);
    }

    const today = new Date().toISOString().split('T')[0];
    const inviteCode = `SC-INV-${Math.floor(1000 + Math.random() * 9000)}`;
    const employeeId = `SC-EMP-${100 + staff.length + staffInvitations.length + 1}`;

    const newInv: StaffInvitation = {
      id: `inv-staff-${Date.now()}`,
      inviteCode,
      employeeId,
      name: data.name.trim(),
      email: cleanEmail,
      phone: data.phone.trim(),
      department: data.department.trim(),
      designation: data.designation.trim(),
      intendedRole: data.intendedRole,
      status: 'Invited (Awaiting Sign-Up)',
      invitedByUid: currentUser?.id || 'admin',
      invitedByName: currentUser?.name || 'Clinic Admin',
      createdAt: today,
      updatedAt: today,
      notes: data.notes?.trim(),
    };

    setStaffInvitations((prev) => [newInv, ...prev]);

    await logAction(
      'STAFF_INVITED',
      'Staff & Roles',
      `Created onboarding invitation ${inviteCode} for ${newInv.name} (${cleanEmail}) intended as ${newInv.intendedRole} — remains pending until sign-up and authorization.`,
      currentUser?.name,
      {
        targetId: inviteCode,
        result: 'Success',
        metadata: { intendedRole: newInv.intendedRole, employeeId },
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffInvitationInFirestore(newInv);
    }

    return newInv;
  };

  const revokeStaffInvitation = async (id: string, reason?: string): Promise<void> => {
    assertOnlineForLiveWrite('revoke staff invitation');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'manage', id, err.message);
      throw err;
    }

    const existing = staffInvitations.find((inv) => inv.id === id);
    if (!existing) throw new Error('Invitation not found.');

    const today = new Date().toISOString().split('T')[0];
    const updated: StaffInvitation = {
      ...existing,
      status: 'Revoked',
      updatedAt: today,
    };

    setStaffInvitations((prev) => prev.map((inv) => (inv.id === id ? updated : inv)));

    await logAction(
      'INVITATION_REVOKED',
      'Staff & Roles',
      `Revoked staff invitation ${existing.inviteCode} (${existing.email}).`,
      currentUser?.name,
      { targetId: existing.inviteCode, result: 'Success', reason: reason || 'Admin revoked invitation' }
    );

    if (firebaseUser && !isDemoMode) {
      await saveStaffInvitationInFirestore(updated);
    }
  };

  const authorizePendingUser = async (
    uid: string,
    approvedRole: StaffRole,
    decision: 'active' | 'rejected',
    reason?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('authorize pending user');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'approve', uid, err.message);
      throw err;
    }

    if (currentUser?.id === uid) {
      throw new Error('Security guard: you cannot approve or alter your own authorization record.');
    }

    const targetUser = staffUsers.find((u) => u.uid === uid);
    if (!targetUser) {
      throw new Error('Pending user record not found in /users.');
    }

    assertNotLastAdminLoss({
      targetEmail: targetUser.email,
      currentRole: targetUser.role,
      currentIsActive: targetUser.status === 'active',
      nextRole: approvedRole,
      nextIsActive: decision === 'active',
      staffList: staff,
      userProfiles: staffUsers,
    });

    if (firebaseUser && !isDemoMode) {
      await updateStaffRoleAndStatus(uid, approvedRole, decision);
    }

    setStaffUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, role: approvedRole, status: decision } : u))
    );

    const today = new Date().toISOString().split('T')[0];
    if (decision === 'active') {
      const matchingInvite = staffInvitations.find(
        (inv) => inv.email.toLowerCase() === targetUser.email.toLowerCase() && inv.status !== 'Revoked'
      );

      if (matchingInvite) {
        const activatedInv: StaffInvitation = {
          ...matchingInvite,
          status: 'Activated',
          updatedAt: today,
        };
        setStaffInvitations((prev) =>
          prev.map((inv) => (inv.id === matchingInvite.id ? activatedInv : inv))
        );
        if (firebaseUser && !isDemoMode) await saveStaffInvitationInFirestore(activatedInv);
      }

      const existingStaff = staff.find(
        (s) => s.uid === uid || s.email.toLowerCase() === targetUser.email.toLowerCase()
      );
      if (existingStaff) {
        const linked: StaffMember = {
          ...existingStaff,
          uid,
          role: approvedRole,
          employmentStatus: 'Active',
          status: 'On Duty',
          updatedAt: today,
        };
        setStaff((prev) => prev.map((s) => (s.id === existingStaff.id ? linked : s)));
        if (firebaseUser && !isDemoMode) await saveStaffMemberInFirestore(linked);
      } else {
        const createdStaff: StaffMember = {
          id: `st-${Date.now()}`,
          employeeId: matchingInvite?.employeeId || `SC-EMP-${100 + staff.length + 1}`,
          uid,
          name: matchingInvite?.name || targetUser.name,
          role: approvedRole,
          designation: matchingInvite?.designation || approvedRole,
          department: matchingInvite?.department || targetUser.department || 'Clinical OPD',
          phone: matchingInvite?.phone || targetUser.phone || '+91 98000 00000',
          email: targetUser.email.toLowerCase(),
          photoURL: targetUser.photoURL,
          shift: 'Full Day',
          status: 'On Duty',
          employmentStatus: 'Active',
          joiningDate: today,
          createdAt: today,
          updatedAt: today,
        };
        setStaff((prev) => [createdStaff, ...prev]);
        if (firebaseUser && !isDemoMode) await saveStaffMemberInFirestore(createdStaff);
      }
    }

    await logAction(
      decision === 'active' ? 'STAFF_APPROVED' : 'STAFF_REJECTED',
      'Staff & Roles',
      `${decision === 'active' ? 'Authorized' : 'Rejected'} user ${targetUser.email} with role ${approvedRole}.`,
      currentUser?.name,
      {
        targetId: uid,
        result: 'Success',
        reason: reason || (decision === 'active' ? 'Admin authorization approved' : 'Admin rejected request'),
        metadata: { approvedRole, decision },
      }
    );
  };

  const updateRolePermissions = async (
    targetRole: StaffRole,
    updatedModules: RoleModulePermissions,
    reason?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update role permissions');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'manage', targetRole, err.message);
      throw err;
    }

    const before = rolePermissions[targetRole];
    const normalized = sanitizeAdminPermissionsFloor(
      targetRole,
      normalizeRolePermissions(targetRole, updatedModules)
    );
    const diffs = summarizePermissionChanges(before, normalized);
    if (diffs.length === 0) return;

    setRolePermissions((prev) => ({
      ...prev,
      [targetRole]: normalized,
    }));

    await logAction(
      'PERMISSION_CHANGED',
      'Staff & Roles',
      `Updated ${diffs.length} permission flag(s) for role '${targetRole}': ${diffs.slice(0, 5).join(', ')}${diffs.length > 5 ? '...' : ''}`,
      currentUser?.name,
      {
        targetId: targetRole,
        result: 'Success',
        reason: reason || 'RBAC matrix policy update',
        metadata: { role: targetRole, changesCount: diffs.length, diffSummary: diffs.join('; ') },
      }
    );

    if (firebaseUser && !isDemoMode) {
      await saveRolePermissionsInFirestore(targetRole, normalized, currentUser?.id || 'admin');
    }
  };

  // =========================================================================
  // PHASE 27: STAFF DUTY SCHEDULING, ATTENDANCE & LEAVE MANAGEMENT
  // =========================================================================

  const addDutySchedule = async (
    data: Omit<StaffDutySchedule, 'id' | 'createdAt'>
  ): Promise<StaffDutySchedule> => {
    assertOnlineForLiveWrite('create duty schedule');
    if (currentUser?.role !== 'Admin' && !canPerform('staffRoles', 'manage')) {
      await logAccessDenied('staffRoles', 'manage', data.staffId, 'Only Admin or manager can create duty schedules');
      throw new Error('Permission denied: only an Administrator can schedule staff duty shifts.');
    }

    const overlap = validateShiftOverlap({
      existingSchedules: dutySchedules,
      staffId: data.staffId,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
    });
    if (overlap.hasConflict) {
      throw new Error(
        `Schedule conflict: ${data.staffName} already has an overlapping shift on ${data.date} (${overlap.conflictingSchedule?.startTime} - ${overlap.conflictingSchedule?.endTime}).`
      );
    }

    const onLeave = leaveRequests.find(
      (l) =>
        l.staffId === data.staffId &&
        l.status === 'Approved' &&
        data.date >= l.startDate &&
        data.date <= l.endDate
    );
    if (onLeave) {
      throw new Error(
        `Cannot schedule shift: ${data.staffName} is on approved ${onLeave.leaveType} leave on ${data.date}.`
      );
    }

    const nowIso = new Date().toISOString();
    const resolvedRole = data.role || data.staffRole || 'Doctor';
    const resolvedShift = data.shiftType || data.shift || 'Custom';
    const newSchedule: StaffDutySchedule = {
      ...data,
      role: resolvedRole,
      staffRole: data.staffRole || resolvedRole,
      shiftType: resolvedShift,
      shift: data.shift || resolvedShift,
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
    };

    setDutySchedules((prev) => [newSchedule, ...prev]);

    await logAction(
      'DUTY_SCHEDULE_CREATED',
      'Staff & Roles',
      `Assigned ${newSchedule.shift} (${newSchedule.startTime} - ${newSchedule.endTime}) to ${newSchedule.staffName} on ${newSchedule.date}`,
      currentUser?.name,
      { targetId: newSchedule.id, metadata: { staffId: newSchedule.staffId, date: newSchedule.date } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'dutySchedules', newSchedule.id), omitUndefined(newSchedule));
      } catch (e) {
        console.warn('Duty schedule persist notice:', e);
      }
    }

    return newSchedule;
  };

  const cancelDutySchedule = async (id: string, reason?: string): Promise<void> => {
    assertOnlineForLiveWrite('cancel duty schedule');
    if (currentUser?.role !== 'Admin' && !canPerform('staffRoles', 'manage')) {
      throw new Error('Permission denied: only an Administrator can cancel duty schedules.');
    }

    const target = dutySchedules.find((s) => s.id === id);
    if (!target) throw new Error('Duty schedule not found.');

    const nowIso = new Date().toISOString();
    const updated: StaffDutySchedule = {
      ...target,
      status: 'Cancelled',
      notes: reason ? `${target.notes || ''} [Cancelled: ${reason.trim()}]` : target.notes,
      updatedAt: nowIso,
    };

    setDutySchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));

    await logAction(
      'DUTY_SCHEDULE_CANCELLED',
      'Staff & Roles',
      `Cancelled shift on ${target.date} for ${target.staffName}. ${reason ? `Reason: ${reason.trim()}` : ''}`,
      currentUser?.name,
      { targetId: id }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'dutySchedules', id), { status: 'Cancelled', updatedAt: nowIso });
      } catch (e) {
        console.warn('Duty schedule cancel notice:', e);
      }
    }
  };

  const checkInStaffAttendance = async (params?: {
    staffId?: string;
    checkInTime?: string;
  }): Promise<StaffAttendanceRecord> => {
    assertOnlineForLiveWrite('record staff check-in');
    const today = getClinicToday();
    const now = new Date();
    const timeStr = params?.checkInTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let targetMember: StaffMember | undefined;
    if (params?.staffId) {
      targetMember = staff.find((s) => s.id === params.staffId || s.employeeId === params.staffId);
    } else if (currentUser) {
      targetMember = staff.find(
        (s) =>
          (s.uid && s.uid === currentUser.id) ||
          s.email.toLowerCase() === currentUser.email.toLowerCase()
      );
    }

    if (!targetMember) {
      targetMember = staff[0];
    }
    if (!targetMember) {
      throw new Error('No valid staff profile found to check in.');
    }

    const scheduleForToday = dutySchedules.find(
      (s) => s.staffId === targetMember!.id && s.date === today && s.status !== 'Cancelled'
    );
    const existingRecordToday = attendanceRecords.find(
      (a) => a.staffId === targetMember!.id && a.date === today
    );

    const record = processStaffCheckIn({
      staffId: targetMember.id,
      staffName: targetMember.name,
      staffRole: targetMember.role,
      date: today,
      checkInTime: timeStr,
      scheduleForToday,
      existingRecordToday,
    });

    setAttendanceRecords((prev) => {
      const idx = prev.findIndex((a) => a.id === record.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [record, ...prev];
    });

    await logAction(
      'ATTENDANCE_CHECK_IN',
      'Staff & Roles',
      `Check-in recorded for ${record.staffName} at ${record.checkInTime} (${record.status})`,
      currentUser?.name,
      { targetId: record.id, metadata: { isLate: record.isLate ?? false } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'staffAttendance', record.id), omitUndefined(record));
      } catch (e) {
        console.warn('Attendance persist notice:', e);
      }
    }

    return record;
  };

  const checkOutStaffAttendance = async (params?: {
    staffId?: string;
    checkOutTime?: string;
  }): Promise<StaffAttendanceRecord> => {
    assertOnlineForLiveWrite('record staff check-out');
    const today = getClinicToday();
    const now = new Date();
    const timeStr = params?.checkOutTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let targetMember: StaffMember | undefined;
    if (params?.staffId) {
      targetMember = staff.find((s) => s.id === params.staffId || s.employeeId === params.staffId);
    } else if (currentUser) {
      targetMember = staff.find(
        (s) =>
          (s.uid && s.uid === currentUser.id) ||
          s.email.toLowerCase() === currentUser.email.toLowerCase()
      );
    }

    if (!targetMember) targetMember = staff[0];
    if (!targetMember) throw new Error('No valid staff profile found.');

    const existingRecord = attendanceRecords.find(
      (a) => a.staffId === targetMember!.id && a.date === today
    );
    if (!existingRecord) {
      throw new Error(`Cannot check out: No active check-in record found for ${targetMember.name} today.`);
    }

    const scheduleForToday = dutySchedules.find(
      (s) => s.staffId === targetMember!.id && s.date === today && s.status !== 'Cancelled'
    );

    const record = processStaffCheckOut({
      record: existingRecord,
      checkOutTime: timeStr,
      scheduleForToday,
    });

    setAttendanceRecords((prev) => prev.map((a) => (a.id === record.id ? record : a)));

    await logAction(
      'ATTENDANCE_CHECK_OUT',
      'Staff & Roles',
      `Check-out recorded for ${record.staffName} at ${record.checkOutTime}${record.isEarlyDeparture ? ' (Early Departure)' : ''}`,
      currentUser?.name,
      { targetId: record.id }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'staffAttendance', record.id), omitUndefined(record));
      } catch (e) {
        console.warn('Attendance update notice:', e);
      }
    }

    return record;
  };

  const correctStaffAttendance = async (params: {
    attendanceId: string;
    newCheckIn?: string;
    newCheckOut?: string;
    newStatus?: StaffAttendanceRecord['status'];
    reason: string;
  }): Promise<StaffAttendanceRecord> => {
    assertOnlineForLiveWrite('correct staff attendance');
    assertAdminActor(currentUser?.role, rolePermissions);

    const existing = attendanceRecords.find((a) => a.id === params.attendanceId);
    if (!existing) throw new Error('Attendance record not found.');

    const corrected = applyAttendanceCorrection({
      record: existing,
      newCheckIn: params.newCheckIn,
      newCheckOut: params.newCheckOut,
      newStatus: params.newStatus,
      reason: params.reason,
      actor: {
        uid: currentUser?.id || 'admin',
        name: currentUser?.name || 'Administrator',
        role: currentUser?.role || 'Admin',
      },
    });

    setAttendanceRecords((prev) => prev.map((a) => (a.id === corrected.id ? corrected : a)));

    await logAction(
      'ATTENDANCE_CORRECTED',
      'Staff & Roles',
      `Corrected attendance for ${corrected.staffName} on ${corrected.date}. Reason: ${params.reason.trim()}`,
      currentUser?.name,
      { targetId: corrected.id, reason: params.reason.trim() }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'staffAttendance', corrected.id), omitUndefined(corrected));
      } catch (e) {
        console.warn('Attendance correction persist notice:', e);
      }
    }

    return corrected;
  };

  const submitStaffLeaveRequest = async (
    data: Omit<StaffLeaveRequest, 'id' | 'status' | 'appliedAt'>
  ): Promise<StaffLeaveRequest> => {
    assertOnlineForLiveWrite('submit leave request');
    const val = validateStaffLeaveRequest({
      staffId: data.staffId,
      startDate: data.startDate,
      endDate: data.endDate,
      existingLeaves: leaveRequests,
    });
    if (!val.valid) throw new Error(val.error);

    const today = getClinicToday();
    const computedDays =
      data.daysCount ??
      Math.max(1, Math.round(daysBetweenIso(data.startDate, data.endDate)) + 1);
    const resolvedRole = data.role || data.staffRole || 'Doctor';
    const newLeave: StaffLeaveRequest = {
      ...data,
      role: resolvedRole,
      staffRole: data.staffRole || resolvedRole,
      daysCount: computedDays,
      id: `leave-${Date.now()}`,
      status: 'Pending',
      appliedAt: today,
    };

    setLeaveRequests((prev) => [newLeave, ...prev]);

    await logAction(
      'LEAVE_REQUESTED',
      'Staff & Roles',
      `${newLeave.staffName} requested ${newLeave.daysCount} day(s) ${newLeave.leaveType} leave (${newLeave.startDate} to ${newLeave.endDate})`,
      currentUser?.name,
      { targetId: newLeave.id, metadata: { staffId: newLeave.staffId, leaveType: newLeave.leaveType } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'staffLeaves', newLeave.id), omitUndefined(newLeave));
      } catch (e) {
        console.warn('Leave request persist notice:', e);
      }
    }

    return newLeave;
  };

  const reviewStaffLeaveRequest = async (params: {
    leaveId: string;
    status: 'Approved' | 'Rejected' | 'Cancelled';
    reviewNotes?: string;
  }): Promise<StaffLeaveRequest> => {
    assertOnlineForLiveWrite('review leave request');

    const target = leaveRequests.find((l) => l.id === params.leaveId);
    if (!target) throw new Error('Leave request not found.');

    if (params.status !== 'Cancelled') {
      assertAdminActor(currentUser?.role, rolePermissions);
    } else {
      const isOwner =
        currentUser &&
        (target.staffId === currentUser.id ||
          target.staffName.toLowerCase() === currentUser.name.toLowerCase());
      if (!isOwner && currentUser?.role !== 'Admin') {
        throw new Error('You are not authorized to cancel this leave request.');
      }
    }

    if (params.status === 'Approved') {
      const conflictingSchedule = dutySchedules.find(
        (s) =>
          s.staffId === target.staffId &&
          s.status !== 'Cancelled' &&
          s.date >= target.startDate &&
          s.date <= target.endDate
      );
      if (conflictingSchedule) {
        throw new Error(
          `Cannot approve leave: ${target.staffName} has an assigned duty schedule on ${conflictingSchedule.date} (${conflictingSchedule.startTime} - ${conflictingSchedule.endTime}). Reassign or cancel the duty schedule first.`
        );
      }
    }

    const nowIso = new Date().toISOString();
    const updated: StaffLeaveRequest = {
      ...target,
      status: params.status,
      reviewedBy: currentUser?.id || 'admin',
      reviewedByName: currentUser?.name || 'Administrator',
      reviewedAt: nowIso,
      reviewNotes: params.reviewNotes?.trim() || undefined,
    };

    setLeaveRequests((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));

    await logAction(
      params.status === 'Approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      'Staff & Roles',
      `${params.status} leave request for ${updated.staffName} (${updated.startDate} to ${updated.endDate})`,
      currentUser?.name,
      { targetId: updated.id }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'staffLeaves', updated.id), omitUndefined(updated));
      } catch (e) {
        console.warn('Leave review persist notice:', e);
      }
    }

    return updated;
  };

  // =========================================================================
  // PHASE 28: PATIENT FOLLOW-UP, RECALL & CONTINUITY OF CARE WORKFLOWS
  // =========================================================================

  const createFollowUpRecommendation: DataContextType['createFollowUpRecommendation'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('create follow-up recommendation');
    const actorRole = currentUser?.role;
    if (!currentUser || !canRoleCreateOrApproveFollowUp(actorRole)) {
      await logAccessDenied('appointments', 'create_follow_up', params.consultationId);
      throw new Error(
        'Access denied: only Doctors or Clinic Admins can create follow-up recommendations.'
      );
    }

    const patient = patients.find(
      (p) => p.id === params.patientId || p.patientId === params.patientId
    );
    const consultation = consultations.find((c) => c.id === params.consultationId);
    const matchingDoctor = doctors.find(
      (d) =>
        (currentUser.id && d.staffId === currentUser.id) ||
        d.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
    );

    let created = validateAndPrepareFollowUp({
      actor: {
        uid: firebaseUser?.uid || currentUser.id || 'staff',
        name: currentUser.name,
        role: currentUser.role,
        doctorId: matchingDoctor?.id,
      },
      patient,
      consultation,
      department: params.department,
      recommendedDate: params.recommendedDate,
      reason: params.reason,
      doctorApproved: params.doctorApproved,
      idempotencyKey: params.idempotencyKey,
    });

    // Idempotent duplicate protection in local state before write
    const existingLocal = followUps.find(
      (fu) =>
        fu.id === created.id ||
        (params.idempotencyKey && fu.idempotencyKey === params.idempotencyKey) ||
        (fu.consultationId === created.consultationId &&
          fu.recommendedDate === created.recommendedDate &&
          fu.status !== 'Cancelled')
    );
    if (existingLocal) {
      return existingLocal;
    }

    if (firebaseUser && !isDemoMode) {
      try {
        const fuRef = doc(db, 'followUps', created.id);
        const patRef = doc(db, 'patients', created.patientId);
        const consRef = doc(db, 'consultations', created.consultationId);
        let wasRetry = false;

        created = await runTransaction(db, async (tx) => {
          wasRetry = false;
          const [fuSnap, patSnap, consSnap] = await Promise.all([
            tx.get(fuRef),
            tx.get(patRef),
            tx.get(consRef),
          ]);

          if (fuSnap.exists()) {
            const existing = fuSnap.data() as FollowUpRecommendation;
            if (
              (params.idempotencyKey && existing.idempotencyKey === params.idempotencyKey) ||
              (existing.consultationId === created.consultationId &&
                existing.recommendedDate === created.recommendedDate)
            ) {
              wasRetry = true;
              return existing;
            }
            throw new Error(`Follow-up record ${created.id} already exists for another submission.`);
          }
          if (!patSnap.exists() || (patSnap.data() as Patient).status === 'Archived') {
            throw new Error('Linked patient record not found or is archived.');
          }
          if (!consSnap.exists()) {
            throw new Error('Linked consultation record not found in Firestore.');
          }

          tx.set(fuRef, omitUndefined(created as unknown as Record<string, unknown>));
          return created;
        });

        reportConnectivitySuccess();
        if (wasRetry) {
          setFollowUps((prev) =>
            prev.some((f) => f.id === created.id) ? prev : [created, ...prev]
          );
          return created;
        }
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Follow-up recommendation was not saved.');
        }
        throw new Error(error?.message || 'Unable to save follow-up recommendation.');
      }
    }

    setFollowUps((prev) => (prev.some((f) => f.id === created.id) ? prev : [created, ...prev]));

    await logAction(
      'FOLLOW_UP_CREATED',
      'Appointments',
      `Created follow-up recommendation for ${created.patientName} (${created.recommendedDate}) with ${created.doctorName}`,
      currentUser.name,
      { targetId: created.id, metadata: { consultationId: created.consultationId } }
    );

    const staffNotif = buildFollowUpReminderNotification({
      followUp: created,
      eventKind: 'created',
      createdByUid: currentUser.id,
    });
    setNotifications((prev) => [staffNotif, ...prev]);
    if (firebaseUser && !isDemoMode) {
      await createNotificationInFirestore(staffNotif).catch(() => {});
    }

    if (created.doctorApproved && patient?.portalUid) {
      const patientNotif = buildFollowUpReminderNotification({
        followUp: created,
        recipientUid: patient.portalUid,
        eventKind: 'created',
        createdByUid: currentUser.id,
      });
      if (firebaseUser && !isDemoMode) {
        await createNotificationInFirestore(patientNotif).catch(() => {});
      }
    }

    return created;
  };

  const scheduleAppointmentFromFollowUp: DataContextType['scheduleAppointmentFromFollowUp'] =
    async (params) => {
      assertOnlineForLiveWrite('schedule follow-up appointment');
      if (!currentUser || !canRoleScheduleFromFollowUp(currentUser.role)) {
        await logAccessDenied('appointments', 'schedule_follow_up', params.followUpId);
        throw new Error(
          'Access denied: only Doctors, Admins, or Receptionists can schedule follow-up appointments.'
        );
      }

      const targetFu = followUps.find((f) => f.id === params.followUpId);
      if (!targetFu) {
        throw new Error('Follow-up recommendation not found.');
      }
      if (targetFu.status === 'Completed' || targetFu.status === 'Cancelled') {
        throw new Error(`Cannot schedule appointment: follow-up is already ${targetFu.status}.`);
      }

      if (!isValidClinicDateString(params.date)) {
        throw new Error('Please choose a valid appointment date (YYYY-MM-DD).');
      }
      const normalizedTime = normalizeAppointmentTime(params.time);
      const startMins = normalizedTime ? parseTimeToMinutes(normalizedTime) : null;
      if (!normalizedTime || startMins === null) {
        throw new Error('Please enter a valid appointment time (e.g. 11:30 AM).');
      }

      const { docSetting, canonicalDoctorName, doctorId, stableDoctorKey } = resolveDoctorMeta(
        params.doctorName || targetFu.doctorName,
        targetFu.doctorId
      );

      const docAvail = isDoctorAvailableForAppointment({
        doctorId,
        doctorName: canonicalDoctorName,
        date: params.date,
        time: normalizedTime,
        doctorSchedules: dutySchedules,
        approvedLeaves: leaveRequests,
        clinicDoctors: doctors,
      });
      if (!docAvail.available) {
        throw new Error(docAvail.reason || 'Doctor is not available at the requested date/time.');
      }

      const duration = Math.max(
        5,
        docSetting?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15
      );
      const endMins = Math.min(1440, startMins + duration);
      const step =
        docSetting?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;
      const coveredSlots = getAppointmentCoveredSlots(
        canonicalDoctorName,
        params.date,
        normalizedTime,
        duration,
        step
      );

      const patient = patients.find(
        (p) => p.id === targetFu.patientId || p.patientId === targetFu.patientId
      );
      if (!patient || patient.status === 'Archived') {
        throw new Error('Linked patient record not found or is archived.');
      }

      const aptRecordId = params.idempotencyKey
        ? sanitizeFirestoreDocId(params.idempotencyKey, 'apt-fu-')
        : sanitizeFirestoreDocId(`fu_${targetFu.id}_${params.date}_${normalizedTime}`, 'apt-fu-');
      const nowIso = new Date().toISOString();
      const matchesDoctor = (a: Appointment) =>
        a.doctorName === canonicalDoctorName || (Boolean(doctorId) && a.doctorId === doctorId);

      const existingMaxToken = appointments
        .filter((a) => a.date === params.date && matchesDoctor(a))
        .reduce((max, a) => Math.max(max, Number(a.tokenNumber) || 0), 0);

      let assignedToken = existingMaxToken + 1;
      let isRetry = false;
      let finalAppointment: Appointment | null = null;
      let finalFollowUp: FollowUpRecommendation | null = null;

      if (firebaseUser && !isDemoMode) {
        const fuRef = doc(db, 'followUps', targetFu.id);
        const aptRef = doc(db, 'appointments', aptRecordId);
        const slotRefs = coveredSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
        const counterId = buildQueueCounterId(stableDoctorKey, params.date);
        const counterRef = doc(db, 'queueCounters', counterId);
        const scheduleId = buildDoctorDayScheduleId(stableDoctorKey, params.date);
        const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);

        try {
          await runTransaction(db, async (tx) => {
            isRetry = false;
            finalAppointment = null;
            finalFollowUp = null;

            const [fuSnap, aptSnap, scheduleSnap, counterSnap, ...slotSnaps] = await Promise.all([
              tx.get(fuRef),
              tx.get(aptRef),
              tx.get(scheduleRef),
              tx.get(counterRef),
              ...slotRefs.map((r) => tx.get(r)),
            ]);

            if (!fuSnap.exists()) {
              throw new Error('Follow-up recommendation was not found in Firestore.');
            }
            const liveFu = fuSnap.data() as FollowUpRecommendation;
            if (liveFu.status === 'Completed' || liveFu.status === 'Cancelled') {
              throw new Error(`Follow-up is ${liveFu.status} and cannot be scheduled.`);
            }
            if (liveFu.status === 'Scheduled' && liveFu.scheduledAppointmentId) {
              if (aptSnap.exists()) {
                isRetry = true;
                finalAppointment = aptSnap.data() as Appointment;
                finalFollowUp = liveFu;
                return;
              }
              throw new Error(
                `Follow-up already has scheduled appointment (${liveFu.scheduledAppointmentId}).`
              );
            }

            if (aptSnap.exists()) {
              const existingApt = aptSnap.data() as Appointment;
              if (params.idempotencyKey && existingApt.idempotencyKey === params.idempotencyKey) {
                isRetry = true;
                finalAppointment = existingApt;
                finalFollowUp = {
                  ...liveFu,
                  status: 'Scheduled',
                  scheduledAppointmentId: existingApt.id,
                  scheduledDate: existingApt.date,
                  scheduledTime: existingApt.time,
                };
                return;
              }
              throw new Error(`Appointment ID ${aptRecordId} already exists.`);
            }

            const existingIntervals: DoctorDayScheduleInterval[] = scheduleSnap.exists()
              ? ((scheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
                  (iv) => iv.status === 'Booked' && iv.appointmentId !== aptRecordId
                )
              : [];

            const overlap = existingIntervals.find(
              (iv) => Math.max(startMins, iv.startMinutes) < Math.min(endMins, iv.endMinutes)
            );
            if (overlap) {
              throw new Error(
                `${canonicalDoctorName} already has an appointment (${overlap.time}) overlapping ${normalizedTime} on ${params.date}.`
              );
            }
            for (const sSnap of slotSnaps) {
              if (sSnap.exists() && (sSnap.data() as AppointmentSlotRecord).status === 'Booked') {
                throw new Error(
                  `${canonicalDoctorName} already has a confirmed slot at ${normalizedTime} on ${params.date}.`
                );
              }
            }

            const nextSeq = counterSnap.exists()
              ? Math.max(1, Number(counterSnap.data()?.nextSequence) || 1)
              : Math.max(1, existingMaxToken + 1);
            assignedToken = nextSeq;

            const aptPayload: Appointment = omitUndefined({
              id: aptRecordId,
              tokenNumber: assignedToken,
              patientId: patient.id,
              patientName: patient.name,
              patientPhone: patient.phone,
              doctorId,
              doctorName: canonicalDoctorName,
              department: params.department || targetFu.department,
              date: params.date,
              time: normalizedTime,
              type: 'Follow-up',
              status: 'Scheduled',
              symptoms: (params.symptoms || 'Scheduled follow-up visit').trim(),
              fee: params.fee ?? docSetting?.consultationFee ?? clinicSettings.defaultConsultationFee,
              bookingSource: 'Follow-up',
              followUpId: liveFu.id,
              durationMinutes: duration,
              idempotencyKey: params.idempotencyKey,
            });

            const nextFollowUp: FollowUpRecommendation = omitUndefined({
              ...liveFu,
              status: 'Scheduled',
              scheduledAppointmentId: aptRecordId,
              scheduledDate: params.date,
              scheduledTime: normalizedTime,
              updatedAt: nowIso,
              updatedByUid: currentUser.id,
              updatedByName: currentUser.name,
            });

            tx.set(
              counterRef,
              omitUndefined({
                id: counterId,
                doctorId,
                doctorName: canonicalDoctorName,
                date: params.date,
                nextSequence: nextSeq + 1,
                lastAppointmentId: aptRecordId,
                updatedAt: nowIso,
              })
            );

            tx.set(
              scheduleRef,
              omitUndefined({
                id: scheduleId,
                doctorId,
                doctorName: canonicalDoctorName,
                date: params.date,
                bookedIntervals: [
                  ...existingIntervals,
                  {
                    appointmentId: aptRecordId,
                    startMinutes: startMins,
                    endMinutes: endMins,
                    time: normalizedTime,
                    status: 'Booked' as const,
                  },
                ],
                lastAppointmentId: aptRecordId,
                updatedAt: nowIso,
              })
            );

            coveredSlots.forEach((slotObj, idx) => {
              tx.set(
                slotRefs[idx],
                omitUndefined({
                  id: slotObj.slotId,
                  doctorId,
                  doctorName: canonicalDoctorName,
                  date: params.date,
                  time: slotObj.time,
                  status: 'Booked' as const,
                  appointmentId: aptRecordId,
                  updatedAt: nowIso,
                })
              );
            });

            tx.set(aptRef, aptPayload);
            tx.set(fuRef, nextFollowUp as unknown as Record<string, unknown>);

            finalAppointment = aptPayload;
            finalFollowUp = nextFollowUp;
          });
          reportConnectivitySuccess();
        } catch (error: any) {
          reportConnectivityFailure(error);
          if (isLikelyNetworkError(error)) {
            throw new Error('Network connection lost. Follow-up appointment was not scheduled.');
          }
          throw new Error(error?.message || 'Failed to schedule follow-up appointment.');
        }

        if (isRetry && finalAppointment && finalFollowUp) {
          setAppointments((prev) =>
            prev.some((a) => a.id === finalAppointment!.id) ? prev : [...prev, finalAppointment!]
          );
          setFollowUps((prev) =>
            prev.map((f) => (f.id === finalFollowUp!.id ? finalFollowUp! : f))
          );
          return { appointment: finalAppointment, followUp: finalFollowUp };
        }
      } else {
        if (targetFu.status === 'Scheduled' && targetFu.scheduledAppointmentId) {
          const existingLinkedApt = appointments.find(
            (a) => a.id === targetFu.scheduledAppointmentId
          );
          if (
            existingLinkedApt &&
            params.idempotencyKey &&
            existingLinkedApt.idempotencyKey === params.idempotencyKey
          ) {
            return { appointment: existingLinkedApt, followUp: targetFu };
          }
          throw new Error(
            `Follow-up already has scheduled appointment (${targetFu.scheduledAppointmentId}).`
          );
        }

        const conflicting = appointments.find((a) => {
          if (a.date !== params.date || !matchesDoctor(a) || a.status === 'Cancelled') {
            return false;
          }
          const existingDur =
            a.durationMinutes ||
            docSetting?.slotDurationMinutes ||
            clinicSettings.defaultSlotDurationMinutes ||
            15;
          return isAppointmentTimeOverlapping(normalizedTime, duration, a.time, existingDur);
        });
        if (conflicting) {
          throw new Error(
            `${canonicalDoctorName} already has a confirmed appointment overlapping with ${normalizedTime} on ${params.date}.`
          );
        }
      }

      const createdApt: Appointment =
        finalAppointment ||
        omitUndefined({
          id: aptRecordId,
          tokenNumber: assignedToken,
          patientId: patient.id,
          patientName: patient.name,
          patientPhone: patient.phone,
          doctorId,
          doctorName: canonicalDoctorName,
          department: params.department || targetFu.department,
          date: params.date,
          time: normalizedTime,
          type: 'Follow-up',
          status: 'Scheduled',
          symptoms: (params.symptoms || 'Scheduled follow-up visit').trim(),
          fee: params.fee ?? docSetting?.consultationFee ?? clinicSettings.defaultConsultationFee,
          bookingSource: 'Follow-up',
          followUpId: targetFu.id,
          durationMinutes: duration,
          idempotencyKey: params.idempotencyKey,
        });

      const updatedFu: FollowUpRecommendation =
        finalFollowUp ||
        omitUndefined({
          ...targetFu,
          status: 'Scheduled',
          scheduledAppointmentId: createdApt.id,
          scheduledDate: createdApt.date,
          scheduledTime: createdApt.time,
          updatedAt: nowIso,
          updatedByUid: currentUser.id,
          updatedByName: currentUser.name,
        });

      setAppointments((prev) =>
        prev.some((a) => a.id === createdApt.id) ? prev : [...prev, createdApt]
      );
      setAppointmentSlots((prev) => {
        const coveredSet = new Set(coveredSlots.map((s) => s.slotId));
        const nextLocks: AppointmentSlotRecord[] = coveredSlots.map((s) => ({
          id: s.slotId,
          doctorId,
          doctorName: canonicalDoctorName,
          date: params.date,
          time: s.time,
          status: 'Booked',
          appointmentId: createdApt.id,
          updatedAt: nowIso,
        }));
        return [...prev.filter((s) => !coveredSet.has(s.id)), ...nextLocks];
      });
      setFollowUps((prev) => prev.map((f) => (f.id === updatedFu.id ? updatedFu : f)));

      await logAction(
        'FOLLOW_UP_SCHEDULED',
        'Appointments',
        `Scheduled follow-up Token #${createdApt.tokenNumber} for ${updatedFu.patientName} (${createdApt.date} ${createdApt.time})`,
        currentUser.name,
        {
          targetId: updatedFu.id,
          metadata: { appointmentId: createdApt.id },
        }
      );

      const notif = buildFollowUpReminderNotification({
        followUp: updatedFu,
        eventKind: 'scheduled',
        createdByUid: currentUser.id,
      });
      setNotifications((prev) => [notif, ...prev]);
      if (firebaseUser && !isDemoMode) {
        await createNotificationInFirestore(notif).catch(() => {});
        if (updatedFu.doctorApproved && patient.portalUid) {
          const patNotif = buildFollowUpReminderNotification({
            followUp: updatedFu,
            recipientUid: patient.portalUid,
            eventKind: 'scheduled',
            createdByUid: currentUser.id,
          });
          await createNotificationInFirestore(patNotif).catch(() => {});
        }
      }

      return { appointment: createdApt, followUp: updatedFu };
    };

  const updateFollowUpStatus: DataContextType['updateFollowUpStatus'] = async (params) => {
    assertOnlineForLiveWrite('update follow-up status');
    if (!currentUser || !canRoleAccessFollowUpModule(currentUser.role)) {
      await logAccessDenied('appointments', 'update_follow_up_status', params.followUpId);
      throw new Error('Access denied: unauthorized role cannot update follow-up status.');
    }

    const target = followUps.find((f) => f.id === params.followUpId);
    if (!target) {
      throw new Error('Follow-up record not found.');
    }

    assertCanTransitionFollowUpStatus({
      followUp: target,
      nextStatus: params.status as FollowUpStatus,
      actorRole: currentUser.role,
    });

    const nowIso = new Date().toISOString();
    let updated: FollowUpRecommendation = omitUndefined({
      ...target,
      status: params.status,
      updatedAt: nowIso,
      updatedByUid: currentUser.id,
      updatedByName: currentUser.name,
      ...(params.status === 'Completed'
        ? {
            completedAt: nowIso,
            completedByUid: currentUser.id,
            completedByName: currentUser.name,
          }
        : {
            cancelledAt: nowIso,
            cancellationReason: params.cancellationReason?.trim() || 'Cancelled by clinic staff',
          }),
    });

    if (firebaseUser && !isDemoMode) {
      const fuRef = doc(db, 'followUps', target.id);
      try {
        updated = await runTransaction(db, async (tx) => {
          const snap = await tx.get(fuRef);
          if (!snap.exists()) {
            throw new Error('Follow-up record not found in Firestore.');
          }
          const live = snap.data() as FollowUpRecommendation;
          assertCanTransitionFollowUpStatus({
            followUp: live,
            nextStatus: params.status as FollowUpStatus,
            actorRole: currentUser.role,
          });
          const merged = omitUndefined({
            ...live,
            status: params.status,
            updatedAt: nowIso,
            updatedByUid: currentUser.id,
            updatedByName: currentUser.name,
            ...(params.status === 'Completed'
              ? {
                  completedAt: nowIso,
                  completedByUid: currentUser.id,
                  completedByName: currentUser.name,
                }
              : {
                  cancelledAt: nowIso,
                  cancellationReason:
                    params.cancellationReason?.trim() || 'Cancelled by clinic staff',
                }),
          });
          tx.set(fuRef, merged as unknown as Record<string, unknown>);
          return merged;
        });
        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        throw new Error(error?.message || 'Failed to update follow-up status in Firestore.');
      }
    }

    setFollowUps((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));

    await logAction(
      `FOLLOW_UP_${params.status.toUpperCase()}`,
      'Appointments',
      `Marked follow-up ${updated.id} for ${updated.patientName} as ${params.status}`,
      currentUser.name,
      { targetId: updated.id }
    );

    return updated;
  };

  const recordFollowUpRecallAttempt: DataContextType['recordFollowUpRecallAttempt'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('record patient recall attempt');
    if (!currentUser || !canRoleRecordRecallAttempt(currentUser.role)) {
      await logAccessDenied('appointments', 'record_recall_attempt', params.followUpId);
      throw new Error(
        'Access denied: unauthorized role cannot record patient recall attempts.'
      );
    }

    const followUp = followUps.find((f) => f.id === params.followUpId);
    let attempt = validateAndBuildRecallAttempt({
      actor: {
        uid: firebaseUser?.uid || currentUser.id || 'staff',
        name: currentUser.name,
        role: currentUser.role,
      },
      followUp,
      attemptDate: params.attemptDate,
      method: params.method,
      outcome: params.outcome,
      internalNotes: params.internalNotes,
      idempotencyKey: params.idempotencyKey,
    });

    if (params.idempotencyKey) {
      const existingLocal = followUpRecalls.find(
        (r) => r.idempotencyKey === params.idempotencyKey || r.id === attempt.id
      );
      if (existingLocal) return existingLocal;
    }

    if (firebaseUser && !isDemoMode) {
      const recallRef = doc(db, 'followUpRecalls', attempt.id);
      const fuRef = doc(db, 'followUps', attempt.followUpId);
      try {
        attempt = await runTransaction(db, async (tx) => {
          const [recallSnap, fuSnap] = await Promise.all([tx.get(recallRef), tx.get(fuRef)]);
          if (recallSnap.exists()) {
            return recallSnap.data() as FollowUpRecallAttempt;
          }
          if (!fuSnap.exists()) {
            throw new Error('Linked follow-up record was not found in Firestore.');
          }
          const liveFu = fuSnap.data() as FollowUpRecommendation;
          if (liveFu.status === 'Completed' || liveFu.status === 'Cancelled') {
            throw new Error(`Cannot record recall: follow-up is ${liveFu.status}.`);
          }
          tx.set(recallRef, omitUndefined(attempt as unknown as Record<string, unknown>));
          return attempt;
        });
        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        throw new Error(error?.message || 'Unable to save recall attempt in Firestore.');
      }
    }

    setFollowUpRecalls((prev) =>
      prev.some((r) => r.id === attempt.id) ? prev : [attempt, ...prev]
    );

    await logAction(
      'FOLLOW_UP_RECALL_RECORDED',
      'Appointments',
      `Recorded ${attempt.method} recall outreach (${attempt.outcome}) for ${attempt.patientName}`,
      currentUser.name,
      { targetId: attempt.id, metadata: { followUpId: attempt.followUpId } }
    );

    return attempt;
  };

  // =========================================================================
  // PHASE 11: CLINIC SETTINGS, DOCTORS/DEPTS, PREFERENCES, NOTIFICATIONS, BACKUP
  // =========================================================================

  const createNotification: DataContextType['createNotification'] = useCallback(
    async (params) => {
      if (params.type === 'admin_alert' && currentUser?.role !== 'Admin') {
        throw new Error('Only an Admin can create administrative broadcast alerts.');
      }
      const actorUid =
        firebaseUser && !isDemoMode && !isDemoPatient
          ? firebaseUser.uid
          : currentUser?.id || patientAccount?.uid || 'system';
      const notif = createSafeNotification({
        ...params,
        createdByUid: actorUid,
      });

      // Duplicate notification prevention within suppression window or matching dedupKey
      const existingPool = params.recipientUid
        ? [...notifications, ...patientScopedNotifications]
        : notifications;
      const duplicate = shouldSuppressDuplicateNotification(existingPool, notif, 60);
      if (duplicate) {
        return duplicate;
      }

      // Check whether recipientUid targets a Patient Portal account so preferences & consent are enforced
      const targetPatientAcct = params.recipientUid
        ? patientAccounts.find((a) => a.uid === params.recipientUid) ||
          (patientAccount?.uid === params.recipientUid ? patientAccount : undefined)
        : undefined;
      const targetPatientDoc =
        (params.recipientPatientId
          ? patients.find((p) => p.id === params.recipientPatientId)
          : undefined) ||
        (params.recipientUid
          ? patients.find((p) => p.portalUid === params.recipientUid)
          : undefined);

      const isPatientTarget = Boolean(
        params.recipientUid &&
          (params.category === 'patient_portal' ||
            params.category === 'service_quality' ||
            params.recipientPatientId ||
            targetPatientAcct ||
            targetPatientDoc)
      );

      if (isPatientTarget && params.recipientUid) {
        const patPrefs =
          myPatientCommPreferences?.patientUid === params.recipientUid
            ? myPatientCommPreferences
            : patientCommPreferencesList.find((p) => p.patientUid === params.recipientUid) ||
              null;
        const patConsents = patientConsents.filter(
          (c) => c.patientUid === params.recipientUid
        );
        const eligibility = evaluatePatientCommunicationEligibility({
          type: params.type,
          isEssentialSecurity: params.isEssentialSecurity,
          preferences: patPrefs,
          consents: patConsents,
          patientUid: params.recipientUid,
        });

        const recipientLabel = targetPatientDoc
          ? `${targetPatientDoc.name} (${targetPatientDoc.patientId})`
          : targetPatientAcct?.name || params.recipientUid;

        const commRecord = buildCommunicationHistoryRecord({
          category: eligibility.commCategory,
          intendedRecipientType: 'Patient',
          intendedRecipientUid: params.recipientUid,
          intendedRecipientPatientId:
            params.recipientPatientId || targetPatientDoc?.id || targetPatientAcct?.linkedPatientDocId,
          intendedRecipientCode:
            targetPatientDoc?.patientId || targetPatientAcct?.linkedPatientId,
          intendedRecipientLabel: recipientLabel,
          notificationId: eligibility.allowed ? notif.id : undefined,
          title: notif.title,
          preview: eligibility.allowed
            ? notif.message
            : `Suppressed prior to notification creation (${eligibility.deliveryStatus}).`,
          deliveryStatus: eligibility.deliveryStatus,
          responsibleUid: actorUid,
          responsibleName: currentUser?.name || 'SmartCare Clinic System',
          responsibleRole: currentUser?.role || 'System',
          consentStatusAtTime: eligibility.consentStatusAtTime,
          consentPurpose: eligibility.consentPurpose,
          dedupKey: notif.dedupKey,
        });

        setCommunicationHistory((prev) => [commRecord, ...prev]);
        if (firebaseUser && !isDemoMode && !isDemoPatient) {
          await createCommunicationHistoryInFirestore(commRecord).catch(() => {});
        }

        if (!eligibility.allowed) {
          return {
            ...notif,
            id: `suppressed-${notif.id}`,
          };
        }
      }

      setNotifications((prev) => [notif, ...prev]);
      if (params.recipientUid && patientAccount?.uid === params.recipientUid) {
        setPatientScopedNotifications((prev) => [notif, ...prev]);
      }

      if (firebaseUser && !isDemoMode && !isDemoPatient) {
        await createNotificationInFirestore(notif).catch(() => {});
      }
      return notif;
    },
    [
      currentUser?.id,
      currentUser?.name,
      currentUser?.role,
      firebaseUser,
      isDemoMode,
      isDemoPatient,
      notifications,
      patientScopedNotifications,
      patientAccounts,
      patientAccount,
      patients,
      myPatientCommPreferences,
      patientCommPreferencesList,
      patientConsents,
    ]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      const uid = currentUser?.id;
      if (!uid) return;
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id && !n.readByUids.includes(uid)
            ? { ...n, readByUids: [...n.readByUids, uid] }
            : n
        )
      );
      if (firebaseUser && !isDemoMode) {
        await markNotificationReadInFirestore(id, uid).catch(() => {});
      }
    },
    [currentUser?.id, firebaseUser, isDemoMode]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const uid = currentUser?.id;
    if (!uid) return;
    const unreadIds = visibleNotifications
      .filter((n) => !n.readByUids.includes(uid))
      .map((n) => n.id);
    if (unreadIds.length === 0) return;

    setNotifications((prev) =>
      prev.map((n) =>
        unreadIds.includes(n.id) && !n.readByUids.includes(uid)
          ? { ...n, readByUids: [...n.readByUids, uid] }
          : n
      )
    );

    if (firebaseUser && !isDemoMode) {
      await Promise.all(
        unreadIds.map((nid) => markNotificationReadInFirestore(nid, uid).catch(() => {}))
      );
    }
  }, [currentUser?.id, firebaseUser, isDemoMode, visibleNotifications]);

  const isNotificationRead = useCallback(
    (notif: AppNotification) => isNotificationReadByUser(notif, currentUser?.id),
    [currentUser?.id]
  );

  const updateClinicSettings = async (updates: ClinicSettings): Promise<void> => {
    assertOnlineForLiveWrite('save clinic settings');
    if (!canPerform('settings', 'edit')) {
      await logAccessDenied('settings', 'edit', 'clinicSettings/general');
      throw new Error('Access denied: only authorized Clinic Admins can modify clinic settings.');
    }
    if (!updates.clinicName.trim()) {
      throw new Error('Clinic name is required.');
    }
    if (!isSafeLogoUrl(updates.logoUrl)) {
      throw new Error('Logo URL must use https://, http://, or a safe relative path.');
    }

    const payload: ClinicSettings = {
      ...updates,
      id: 'general',
      invoicePrefix: updates.invoicePrefix.trim() || 'INV-2026-',
      updatedBy: currentUser?.name || 'Admin',
      updatedAt: new Date().toISOString(),
    };

    setClinicSettings(payload);

    if (firebaseUser && !isDemoMode) {
      await saveClinicSettingsInFirestore(payload);
    }

    await logAction(
      'CLINIC_SETTINGS_UPDATED',
      'Settings',
      `Updated clinic profile '${payload.clinicName}' (TZ: ${payload.timezone}, Currency: ${payload.currency}, Prefix: ${payload.invoicePrefix})`,
      currentUser?.name,
      {
        targetId: 'clinicSettings/general',
        metadata: {
          clinicName: payload.clinicName,
          timezone: payload.timezone,
          currency: payload.currency,
          invoicePrefix: payload.invoicePrefix,
        },
      }
    );
  };

  const saveDepartmentsAndDoctors = async (
    nextDepts: DepartmentSetting[],
    nextDoctors: DoctorSetting[]
  ): Promise<void> => {
    assertOnlineForLiveWrite('save clinical configuration');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/clinicalConfig', err.message);
      throw err;
    }

    setDepartments(nextDepts);
    setDoctors(nextDoctors);

    if (firebaseUser && !isDemoMode) {
      await saveClinicalConfigInFirestore({
        departments: nextDepts,
        doctors: nextDoctors,
        updatedBy: currentUser?.name || 'Admin',
      });
    }

    await logAction(
      'CLINICAL_CONFIG_UPDATED',
      'Settings',
      `Updated clinical directory (${nextDepts.length} department(s), ${nextDoctors.length} doctor profile(s)).`,
      currentUser?.name,
      {
        targetId: 'clinicSettings/clinicalConfig',
        metadata: { departmentsCount: nextDepts.length, doctorsCount: nextDoctors.length },
      }
    );
  };

  const saveBranches = async (nextBranches: ClinicBranch[]): Promise<void> => {
    assertOnlineForLiveWrite('save clinic branches');
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/branches', err.message);
      throw err;
    }
    setBranches(nextBranches);

    if (firebaseUser && !isDemoMode) {
      await saveClinicalConfigInFirestore({
        branches: nextBranches,
        departments,
        doctors,
        updatedBy: currentUser?.name || 'Admin',
      });
    }

    await logAction(
      'CLINIC_BRANCHES_UPDATED',
      'Settings',
      `Updated clinic branches network (${nextBranches.length} branch(es)).`,
      currentUser?.name,
      {
        targetId: 'clinicSettings/branches',
        metadata: { branchesCount: nextBranches.length },
      }
    );
  };

  const requestCrossBranchClinicalAccess = async (
    patientId: string,
    recordBranchId: string
  ): Promise<{ allowed: boolean; reason: string }> => {
    const decision = canDoctorAccessPatientCrossBranch(currentUser, recordBranchId, true);
    await logAction(
      decision.allowed ? 'CROSS_BRANCH_CLINICAL_ACCESS' : 'ACCESS_DENIED',
      'Patients',
      decision.allowed
        ? `Authorized cross-branch clinical history access for patient ${patientId} from branch ${recordBranchId}`
        : `Blocked unauthorized cross-branch clinical history access for patient ${patientId} (${recordBranchId}): ${decision.reason}`,
      currentUser?.name,
      {
        targetId: patientId,
        result: decision.allowed ? 'Success' : 'Denied',
        reason: decision.reason,
        metadata: {
          recordBranchId,
          actorBranchId: currentUser?.branchId || activeBranchId,
          actorRole: currentUser?.role,
        },
      }
    );
    return decision;
  };

  const transferBranchStock: DataContextType['transferBranchStock'] = async (params) => {
    assertOnlineForLiveWrite('transfer stock between branches');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Pharmacist') {
      await logAccessDenied('medicineInventory', 'edit', params.medicineId);
      throw new Error('Access denied: only Pharmacist or Admin can transfer inventory between branches.');
    }

    const srcBranch = branches.find((b) => b.id === params.sourceBranchId);
    const destBranch = branches.find((b) => b.id === params.destinationBranchId);
    if (!srcBranch) throw new Error(`Unknown source branch (${params.sourceBranchId}).`);
    if (!destBranch) throw new Error(`Unknown destination branch (${params.destinationBranchId}).`);

    const today = getClinicToday();
    const cleanIdem = (params.idempotencyKey || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '');
    const transferId = cleanIdem
      ? (cleanIdem.startsWith('tr-') ? cleanIdem : `tr-${cleanIdem}`).slice(0, 120)
      : `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const transferNumber = `TRF-2026-${String(stockTransfers.length + 1).padStart(4, '0')}`;
    const actorUid = firebaseUser?.uid || currentUser?.uid || currentUser?.id || 'staff';
    const actorName = currentUser?.name || 'Pharmacy Staff';

    if (isDemoMode || !firebaseUser) {
      if (cleanIdem) {
        const existingTr = stockTransfers.find((t) => t.id === transferId);
        if (existingTr) return existingTr;
      }
      const med = medicines.find((m) => m.id === params.medicineId);
      if (!med) throw new Error(`Referenced medicine (${params.medicineId}) was not found.`);

      const sourceBatch = medicineBatches.find(
        (b) =>
          b.medicineId === params.medicineId &&
          b.batchNumber === params.batchNumber &&
          resolveRecordBranchId(b.branchId) === params.sourceBranchId
      );
      if (!sourceBatch) {
        throw new Error(
          `Batch ${params.batchNumber} for ${med.name} was not found at source branch (${srcBranch.name}).`
        );
      }

      const existingDestBatch = medicineBatches.find(
        (b) =>
          b.medicineId === params.medicineId &&
          b.batchNumber === params.batchNumber &&
          resolveRecordBranchId(b.branchId) === params.destinationBranchId
      );

      const planned = validateAndPlanStockTransfer({
        transferNumber,
        sourceBranchId: params.sourceBranchId,
        sourceBranchName: srcBranch.name,
        sourceBranchActive: srcBranch.active,
        destinationBranchId: params.destinationBranchId,
        destinationBranchName: destBranch.name,
        destinationBranchActive: destBranch.active,
        medicine: med,
        sourceBatch,
        existingDestBatch,
        quantity: params.quantity,
        actorUid,
        actorName,
        todayIso: today,
        reason: params.reason,
        transferId,
      });

      setMedicineBatches((prev) => {
        const updated = prev.map((b) => {
          if (b.id === planned.updatedSourceBatch.id) return planned.updatedSourceBatch;
          if (b.id === planned.updatedDestBatch.id) return planned.updatedDestBatch;
          return b;
        });
        return updated.some((b) => b.id === planned.updatedDestBatch.id)
          ? updated
          : [planned.updatedDestBatch, ...updated];
      });
      setStockMovements((prev) => [planned.outwardMovement, planned.inwardMovement, ...prev]);
      setStockTransfers((prev) => [planned.transfer, ...prev]);

      await logAction(
        'BRANCH_STOCK_TRANSFER',
        'Inventory',
        `Transferred ${params.quantity} unit(s) of ${med.name} (Batch ${params.batchNumber}) from ${srcBranch.name} to ${destBranch.name}`,
        actorName,
        {
          targetId: planned.transfer.transferNumber,
          metadata: {
            sourceBranchId: params.sourceBranchId,
            destinationBranchId: params.destinationBranchId,
            quantity: params.quantity,
            batchNumber: params.batchNumber,
          },
        }
      );

      return planned.transfer;
    }

    // Live Firestore atomic cross-branch stock transfer transaction
    const batchSnap = await getDocs(
      query(collection(db, 'medicineBatches'), where('medicineId', '==', params.medicineId))
    );
    const localSource = batchSnap.docs
      .map((d) => d.data() as MedicineBatch)
      .find(
        (b) =>
          b.batchNumber === params.batchNumber &&
          resolveRecordBranchId(b.branchId) === params.sourceBranchId
      );
    if (!localSource) {
      throw new Error(
        `Batch ${params.batchNumber} was not found at source branch (${srcBranch.name}).`
      );
    }
    const localDest = batchSnap.docs
      .map((d) => d.data() as MedicineBatch)
      .find(
        (b) =>
          b.batchNumber === params.batchNumber &&
          resolveRecordBranchId(b.branchId) === params.destinationBranchId
      );
    const destBatchDocId =
      localDest?.id ||
      `bat-${params.medicineId}-${params.destinationBranchId}-${params.batchNumber}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 120);

    let committedResult: ReturnType<typeof validateAndPlanStockTransfer> | null = null;
    let committedTransfer: BranchStockTransfer | null = null;
    let wasIdempotentHit = false;

    try {
      await runTransaction(db, async (tx) => {
        committedResult = null;
        committedTransfer = null;
        wasIdempotentHit = false;

        const trRef = doc(db, 'branchTransfers', transferId);
        const existingTrSnap = await tx.get(trRef);
        if (existingTrSnap.exists()) {
          if (!cleanIdem) {
            throw new Error(`Stock transfer ${transferId} already exists.`);
          }
          committedTransfer = existingTrSnap.data() as BranchStockTransfer;
          wasIdempotentHit = true;
          return;
        }

        const medRef = doc(db, 'medicines', params.medicineId);
        const srcBatchRef = doc(db, 'medicineBatches', localSource.id);
        const destBatchRef = doc(db, 'medicineBatches', destBatchDocId);

        const [medSnap, srcSnap, destSnap] = await Promise.all([
          tx.get(medRef),
          tx.get(srcBatchRef),
          tx.get(destBatchRef),
        ]);

        if (!medSnap.exists()) throw new Error('Referenced medicine not found in Firestore.');
        if (!srcSnap.exists()) throw new Error('Source batch not found in Firestore.');

        const liveMed = medSnap.data() as Medicine;
        const liveSrcBatch = srcSnap.data() as MedicineBatch;
        const liveDestBatch = destSnap.exists() ? (destSnap.data() as MedicineBatch) : undefined;

        const planned = validateAndPlanStockTransfer({
          transferNumber,
          sourceBranchId: params.sourceBranchId,
          sourceBranchName: srcBranch.name,
          sourceBranchActive: srcBranch.active,
          destinationBranchId: params.destinationBranchId,
          destinationBranchName: destBranch.name,
          destinationBranchActive: destBranch.active,
          medicine: liveMed,
          sourceBatch: liveSrcBatch,
          existingDestBatch: liveDestBatch,
          quantity: params.quantity,
          actorUid,
          actorName,
          todayIso: today,
          reason: params.reason,
          transferId,
        });

        tx.set(trRef, omitUndefined(planned.transfer as unknown as Record<string, unknown>));
        tx.set(srcBatchRef, omitUndefined(planned.updatedSourceBatch as unknown as Record<string, unknown>));
        tx.set(destBatchRef, omitUndefined(planned.updatedDestBatch as unknown as Record<string, unknown>));
        tx.set(doc(db, 'stockMovements', planned.outwardMovement.id), omitUndefined(planned.outwardMovement as unknown as Record<string, unknown>));
        tx.set(doc(db, 'stockMovements', planned.inwardMovement.id), omitUndefined(planned.inwardMovement as unknown as Record<string, unknown>));

        committedResult = planned;
        committedTransfer = planned.transfer;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      throw error;
    }

    if (!committedTransfer) {
      throw new Error('Branch stock transfer transaction did not complete.');
    }
    const finalTransfer = committedTransfer as BranchStockTransfer;

    if (!wasIdempotentHit && committedResult) {
      const res = committedResult as ReturnType<typeof validateAndPlanStockTransfer>;
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => {
          if (b.id === res.updatedSourceBatch.id) return res.updatedSourceBatch;
          if (b.id === res.updatedDestBatch.id) return res.updatedDestBatch;
          return b;
        });
        return mapped.some((b) => b.id === res.updatedDestBatch.id)
          ? mapped
          : [res.updatedDestBatch, ...mapped];
      });
      setStockMovements((prev) => [res.outwardMovement, res.inwardMovement, ...prev]);
      setStockTransfers((prev) => [finalTransfer, ...prev]);

      await logAction(
        'BRANCH_STOCK_TRANSFER',
        'Inventory',
        `Transferred ${params.quantity} unit(s) of ${finalTransfer.medicineName} (Batch ${params.batchNumber}) from ${srcBranch.name} to ${destBranch.name}`,
        actorName,
        {
          targetId: finalTransfer.transferNumber,
          metadata: {
            sourceBranchId: params.sourceBranchId,
            destinationBranchId: params.destinationBranchId,
            quantity: params.quantity,
            batchNumber: params.batchNumber,
          },
        }
      );
    }

    return finalTransfer;
  };

  const getBranchFinancialReport = (branchId?: string) => {
    return computeBranchFinancialReport({
      branches,
      invoices,
      payments,
      refunds,
      expenses,
      targetBranchId: branchId,
    });
  };

  const getBranchOperationalReport = (branchId?: string) => {
    return computeBranchOperationalMetrics({
      branches,
      visits: consultations,
      appointments,
      dispensings,
      batches: medicineBatches,
      invoices,
      payments,
      refunds,
      expenses,
      targetBranchId: branchId,
    });
  };

  const getBranchMigrationPreview = (defaultBranchId?: string) => {
    return generateBranchMigrationPreview({
      patients,
      visits: consultations,
      appointments,
      batches: medicineBatches,
      dispensings,
      stockMovements,
      invoices,
      payments,
      refunds,
      expenses,
      defaultBranchId,
    });
  };

  const updateUserPreferences = async (
    prefs: AppPreferences,
    applyAsClinicDefault: boolean = false
  ): Promise<void> => {
    assertOnlineForLiveWrite('save preferences');
    const uid = currentUser?.id || 'local-user';
    const nextPrefs: AppPreferences = {
      ...prefs,
      uid,
      updatedAt: new Date().toISOString(),
    };

    setUserPreferences(nextPrefs);
    setLanguage(nextPrefs.defaultLanguage);
    setTheme(nextPrefs.defaultTheme);

    try {
      localStorage.setItem(`smartcare_prefs_${uid}`, JSON.stringify(nextPrefs));
    } catch {
      // ignore localStorage failure
    }

    if (firebaseUser && !isDemoMode) {
      await saveUserPreferencesInFirestore(uid, nextPrefs);
    }

    if (applyAsClinicDefault) {
      if (currentUser?.role !== 'Admin') {
        await logAccessDenied('settings', 'edit', 'clinicSettings/preferences');
        throw new Error('Only Clinic Admins can save clinic-wide default application preferences.');
      }
      setClinicDefaultPreferences(nextPrefs);
      if (firebaseUser && !isDemoMode) {
        await saveClinicDefaultPreferencesInFirestore(nextPrefs, currentUser.name);
      }
      await logAction(
        'CLINIC_PREFERENCES_UPDATED',
        'Settings',
        `Updated clinic-wide default preferences (Lang: ${nextPrefs.defaultLanguage}, Theme: ${nextPrefs.defaultTheme}, PageSize: ${nextPrefs.tablePageSize}).`,
        currentUser.name,
        { targetId: 'clinicSettings/preferences' }
      );
    } else {
      await logAction(
        'USER_PREFERENCES_UPDATED',
        'Settings',
        `Saved personal display & notification preferences for ${currentUser?.name || uid}.`,
        currentUser?.name,
        { targetId: `userPreferences/${uid}` }
      );
    }
  };

  const buildBackupDatasets = useCallback((): Partial<Record<BackupCategory, unknown[]>> => {
    const visits = consultations.map(({ prescriptions: _rx, ...visitFields }) => visitFields);
    const derivedPrescriptions =
      prescriptions.length > 0
        ? prescriptions
        : consultations.map((c) => buildPrescriptionRecordFromConsultation(c));
    const currentActorUid = currentUser?.id || 'local-user';

    return {
      patients,
      visits,
      appointments,
      queueRecords: appointmentSlots.map((slot) => ({
        ...slot,
        _sourceCollection: 'appointmentSlots',
      })),
      consultations,
      prescriptions: derivedPrescriptions,
      followUps,
      followUpRecalls,
      medicines,
      medicineBatches:
        medicineBatches.length > 0
          ? medicineBatches
          : medicines.map((m) => ({
              id: `bat-${m.id}-primary`,
              medicineId: m.id,
              medicineName: m.name,
              batchNumber: m.batchNumber,
              expiryDate: m.expiryDate,
              mrp: m.mrp,
              sellingPrice: m.sellingPrice,
              purchasePrice: m.purchasePrice,
              stock: m.stock,
              unit: m.unit,
              rackLocation: m.rackLocation,
            })),
      stockMovements:
        stockMovements.length > 0
          ? stockMovements
          : auditLogs
              .filter((l) => l.action === 'MEDICINE_DISPENSED' || l.action === 'STOCK_ADJUSTED')
              .map((l) => ({
                id: l.id,
                timestamp: l.timestamp,
                action: l.action,
                details: l.details,
              })),
      dispensings,
      suppliers,
      purchases,
      purchaseReceipts,
      purchaseInvoices,
      supplierPayments,
      purchaseReturns,
      invoices,
      payments,
      refunds,
      expenses,
      expenseApprovals,
      salaryPayments,
      staff: [
        ...staff.map((s) => ({ ...s, _sourceCollection: 'staff' })),
        ...staffUsers.map((u) => ({
          ...u,
          id: `user-${u.uid}`,
          _sourceCollection: 'users',
        })),
        ...staffInvitations.map((inv) => ({ ...inv, _sourceCollection: 'staffInvitations' })),
        ...Object.entries(rolePermissions).map(([roleName, perms]) => ({
          id: `roleperm-${roleName}`,
          role: roleName,
          permissions: perms,
          _sourceCollection: 'rolePermissions',
        })),
      ],
      dutySchedules,
      staffAttendance: attendanceRecords,
      staffLeaves: leaveRequests,
      notifications,
      patientCommunicationPreferences: patientCommPreferencesList,
      patientConsents,
      patientConsentHistory,
      communicationHistory,
      patientDocuments: patientDocumentsRaw,
      patientDocumentEvents: patientDocumentEventsRaw,
      auditLogs: [
        ...auditLogs.map((l) => ({ ...l, _sourceCollection: 'auditLogs' })),
        ...backupHistory.map((b) => ({ ...b, _sourceCollection: 'backupHistory' })),
      ],
      settings: [
        {
          id: 'clinicSettings-general',
          _sourceCollection: 'clinicSettings',
          _docId: 'general',
          ...clinicSettings,
        },
        {
          id: 'clinicSettings-clinicalConfig',
          _sourceCollection: 'clinicSettings',
          _docId: 'clinicalConfig',
          departments,
          doctors,
        },
        {
          id: 'clinicSettings-preferences',
          _sourceCollection: 'clinicSettings',
          _docId: 'preferences',
          ...clinicDefaultPreferences,
        },
        {
          id: `userPreferences-${currentActorUid}`,
          _sourceCollection: 'userPreferences',
          _docId: currentActorUid,
          ...userPreferences,
        },
      ],
    };
  }, [
    patients,
    appointments,
    appointmentSlots,
    consultations,
    prescriptions,
    followUps,
    followUpRecalls,
    medicines,
    medicineBatches,
    stockMovements,
    dispensings,
    suppliers,
    purchases,
    purchaseReceipts,
    purchaseInvoices,
    supplierPayments,
    purchaseReturns,
    invoices,
    payments,
    refunds,
    expenses,
    expenseApprovals,
    salaryPayments,
    staff,
    staffUsers,
    staffInvitations,
    rolePermissions,
    dutySchedules,
    attendanceRecords,
    leaveRequests,
    notifications,
    patientCommPreferencesList,
    patientConsents,
    patientConsentHistory,
    communicationHistory,
    patientDocumentsRaw,
    patientDocumentEventsRaw,
    auditLogs,
    backupHistory,
    clinicSettings,
    departments,
    doctors,
    clinicDefaultPreferences,
    userPreferences,
    currentUser?.id,
  ]);

  const exportClinicBackup = async (
    categories: BackupCategory[],
    format: BackupFileFormat,
    onProgress?: (label: string, completed: number, total: number) => void
  ): Promise<{
    record: BackupRecord;
    content: string;
    filename: string;
    manifest?: BackupManifest;
  }> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'export', 'backupExport', err.message);
      throw err;
    }

    const useLiveFirestore = Boolean(firebaseUser && !isDemoMode);
    let datasets: Partial<Record<BackupCategory, unknown[]>>;
    let paginationTelemetry: {
      mode: 'firestore_cursor_paginated' | 'demo_session_memory';
      pageSize: number;
      maxPagesPerCollection: number;
      truncatedCollections: string[];
    };
    const exportWarnings: string[] = [];

    if (useLiveFirestore) {
      const paginated = await exportClinicCollectionsPaginatedFromFirestore({
        categories,
        adminUid: currentUser!.id,
        onProgress,
      });
      datasets = paginated.datasets;
      paginationTelemetry = paginated.pagination;
      exportWarnings.push(...paginated.warnings);
    } else {
      onProgress?.('Demo Session Export', 0, categories.length);
      datasets = buildBackupDatasets();
      paginationTelemetry = {
        mode: 'demo_session_memory',
        pageSize: 200,
        maxPagesPerCollection: 20,
        truncatedCollections: [],
      };
      exportWarnings.push(
        'Demo Session Mode active: exported current browser session state rather than live Cloud Firestore.'
      );
      onProgress?.('Complete', categories.length, categories.length);
    }

    const dateStamp = getClinicToday();
    const backupId = `BKP-${dateStamp.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    let content = '';
    let checksumSha256 = '';
    let totalRecords = 0;
    let manifest: BackupManifest | undefined;

    if (format === 'JSON') {
      const built = await buildSanitizedBackupBundle({
        backupId,
        clinicId: CLINIC_ID,
        timezone: clinicSettings.timezone,
        actorName: currentUser!.name,
        actorUid: currentUser!.id,
        actorRole: currentUser!.role,
        categories,
        datasets,
        pagination: paginationTelemetry,
        extraWarnings: exportWarnings,
      });
      content = built.jsonString;
      checksumSha256 = built.bundle.checksumSha256;
      totalRecords = built.totalRecords;
      manifest = built.manifest;
    } else {
      const csv = convertDatasetsToCsv(categories, datasets, {
        backupId,
        exportedAt: new Date().toISOString(),
        schemaVersion: BACKUP_SCHEMA_VERSION,
      });
      content = csv.csvString;
      totalRecords = csv.totalRecords;
      checksumSha256 = await computeSha256Hex(content);
    }

    const filename = `smartcare-backup-${dateStamp}-${format.toLowerCase()}.${format.toLowerCase()}`;
    const combinedWarnings = manifest?.warnings || exportWarnings;
    const record = createBackupHistoryEntry({
      backupId,
      categories,
      format,
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: 'Completed',
      fileReference: filename,
      verificationStatus: 'Verified Checksum',
      checksumSha256,
      totalRecords,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      encryptionStatus: 'Unencrypted Plaintext (SHA-256 Tamper Checksum Verified)',
      knownOmissions: manifest?.knownOmissions || DEFAULT_KNOWN_OMISSIONS,
      warnings: combinedWarnings,
      notes: `Manual ${format} export (${categories.length} categories, ${totalRecords} records, mode=${paginationTelemetry.mode}).`,
    });

    setBackupHistory((prev) => [record, ...prev]);

    if (useLiveFirestore) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      'BACKUP_EXPORTED',
      'Settings',
      `Exported ${format} clinic backup (${record.backupId}) covering ${categories.length} category(ies) and ${totalRecords} record(s) [mode=${paginationTelemetry.mode}].`,
      currentUser?.name,
      {
        targetId: record.backupId,
        metadata: {
          format,
          totalRecords,
          checksumPrefix: checksumSha256.slice(0, 12),
          mode: paginationTelemetry.mode,
          truncatedCount: paginationTelemetry.truncatedCollections.length,
        },
      }
    );

    return { record, content, filename, manifest };
  };

  const buildLocalRestoreIndex = (): RestoreExistingIndex => {
    const datasets = buildBackupDatasets();
    const existingIdsByCategory: Partial<Record<BackupCategory, Set<string>>> = {};
    (Object.keys(datasets) as BackupCategory[]).forEach((cat) => {
      const list = datasets[cat] || [];
      const set = new Set<string>();
      list.forEach((row: any) => {
        if (row && typeof row.id === 'string' && row.id.trim()) set.add(row.id.trim());
        else if (row && typeof row.patientUid === 'string' && row.patientUid.trim()) {
          set.add(row.patientUid.trim());
        } else if (row && typeof row.uid === 'string' && row.uid.trim()) {
          set.add(row.uid.trim());
        }
      });
      if (cat === 'prescriptions') {
        consultations.forEach((c) => {
          set.add(c.id);
          set.add(`rx-${c.id}`);
        });
      }
      existingIdsByCategory[cat] = set;
    });

    return {
      existingIdsByCategory,
      existingTimestampsByCategory: {
        settings: {
          'clinicSettings-general': clinicSettings.updatedAt || '',
          'clinicSettings-preferences': clinicDefaultPreferences.updatedAt || '',
          [`userPreferences-${currentUser?.id || 'local-user'}`]: userPreferences.updatedAt || '',
        },
      },
      existingPatients: patients.map((p) => ({ id: p.id, patientId: p.patientId })),
      existingMedicineIds: new Set(medicines.map((m) => m.id)),
      existingInvoiceIds: new Set(invoices.map((inv) => inv.id)),
      existingSupplierIds: new Set(suppliers.map((sup) => sup.id)),
      existingPurchaseOrderIds: new Set(purchases.map((po) => po.id)),
      existingFollowUpIds: new Set(followUps.map((f) => f.id)),
      existingDocumentIds: new Set(patientDocumentsRaw.map((d) => d.id)),
      existingStaffIds: new Set(staff.map((s) => s.id)),
    };
  };

  const validateRestoreBundle = async (rawJson: string): Promise<RestoreValidationReport> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'backupRestoreValidate', err.message);
      throw err;
    }

    const index = buildLocalRestoreIndex();

    // In Live Firestore Mode, augment index with paginated Firestore IDs for the declared categories + anchors
    if (firebaseUser && !isDemoMode) {
      try {
        const preliminary = JSON.parse(rawJson);
        if (Array.isArray(preliminary?.categories) && preliminary.categories.length > 0) {
          const validCats = preliminary.categories as BackupCategory[];
          const catsToQuery = Array.from(
            new Set<BackupCategory>([
              ...validCats,
              'patients',
              'medicines',
              'invoices',
              'followUps',
              'patientDocuments',
              'staff',
              'settings',
            ])
          );
          const liveSnap = await exportClinicCollectionsPaginatedFromFirestore({
            categories: catsToQuery,
            adminUid: currentUser!.id,
            maxPagesPerCollection: 10,
          });
          (Object.keys(liveSnap.datasets) as BackupCategory[]).forEach((cat) => {
            const arr = liveSnap.datasets[cat] || [];
            const idSet = index.existingIdsByCategory[cat] || new Set<string>();
            arr.forEach((row: any) => {
              if (row?.id) idSet.add(String(row.id));
              if (cat === 'settings' && row?.id && row?.updatedAt) {
                index.existingTimestampsByCategory = index.existingTimestampsByCategory || {};
                index.existingTimestampsByCategory.settings =
                  index.existingTimestampsByCategory.settings || {};
                index.existingTimestampsByCategory.settings[String(row.id)] = String(row.updatedAt);
              }
            });
            index.existingIdsByCategory[cat] = idSet;
          });
          if (Array.isArray(liveSnap.datasets.patients)) {
            const patMap = new Map<string, { id: string; patientId: string }>();
            (index.existingPatients || []).forEach((p) => patMap.set(p.id, p));
            (liveSnap.datasets.patients as any[]).forEach((p) => {
              if (p?.id && p?.patientId) patMap.set(p.id, { id: p.id, patientId: p.patientId });
            });
            index.existingPatients = Array.from(patMap.values());
          }
        }
      } catch {
        // Invalid JSON or offline fallback is cleanly handled inside validateRestoreBackupJson
      }
    }

    const report = await validateRestoreBackupJson(rawJson, index);

    const record = createBackupHistoryEntry({
      backupId: report.backupId,
      categories: report.categoriesFound.length > 0 ? report.categoriesFound : ['settings'],
      format: 'JSON',
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: report.valid ? 'Restore Validated' : 'Restore Rejected',
      fileReference: 'uploaded-restore-bundle.json',
      verificationStatus: report.valid ? 'Verified Checksum' : 'Validation Failed',
      checksumSha256: report.parsedBundle?.checksumSha256 || 'invalid',
      totalRecords: report.totalRecordsInFile,
      schemaVersion: report.schemaVersion,
      encryptionStatus: report.encryptionStatus,
      knownOmissions: report.knownOmissions,
      warnings: report.warnings,
      notes: report.valid
        ? `Dry-run validation passed: ${report.createCount} create, ${report.updateCount} safe settings update, ${report.skipCount} duplicate/protected skip.`
        : `Validation failed: ${report.errors[0] || 'Schema/checksum error'}`,
    });

    setBackupHistory((prev) => [record, ...prev]);
    if (firebaseUser && !isDemoMode) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      report.valid ? 'RESTORE_VALIDATED' : 'RESTORE_VALIDATION_FAILED',
      'Settings',
      report.valid
        ? `Validated backup bundle (${report.createCount} create, ${report.updateCount} safe setting update, ${report.skipCount} protected/duplicate skip).`
        : `Rejected invalid backup bundle: ${report.errors.join('; ')}`,
      currentUser?.name,
      {
        targetId: record.backupId,
        result: report.valid ? 'Success' : 'Failure',
      }
    );

    return report;
  };

  const applyValidatedRestore = async (
    report: RestoreValidationReport,
    confirmationText: string,
    onProgress?: (progress: RestoreExecutionProgress) => void
  ): Promise<RestoreExecutionSummary> => {
    assertOnlineForLiveWrite('apply backup restore');
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'backupRestoreApply', err.message);
      throw err;
    }

    if (!report.valid || !report.parsedBundle || !report.plan) {
      throw new Error('Cannot apply restore: backup integrity validation must pass first.');
    }
    if (confirmationText.trim() !== 'RESTORE') {
      throw new Error('Explicit confirmation required: type RESTORE to proceed.');
    }

    const bundle = report.parsedBundle;
    const plan = report.plan;
    const backupId =
      report.backupId || bundle.backupId || bundle.manifest?.backupId || `REST-${Date.now()}`;

    let executionSummary: RestoreExecutionSummary;

    if (firebaseUser && !isDemoMode) {
      executionSummary = await executeStagedRestoreBatchesInFirestore({
        plan,
        backupId,
        adminUid: currentUser!.id,
        resolveDoctorMeta: (doctorName, doctorId) => {
          const meta = resolveDoctorMeta(doctorName || '', doctorId);
          return { doctorId: meta.doctorId, doctorName: meta.canonicalDoctorName };
        },
        defaultSlotDurationMinutes: clinicSettings.defaultSlotDurationMinutes || 15,
        onProgress,
      });
    } else {
      onProgress?.({
        stage: 'preparing',
        completedBatches: 0,
        totalBatches: 1,
        addedCount: 0,
        updatedCount: 0,
        skippedCount: report.skipCount,
        errorCount: 0,
      });
      let demoAdded = 0;
      let demoUpdated = 0;
      (Object.keys(plan.creationsByCategory) as BackupCategory[]).forEach((cat) => {
        if (IMMUTABLE_BACKUP_CATEGORIES.has(cat)) return;
        demoAdded += plan.creationsByCategory[cat]?.length || 0;
      });
      (Object.keys(plan.safeUpdatesByCategory) as BackupCategory[]).forEach((cat) => {
        demoUpdated += plan.safeUpdatesByCategory[cat]?.length || 0;
      });
      executionSummary = {
        status: 'Completed',
        backupId,
        addedCount: demoAdded,
        updatedCount: demoUpdated,
        skippedDuplicates: report.skipCount,
        completedBatches: 1,
        totalBatches: 1,
        errors: [],
        notes: `Demo Session staged merge completed (${demoAdded} added, ${demoUpdated} settings updated, ${report.skipCount} preserved untouched).`,
      };
      onProgress?.({
        stage: 'finalizing',
        completedBatches: 1,
        totalBatches: 1,
        addedCount: demoAdded,
        updatedCount: demoUpdated,
        skippedCount: report.skipCount,
        errorCount: 0,
      });
    }

    // Merge missing planned records into local React state (auditLogs NEVER altered/deleted)
    const mergeUniqueById = <T extends { id: string }>(
      prev: T[],
      incoming: Record<string, unknown>[] | undefined
    ): T[] => {
      if (!incoming || incoming.length === 0) return prev;
      const existing = new Set(prev.map((x) => x.id));
      const toAdd = incoming.filter((r) => typeof r.id === 'string' && !existing.has(r.id)) as unknown as T[];
      return toAdd.length > 0 ? [...toAdd, ...prev] : prev;
    };

    const creations = plan.creationsByCategory;
    if (creations.patients?.length) setPatients((prev) => mergeUniqueById(prev, creations.patients));
    if (creations.medicines?.length) setMedicines((prev) => mergeUniqueById(prev, creations.medicines));
    if (creations.medicineBatches?.length) {
      setMedicineBatches((prev) => mergeUniqueById(prev, creations.medicineBatches));
    }
    if (creations.stockMovements?.length) {
      setStockMovements((prev) => mergeUniqueById(prev, creations.stockMovements));
    }
    if (creations.dispensings?.length) {
      setDispensings((prev) => mergeUniqueById(prev, creations.dispensings));
    }
    if (creations.appointments?.length) {
      setAppointments((prev) => mergeUniqueById(prev, creations.appointments));
    }
    if (creations.consultations?.length) {
      const addedCons = creations.consultations as unknown as Consultation[];
      setConsultations((prev) => mergeUniqueById(prev, creations.consultations));
      const derivedRx = addedCons.map((c) => buildPrescriptionRecordFromConsultation(c));
      setPrescriptions((prev) => mergeUniqueById(prev, derivedRx as unknown as Record<string, unknown>[]));
    } else if (creations.prescriptions?.length) {
      setPrescriptions((prev) => mergeUniqueById(prev, creations.prescriptions));
    }
    if (creations.followUps?.length) setFollowUps((prev) => mergeUniqueById(prev, creations.followUps));
    if (creations.followUpRecalls?.length) {
      setFollowUpRecalls((prev) => mergeUniqueById(prev, creations.followUpRecalls));
    }
    if (creations.invoices?.length) setInvoices((prev) => mergeUniqueById(prev, creations.invoices));
    if (creations.payments?.length) setPayments((prev) => mergeUniqueById(prev, creations.payments));
    if (creations.refunds?.length) setRefunds((prev) => mergeUniqueById(prev, creations.refunds));
    if (creations.suppliers?.length) setSuppliers((prev) => mergeUniqueById(prev, creations.suppliers));
    if (creations.purchases?.length) setPurchases((prev) => mergeUniqueById(prev, creations.purchases));
    if (creations.purchaseReceipts?.length) {
      setPurchaseReceipts((prev) => mergeUniqueById(prev, creations.purchaseReceipts));
    }
    if (creations.purchaseInvoices?.length) {
      setPurchaseInvoices((prev) => mergeUniqueById(prev, creations.purchaseInvoices));
    }
    if (creations.supplierPayments?.length) {
      setSupplierPayments((prev) => mergeUniqueById(prev, creations.supplierPayments));
    }
    if (creations.purchaseReturns?.length) {
      setPurchaseReturns((prev) => mergeUniqueById(prev, creations.purchaseReturns));
    }
    if (creations.expenses?.length) setExpenses((prev) => mergeUniqueById(prev, creations.expenses));
    if (creations.salaryPayments?.length) {
      setSalaryPayments((prev) => mergeUniqueById(prev, creations.salaryPayments));
    }
    if (creations.staff?.length) {
      const staffRows = creations.staff.filter(
        (r) => !r._sourceCollection || r._sourceCollection === 'staff'
      );
      if (staffRows.length > 0) setStaff((prev) => mergeUniqueById(prev, staffRows));
    }
    if (creations.dutySchedules?.length) {
      setDutySchedules((prev) => mergeUniqueById(prev, creations.dutySchedules));
    }
    if (creations.staffAttendance?.length) {
      setAttendanceRecords((prev) => mergeUniqueById(prev, creations.staffAttendance));
    }
    if (creations.staffLeaves?.length) {
      setLeaveRequests((prev) => mergeUniqueById(prev, creations.staffLeaves));
    }
    if (creations.notifications?.length) {
      setNotifications((prev) => mergeUniqueById(prev, creations.notifications));
    }
    if (creations.patientDocuments?.length) {
      setPatientDocumentsRaw((prev) => mergeUniqueById(prev, creations.patientDocuments));
    }

    const settingRows = [
      ...(creations.settings || []),
      ...(plan.safeUpdatesByCategory.settings || []),
    ];
    for (const sRow of settingRows) {
      if (sRow.id === 'clinicSettings-general' || sRow._docId === 'general') {
        const { id: _i, _sourceCollection: _s, _docId: _d, ...rest } = sRow;
        setClinicSettings((prev) => ({ ...prev, ...(rest as Partial<ClinicSettings>) }));
      } else if (sRow.id === 'clinicSettings-clinicalConfig' || sRow._docId === 'clinicalConfig') {
        if (Array.isArray(sRow.departments)) setDepartments(sRow.departments as DepartmentSetting[]);
        if (Array.isArray(sRow.doctors)) setDoctors(sRow.doctors as DoctorSetting[]);
      } else if (sRow.id === 'clinicSettings-preferences' || sRow._docId === 'preferences') {
        const { id: _i, _sourceCollection: _s, _docId: _d, ...rest } = sRow;
        setClinicDefaultPreferences((prev) => ({ ...prev, ...(rest as Partial<AppPreferences>) }));
      }
    }

    const record = createBackupHistoryEntry({
      backupId,
      categories: report.categoriesFound,
      format: 'JSON',
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: 'Restore Applied',
      fileReference: `restore-${bundle.exportedAt.slice(0, 10)}.json`,
      verificationStatus: 'Verified Checksum',
      checksumSha256: bundle.checksumSha256,
      totalRecords: executionSummary.addedCount + executionSummary.updatedCount,
      schemaVersion: report.schemaVersion,
      encryptionStatus: report.encryptionStatus,
      knownOmissions: report.knownOmissions,
      warnings: executionSummary.errors.length > 0 ? executionSummary.errors : report.warnings,
      notes: executionSummary.notes,
    });

    setBackupHistory((prev) => [record, ...prev]);
    if (firebaseUser && !isDemoMode) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      'RESTORE_APPLIED',
      'Settings',
      `Staged restore (${backupId}) completed [${executionSummary.status}]: ${executionSummary.addedCount} added, ${executionSummary.updatedCount} updated, ${executionSummary.skippedDuplicates} skipped, ${executionSummary.errors.length} batch warning(s).`,
      currentUser?.name,
      {
        targetId: record.backupId,
        result: executionSummary.errors.length > 0 ? 'Failure' : 'Success',
        metadata: {
          addedCount: executionSummary.addedCount,
          updatedCount: executionSummary.updatedCount,
          skippedDuplicates: executionSummary.skippedDuplicates,
          errorCount: executionSummary.errors.length,
        },
      }
    );

    return executionSummary;
  };

  const runSafeRecoveryVerification = async (): Promise<RecoveryVerificationReport> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'backupRecoveryVerify', err.message);
      throw err;
    }

    const verificationReport = await runRecoveryVerificationSuite();

    const record = createBackupHistoryEntry({
      backupId: verificationReport.runId,
      categories: [
        'patients',
        'consultations',
        'medicines',
        'medicineBatches',
        'invoices',
        'payments',
        'patientDocuments',
        'auditLogs',
        'settings',
      ],
      format: 'JSON',
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: 'Recovery Verified',
      fileReference: `synthetic-verification-${verificationReport.syntheticBundleId}.json`,
      verificationStatus: verificationReport.overallPassed ? 'Verified Checksum' : 'Validation Failed',
      checksumSha256: verificationReport.syntheticChecksumSha256,
      totalRecords: verificationReport.syntheticRecordCount,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      encryptionStatus: 'Unencrypted Plaintext (SHA-256 Tamper Checksum Verified)',
      notes: verificationReport.notes,
    });

    setBackupHistory((prev) => [record, ...prev]);
    if (firebaseUser && !isDemoMode) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      'RECOVERY_VERIFICATION_RUN',
      'Settings',
      `Executed safe synthetic recovery verification (${verificationReport.runId}): ${verificationReport.checks.filter((c) => c.passed).length}/${verificationReport.checks.length} checks passed (zero production writes).`,
      currentUser?.name,
      {
        targetId: verificationReport.runId,
        result: verificationReport.overallPassed ? 'Success' : 'Failure',
        metadata: {
          syntheticBundleId: verificationReport.syntheticBundleId,
          checksCount: verificationReport.checks.length,
        },
      }
    );

    return verificationReport;
  };

  // =========================================================================
  // EXISTING PHASE 3-9 OPERATIONS WITH ENHANCED PHASE 10 AUDIT TELEMETRY
  // =========================================================================

  const addPatient = async (
    data: Omit<Patient, 'id' | 'patientId' | 'registrationDate' | 'lastVisit'> & {
      idempotencyKey?: string;
    }
  ): Promise<Patient> => {
    assertOnlineForLiveWrite('register a patient');
    if (
      currentUser?.role &&
      !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)
    ) {
      await logAccessDenied('patients', 'create', 'new_patient');
      throw new Error(
        'Access denied: only Admin, Doctor, or Receptionist staff can register patients.'
      );
    }

    const today = getClinicToday();
    const { idempotencyKey, ...patientFields } = data;
    const cleanIdem = (idempotencyKey || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '');
    const recordId = cleanIdem
      ? (cleanIdem.startsWith('pat-') ? cleanIdem : `pat-${cleanIdem}`).slice(0, 120)
      : `pat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const dupMatch = detectDuplicatePatient(patients, {
      phone: patientFields.phone,
      name: patientFields.name,
    });
    if (
      dupMatch &&
      (dupMatch.matchType === 'patientId' ||
        dupMatch.patient.name.trim().toLowerCase() === patientFields.name.trim().toLowerCase())
    ) {
      throw new Error(
        `Patient profile already exists globally (${dupMatch.patient.patientId} — ${dupMatch.patient.name}). Reuse the permanent patient profile across clinic branches instead of creating a duplicate.`
      );
    }

    const generatedCode = generateNextPatientCode(patients, today.slice(0, 4));
    const codeConflict = detectDuplicatePatient(patients, { patientId: generatedCode });
    if (codeConflict) {
      throw new Error(`Patient ID collision detected (${generatedCode}). Please retry.`);
    }

    const nowIso = new Date().toISOString();
    let persistedPatient: Patient = {
      ...patientFields,
      id: recordId,
      patientId: generatedCode,
      registrationDate: today,
      lastVisit: today,
      status: 'Active',
      updatedAt: nowIso,
      updatedBy: currentUser?.name || 'Clinic Staff',
    };

    if (firebaseUser && !isDemoMode) {
      try {
        persistedPatient = await runTransaction(db, async (tx) => {
          const patRef = doc(db, 'patients', recordId);
          const existingSnap = await tx.get(patRef);
          if (existingSnap.exists()) {
            const existingData = existingSnap.data() as Patient;
            if (cleanIdem) {
              return existingData;
            }
            throw new Error(`Patient document ${recordId} already exists.`);
          }
          tx.set(patRef, omitUndefined(persistedPatient as unknown as Record<string, unknown>));
          return persistedPatient;
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Patient record was not saved to Firestore.');
        }
        throw error instanceof Error
          ? error
          : new Error('Unable to register patient record in Firestore.');
      }
    }

    setPatients((prev) =>
      prev.some((p) => p.id === persistedPatient.id)
        ? prev.map((p) => (p.id === persistedPatient.id ? persistedPatient : p))
        : [persistedPatient, ...prev]
    );
    await logAction(
      'PATIENT_REGISTERED',
      'Patients',
      `Registered new patient: ${persistedPatient.name} (${persistedPatient.patientId})`,
      currentUser?.name,
      { targetId: persistedPatient.patientId, metadata: { gender: persistedPatient.gender } }
    );

    return persistedPatient;
  };

  const updatePatientProfile = async (
    patientDocId: string,
    updates: Partial<Patient>
  ): Promise<Patient> => {
    assertOnlineForLiveWrite('update patient profile');
    if (
      currentUser?.role &&
      !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)
    ) {
      await logAccessDenied('patients', 'edit', patientDocId);
      throw new Error(
        'Access denied: only Admin, Doctor, or Receptionist staff can edit patient demographics.'
      );
    }

    const existing = patients.find((p) => p.id === patientDocId);
    if (!existing) {
      throw new Error('Patient record not found.');
    }

    const updatedPatient = buildSafePatientProfileUpdate(
      existing,
      updates,
      currentUser?.name || 'Clinic Staff'
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(
          doc(db, 'patients', patientDocId),
          omitUndefined(updatedPatient as unknown as Record<string, unknown>),
          { merge: true }
        );
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Patient profile update was not saved.');
        }
        throw error instanceof Error ? error : new Error('Failed to update patient profile.');
      }
    }

    setPatients((prev) => prev.map((p) => (p.id === patientDocId ? updatedPatient : p)));
    await logAction(
      'PATIENT_PROFILE_UPDATED',
      'Patients',
      `Updated patient profile for ${updatedPatient.name} (${updatedPatient.patientId})`,
      currentUser?.name,
      { targetId: updatedPatient.patientId }
    );
    return updatedPatient;
  };

  const archivePatient = async (patientDocId: string, reason?: string): Promise<Patient> => {
    assertOnlineForLiveWrite('archive patient profile');
    if (
      currentUser?.role &&
      !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)
    ) {
      await logAccessDenied('patients', 'edit', patientDocId);
      throw new Error('Access denied: only Admin, Doctor, or Receptionist can archive patients.');
    }

    const existing = patients.find((p) => p.id === patientDocId);
    if (!existing) throw new Error('Patient record not found.');
    if (existing.status === 'Archived') return existing;

    const nowIso = new Date().toISOString();
    const archivedPatient: Patient = {
      ...existing,
      status: 'Archived',
      archivedAt: nowIso,
      archivedBy: currentUser?.name || 'Clinic Staff',
      updatedAt: nowIso,
      updatedBy: currentUser?.name || 'Clinic Staff',
    };

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'patients', patientDocId), {
          status: 'Archived',
          archivedAt: nowIso,
          archivedBy: archivedPatient.archivedBy,
          updatedAt: nowIso,
          updatedBy: archivedPatient.updatedBy,
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        throw error instanceof Error ? error : new Error('Failed to archive patient profile.');
      }
    }

    setPatients((prev) => prev.map((p) => (p.id === patientDocId ? archivedPatient : p)));
    await logAction(
      'PATIENT_ARCHIVED',
      'Patients',
      `Archived patient ${archivedPatient.name} (${archivedPatient.patientId}) while preserving all historical medical records.${reason ? ` Reason: ${reason}` : ''}`,
      currentUser?.name,
      { targetId: archivedPatient.patientId }
    );
    return archivedPatient;
  };

  const reactivatePatient = async (patientDocId: string, reason?: string): Promise<Patient> => {
    assertOnlineForLiveWrite('reactivate patient profile');
    if (
      currentUser?.role &&
      !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)
    ) {
      await logAccessDenied('patients', 'edit', patientDocId);
      throw new Error('Access denied: only Admin, Doctor, or Receptionist can reactivate patients.');
    }

    const existing = patients.find((p) => p.id === patientDocId);
    if (!existing) throw new Error('Patient record not found.');

    const nowIso = new Date().toISOString();
    const reactivated: Patient = {
      ...existing,
      status: 'Active',
      updatedAt: nowIso,
      updatedBy: currentUser?.name || 'Clinic Staff',
    };

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'patients', patientDocId), {
          status: 'Active',
          updatedAt: nowIso,
          updatedBy: reactivated.updatedBy,
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        throw error instanceof Error ? error : new Error('Failed to reactivate patient profile.');
      }
    }

    setPatients((prev) => prev.map((p) => (p.id === patientDocId ? reactivated : p)));
    await logAction(
      'PATIENT_REACTIVATED',
      'Patients',
      `Reactivated patient ${reactivated.name} (${reactivated.patientId}).${reason ? ` Reason: ${reason}` : ''}`,
      currentUser?.name,
      { targetId: reactivated.patientId }
    );
    return reactivated;
  };

  const checkDuplicatePatient = (
    phone: string,
    name: string,
    patientId?: string
  ): Patient | null => {
    const match = detectDuplicatePatient(patients, { phone, name, patientId });
    return match ? match.patient : null;
  };

  const addPatientVisit = async (
    data: Omit<Consultation, 'id' | 'date'> & { idempotencyKey?: string }
  ): Promise<Consultation> => {
    assertOnlineForLiveWrite('record a clinical visit');
    if (currentUser?.role && !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)) {
      await logAccessDenied('consultations', 'create', data.patientId);
      throw new Error('Access denied: unauthorized role cannot record a clinical visit.');
    }

    const targetPatient = assertActivePatientForEncounter(
      patients.find((p) => p.id === data.patientId),
      'record a repeat clinical visit'
    );
    const resolvedStatus = resolvePrescriptionStatusForActor(
      currentUser,
      data.prescriptionStatus
    );

    const today = getClinicToday();
    const nowIso = new Date().toISOString();
    const recordId = buildConsultationDocId(data.idempotencyKey, 'visit');
    const matchedDoc = doctors.find(
      (d) =>
        (data.doctorId && d.id === data.doctorId) ||
        d.name.toLowerCase() === data.doctorName.toLowerCase()
    );

    let newVisit: Consultation = {
      ...data,
      id: recordId,
      branchId: data.branchId || activeBranchId || DEFAULT_BRANCH_ID,
      patientId: targetPatient.id,
      patientName: targetPatient.name,
      doctorId: data.doctorId || matchedDoc?.id,
      doctorName: matchedDoc?.name || data.doctorName,
      date: today,
      prescriptionStatus: resolvedStatus,
      createdAt: nowIso,
      createdByUid: currentUser?.id || firebaseUser?.uid || 'staff',
      createdByName: currentUser?.name || data.doctorName,
      updatedAt: nowIso,
      updatedByUid: currentUser?.id || firebaseUser?.uid || 'staff',
      updatedByName: currentUser?.name || data.doctorName,
      revisionNumber: 1,
      ...(resolvedStatus === 'Approved'
        ? {
            approvedAt: nowIso,
            approvedByUid: currentUser?.id || firebaseUser?.uid || 'doctor',
            approvedByName: currentUser?.name || data.doctorName,
          }
        : {}),
    };

    if (firebaseUser && !isDemoMode) {
      try {
        newVisit = await runTransaction(db, async (tx) => {
          const patientRef = doc(db, 'patients', targetPatient.id);
          const consRef = doc(db, 'consultations', recordId);
          const visitSubRef = doc(db, 'patients', targetPatient.id, 'visits', recordId);
          const rxRef = doc(db, 'prescriptions', recordId);

          const [patientSnap, existingConsSnap] = await Promise.all([
            tx.get(patientRef),
            tx.get(consRef),
          ]);

          if (!patientSnap.exists()) {
            throw new Error(`Patient ${targetPatient.id} does not exist in Firestore.`);
          }
          if ((patientSnap.data() as Patient).status === 'Archived') {
            throw new Error(`Patient ${targetPatient.name} is Archived and cannot receive new visits.`);
          }
          if (existingConsSnap.exists()) {
            const existingData = existingConsSnap.data() as Consultation;
            if (data.idempotencyKey && existingData.idempotencyKey === data.idempotencyKey) {
              return existingData;
            }
            throw new Error(`Visit record ${recordId} already exists.`);
          }

          const cleanVisit = omitUndefined(newVisit as unknown as Record<string, unknown>);
          tx.set(consRef, cleanVisit);
          tx.set(
            visitSubRef,
            omitUndefined(stripConsultationPrescriptionsToVisit(newVisit) as unknown as Record<string, unknown>)
          );
          tx.update(patientRef, {
            lastVisit: today,
            updatedAt: nowIso,
          });
          if (resolvedStatus === 'Approved') {
            tx.set(
              rxRef,
              omitUndefined(
                buildPrescriptionRecordFromConsultation(newVisit) as unknown as Record<string, unknown>
              )
            );
          }
          return newVisit;
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Visit record was not saved to Firestore.');
        }
        throw error instanceof Error
          ? error
          : new Error('Unable to save clinical visit record to Firestore.');
      }
    }

    setConsultations((prev) =>
      prev.some((c) => c.id === newVisit.id)
        ? prev.map((c) => (c.id === newVisit.id ? newVisit : c))
        : [newVisit, ...prev]
    );
    if (newVisit.prescriptionStatus === 'Approved') {
      const rxRec = buildPrescriptionRecordFromConsultation(newVisit);
      setPrescriptions((prev) =>
        prev.some((r) => r.id === rxRec.id)
          ? prev.map((r) => (r.id === rxRec.id ? rxRec : r))
          : [rxRec, ...prev]
      );
    }
    setPatients((prev) =>
      prev.map((p) => (p.id === targetPatient.id ? { ...p, lastVisit: today } : p))
    );

    await logAction(
      'VISIT_RECORDED',
      'Consultations',
      `Recorded clinical visit for ${targetPatient.name} (Visit ID: ${newVisit.id}, Status: ${newVisit.prescriptionStatus})`,
      currentUser?.name,
      {
        targetId: newVisit.id,
        metadata: {
          patientId: targetPatient.id,
          prescriptionsCount: newVisit.prescriptions.length,
          prescriptionStatus: newVisit.prescriptionStatus || 'Draft',
        },
      }
    );

    return newVisit;
  };

  const omitUndefined = <T,>(value: T): T => {
    if (Array.isArray(value)) {
      return value.map((item) => omitUndefined(item)) as unknown as T;
    }
    if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
      const clean: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        if (v !== undefined) {
          clean[k] = omitUndefined(v);
        }
      }
      return clean as T;
    }
    return value;
  };

  const addMedicine = async (
    data: Omit<Medicine, 'id'> & { idempotencyKey?: string }
  ): Promise<Medicine> => {
    assertOnlineForLiveWrite('add medicine inventory');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Pharmacist') {
      await logAccessDenied('pharmacy', 'create', data.name);
      throw new Error('Only Pharmacist or Admin can add medicines to inventory.');
    }

    const { idempotencyKey, ...medInput } = data;
    const medId = idempotencyKey
      ? buildDeterministicPharmacyDocId(idempotencyKey, 'bat').replace(/^bat-/, 'med-')
      : `med-${Date.now()}`;
    const today = getClinicToday();
    const newMed: Medicine = omitUndefined({
      ...medInput,
      id: medId,
      stock: Math.max(0, Math.floor(Number(medInput.stock || 0))),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });

    const targetBranchId = activeBranchId || DEFAULT_BRANCH_ID;
    const initialBatch: MedicineBatch = omitUndefined({
      id: `bat-${newMed.id}-primary`,
      medicineId: newMed.id,
      medicineName: newMed.name,
      batchNumber: newMed.batchNumber,
      expiryDate: newMed.expiryDate,
      mrp: newMed.mrp,
      sellingPrice: newMed.sellingPrice,
      purchasePrice: newMed.purchasePrice,
      stock: newMed.stock,
      unit: newMed.unit,
      rackLocation: newMed.rackLocation,
      receivedDate: today,
      branchId: targetBranchId,
    });

    const initialMovement: StockMovementRecord | null =
      newMed.stock > 0
        ? omitUndefined({
            id: `mov-${newMed.id}-init`,
            medicineId: newMed.id,
            medicineName: newMed.name,
            batchId: initialBatch.id,
            batchNumber: initialBatch.batchNumber,
            expiryDate: initialBatch.expiryDate,
            type: 'INWARD_INITIAL',
            quantityDelta: newMed.stock,
            previousStock: 0,
            newStock: newMed.stock,
            referenceType: 'MedicineBatch',
            referenceId: initialBatch.id,
            reason: 'Initial SKU batch stock entry',
            performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
            performedByName: currentUser?.name || 'Pharmacy Staff',
            performedByRole: currentUser?.role,
            createdAt: new Date().toISOString(),
          })
        : null;

    if (isDemoMode) {
      if (idempotencyKey) {
        const existingLocal = medicines.find((m) => m.id === newMed.id);
        if (existingLocal) return existingLocal;
      }
      setMedicines((prev) => [newMed, ...prev]);
      setMedicineBatches((prev) => [initialBatch, ...prev]);
      if (initialMovement) {
        setStockMovements((prev) => [initialMovement, ...prev]);
      }
      await logAction(
        'MEDICINE_ADDED',
        'Pharmacy',
        `Added medicine: ${newMed.name} (Batch: ${newMed.batchNumber})`,
        currentUser?.name,
        { targetId: newMed.id, metadata: { category: newMed.category, stock: newMed.stock } }
      );
      return newMed;
    }

    let persistedMed = newMed;
    let wasIdempotentHit = false;
    if (firebaseUser) {
      try {
        await runTransaction(db, async (tx) => {
          wasIdempotentHit = false;
          const medRef = doc(db, 'medicines', newMed.id);
          const existingSnap = await tx.get(medRef);
          if (existingSnap.exists()) {
            const existing = existingSnap.data() as Medicine;
            if (idempotencyKey) {
              persistedMed = existing;
              wasIdempotentHit = true;
              return;
            }
            throw new Error(`Medicine record ${newMed.id} already exists.`);
          }
          tx.set(medRef, newMed);
          tx.set(doc(db, 'medicineBatches', initialBatch.id), initialBatch);
          if (initialMovement) {
            tx.set(doc(db, 'stockMovements', initialMovement.id), initialMovement);
          }
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Medicine was not saved to Firestore.');
        }
        throw error;
      }
    }

    setMedicines((prev) =>
      prev.some((m) => m.id === persistedMed.id) ? prev : [persistedMed, ...prev]
    );
    if (!wasIdempotentHit) {
      setMedicineBatches((prev) =>
        prev.some((b) => b.id === initialBatch.id) ? prev : [initialBatch, ...prev]
      );
      if (initialMovement) {
        setStockMovements((prev) =>
          prev.some((mv) => mv.id === initialMovement.id) ? prev : [initialMovement, ...prev]
        );
      }
      await logAction(
        'MEDICINE_ADDED',
        'Pharmacy',
        `Added medicine: ${persistedMed.name} (Batch: ${persistedMed.batchNumber})`,
        currentUser?.name,
        { targetId: persistedMed.id, metadata: { category: persistedMed.category, stock: persistedMed.stock } }
      );
    }

    return persistedMed;
  };

  const adjustMedicineStock = async (
    id: string,
    amount: number,
    reason?: string,
    targetBranchId?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('adjust medicine stock');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Pharmacist') {
      await logAccessDenied('pharmacy', 'edit', id);
      throw new Error('Only Pharmacist or Admin can adjust medicine inventory stock.');
    }
    if (!Number.isFinite(amount) || amount === 0 || Math.floor(amount) !== amount) {
      throw new Error('Stock adjustment quantity must be a non-zero whole number.');
    }

    const today = getClinicToday();
    const branchId = targetBranchId || activeBranchId || DEFAULT_BRANCH_ID;

    if (isDemoMode || !firebaseUser) {
      const existingMed = medicines.find((m) => m.id === id);
      if (!existingMed) throw new Error('Referenced medicine not found in inventory.');

      const batchesForMed = medicineBatches.filter((b) => b.medicineId === id);
      const branchBatchesForMed = batchesForMed.filter(
        (b) => resolveRecordBranchId(b.branchId) === branchId
      );
      let updatedBatchList: MedicineBatch[] = [];
      let createdFallback: MedicineBatch | undefined;
      let nextStock = existingMed.stock;
      const movements: StockMovementRecord[] = [];
      const nowIso = new Date().toISOString();

      if (amount < 0) {
        const fefo =
          batchesForMed.length === 0 && branchId === DEFAULT_BRANCH_ID
            ? selectFefoBatchAllocations({
                medicine: existingMed,
                batchesForMedicine: batchesForMed,
                requestedQty: Math.abs(amount),
                todayIso: today,
              })
            : selectFefoBatchAllocationsForBranch({
                medicine: existingMed,
                batches: batchesForMed,
                requestedQty: Math.abs(amount),
                branchId,
                todayIso: today,
              });
        updatedBatchList = fefo.updatedBatches;
        createdFallback = fefo.createdFallbackBatch
          ? { ...fefo.createdFallbackBatch, branchId }
          : undefined;
        nextStock = fefo.nextMedicineStock;
        for (const alloc of fefo.allocations) {
          const batchObj =
            updatedBatchList.find((b) => b.id === alloc.batchId) ||
            batchesForMed.find((b) => b.id === alloc.batchId);
          movements.push(
            omitUndefined({
              id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              medicineId: id,
              medicineName: existingMed.name,
              batchId: alloc.batchId,
              batchNumber: alloc.batchNumber,
              expiryDate: alloc.expiryDate,
              type: 'MANUAL_ADJUSTMENT',
              quantityDelta: -alloc.quantity,
              previousStock: (batchObj?.stock ?? 0) + alloc.quantity,
              newStock: batchObj?.stock ?? 0,
              referenceType: 'ManualAdjustment',
              referenceId: id,
              reason: reason?.trim() || 'Manual stock deduction',
              performedByUid: currentUser?.uid || currentUser?.id,
              performedByName: currentUser?.name || 'Pharmacy Staff',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
              branchId,
            })
          );
        }
      } else {
        const workingBatches =
          branchBatchesForMed.length > 0
            ? branchBatchesForMed.map((b) => ({ ...b }))
            : [
                {
                  id:
                    branchId === DEFAULT_BRANCH_ID
                      ? `bat-${existingMed.id}-primary`
                      : `bat-${existingMed.id}-${branchId}-${existingMed.batchNumber}`,
                  medicineId: existingMed.id,
                  medicineName: existingMed.name,
                  batchNumber: existingMed.batchNumber,
                  expiryDate: existingMed.expiryDate,
                  mrp: existingMed.mrp,
                  sellingPrice: existingMed.sellingPrice,
                  purchasePrice: existingMed.purchasePrice,
                  stock: batchesForMed.length === 0 && branchId === DEFAULT_BRANCH_ID ? existingMed.stock : 0,
                  unit: existingMed.unit,
                  rackLocation: existingMed.rackLocation,
                  receivedDate: today,
                  branchId,
                },
              ];
        if (branchBatchesForMed.length === 0) createdFallback = workingBatches[0];
        const targetBatch = workingBatches
          .filter((b) => daysBetweenIso(today, b.expiryDate) >= 0)
          .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0];
        if (!targetBatch) {
          throw new Error(
            `Cannot add stock to expired batch for ${existingMed.name}. Receive a new unexpired batch instead.`
          );
        }
        const prevBatchStock = targetBatch.stock;
        targetBatch.stock += amount;
        updatedBatchList = [targetBatch];
        nextStock = workingBatches.reduce((sum, b) => sum + Math.max(0, b.stock), 0);
        movements.push(
          omitUndefined({
            id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            medicineId: id,
            medicineName: existingMed.name,
            batchId: targetBatch.id,
            batchNumber: targetBatch.batchNumber,
            expiryDate: targetBatch.expiryDate,
            type: 'MANUAL_ADJUSTMENT',
            quantityDelta: amount,
            previousStock: prevBatchStock,
            newStock: targetBatch.stock,
            referenceType: 'ManualAdjustment',
            referenceId: id,
            reason: reason?.trim() || 'Manual stock addition',
            performedByUid: currentUser?.uid || currentUser?.id,
            performedByName: currentUser?.name || 'Pharmacy Staff',
            performedByRole: currentUser?.role,
            createdAt: nowIso,
          })
        );
      }

      const targetMed: Medicine = { ...existingMed, stock: nextStock };
      setMedicines((prev) => prev.map((m) => (m.id === id ? targetMed : m)));
      const batchMap = new Map(updatedBatchList.map((b) => [b.id, b]));
      setMedicineBatches((prev) => {
        const next = prev.map((b) => batchMap.get(b.id) || b);
        if (createdFallback && !next.some((b) => b.id === createdFallback!.id)) {
          return [batchMap.get(createdFallback.id) || createdFallback, ...next];
        }
        return next;
      });
      if (movements.length > 0) {
        setStockMovements((prev) => [...movements, ...prev]);
      }

      await logAction(
        amount < 0 ? 'MEDICINE_DISPENSED' : 'STOCK_ADJUSTED',
        'Inventory',
        `Adjusted stock for ${targetMed.name} by ${amount > 0 ? `+${amount}` : amount} (New stock: ${targetMed.stock})`,
        currentUser?.name,
        { targetId: id, metadata: { delta: amount, newStock: targetMed.stock, reason } }
      );
      if (targetMed.stock <= targetMed.reorderLevel) {
        createNotification({
          recipientRoles: ['Admin', 'Pharmacist'],
          title: 'Low Medicine Stock Alert',
          message: `${targetMed.name} is at ${targetMed.stock} unit(s) (Min reorder: ${targetMed.reorderLevel}).`,
          type: 'low_stock',
          category: 'inventory',
          relatedRecordId: targetMed.id,
          actionModule: 'pharmacy',
          priority: 'high',
        }).catch(() => {});
      }
      return;
    }

    // Live Firestore atomic FEFO stock transaction
    const batchQuerySnap = await getDocs(
      query(collection(db, 'medicineBatches'), where('medicineId', '==', id))
    );
    const candidateBatchIds = Array.from(
      new Set([...batchQuerySnap.docs.map((d) => d.id), `bat-${id}-primary`])
    );

    let committedMed: Medicine | null = null;
    let committedUpdatedBatches: MedicineBatch[] = [];
    let committedMovements: StockMovementRecord[] = [];

    try {
      await runTransaction(db, async (tx) => {
        committedMed = null;
        committedUpdatedBatches = [];
        committedMovements = [];

        const medRef = doc(db, 'medicines', id);
        const medSnap = await tx.get(medRef);
        if (!medSnap.exists()) {
          throw new Error('Referenced medicine not found in Firestore inventory.');
        }
        const liveMed = medSnap.data() as Medicine;

        const batchSnaps = await Promise.all(
          candidateBatchIds.map((bid) => tx.get(doc(db, 'medicineBatches', bid)))
        );
        const liveBatches: MedicineBatch[] = [];
        const existingBatchDocIds = new Set<string>();
        for (const snap of batchSnaps) {
          if (snap.exists()) {
            existingBatchDocIds.add(snap.id);
            liveBatches.push(snap.data() as MedicineBatch);
          }
        }

        const nowIso = new Date().toISOString();
        let nextMedStock = liveMed.stock;
        let nextPrimaryBatchNumber = liveMed.batchNumber;
        let nextPrimaryExpiryDate = liveMed.expiryDate;
        const batchesToWrite: MedicineBatch[] = [];
        const movementsToWrite: StockMovementRecord[] = [];

        if (amount < 0) {
          const fefo =
            liveBatches.length === 0 && branchId === DEFAULT_BRANCH_ID
              ? selectFefoBatchAllocations({
                  medicine: liveMed,
                  batchesForMedicine: liveBatches,
                  requestedQty: Math.abs(amount),
                  todayIso: today,
                })
              : selectFefoBatchAllocationsForBranch({
                  medicine: liveMed,
                  batches: liveBatches,
                  requestedQty: Math.abs(amount),
                  branchId,
                  todayIso: today,
                });
          nextMedStock = fefo.nextMedicineStock;
          nextPrimaryBatchNumber = fefo.primaryBatchNumber;
          nextPrimaryExpiryDate = fefo.primaryExpiryDate;
          if (fefo.createdFallbackBatch && !existingBatchDocIds.has(fefo.createdFallbackBatch.id)) {
            const finalCreated =
              fefo.updatedBatches.find((b) => b.id === fefo.createdFallbackBatch!.id) ||
              { ...fefo.createdFallbackBatch, branchId };
            batchesToWrite.push(finalCreated);
          }
          for (const ub of fefo.updatedBatches) {
            if (!batchesToWrite.some((x) => x.id === ub.id)) {
              batchesToWrite.push(ub);
            }
          }
          for (const alloc of fefo.allocations) {
            const updatedBatch = batchesToWrite.find((b) => b.id === alloc.batchId);
            movementsToWrite.push(
              omitUndefined({
                id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                medicineId: id,
                medicineName: liveMed.name,
                batchId: alloc.batchId,
                batchNumber: alloc.batchNumber,
                expiryDate: alloc.expiryDate,
                type: 'MANUAL_ADJUSTMENT',
                quantityDelta: -alloc.quantity,
                previousStock: (updatedBatch?.stock ?? 0) + alloc.quantity,
                newStock: updatedBatch?.stock ?? 0,
                referenceType: 'ManualAdjustment',
                referenceId: id,
                reason: reason?.trim() || 'Manual stock deduction',
                performedByUid: firebaseUser.uid,
                performedByName: currentUser?.name || 'Pharmacy Staff',
                performedByRole: currentUser?.role,
                createdAt: nowIso,
                branchId,
              })
            );
          }
        } else {
          const workingBatches =
            liveBatches.length > 0
              ? liveBatches.map((b) => ({ ...b }))
              : [
                  {
                    id: `bat-${liveMed.id}-primary`,
                    medicineId: liveMed.id,
                    medicineName: liveMed.name,
                    batchNumber: liveMed.batchNumber,
                    expiryDate: liveMed.expiryDate,
                    mrp: liveMed.mrp,
                    sellingPrice: liveMed.sellingPrice,
                    purchasePrice: liveMed.purchasePrice,
                    stock: liveMed.stock,
                    unit: liveMed.unit,
                    rackLocation: liveMed.rackLocation,
                    receivedDate: today,
                  },
                ];
          const targetBatch = workingBatches
            .filter((b) => daysBetweenIso(today, b.expiryDate) >= 0)
            .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0];
          if (!targetBatch) {
            throw new Error(
              `Cannot add stock to expired batch for ${liveMed.name}. Receive a new unexpired batch instead.`
            );
          }
          const prevBatchStock = targetBatch.stock;
          targetBatch.stock += amount;
          batchesToWrite.push(targetBatch);
          nextMedStock = workingBatches.reduce((sum, b) => sum + Math.max(0, b.stock), 0);
          movementsToWrite.push(
            omitUndefined({
              id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              medicineId: id,
              medicineName: liveMed.name,
              batchId: targetBatch.id,
              batchNumber: targetBatch.batchNumber,
              expiryDate: targetBatch.expiryDate,
              type: 'MANUAL_ADJUSTMENT',
              quantityDelta: amount,
              previousStock: prevBatchStock,
              newStock: targetBatch.stock,
              referenceType: 'ManualAdjustment',
              referenceId: id,
              reason: reason?.trim() || 'Manual stock addition',
              performedByUid: firebaseUser.uid,
              performedByName: currentUser?.name || 'Pharmacy Staff',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
            })
          );
        }

        // All writes after reads
        for (const batch of batchesToWrite) {
          tx.set(doc(db, 'medicineBatches', batch.id), omitUndefined(batch));
        }
        tx.update(medRef, {
          stock: nextMedStock,
          batchNumber: nextPrimaryBatchNumber,
          expiryDate: nextPrimaryExpiryDate,
        });
        for (const mov of movementsToWrite) {
          tx.set(doc(db, 'stockMovements', mov.id), mov);
        }

        committedMed = {
          ...liveMed,
          stock: nextMedStock,
          batchNumber: nextPrimaryBatchNumber,
          expiryDate: nextPrimaryExpiryDate,
        };
        committedUpdatedBatches = batchesToWrite;
        committedMovements = movementsToWrite;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Stock adjustment was not saved.');
      }
      throw error;
    }

    if (committedMed) {
      const updatedMed = committedMed as Medicine;
      setMedicines((prev) => prev.map((m) => (m.id === id ? updatedMed : m)));
      const batchMap = new Map(committedUpdatedBatches.map((b) => [b.id, b]));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => batchMap.get(b.id) || b);
        const missing = committedUpdatedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
      if (committedMovements.length > 0) {
        setStockMovements((prev) => [...committedMovements, ...prev]);
      }

      await logAction(
        amount < 0 ? 'MEDICINE_DISPENSED' : 'STOCK_ADJUSTED',
        'Inventory',
        `Adjusted stock for ${updatedMed.name} by ${amount > 0 ? `+${amount}` : amount} (New stock: ${updatedMed.stock})`,
        currentUser?.name,
        { targetId: id, metadata: { delta: amount, newStock: updatedMed.stock, reason } }
      );
      if (updatedMed.stock <= updatedMed.reorderLevel) {
        createNotification({
          recipientRoles: ['Admin', 'Pharmacist'],
          title: 'Low Medicine Stock Alert',
          message: `${updatedMed.name} is at ${updatedMed.stock} unit(s) (Min reorder: ${updatedMed.reorderLevel}).`,
          type: 'low_stock',
          category: 'inventory',
          relatedRecordId: updatedMed.id,
          actionModule: 'pharmacy',
          priority: 'high',
        }).catch(() => {});
      }
    }
  };

  const dispensePrescription: DataContextType['dispensePrescription'] = async (params) => {
    assertOnlineForLiveWrite('dispense a prescription');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Pharmacist') {
      await logAccessDenied('pharmacy', 'create', params.prescriptionId);
      throw new Error('Only Pharmacist or Admin can dispense prescriptions.');
    }

    const targetBranchId = params.branchId || activeBranchId || DEFAULT_BRANCH_ID;
    const today = getClinicToday();
    const now = new Date();
    const nowIso = now.toISOString();
    const timeStr = formatTime(now);

    const dispId = buildDeterministicPharmacyDocId(params.idempotencyKey, 'disp');
    const invId = params.createInvoice
      ? buildDeterministicPharmacyDocId(
          params.idempotencyKey ? `${params.idempotencyKey}-inv` : undefined,
          'inv'
        )
      : undefined;
    const payId =
      params.createInvoice && params.paymentMode && params.paymentMode !== 'Pending'
        ? buildDeterministicPharmacyDocId(
            params.idempotencyKey ? `${params.idempotencyKey}-pay` : undefined,
            'pay'
          )
        : undefined;

    const uniqueMedIds = Array.from(new Set(params.lines.map((l) => l.medicineId)));
    const localRx =
      prescriptions.find((r) => r.id === params.prescriptionId) ||
      consultations.find((c) => c.id === params.prescriptionId);
    const localPatient = localRx
      ? patients.find((p) => p.id === localRx.patientId || p.patientId === localRx.patientId)
      : undefined;

    // Helper shared between demo and live paths to allocate FEFO stock & construct documents
    const buildDispensingBundle = (args: {
      liveRx: PrescriptionRecord | Consultation;
      livePatient: Patient;
      medMap: Map<string, Medicine>;
      batchesByMed: Map<string, MedicineBatch[]>;
      invoiceNumber: string;
      receiptNumber: string;
      dispenseNumber: string;
    }) => {
      const { liveRx, livePatient, medMap, batchesByMed, invoiceNumber, receiptNumber, dispenseNumber } =
        args;

      const validation = validatePrescriptionDispensing({
        prescription: liveRx,
        patient: livePatient,
        lines: params.lines,
      });

      const workingMedMap = new Map<string, Medicine>(
        Array.from(medMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const workingBatchesByMed = new Map<string, MedicineBatch[]>(
        Array.from(batchesByMed.entries()).map(([k, list]) => [k, list.map((b) => ({ ...b }))])
      );

      const touchedBatchesMap = new Map<string, MedicineBatch>();
      const touchedMedsMap = new Map<string, Medicine>();
      const movements: StockMovementRecord[] = [];
      const dispItems: DispensingItemRecord[] = [];
      const invItems: InvoiceItem[] = [];

      const rxItems = 'items' in liveRx ? liveRx.items : liveRx.prescriptions;

      for (let i = 0; i < validation.validatedLines.length; i += 1) {
        const vLine = validation.validatedLines[i];
        const rxItem = rxItems[vLine.prescriptionItemIndex];
        const med = workingMedMap.get(vLine.medicineId);
        if (!med) {
          throw new Error(`Referenced medicine '${vLine.medicineId}' was not found in pharmacy stock.`);
        }

        const existingBatches = workingBatchesByMed.get(med.id) || [];
        const fefo =
          existingBatches.length === 0 && targetBranchId === DEFAULT_BRANCH_ID
            ? selectFefoBatchAllocations({
                medicine: med,
                batchesForMedicine: existingBatches,
                requestedQty: vLine.dispenseQty,
                todayIso: today,
              })
            : selectFefoBatchAllocationsForBranch({
                medicine: med,
                batches: existingBatches,
                requestedQty: vLine.dispenseQty,
                branchId: targetBranchId,
                todayIso: today,
              });

        // Apply updated batches back to working map so subsequent lines for same med stay exact
        const updatedMap = new Map(fefo.updatedBatches.map((b) => [b.id, b]));
        const nextMedBatches = existingBatches.map((b) => updatedMap.get(b.id) || b);
        if (
          fefo.createdFallbackBatch &&
          !nextMedBatches.some((b) => b.id === fefo.createdFallbackBatch!.id)
        ) {
          nextMedBatches.push(
            updatedMap.get(fefo.createdFallbackBatch.id) || {
              ...fefo.createdFallbackBatch,
              branchId: targetBranchId,
            }
          );
        }
        workingBatchesByMed.set(med.id, nextMedBatches);
        for (const ub of fefo.updatedBatches) {
          touchedBatchesMap.set(ub.id, ub);
        }
        if (fefo.createdFallbackBatch) {
          const finalFallback =
            updatedMap.get(fefo.createdFallbackBatch.id) || fefo.createdFallbackBatch;
          touchedBatchesMap.set(finalFallback.id, finalFallback);
        }

        const nextMed: Medicine = {
          ...med,
          stock: fefo.nextMedicineStock,
          batchNumber: fefo.primaryBatchNumber,
          expiryDate: fefo.primaryExpiryDate,
        };
        workingMedMap.set(med.id, nextMed);
        touchedMedsMap.set(med.id, nextMed);

        const unitPaise = toPaise(med.sellingPrice);
        const subtotalPaise = unitPaise * vLine.dispenseQty;
        const taxPaise = Math.round((subtotalPaise * (med.taxPercent || 0)) / 100);
        const lineTotalPaise = subtotalPaise + taxPaise;

        dispItems.push(
          omitUndefined({
            prescriptionItemIndex: vLine.prescriptionItemIndex,
            medicineId: med.id,
            medicineName: med.name,
            prescribedQty: vLine.prescribedQty,
            dispensedQty: vLine.dispenseQty,
            remainingAfterQty: vLine.remainingAfterQty,
            batchId: fefo.primaryBatchId,
            batchNumber: fefo.primaryBatchNumber,
            expiryDate: fefo.primaryExpiryDate,
            batchAllocations: fefo.allocations,
            unitPrice: med.sellingPrice,
            taxPercent: med.taxPercent,
            lineTotal: fromPaise(lineTotalPaise),
          })
        );

        invItems.push(
          omitUndefined({
            medicineId: med.id,
            medicineName: med.name,
            batch: fefo.primaryBatchNumber,
            batchId: fefo.primaryBatchId,
            expiryDate: fefo.primaryExpiryDate,
            batchAllocations: fefo.allocations,
            prescriptionItemIndex: vLine.prescriptionItemIndex,
            quantity: vLine.dispenseQty,
            unitPrice: med.sellingPrice,
            taxPercent: med.taxPercent,
            total: fromPaise(subtotalPaise),
          })
        );

        for (const alloc of fefo.allocations) {
          const postBatch = touchedBatchesMap.get(alloc.batchId);
          movements.push(
            omitUndefined({
              id: `mov-${dispId}-${i}-${alloc.batchId}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: alloc.batchId,
              batchNumber: alloc.batchNumber,
              expiryDate: alloc.expiryDate,
              type: 'DISPENSE_RX',
              quantityDelta: -alloc.quantity,
              previousStock: (postBatch?.stock ?? 0) + alloc.quantity,
              newStock: postBatch?.stock ?? 0,
              referenceType: 'Dispensing',
              referenceId: dispId,
              reason: `Rx dispense for ${livePatient.name} (${rxItem.medicineName})`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: currentUser?.name || 'Pharmacist',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
              branchId: targetBranchId,
            })
          );
        }
      }

      let invoice: Invoice | undefined;
      let payment: PaymentRecord | undefined;

      if (params.createInvoice && invId) {
        const medSubtotalPaise = invItems.reduce((s, it) => s + toPaise(it.total), 0);
        const taxTotalPaise = invItems.reduce(
          (s, it) => s + Math.round((toPaise(it.total) * (it.taxPercent || 0)) / 100),
          0
        );
        const consultFeePaise = params.includeConsultationFee
          ? Math.max(0, toPaise(params.consultationFee || 0))
          : 0;
        const discountPaise = Math.max(0, toPaise(params.discountAmount || 0));
        const grandTotalPaise = Math.max(
          0,
          medSubtotalPaise + taxTotalPaise + consultFeePaise - discountPaise
        );

        let paidPaise = 0;
        const requestedMode: PaymentMode = params.paymentMode || 'Pending';
        if (requestedMode !== 'Pending') {
          if (params.paidAmount !== undefined) {
            paidPaise = Math.min(grandTotalPaise, Math.max(0, toPaise(params.paidAmount)));
          } else {
            paidPaise = grandTotalPaise;
          }
        }
        const derivedStatus: Invoice['paymentStatus'] =
          paidPaise <= 0 ? 'Pending' : paidPaise >= grandTotalPaise ? 'Paid' : 'Partial';

        invoice = omitUndefined({
          id: invId,
          invoiceNumber,
          date: today,
          time: timeStr,
          patientId: livePatient.id,
          patientName: livePatient.name,
          patientPhone: livePatient.phone,
          doctorName:
            params.doctorName || ('doctorName' in liveRx ? liveRx.doctorName : undefined),
          type: params.includeConsultationFee ? 'both' : 'medicine_only',
          consultationFee: params.includeConsultationFee ? fromPaise(consultFeePaise) : 0,
          items: invItems,
          subtotal: fromPaise(medSubtotalPaise + consultFeePaise),
          discount: fromPaise(discountPaise),
          taxTotal: fromPaise(taxTotalPaise),
          grandTotal: fromPaise(grandTotalPaise),
          paidAmount: fromPaise(paidPaise),
          refundedAmount: 0,
          paymentMode: requestedMode,
          paymentStatus: derivedStatus,
          status: 'Active',
          billedBy: currentUser?.name || 'Pharmacist',
          prescriptionId: liveRx.id,
          consultationId:
            'consultationId' in liveRx ? liveRx.consultationId || liveRx.id : liveRx.id,
          dispensingId: dispId,
          branchId: targetBranchId,
          ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
        });

        if (payId && paidPaise > 0 && requestedMode !== 'Pending') {
          payment = omitUndefined({
            id: payId,
            paymentId: receiptNumber,
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            patientId: livePatient.id,
            patientName: livePatient.name,
            amount: fromPaise(paidPaise),
            paymentMode: requestedMode,
            paymentStatus: derivedStatus,
            transactionRef: `${requestedMode.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-6)}`,
            timestamp: `${today} ${timeStr}`,
            date: today,
            collectedBy: currentUser?.name || 'Pharmacist',
            verificationStatus: 'Recorded',
            branchId: targetBranchId,
            ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
          });
        }
      }

      const dispensing: DispensingRecord = omitUndefined({
        id: dispId,
        dispenseNumber,
        prescriptionId: liveRx.id,
        consultationId:
          'consultationId' in liveRx ? liveRx.consultationId : liveRx.id,
        patientId: livePatient.id,
        patientCode: livePatient.patientId,
        patientName: livePatient.name,
        doctorName: 'doctorName' in liveRx ? liveRx.doctorName : undefined,
        dispenseMode: 'prescription',
        items: dispItems,
        rxDispensingStatusAfter: validation.nextDispensingStatus,
        billingStatus: invoice ? 'Billed' : 'Unbilled',
        invoiceId: invoice?.id,
        invoiceNumber: invoice?.invoiceNumber,
        status: 'Dispensed',
        dispensedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
        dispensedByName: currentUser?.name || 'Pharmacist',
        dispensedAt: nowIso,
        date: today,
        branchId: targetBranchId,
        notes: params.notes?.trim() || undefined,
        ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      });

      return {
        validation,
        dispensing,
        invoice,
        payment,
        updatedBatches: Array.from(touchedBatchesMap.values()),
        updatedMeds: Array.from(touchedMedsMap.values()),
        movements,
      };
    };

    const prefix = clinicSettings.invoicePrefix || 'INV-2026-';
    const nextInvNum = 890 + invoices.length + 1;
    const invNumStr = `${prefix}0${nextInvNum}`;
    const rcptNumStr = `RCPT-2026-${501 + payments.length}`;
    const dispNumStr = `DSP-2026-${String(dispensings.length + 1).padStart(4, '0')}`;

    if (isDemoMode || !firebaseUser) {
      if (params.idempotencyKey) {
        const existingDisp = dispensings.find((d) => d.id === dispId);
        if (existingDisp) {
          if (existingDisp.prescriptionId !== params.prescriptionId) {
            throw new Error(
              'Duplicate idempotency key belongs to a different prescription dispense request.'
            );
          }
          const existingInv = existingDisp.invoiceId
            ? invoices.find((i) => i.id === existingDisp.invoiceId)
            : undefined;
          const existingPay = existingInv
            ? payments.find((p) => p.invoiceId === existingInv.id)
            : undefined;
          return { dispensing: existingDisp, invoice: existingInv, payment: existingPay };
        }
      }
      if (!localRx) throw new Error('Referenced prescription order was not found.');
      if (!localPatient) throw new Error('Referenced patient record was not found.');

      const medMap = new Map(medicines.map((m) => [m.id, m]));
      const batchesByMed = new Map<string, MedicineBatch[]>();
      for (const mId of uniqueMedIds) {
        batchesByMed.set(
          mId,
          medicineBatches.filter((b) => b.medicineId === mId)
        );
      }

      const bundle = buildDispensingBundle({
        liveRx: localRx,
        livePatient: localPatient,
        medMap,
        batchesByMed,
        invoiceNumber: invNumStr,
        receiptNumber: rcptNumStr,
        dispenseNumber: dispNumStr,
      });

      const batchMap = new Map(bundle.updatedBatches.map((b) => [b.id, b]));
      const medUpdateMap = new Map(bundle.updatedMeds.map((m) => [m.id, m]));

      setMedicines((prev) => prev.map((m) => medUpdateMap.get(m.id) || m));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => batchMap.get(b.id) || b);
        const missing = bundle.updatedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
      setStockMovements((prev) => [...bundle.movements, ...prev]);
      setDispensings((prev) => [bundle.dispensing, ...prev]);
      setPrescriptions((prev) =>
        prev.map((rx) =>
          rx.id === params.prescriptionId
            ? {
                ...rx,
                dispensedQtyByItem: bundle.validation.nextDispensedQtyByItem,
                dispensingStatus: bundle.validation.nextDispensingStatus,
                lastDispensedAt: nowIso,
                lastDispensedByUid: currentUser?.uid || currentUser?.id,
                lastDispensedByName: currentUser?.name,
              }
            : rx
        )
      );
      setConsultations((prev) =>
        prev.map((c) =>
          c.id === params.prescriptionId ||
          ('consultationId' in localRx && c.id === localRx.consultationId)
            ? {
                ...c,
                dispensedQtyByItem: bundle.validation.nextDispensedQtyByItem,
                dispensingStatus: bundle.validation.nextDispensingStatus,
                lastDispensedAt: nowIso,
                lastDispensedByUid: currentUser?.uid || currentUser?.id,
                lastDispensedByName: currentUser?.name,
              }
            : c
        )
      );
      if (bundle.invoice) {
        setInvoices((prev) => [bundle.invoice!, ...prev]);
      }
      if (bundle.payment) {
        setPayments((prev) => [bundle.payment!, ...prev]);
      }

      await logAction(
        'PRESCRIPTION_DISPENSED',
        'Pharmacy',
        `Dispensed ${bundle.dispensing.dispenseNumber} for ${bundle.dispensing.patientName} (${bundle.validation.nextDispensingStatus})`,
        currentUser?.name,
        {
          targetId: bundle.dispensing.dispenseNumber,
          metadata: {
            prescriptionId: params.prescriptionId,
            status: bundle.validation.nextDispensingStatus,
          },
        }
      );

      return {
        dispensing: bundle.dispensing,
        invoice: bundle.invoice,
        payment: bundle.payment,
      };
    }

    // Live Firestore atomic transaction
    const batchCandidatesByMed = new Map<string, string[]>();
    await Promise.all(
      uniqueMedIds.map(async (medId) => {
        const snap = await getDocs(
          query(collection(db, 'medicineBatches'), where('medicineId', '==', medId))
        );
        batchCandidatesByMed.set(
          medId,
          Array.from(new Set([...snap.docs.map((d) => d.id), `bat-${medId}-primary`]))
        );
      })
    );

    const canMirrorConsultation =
      (currentUser?.role as string) === 'Admin' || (currentUser?.role as string) === 'Doctor';

    let finalResult: {
      dispensing: DispensingRecord;
      invoice?: Invoice;
      payment?: PaymentRecord;
    } | null = null;
    let finalMovements: StockMovementRecord[] = [];
    let finalUpdatedBatches: MedicineBatch[] = [];
    let finalUpdatedMeds: Medicine[] = [];
    let finalRxPatch: Partial<PrescriptionRecord> | null = null;
    let finalRxDocId = params.prescriptionId;
    let finalConsultationDocId: string | undefined;
    let wasIdempotentReplay = false;

    try {
      await runTransaction(db, async (tx) => {
        finalResult = null;
        finalMovements = [];
        finalUpdatedBatches = [];
        finalUpdatedMeds = [];
        finalRxPatch = null;
        finalConsultationDocId = undefined;
        wasIdempotentReplay = false;

        // 1. Idempotency check FIRST
        const dispRef = doc(db, 'dispensings', dispId);
        const dispSnap = await tx.get(dispRef);
        if (dispSnap.exists()) {
          const existingDisp = dispSnap.data() as DispensingRecord;
          if (!params.idempotencyKey) {
            throw new Error(`Dispensing record ${dispId} already exists.`);
          }
          if (existingDisp.prescriptionId !== params.prescriptionId) {
            throw new Error(
              'Duplicate idempotency key belongs to a different prescription dispense request.'
            );
          }
          let existingInv: Invoice | undefined;
          let existingPay: PaymentRecord | undefined;
          if (existingDisp.invoiceId) {
            const invSnap = await tx.get(doc(db, 'invoices', existingDisp.invoiceId));
            if (invSnap.exists()) existingInv = invSnap.data() as Invoice;
          }
          if (payId) {
            const pSnap = await tx.get(doc(db, 'payments', payId));
            if (pSnap.exists()) existingPay = pSnap.data() as PaymentRecord;
          }
          finalResult = {
            dispensing: existingDisp,
            invoice: existingInv,
            payment: existingPay,
          };
          wasIdempotentReplay = true;
          return;
        }

        // 2. Read prescription
        const rxRef = doc(db, 'prescriptions', params.prescriptionId);
        const rxSnap = await tx.get(rxRef);
        if (!rxSnap.exists()) {
          throw new Error('Referenced prescription order was not found in Firestore.');
        }
        const liveRx = rxSnap.data() as PrescriptionRecord;
        finalRxDocId = liveRx.id;

        // 3. Resolve & read patient
        const resolvedPatientDocId =
          localPatient?.id ||
          patients.find(
            (p) => p.id === liveRx.patientId || p.patientId === liveRx.patientId
          )?.id ||
          liveRx.patientId;
        const patSnap = await tx.get(doc(db, 'patients', resolvedPatientDocId));
        if (!patSnap.exists()) {
          throw new Error('Referenced patient record was not found in Firestore.');
        }
        const livePatient = patSnap.data() as Patient;

        // 4. Read medicines & candidate batches
        const medMap = new Map<string, Medicine>();
        const batchesByMed = new Map<string, MedicineBatch[]>();
        for (const medId of uniqueMedIds) {
          const mSnap = await tx.get(doc(db, 'medicines', medId));
          if (!mSnap.exists()) {
            throw new Error(`Referenced medicine '${medId}' was not found in pharmacy stock.`);
          }
          medMap.set(medId, mSnap.data() as Medicine);

          const candIds = batchCandidatesByMed.get(medId) || [`bat-${medId}-primary`];
          const bSnaps = await Promise.all(
            candIds.map((bid) => tx.get(doc(db, 'medicineBatches', bid)))
          );
          const list: MedicineBatch[] = [];
          for (const bs of bSnaps) {
            if (bs.exists()) list.push(bs.data() as MedicineBatch);
          }
          batchesByMed.set(medId, list);
        }

        // 5. Read optional invoice/payment/consultation slots BEFORE writes
        if (invId) {
          const existingInvSnap = await tx.get(doc(db, 'invoices', invId));
          if (existingInvSnap.exists()) {
            throw new Error(`Invoice ${invId} already exists.`);
          }
        }
        let liveConsultSnap: any = null;
        if (canMirrorConsultation && liveRx.consultationId) {
          liveConsultSnap = await tx.get(doc(db, 'consultations', liveRx.consultationId));
        }

        // 6. Validate & allocate FEFO batches
        const bundle = buildDispensingBundle({
          liveRx,
          livePatient,
          medMap,
          batchesByMed,
          invoiceNumber: invNumStr,
          receiptNumber: rcptNumStr,
          dispenseNumber: dispNumStr,
        });

        // 7. All writes after reads
        for (const b of bundle.updatedBatches) {
          tx.set(doc(db, 'medicineBatches', b.id), omitUndefined(b));
        }
        for (const m of bundle.updatedMeds) {
          tx.update(doc(db, 'medicines', m.id), {
            stock: m.stock,
            batchNumber: m.batchNumber,
            expiryDate: m.expiryDate,
          });
        }

        const rxUpdateFields = {
          dispensedQtyByItem: bundle.validation.nextDispensedQtyByItem,
          dispensingStatus: bundle.validation.nextDispensingStatus,
          lastDispensedAt: nowIso,
          lastDispensedByUid: firebaseUser.uid,
          lastDispensedByName: currentUser?.name || 'Pharmacist',
        };
        tx.update(rxRef, rxUpdateFields);

        if (canMirrorConsultation && liveConsultSnap?.exists() && liveRx.consultationId) {
          tx.update(doc(db, 'consultations', liveRx.consultationId), rxUpdateFields);
          finalConsultationDocId = liveRx.consultationId;
        }

        tx.set(dispRef, bundle.dispensing);
        for (const mov of bundle.movements) {
          tx.set(doc(db, 'stockMovements', mov.id), mov);
        }
        if (bundle.invoice) {
          tx.set(doc(db, 'invoices', bundle.invoice.id), bundle.invoice);
        }
        if (bundle.payment) {
          tx.set(doc(db, 'payments', bundle.payment.id), bundle.payment);
        }

        finalResult = {
          dispensing: bundle.dispensing,
          invoice: bundle.invoice,
          payment: bundle.payment,
        };
        finalMovements = bundle.movements;
        finalUpdatedBatches = bundle.updatedBatches;
        finalUpdatedMeds = bundle.updatedMeds;
        finalRxPatch = rxUpdateFields;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Prescription dispensing was rolled back.');
      }
      throw error;
    }

    if (!finalResult) {
      throw new Error('Dispensing transaction did not produce a result.');
    }

    const committed = finalResult as {
      dispensing: DispensingRecord;
      invoice?: Invoice;
      payment?: PaymentRecord;
    };

    if (!wasIdempotentReplay) {
      const batchMap = new Map(finalUpdatedBatches.map((b) => [b.id, b]));
      const medMap = new Map(finalUpdatedMeds.map((m) => [m.id, m]));
      setMedicines((prev) => prev.map((m) => medMap.get(m.id) || m));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => batchMap.get(b.id) || b);
        const missing = finalUpdatedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
      setStockMovements((prev) => [...finalMovements, ...prev]);
      setDispensings((prev) =>
        prev.some((d) => d.id === committed.dispensing.id) ? prev : [committed.dispensing, ...prev]
      );
      if (finalRxPatch) {
        setPrescriptions((prev) =>
          prev.map((rx) => (rx.id === finalRxDocId ? { ...rx, ...finalRxPatch } : rx))
        );
        if (finalConsultationDocId) {
          setConsultations((prev) =>
            prev.map((c) => (c.id === finalConsultationDocId ? { ...c, ...finalRxPatch } : c))
          );
        }
      }
      if (committed.invoice) {
        setInvoices((prev) =>
          prev.some((i) => i.id === committed.invoice!.id) ? prev : [committed.invoice!, ...prev]
        );
      }
      if (committed.payment) {
        setPayments((prev) =>
          prev.some((p) => p.id === committed.payment!.id) ? prev : [committed.payment!, ...prev]
        );
      }

      for (const updatedMed of finalUpdatedMeds) {
        if (updatedMed.stock <= updatedMed.reorderLevel) {
          createNotification({
            recipientRoles: ['Admin', 'Pharmacist'],
            title: 'Low Medicine Stock Alert',
            message: `${updatedMed.name} is at ${updatedMed.stock} unit(s) (Min reorder: ${updatedMed.reorderLevel}).`,
            type: 'low_stock',
            category: 'inventory',
            relatedRecordId: updatedMed.id,
            actionModule: 'pharmacy',
            priority: 'high',
          }).catch(() => {});
        }
      }

      await logAction(
        'PRESCRIPTION_DISPENSED',
        'Pharmacy',
        `Dispensed ${committed.dispensing.dispenseNumber} for ${committed.dispensing.patientName} (${committed.dispensing.rxDispensingStatusAfter})`,
        currentUser?.name,
        {
          targetId: committed.dispensing.dispenseNumber,
          metadata: {
            prescriptionId: params.prescriptionId,
            status: committed.dispensing.rxDispensingStatusAfter,
          },
        }
      );
    }

    return committed;
  };

  const addInvoice = async (
    data: Omit<Invoice, 'id' | 'invoiceNumber' | 'date' | 'time'> & {
      overrideReason?: string;
      allowCrossBranch?: boolean;
      idempotencyKey?: string;
    }
  ): Promise<Invoice> => {
    assertOnlineForLiveWrite('generate an invoice');
    if (
      currentUser?.role !== 'Admin' &&
      currentUser?.role !== 'Receptionist' &&
      currentUser?.role !== 'Pharmacist'
    ) {
      await logAccessDenied('salesBilling', 'create', data.patientId);
      throw new Error('Only Admin, Receptionist, or Pharmacist can generate billing invoices.');
    }

    const { overrideReason, allowCrossBranch, idempotencyKey, ...rawInvoiceData } = data;
    const targetBranchId = rawInvoiceData.branchId || activeBranchId || DEFAULT_BRANCH_ID;
    const canCrossBranchBill = Boolean(allowCrossBranch && currentUser?.role === 'Admin');

    if (rawInvoiceData.consultationId) {
      const linkedCons = consultations.find((c) => c.id === rawInvoiceData.consultationId);
      if (linkedCons) {
        const consCheck = validateBranchBillingConsistency({
          invoiceBranchId: targetBranchId,
          consultationBranchId: resolveRecordBranchId(linkedCons.branchId),
          allowCrossBranch: canCrossBranchBill,
        });
        if (!consCheck.valid) {
          throw new Error(consCheck.reason || 'Consultation branch mismatch.');
        }
      }
    }

    if (rawInvoiceData.dispensingId) {
      const linkedDisp = dispensings.find((d) => d.id === rawInvoiceData.dispensingId);
      if (linkedDisp) {
        const dispCheck = validateBranchBillingConsistency({
          invoiceBranchId: targetBranchId,
          dispensingBranchId: resolveRecordBranchId(linkedDisp.branchId),
          allowCrossBranch: canCrossBranchBill,
        });
        if (!dispCheck.valid) {
          throw new Error(dispCheck.reason || 'Dispensing branch mismatch.');
        }
      }
    }

    if (rawInvoiceData.type === 'diagnostic_only' && !rawInvoiceData.diagnosticOrderId) {
      throw new Error('Select a diagnostic test order before generating a diagnostic invoice.');
    }

    if (rawInvoiceData.diagnosticOrderId) {
      const linkedDiagOrder = diagnosticOrders.find(
        (o) => o.id === rawInvoiceData.diagnosticOrderId
      );
      if (linkedDiagOrder) {
        const diagCheck = validateDiagnosticOrderForBilling({
          order: linkedDiagOrder,
          existingInvoices: invoices,
          billingBranchId: targetBranchId,
          allowCrossBranch: canCrossBranchBill,
        });
        if (!diagCheck.valid) {
          throw new Error(diagCheck.reason || 'Diagnostic order cannot be billed.');
        }
      }
    }

    if (
      (rawInvoiceData.type === 'imaging_only' ||
        rawInvoiceData.type === 'consultation_plus_imaging') &&
      !rawInvoiceData.imagingOrderId
    ) {
      throw new Error('Select an imaging order before generating a radiology invoice.');
    }

    if (rawInvoiceData.imagingOrderId) {
      const linkedImgOrder = imagingOrders.find(
        (o) => o.id === rawInvoiceData.imagingOrderId
      );
      if (linkedImgOrder) {
        const imgCheck = validateImagingOrderForBilling({
          order: linkedImgOrder,
          existingInvoices: invoices,
          billingBranchId: targetBranchId,
          allowCrossBranch: canCrossBranchBill,
        });
        if (!imgCheck.valid) {
          throw new Error(imgCheck.reason || 'Imaging order cannot be billed.');
        }
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const today = getClinicToday();
    const timeStr = formatTime(now);

    const invId = buildDeterministicPharmacyDocId(idempotencyKey, 'inv');
    const payId = buildDeterministicPharmacyDocId(
      idempotencyKey ? `${idempotencyKey}-pay` : undefined,
      'pay'
    );
    const dispId = buildDeterministicPharmacyDocId(
      idempotencyKey ? `${idempotencyKey}-disp` : undefined,
      'disp'
    );

    const localPatient = patients.find(
      (p) => p.id === rawInvoiceData.patientId || p.patientId === rawInvoiceData.patientId
    );
    const resolvedPatientDocId = localPatient?.id || rawInvoiceData.patientId;

    const nextInvNum = 890 + invoices.length + 1;
    const prefix = clinicSettings.invoicePrefix || 'INV-2026-';
    const invNumberStr = `${prefix}0${nextInvNum}`;
    const rcptNumberStr = `RCPT-2026-${501 + payments.length}`;
    const dispNumberStr = `DSP-2026-${String(dispensings.length + 1).padStart(4, '0')}`;

    const grandTotalPaise = toPaise(rawInvoiceData.grandTotal);
    let paidPaise = 0;
    if (rawInvoiceData.paymentStatus === 'Pending' || rawInvoiceData.paymentMode === 'Pending') {
      paidPaise = 0;
    } else if (rawInvoiceData.paymentStatus === 'Partial') {
      paidPaise = Math.min(grandTotalPaise, Math.max(0, toPaise(rawInvoiceData.paidAmount || 0)));
    } else {
      paidPaise = grandTotalPaise;
    }
    const derivedStatus: Invoice['paymentStatus'] =
      paidPaise <= 0 ? 'Pending' : paidPaise >= grandTotalPaise ? 'Paid' : 'Partial';

    const buildInvoicePayment = (inv: Invoice): PaymentRecord | null =>
      paidPaise > 0 && rawInvoiceData.paymentMode !== 'Pending'
        ? omitUndefined({
            id: payId,
            paymentId: rcptNumberStr,
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            patientId: inv.patientId,
            patientName: inv.patientName,
            amount: fromPaise(paidPaise),
            paymentMode: rawInvoiceData.paymentMode,
            paymentStatus: derivedStatus,
            transactionRef: `${rawInvoiceData.paymentMode.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-6)}`,
            timestamp: `${today} ${timeStr}`,
            date: today,
            collectedBy: rawInvoiceData.billedBy,
            verificationStatus: 'Recorded',
            branchId: inv.branchId || targetBranchId,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          })
        : null;

    // Validate & allocate FEFO stock + Rx fulfillment inside helper
    const processDirectOrRxItems = (args: {
      livePatient: Patient;
      liveRx?: PrescriptionRecord | Consultation;
      medMap: Map<string, Medicine>;
      batchesByMed: Map<string, MedicineBatch[]>;
    }) => {
      const { livePatient, liveRx, medMap, batchesByMed } = args;
      if (livePatient.status === 'Archived') {
        throw new Error(
          `Cannot bill Archived patient ${livePatient.name} (${livePatient.patientId}). Reactivate the patient profile first.`
        );
      }

      const policyItems: Array<{
        medicine: Medicine;
        quantity: number;
        prescriptionItemIndex?: number;
      }> = [];
      for (const item of rawInvoiceData.items) {
        if (!Number.isFinite(item.quantity) || item.quantity <= 0 || Math.floor(item.quantity) !== item.quantity) {
          throw new Error(`Invalid quantity for ${item.medicineName}.`);
        }
        const med = medMap.get(item.medicineId);
        if (!med) {
          throw new Error(`Medicine '${item.medicineName}' no longer exists in pharmacy stock.`);
        }
        policyItems.push({
          medicine: med,
          quantity: item.quantity,
          prescriptionItemIndex: item.prescriptionItemIndex,
        });
      }

      let dispenseMode: DispensingRecord['dispenseMode'] = 'direct_otc';
      if (policyItems.length > 0) {
        dispenseMode = validateDirectPharmacySalePolicy({
          items: policyItems,
          linkedPrescription: liveRx,
          patient: livePatient,
          clinicSettings,
          actorRole: currentUser?.role,
          overrideReason,
        }).dispenseMode;
      }

      // If linked Rx items carry prescriptionItemIndex, validate & advance Rx dispensed quantities
      let rxValidation: ReturnType<typeof validatePrescriptionDispensing> | null = null;
      const rxLinkedLines = rawInvoiceData.items
        .filter((it) => it.prescriptionItemIndex !== undefined)
        .map((it) => ({
          prescriptionItemIndex: it.prescriptionItemIndex!,
          medicineId: it.medicineId,
          quantity: it.quantity,
        }));
      if (liveRx && rxLinkedLines.length > 0) {
        rxValidation = validatePrescriptionDispensing({
          prescription: liveRx,
          patient: livePatient,
          lines: rxLinkedLines,
        });
      }

      const workingMedMap = new Map<string, Medicine>(
        Array.from(medMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const workingBatchesByMed = new Map<string, MedicineBatch[]>(
        Array.from(batchesByMed.entries()).map(([k, list]) => [k, list.map((b) => ({ ...b }))])
      );

      const touchedBatchesMap = new Map<string, MedicineBatch>();
      const touchedMedsMap = new Map<string, Medicine>();
      const enrichedItems: InvoiceItem[] = [];
      const dispItems: DispensingItemRecord[] = [];
      const movements: StockMovementRecord[] = [];

      for (let i = 0; i < rawInvoiceData.items.length; i += 1) {
        const item = rawInvoiceData.items[i];
        const med = workingMedMap.get(item.medicineId)!;
        const existingBatches = workingBatchesByMed.get(med.id) || [];

        const fefo =
          existingBatches.length === 0 && targetBranchId === DEFAULT_BRANCH_ID
            ? selectFefoBatchAllocations({
                medicine: med,
                batchesForMedicine: existingBatches,
                requestedQty: item.quantity,
                todayIso: today,
              })
            : selectFefoBatchAllocationsForBranch({
                medicine: med,
                batches: existingBatches,
                requestedQty: item.quantity,
                branchId: targetBranchId,
                todayIso: today,
              });

        const updatedMap = new Map(fefo.updatedBatches.map((b) => [b.id, b]));
        const nextMedBatches = existingBatches.map((b) => updatedMap.get(b.id) || b);
        if (
          fefo.createdFallbackBatch &&
          !nextMedBatches.some((b) => b.id === fefo.createdFallbackBatch!.id)
        ) {
          nextMedBatches.push(
            updatedMap.get(fefo.createdFallbackBatch.id) || {
              ...fefo.createdFallbackBatch,
              branchId: targetBranchId,
            }
          );
        }
        workingBatchesByMed.set(med.id, nextMedBatches);
        for (const ub of fefo.updatedBatches) {
          touchedBatchesMap.set(ub.id, ub);
        }
        if (fefo.createdFallbackBatch) {
          const finalFb =
            updatedMap.get(fefo.createdFallbackBatch.id) || fefo.createdFallbackBatch;
          touchedBatchesMap.set(finalFb.id, finalFb);
        }

        const nextMed: Medicine = {
          ...med,
          stock: fefo.nextMedicineStock,
          batchNumber: fefo.primaryBatchNumber,
          expiryDate: fefo.primaryExpiryDate,
        };
        workingMedMap.set(med.id, nextMed);
        touchedMedsMap.set(med.id, nextMed);

        enrichedItems.push(
          omitUndefined({
            ...item,
            batch: fefo.primaryBatchNumber,
            batchId: fefo.primaryBatchId,
            expiryDate: fefo.primaryExpiryDate,
            batchAllocations: fefo.allocations,
          })
        );

        dispItems.push(
          omitUndefined({
            prescriptionItemIndex: item.prescriptionItemIndex,
            medicineId: med.id,
            medicineName: med.name,
            dispensedQty: item.quantity,
            batchId: fefo.primaryBatchId,
            batchNumber: fefo.primaryBatchNumber,
            expiryDate: fefo.primaryExpiryDate,
            batchAllocations: fefo.allocations,
            unitPrice: item.unitPrice,
            taxPercent: item.taxPercent,
            lineTotal: fromPaise(
              Math.round(toPaise(item.total) * (1 + (item.taxPercent || 0) / 100))
            ),
          })
        );

        for (const alloc of fefo.allocations) {
          const postBatch = touchedBatchesMap.get(alloc.batchId);
          movements.push(
            omitUndefined({
              id: `mov-${invId}-${i}-${alloc.batchId}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: alloc.batchId,
              batchNumber: alloc.batchNumber,
              expiryDate: alloc.expiryDate,
              type: liveRx ? 'DISPENSE_RX' : 'DISPENSE_DIRECT',
              quantityDelta: -alloc.quantity,
              previousStock: (postBatch?.stock ?? 0) + alloc.quantity,
              newStock: postBatch?.stock ?? 0,
              referenceType: 'Invoice',
              referenceId: invId,
              reason:
                dispenseMode === 'direct_rx_override'
                  ? `Direct Rx override (${overrideReason?.trim()})`
                  : liveRx
                    ? `Rx-linked invoice ${invNumberStr}`
                    : `Direct pharmacy sale ${invNumberStr}`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: currentUser?.name || 'Clinic Staff',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
              branchId: targetBranchId,
            })
          );
        }
      }

      const dispensingDoc: DispensingRecord | null =
        dispItems.length > 0
          ? omitUndefined({
              id: dispId,
              dispenseNumber: dispNumberStr,
              prescriptionId: liveRx?.id,
              consultationId:
                rawInvoiceData.consultationId ||
                (liveRx && 'consultationId' in liveRx ? liveRx.consultationId : undefined),
              patientId: livePatient.id,
              patientCode: livePatient.patientId,
              patientName: livePatient.name,
              doctorName: rawInvoiceData.doctorName,
              dispenseMode,
              overrideReason:
                dispenseMode === 'direct_rx_override' ? overrideReason?.trim() : undefined,
              items: dispItems,
              rxDispensingStatusAfter: rxValidation?.nextDispensingStatus,
              billingStatus: 'Billed',
              invoiceId: invId,
              invoiceNumber: invNumberStr,
              status: 'Dispensed',
              dispensedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              dispensedByName: currentUser?.name || 'Clinic Staff',
              dispensedAt: nowIso,
              date: today,
              branchId: targetBranchId,
              ...(idempotencyKey ? { idempotencyKey } : {}),
            })
          : null;

      const invoiceDoc: Invoice = omitUndefined({
        ...rawInvoiceData,
        items: enrichedItems,
        id: invId,
        invoiceNumber: invNumberStr,
        date: today,
        time: timeStr,
        patientId: livePatient.id,
        patientName: livePatient.name,
        paidAmount: fromPaise(paidPaise),
        refundedAmount: 0,
        paymentStatus: derivedStatus,
        status: 'Active',
        branchId: targetBranchId,
        ...(dispensingDoc ? { dispensingId: dispensingDoc.id } : {}),
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });

      const paymentDoc = buildInvoicePayment(invoiceDoc);

      return {
        invoiceDoc,
        paymentDoc,
        dispensingDoc,
        rxValidation,
        updatedBatches: Array.from(touchedBatchesMap.values()),
        updatedMeds: Array.from(touchedMedsMap.values()),
        movements,
      };
    };

    if (isDemoMode || !firebaseUser) {
      if (idempotencyKey) {
        const existingInv = invoices.find((i) => i.id === invId);
        if (existingInv) return existingInv;
      }
      if (!localPatient) {
        throw new Error('Referenced patient record does not exist.');
      }

      // Case 1: Billing an already-dispensed DispensingRecord (no second stock deduction!)
      if (rawInvoiceData.dispensingId) {
        const existingDisp = dispensings.find((d) => d.id === rawInvoiceData.dispensingId);
        if (!existingDisp) {
          throw new Error('Referenced dispensing record was not found.');
        }
        if (existingDisp.billingStatus === 'Billed' && existingDisp.invoiceId) {
          throw new Error(
            `Dispensing ${existingDisp.dispenseNumber} is already billed under invoice ${existingDisp.invoiceNumber || existingDisp.invoiceId}.`
          );
        }
        const invoiceDoc: Invoice = omitUndefined({
          ...rawInvoiceData,
          id: invId,
          invoiceNumber: invNumberStr,
          date: today,
          time: timeStr,
          patientId: localPatient.id,
          patientName: localPatient.name,
          paidAmount: fromPaise(paidPaise),
          refundedAmount: 0,
          paymentStatus: derivedStatus,
          status: 'Active',
          branchId: targetBranchId,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        });
        const paymentDoc = buildInvoicePayment(invoiceDoc);
        setInvoices((prev) => [invoiceDoc, ...prev]);
        setDispensings((prev) =>
          prev.map((d) =>
            d.id === existingDisp.id
              ? {
                  ...d,
                  billingStatus: 'Billed',
                  invoiceId: invoiceDoc.id,
                  invoiceNumber: invoiceDoc.invoiceNumber,
                }
              : d
          )
        );
        if (paymentDoc) setPayments((prev) => [paymentDoc, ...prev]);
        return invoiceDoc;
      }

      const liveRx = rawInvoiceData.prescriptionId
        ? prescriptions.find((r) => r.id === rawInvoiceData.prescriptionId) ||
          consultations.find((c) => c.id === rawInvoiceData.prescriptionId)
        : undefined;
      const medMap = new Map(medicines.map((m) => [m.id, m]));
      const batchesByMed = new Map<string, MedicineBatch[]>();
      for (const it of rawInvoiceData.items) {
        if (!batchesByMed.has(it.medicineId)) {
          batchesByMed.set(
            it.medicineId,
            medicineBatches.filter((b) => b.medicineId === it.medicineId)
          );
        }
      }

      const bundle = processDirectOrRxItems({
        livePatient: localPatient,
        liveRx,
        medMap,
        batchesByMed,
      });

      const batchMap = new Map(bundle.updatedBatches.map((b) => [b.id, b]));
      const medUpdateMap = new Map(bundle.updatedMeds.map((m) => [m.id, m]));
      setMedicines((prev) => prev.map((m) => medUpdateMap.get(m.id) || m));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => batchMap.get(b.id) || b);
        const missing = bundle.updatedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
      if (bundle.movements.length > 0) {
        setStockMovements((prev) => [...bundle.movements, ...prev]);
      }
      if (bundle.dispensingDoc) {
        setDispensings((prev) => [bundle.dispensingDoc!, ...prev]);
      }
      if (bundle.rxValidation && liveRx) {
        setPrescriptions((prev) =>
          prev.map((rx) =>
            rx.id === liveRx.id
              ? {
                  ...rx,
                  dispensedQtyByItem: bundle.rxValidation!.nextDispensedQtyByItem,
                  dispensingStatus: bundle.rxValidation!.nextDispensingStatus,
                  lastDispensedAt: nowIso,
                  lastDispensedByUid: currentUser?.uid || currentUser?.id,
                  lastDispensedByName: currentUser?.name,
                }
              : rx
          )
        );
      }
      setInvoices((prev) => [bundle.invoiceDoc, ...prev]);
      if (bundle.paymentDoc) {
        setPayments((prev) => [bundle.paymentDoc!, ...prev]);
      }
      if (rawInvoiceData.diagnosticOrderId) {
        const linkedDiagOrder = diagnosticOrders.find(
          (o) => o.id === rawInvoiceData.diagnosticOrderId
        );
        if (!linkedDiagOrder) {
          throw new Error('Referenced diagnostic order was not found.');
        }
        setDiagnosticOrders((prev) =>
          prev.map((o) =>
            o.id === linkedDiagOrder.id
              ? {
                  ...o,
                  billingStatus: 'Billed',
                  billedInvoiceId: bundle.invoiceDoc.id,
                  billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (rawInvoiceData.imagingOrderId) {
        const linkedImgOrder = imagingOrders.find(
          (o) => o.id === rawInvoiceData.imagingOrderId
        );
        if (!linkedImgOrder) {
          throw new Error('Referenced imaging order was not found.');
        }
        setImagingOrders((prev) =>
          prev.map((o) =>
            o.id === linkedImgOrder.id
              ? {
                  ...o,
                  billingStatus: 'Billed',
                  billedInvoiceId: bundle.invoiceDoc.id,
                  billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (rawInvoiceData.vaccinationRecordId) {
        const linkedVacRec = vaccinationRecords.find(
          (v) => v.id === rawInvoiceData.vaccinationRecordId
        );
        if (!linkedVacRec) {
          throw new Error('Referenced vaccination record was not found.');
        }
        if (linkedVacRec.billingStatus === 'Billed' && linkedVacRec.billedInvoiceId) {
          throw new Error(
            `Vaccination ${linkedVacRec.vaccinationNumber} is already billed under ${linkedVacRec.billedInvoiceNumber || linkedVacRec.billedInvoiceId}.`
          );
        }
        setVaccinationRecords((prev) =>
          prev.map((v) =>
            v.id === linkedVacRec.id
              ? {
                  ...v,
                  billingStatus: 'Billed',
                  billedInvoiceId: bundle.invoiceDoc.id,
                  billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
                  updatedAt: nowIso,
                }
              : v
          )
        );
      }

      await logAction(
        'INVOICE_GENERATED',
        'Billing',
        `Created invoice ${bundle.invoiceDoc.invoiceNumber} (Billed: ₹${bundle.invoiceDoc.grandTotal.toFixed(2)}, Paid: ₹${fromPaise(paidPaise).toFixed(2)}) for ${bundle.invoiceDoc.patientName}`,
        currentUser?.name,
        {
          targetId: bundle.invoiceDoc.invoiceNumber,
          metadata: { grandTotal: bundle.invoiceDoc.grandTotal, status: derivedStatus },
        }
      );
      return bundle.invoiceDoc;
    }

    // Live Firestore atomic invoice + FEFO stock deduction transaction
    const uniqueMedIds = Array.from(new Set(rawInvoiceData.items.map((it) => it.medicineId)));
    const batchCandidatesByMed = new Map<string, string[]>();
    if (!rawInvoiceData.dispensingId && uniqueMedIds.length > 0) {
      await Promise.all(
        uniqueMedIds.map(async (medId) => {
          const snap = await getDocs(
            query(collection(db, 'medicineBatches'), where('medicineId', '==', medId))
          );
          batchCandidatesByMed.set(
            medId,
            Array.from(new Set([...snap.docs.map((d) => d.id), `bat-${medId}-primary`]))
          );
        })
      );
    }

    let committedInvoice: Invoice | null = null;
    let committedPayment: PaymentRecord | null = null;
    let committedDispensing: DispensingRecord | null = null;
    let committedLinkedDispId: string | undefined;
    let committedMovements: StockMovementRecord[] = [];
    let committedUpdatedBatches: MedicineBatch[] = [];
    let committedUpdatedMeds: Medicine[] = [];
    let committedRxPatch: Partial<PrescriptionRecord> | null = null;
    let wasIdempotentHit = false;

    try {
      await runTransaction(db, async (tx) => {
        committedInvoice = null;
        committedPayment = null;
        committedDispensing = null;
        committedLinkedDispId = undefined;
        committedMovements = [];
        committedUpdatedBatches = [];
        committedUpdatedMeds = [];
        committedRxPatch = null;
        wasIdempotentHit = false;

        // 1. Idempotency read FIRST
        const invRef = doc(db, 'invoices', invId);
        const existingInvSnap = await tx.get(invRef);
        if (existingInvSnap.exists()) {
          const existingInv = existingInvSnap.data() as Invoice;
          if (!idempotencyKey) {
            throw new Error(`Invoice ${invId} already exists.`);
          }
          if (existingInv.patientId !== resolvedPatientDocId) {
            throw new Error('Duplicate idempotency key belongs to a different invoice request.');
          }
          committedInvoice = existingInv;
          wasIdempotentHit = true;
          return;
        }

        // 2. Read patient
        const patSnap = await tx.get(doc(db, 'patients', resolvedPatientDocId));
        if (!patSnap.exists()) {
          throw new Error('Referenced patient record does not exist.');
        }
        const livePatient = patSnap.data() as Patient;
        if (livePatient.status === 'Archived') {
          throw new Error(
            `Cannot bill Archived patient ${livePatient.name} (${livePatient.patientId}). Reactivate the patient profile first.`
          );
        }

        // Case A: Billing an already-dispensed DispensingRecord (zero duplicate stock deduction)
        if (rawInvoiceData.dispensingId) {
          const linkedDispRef = doc(db, 'dispensings', rawInvoiceData.dispensingId);
          const linkedDispSnap = await tx.get(linkedDispRef);
          if (!linkedDispSnap.exists()) {
            throw new Error('Referenced dispensing record was not found in Firestore.');
          }
          const linkedDisp = linkedDispSnap.data() as DispensingRecord;
          if (linkedDisp.status !== 'Dispensed') {
            throw new Error('Cannot bill a reversed dispensing record.');
          }
          if (linkedDisp.billingStatus === 'Billed' && linkedDisp.invoiceId) {
            throw new Error(
              `Dispensing ${linkedDisp.dispenseNumber} is already billed under invoice ${linkedDisp.invoiceNumber || linkedDisp.invoiceId}.`
            );
          }
          const liveDispBranchCheck = validateBranchBillingConsistency({
            invoiceBranchId: targetBranchId,
            dispensingBranchId: resolveRecordBranchId(linkedDisp.branchId),
            allowCrossBranch: canCrossBranchBill,
          });
          if (!liveDispBranchCheck.valid) {
            throw new Error(liveDispBranchCheck.reason || 'Dispensing branch mismatch.');
          }

          const invoiceDoc: Invoice = omitUndefined({
            ...rawInvoiceData,
            id: invId,
            invoiceNumber: invNumberStr,
            date: today,
            time: timeStr,
            patientId: livePatient.id,
            patientName: livePatient.name,
            paidAmount: fromPaise(paidPaise),
            refundedAmount: 0,
            paymentStatus: derivedStatus,
            status: 'Active',
            branchId: targetBranchId,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          });
          const paymentDoc = buildInvoicePayment(invoiceDoc);

          tx.set(invRef, invoiceDoc);
          if (paymentDoc) {
            tx.set(doc(db, 'payments', paymentDoc.id), paymentDoc);
          }
          tx.update(linkedDispRef, {
            billingStatus: 'Billed',
            invoiceId: invoiceDoc.id,
            invoiceNumber: invoiceDoc.invoiceNumber,
          });

          committedInvoice = invoiceDoc;
          committedPayment = paymentDoc;
          committedLinkedDispId = linkedDisp.id;
          return;
        }

        // Case B: Direct sale, diagnostic_only, imaging_only, or Rx-linked billing with atomic FEFO stock deduction
        let liveDiagOrder: DiagnosticOrder | undefined;
        if (rawInvoiceData.diagnosticOrderId) {
          const diagSnap = await tx.get(
            doc(db, 'diagnosticOrders', rawInvoiceData.diagnosticOrderId)
          );
          if (!diagSnap.exists()) {
            throw new Error('Referenced diagnostic order was not found in Firestore.');
          }
          liveDiagOrder = diagSnap.data() as DiagnosticOrder;
          const liveDiagCheck = validateDiagnosticOrderForBilling({
            order: liveDiagOrder,
            existingInvoices: invoices,
            billingBranchId: targetBranchId,
            allowCrossBranch: canCrossBranchBill,
          });
          if (!liveDiagCheck.valid) {
            throw new Error(liveDiagCheck.reason || 'Diagnostic order cannot be billed.');
          }
        }

        let liveImgOrder: ImagingOrder | undefined;
        if (rawInvoiceData.imagingOrderId) {
          const imgSnap = await tx.get(
            doc(db, 'imagingOrders', rawInvoiceData.imagingOrderId)
          );
          if (!imgSnap.exists()) {
            throw new Error('Referenced imaging order was not found in Firestore.');
          }
          liveImgOrder = imgSnap.data() as ImagingOrder;
          const liveImgCheck = validateImagingOrderForBilling({
            order: liveImgOrder,
            existingInvoices: invoices,
            billingBranchId: targetBranchId,
            allowCrossBranch: canCrossBranchBill,
          });
          if (!liveImgCheck.valid) {
            throw new Error(liveImgCheck.reason || 'Imaging order cannot be billed.');
          }
        }

        let liveVacRec: VaccinationRecord | undefined;
        if (rawInvoiceData.vaccinationRecordId) {
          const vacSnap = await tx.get(
            doc(db, 'vaccinationRecords', rawInvoiceData.vaccinationRecordId)
          );
          if (!vacSnap.exists()) {
            throw new Error('Referenced vaccination record was not found in Firestore.');
          }
          liveVacRec = vacSnap.data() as VaccinationRecord;
          if (liveVacRec.status === 'Cancelled') {
            throw new Error('Cannot generate a bill for a cancelled vaccination record.');
          }
          if (liveVacRec.billingStatus === 'Billed' && liveVacRec.billedInvoiceId) {
            throw new Error(
              `Vaccination ${liveVacRec.vaccinationNumber} is already billed under ${liveVacRec.billedInvoiceNumber || liveVacRec.billedInvoiceId}.`
            );
          }
        }

        let liveRx: PrescriptionRecord | undefined;
        if (rawInvoiceData.prescriptionId) {
          const rxSnap = await tx.get(doc(db, 'prescriptions', rawInvoiceData.prescriptionId));
          if (!rxSnap.exists()) {
            throw new Error('Referenced prescription record was not found in Firestore.');
          }
          liveRx = rxSnap.data() as PrescriptionRecord;
        }

        const medMap = new Map<string, Medicine>();
        const batchesByMed = new Map<string, MedicineBatch[]>();
        for (const medId of uniqueMedIds) {
          const mSnap = await tx.get(doc(db, 'medicines', medId));
          if (!mSnap.exists()) {
            throw new Error(`Referenced medicine '${medId}' no longer exists in pharmacy stock.`);
          }
          medMap.set(medId, mSnap.data() as Medicine);

          const candIds = batchCandidatesByMed.get(medId) || [`bat-${medId}-primary`];
          const bSnaps = await Promise.all(
            candIds.map((bid) => tx.get(doc(db, 'medicineBatches', bid)))
          );
          const list: MedicineBatch[] = [];
          for (const bs of bSnaps) {
            if (bs.exists()) list.push(bs.data() as MedicineBatch);
          }
          batchesByMed.set(medId, list);
        }

        const bundle = processDirectOrRxItems({
          livePatient,
          liveRx,
          medMap,
          batchesByMed,
        });

        // All writes after reads
        for (const b of bundle.updatedBatches) {
          tx.set(doc(db, 'medicineBatches', b.id), omitUndefined(b));
        }
        for (const m of bundle.updatedMeds) {
          tx.update(doc(db, 'medicines', m.id), {
            stock: m.stock,
            batchNumber: m.batchNumber,
            expiryDate: m.expiryDate,
          });
        }
        if (bundle.dispensingDoc) {
          tx.set(doc(db, 'dispensings', bundle.dispensingDoc.id), bundle.dispensingDoc);
        }
        for (const mov of bundle.movements) {
          tx.set(doc(db, 'stockMovements', mov.id), mov);
        }
        if (bundle.rxValidation && liveRx) {
          const rxPatch = {
            dispensedQtyByItem: bundle.rxValidation.nextDispensedQtyByItem,
            dispensingStatus: bundle.rxValidation.nextDispensingStatus,
            lastDispensedAt: nowIso,
            lastDispensedByUid: firebaseUser.uid,
            lastDispensedByName: currentUser?.name || 'Clinic Staff',
          };
          tx.update(doc(db, 'prescriptions', liveRx.id), rxPatch);
          committedRxPatch = rxPatch;
        }
        if (liveDiagOrder) {
          tx.update(doc(db, 'diagnosticOrders', liveDiagOrder.id), {
            billingStatus: 'Billed',
            billedInvoiceId: bundle.invoiceDoc.id,
            billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
            updatedAt: nowIso,
          });
        }
        if (liveImgOrder) {
          tx.update(doc(db, 'imagingOrders', liveImgOrder.id), {
            billingStatus: 'Billed',
            billedInvoiceId: bundle.invoiceDoc.id,
            billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
            updatedAt: nowIso,
          });
        }
        if (liveVacRec) {
          tx.update(doc(db, 'vaccinationRecords', liveVacRec.id), {
            billingStatus: 'Billed',
            billedInvoiceId: bundle.invoiceDoc.id,
            billedInvoiceNumber: bundle.invoiceDoc.invoiceNumber,
            updatedAt: nowIso,
          });
        }
        tx.set(invRef, bundle.invoiceDoc);
        if (bundle.paymentDoc) {
          tx.set(doc(db, 'payments', bundle.paymentDoc.id), bundle.paymentDoc);
        }

        committedInvoice = bundle.invoiceDoc;
        committedPayment = bundle.paymentDoc;
        committedDispensing = bundle.dispensingDoc;
        committedMovements = bundle.movements;
        committedUpdatedBatches = bundle.updatedBatches;
        committedUpdatedMeds = bundle.updatedMeds;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Invoice and stock deduction were rolled back.');
      }
      throw error;
    }

    if (!committedInvoice) {
      throw new Error('Invoice transaction failed without creating an invoice.');
    }
    const finalInv = committedInvoice as Invoice;

    if (!wasIdempotentHit) {
      if (committedUpdatedMeds.length > 0) {
        const medMap = new Map(committedUpdatedMeds.map((m) => [m.id, m]));
        setMedicines((prev) => prev.map((m) => medMap.get(m.id) || m));
      }
      if (committedUpdatedBatches.length > 0) {
        const batchMap = new Map(committedUpdatedBatches.map((b) => [b.id, b]));
        setMedicineBatches((prev) => {
          const mapped = prev.map((b) => batchMap.get(b.id) || b);
          const missing = committedUpdatedBatches.filter(
            (b) => !prev.some((x) => x.id === b.id)
          );
          return missing.length > 0 ? [...missing, ...mapped] : mapped;
        });
      }
      if (committedMovements.length > 0) {
        setStockMovements((prev) => [...committedMovements, ...prev]);
      }
      if (committedDispensing) {
        const savedDisp = committedDispensing as DispensingRecord;
        setDispensings((prev) =>
          prev.some((d) => d.id === savedDisp.id) ? prev : [savedDisp, ...prev]
        );
      }
      if (committedLinkedDispId) {
        setDispensings((prev) =>
          prev.map((d) =>
            d.id === committedLinkedDispId
              ? {
                  ...d,
                  billingStatus: 'Billed',
                  invoiceId: finalInv.id,
                  invoiceNumber: finalInv.invoiceNumber,
                }
              : d
          )
        );
      }
      if (committedRxPatch && rawInvoiceData.prescriptionId) {
        setPrescriptions((prev) =>
          prev.map((rx) =>
            rx.id === rawInvoiceData.prescriptionId ? { ...rx, ...committedRxPatch } : rx
          )
        );
      }
      setInvoices((prev) =>
        prev.some((i) => i.id === finalInv.id) ? prev : [finalInv, ...prev]
      );
      if (finalInv.diagnosticOrderId) {
        setDiagnosticOrders((prev) =>
          prev.map((o) =>
            o.id === finalInv.diagnosticOrderId
              ? {
                  ...o,
                  billingStatus: 'Billed',
                  billedInvoiceId: finalInv.id,
                  billedInvoiceNumber: finalInv.invoiceNumber,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (finalInv.imagingOrderId) {
        setImagingOrders((prev) =>
          prev.map((o) =>
            o.id === finalInv.imagingOrderId
              ? {
                  ...o,
                  billingStatus: 'Billed',
                  billedInvoiceId: finalInv.id,
                  billedInvoiceNumber: finalInv.invoiceNumber,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (finalInv.vaccinationRecordId) {
        setVaccinationRecords((prev) =>
          prev.map((v) =>
            v.id === finalInv.vaccinationRecordId
              ? {
                  ...v,
                  billingStatus: 'Billed',
                  billedInvoiceId: finalInv.id,
                  billedInvoiceNumber: finalInv.invoiceNumber,
                  updatedAt: nowIso,
                }
              : v
          )
        );
      }
      if (committedPayment) {
        const savedPay = committedPayment as PaymentRecord;
        setPayments((prev) =>
          prev.some((p) => p.id === savedPay.id) ? prev : [savedPay, ...prev]
        );
      }

      if (derivedStatus === 'Pending' || derivedStatus === 'Partial') {
        createNotification({
          recipientRoles: ['Admin', 'Accountant', 'Receptionist'],
          title: 'Outstanding Patient Invoice',
          message: `Invoice ${finalInv.invoiceNumber} has ${derivedStatus.toLowerCase()} balance due.`,
          type: 'outstanding_invoice',
          category: 'finance',
          relatedRecordId: finalInv.invoiceNumber,
          actionModule: 'salesBilling',
        }).catch(() => {});
      }

      for (const updatedMed of committedUpdatedMeds) {
        if (updatedMed.stock <= updatedMed.reorderLevel) {
          createNotification({
            recipientRoles: ['Admin', 'Pharmacist'],
            title: 'Low Medicine Stock Alert',
            message: `${updatedMed.name} is at ${updatedMed.stock} unit(s) (Min reorder: ${updatedMed.reorderLevel}).`,
            type: 'low_stock',
            category: 'inventory',
            relatedRecordId: updatedMed.id,
            actionModule: 'pharmacy',
            priority: 'high',
          }).catch(() => {});
        }
      }

      await logAction(
        'INVOICE_GENERATED',
        'Billing',
        `Created invoice ${finalInv.invoiceNumber} (Billed: ₹${finalInv.grandTotal.toFixed(2)}, Paid: ₹${fromPaise(paidPaise).toFixed(2)}) for ${finalInv.patientName}`,
        currentUser?.name,
        {
          targetId: finalInv.invoiceNumber,
          metadata: { grandTotal: finalInv.grandTotal, status: derivedStatus },
        }
      );
    }

    return finalInv;
  };

  const cancelInvoice = async (invoiceId: string, reason: string): Promise<void> => {
    assertOnlineForLiveWrite('cancel an invoice');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Accountant') {
      await logAccessDenied('salesBilling', 'approve', invoiceId);
      throw new Error('Only Admin or Accountant can cancel an issued invoice.');
    }
    const target = invoices.find((i) => i.id === invoiceId);
    if (!target) throw new Error('Invoice not found.');
    if (isCancelledInvoice(target)) {
      throw new Error('Invoice is already cancelled.');
    }

    const today = getClinicToday();
    const nowIso = new Date().toISOString();
    const cleanReason = reason.trim() || 'Administrative void';

    const buildReversalForInvoice = (args: {
      liveInv: Invoice;
      medMap: Map<string, Medicine>;
      batchMap: Map<string, MedicineBatch>;
    }) => {
      const { liveInv, medMap, batchMap } = args;
      if (isCancelledInvoice(liveInv)) {
        throw new Error('Invoice is already cancelled.');
      }
      const paidPaise = getInvoicePaidPaise(liveInv, payments);
      const netPaidPaise = Math.max(0, paidPaise - toPaise(liveInv.refundedAmount || 0));
      if (netPaidPaise > 0) {
        throw new Error('Refund collected payments before cancelling this invoice.');
      }

      const workingMeds = new Map<string, Medicine>(
        Array.from(medMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const workingBatches = new Map<string, MedicineBatch>(
        Array.from(batchMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const touchedBatches = new Map<string, MedicineBatch>();
      const touchedMeds = new Map<string, Medicine>();
      const movements: StockMovementRecord[] = [];

      for (let idx = 0; idx < liveInv.items.length; idx += 1) {
        const item = liveInv.items[idx];
        const alreadyReturned = Math.max(0, Number(liveInv.returnedQtyByItem?.[String(idx)] || 0));
        const unreturnedQty = Math.max(0, item.quantity - alreadyReturned);
        if (unreturnedQty <= 0) continue;

        const med = workingMeds.get(item.medicineId);
        if (!med) continue;

        const allocations =
          item.batchAllocations && item.batchAllocations.length > 0
            ? item.batchAllocations
            : [
                {
                  batchId: item.batchId || `bat-${item.medicineId}-primary`,
                  batchNumber: item.batch,
                  expiryDate: item.expiryDate || med.expiryDate,
                  quantity: item.quantity,
                },
              ];

        let remainingToProcess = unreturnedQty;
        for (const alloc of allocations) {
          if (remainingToProcess <= 0) break;
          const qtyForLot = Math.min(alloc.quantity, remainingToProcess);
          if (qtyForLot <= 0) continue;
          remainingToProcess -= qtyForLot;

          const lotExpiry = alloc.expiryDate || med.expiryDate;
          const isUnexpired = daysBetweenIso(today, lotExpiry) >= 0;

          if (isUnexpired) {
            const existingBatch = workingBatches.get(alloc.batchId);
            const prevBatchStock = existingBatch?.stock ?? 0;
            const updatedBatch: MedicineBatch = existingBatch
              ? { ...existingBatch, stock: prevBatchStock + qtyForLot }
              : {
                  id: alloc.batchId,
                  medicineId: med.id,
                  medicineName: med.name,
                  batchNumber: alloc.batchNumber,
                  expiryDate: lotExpiry,
                  mrp: med.mrp,
                  sellingPrice: med.sellingPrice,
                  purchasePrice: med.purchasePrice,
                  stock: qtyForLot,
                  unit: med.unit,
                  rackLocation: med.rackLocation,
                  receivedDate: today,
                };
            workingBatches.set(updatedBatch.id, updatedBatch);
            touchedBatches.set(updatedBatch.id, updatedBatch);

            const nextMed: Medicine = { ...med, stock: med.stock + qtyForLot };
            workingMeds.set(med.id, nextMed);
            touchedMeds.set(med.id, nextMed);

            movements.push(
              omitUndefined({
                id: `mov-cancel-${liveInv.id}-${idx}-${alloc.batchId}`,
                medicineId: med.id,
                medicineName: med.name,
                batchId: alloc.batchId,
                batchNumber: alloc.batchNumber,
                expiryDate: lotExpiry,
                type: 'CANCELLATION_RESTOCK',
                quantityDelta: qtyForLot,
                previousStock: prevBatchStock,
                newStock: updatedBatch.stock,
                referenceType: 'Invoice',
                referenceId: liveInv.id,
                reason: `Invoice ${liveInv.invoiceNumber} cancelled: ${cleanReason}`,
                performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
                performedByName: currentUser?.name || 'Finance Staff',
                performedByRole: currentUser?.role,
                createdAt: nowIso,
              })
            );
          } else {
            movements.push(
              omitUndefined({
                id: `mov-cancel-q-${liveInv.id}-${idx}-${alloc.batchId}`,
                medicineId: med.id,
                medicineName: med.name,
                batchId: alloc.batchId,
                batchNumber: alloc.batchNumber,
                expiryDate: lotExpiry,
                type: 'CANCELLATION_QUARANTINE',
                quantityDelta: 0,
                previousStock: workingBatches.get(alloc.batchId)?.stock ?? 0,
                newStock: workingBatches.get(alloc.batchId)?.stock ?? 0,
                referenceType: 'Invoice',
                referenceId: liveInv.id,
                reason: `Expired lot quarantined on invoice ${liveInv.invoiceNumber} cancellation (qty ${qtyForLot})`,
                performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
                performedByName: currentUser?.name || 'Finance Staff',
                performedByRole: currentUser?.role,
                createdAt: nowIso,
              })
            );
          }
        }
      }

      return {
        updatedBatches: Array.from(touchedBatches.values()),
        updatedMeds: Array.from(touchedMeds.values()),
        movements,
      };
    };

    if (isDemoMode || !firebaseUser) {
      const medMap = new Map(medicines.map((m) => [m.id, m]));
      const batchMap = new Map(medicineBatches.map((b) => [b.id, b]));
      const res = buildReversalForInvoice({ liveInv: target, medMap, batchMap });

      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === invoiceId ? { ...inv, status: 'Cancelled', paymentStatus: 'Cancelled' } : inv
        )
      );
      if (target.dispensingId) {
        setDispensings((prev) =>
          prev.map((d) => (d.id === target.dispensingId ? { ...d, status: 'Reversed' } : d))
        );
      }
      if (target.diagnosticOrderId) {
        setDiagnosticOrders((prev) =>
          prev.map((o) =>
            o.id === target.diagnosticOrderId
              ? {
                  ...o,
                  billingStatus: 'Unbilled',
                  billedInvoiceId: undefined,
                  billedInvoiceNumber: undefined,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (target.imagingOrderId) {
        setImagingOrders((prev) =>
          prev.map((o) =>
            o.id === target.imagingOrderId
              ? {
                  ...o,
                  billingStatus: 'Unbilled',
                  billedInvoiceId: undefined,
                  billedInvoiceNumber: undefined,
                  updatedAt: nowIso,
                }
              : o
          )
        );
      }
      if (target.vaccinationRecordId) {
        setVaccinationRecords((prev) =>
          prev.map((v) =>
            v.id === target.vaccinationRecordId
              ? {
                  ...v,
                  billingStatus: 'Cancelled',
                  billedInvoiceId: undefined,
                  billedInvoiceNumber: undefined,
                  updatedAt: nowIso,
                }
              : v
          )
        );
      }
      if (res.updatedMeds.length > 0) {
        const upMedMap = new Map(res.updatedMeds.map((m) => [m.id, m]));
        setMedicines((prev) => prev.map((m) => upMedMap.get(m.id) || m));
      }
      if (res.updatedBatches.length > 0) {
        const upBatchMap = new Map(res.updatedBatches.map((b) => [b.id, b]));
        setMedicineBatches((prev) => {
          const mapped = prev.map((b) => upBatchMap.get(b.id) || b);
          const missing = res.updatedBatches.filter((b) => !prev.some((x) => x.id === b.id));
          return missing.length > 0 ? [...missing, ...mapped] : mapped;
        });
      }
      if (res.movements.length > 0) {
        setStockMovements((prev) => [...res.movements, ...prev]);
      }

      await logAction(
        'INVOICE_CANCELLED',
        'Billing',
        `Cancelled invoice ${target.invoiceNumber}. Reason: ${cleanReason}`,
        currentUser?.name,
        { targetId: target.invoiceNumber, reason: cleanReason }
      );
      return;
    }

    const medIds = Array.from(new Set(target.items.map((it) => it.medicineId)));
    const batchIds = new Set<string>();
    for (const it of target.items) {
      batchIds.add(it.batchId || `bat-${it.medicineId}-primary`);
      if (it.batchAllocations) {
        for (const a of it.batchAllocations) batchIds.add(a.batchId);
      }
    }

    let committedMeds: Medicine[] = [];
    let committedBatches: MedicineBatch[] = [];
    let committedMovements: StockMovementRecord[] = [];
    let linkedDispensingId: string | undefined;
    let linkedDiagnosticOrderId: string | undefined;
    let linkedImagingOrderId: string | undefined;
    let linkedVaccinationRecordId: string | undefined;

    try {
      await runTransaction(db, async (tx) => {
        committedMeds = [];
        committedBatches = [];
        committedMovements = [];
        linkedDispensingId = undefined;
        linkedDiagnosticOrderId = undefined;
        linkedImagingOrderId = undefined;
        linkedVaccinationRecordId = undefined;

        const invRef = doc(db, 'invoices', invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Invoice not found in Firestore.');
        const liveInv = invSnap.data() as Invoice;

        let liveDispSnap: any = null;
        if (liveInv.dispensingId) {
          liveDispSnap = await tx.get(doc(db, 'dispensings', liveInv.dispensingId));
        }

        let liveDiagOrdSnap: any = null;
        if (liveInv.diagnosticOrderId) {
          liveDiagOrdSnap = await tx.get(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId));
        }

        let liveImgOrdSnap: any = null;
        if (liveInv.imagingOrderId) {
          liveImgOrdSnap = await tx.get(doc(db, 'imagingOrders', liveInv.imagingOrderId));
        }

        let liveVacRecSnap: any = null;
        if (liveInv.vaccinationRecordId) {
          liveVacRecSnap = await tx.get(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId));
        }

        const medSnaps = await Promise.all(medIds.map((id) => tx.get(doc(db, 'medicines', id))));
        const medMap = new Map<string, Medicine>();
        for (const ms of medSnaps) {
          if (ms.exists()) medMap.set(ms.id, ms.data() as Medicine);
        }

        const batchSnaps = await Promise.all(
          Array.from(batchIds).map((id) => tx.get(doc(db, 'medicineBatches', id)))
        );
        const batchMap = new Map<string, MedicineBatch>();
        for (const bs of batchSnaps) {
          if (bs.exists()) batchMap.set(bs.id, bs.data() as MedicineBatch);
        }

        const res = buildReversalForInvoice({ liveInv, medMap, batchMap });

        // All writes after reads
        tx.update(invRef, {
          status: 'Cancelled',
          paymentStatus: 'Cancelled',
        });
        if (liveInv.dispensingId && liveDispSnap?.exists()) {
          tx.update(doc(db, 'dispensings', liveInv.dispensingId), { status: 'Reversed' });
          linkedDispensingId = liveInv.dispensingId;
        }
        if (liveInv.diagnosticOrderId && liveDiagOrdSnap?.exists()) {
          tx.update(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId), {
            billingStatus: 'Unbilled',
            billedInvoiceId: '',
            billedInvoiceNumber: '',
            updatedAt: nowIso,
          });
          linkedDiagnosticOrderId = liveInv.diagnosticOrderId;
        }
        if (liveInv.imagingOrderId && liveImgOrdSnap?.exists()) {
          tx.update(doc(db, 'imagingOrders', liveInv.imagingOrderId), {
            billingStatus: 'Unbilled',
            billedInvoiceId: '',
            billedInvoiceNumber: '',
            updatedAt: nowIso,
          });
          linkedImagingOrderId = liveInv.imagingOrderId;
        }
        if (liveInv.vaccinationRecordId && liveVacRecSnap?.exists()) {
          tx.update(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId), {
            billingStatus: 'Cancelled',
            billedInvoiceId: '',
            billedInvoiceNumber: '',
            updatedAt: nowIso,
          });
          linkedVaccinationRecordId = liveInv.vaccinationRecordId;
        }
        for (const b of res.updatedBatches) {
          tx.set(doc(db, 'medicineBatches', b.id), omitUndefined(b));
        }
        for (const m of res.updatedMeds) {
          tx.update(doc(db, 'medicines', m.id), { stock: m.stock });
        }
        for (const mov of res.movements) {
          tx.set(doc(db, 'stockMovements', mov.id), mov);
        }

        committedMeds = res.updatedMeds;
        committedBatches = res.updatedBatches;
        committedMovements = res.movements;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Invoice cancellation was rolled back.');
      }
      throw error;
    }

    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === invoiceId ? { ...inv, status: 'Cancelled', paymentStatus: 'Cancelled' } : inv
      )
    );
    if (linkedDispensingId) {
      setDispensings((prev) =>
        prev.map((d) => (d.id === linkedDispensingId ? { ...d, status: 'Reversed' } : d))
      );
    }
    if (linkedDiagnosticOrderId) {
      setDiagnosticOrders((prev) =>
        prev.map((o) =>
          o.id === linkedDiagnosticOrderId
            ? {
                ...o,
                billingStatus: 'Unbilled',
                billedInvoiceId: undefined,
                billedInvoiceNumber: undefined,
                updatedAt: nowIso,
              }
            : o
        )
      );
    }
    if (linkedImagingOrderId) {
      setImagingOrders((prev) =>
        prev.map((o) =>
          o.id === linkedImagingOrderId
            ? {
                ...o,
                billingStatus: 'Unbilled',
                billedInvoiceId: undefined,
                billedInvoiceNumber: undefined,
                updatedAt: nowIso,
              }
            : o
        )
      );
    }
    if (linkedVaccinationRecordId) {
      setVaccinationRecords((prev) =>
        prev.map((v) =>
          v.id === linkedVaccinationRecordId
            ? {
                ...v,
                billingStatus: 'Cancelled',
                billedInvoiceId: undefined,
                billedInvoiceNumber: undefined,
                updatedAt: nowIso,
              }
            : v
        )
      );
    }
    if (committedMeds.length > 0) {
      const mMap = new Map(committedMeds.map((m) => [m.id, m]));
      setMedicines((prev) => prev.map((m) => mMap.get(m.id) || m));
    }
    if (committedBatches.length > 0) {
      const bMap = new Map(committedBatches.map((b) => [b.id, b]));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => bMap.get(b.id) || b);
        const missing = committedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
    }
    if (committedMovements.length > 0) {
      setStockMovements((prev) => [...committedMovements, ...prev]);
    }

    await logAction(
      'INVOICE_CANCELLED',
      'Billing',
      `Cancelled invoice ${target.invoiceNumber}. Reason: ${cleanReason}`,
      currentUser?.name,
      { targetId: target.invoiceNumber, reason: cleanReason }
    );
  };

  const recordInvoicePayment = async (
    invoiceId: string,
    amount: number,
    paymentMode: Exclude<PaymentMode, 'Pending'>,
    transactionRef?: string,
    collectedBy?: string,
    notes?: string,
    idempotencyKey?: string
  ): Promise<PaymentRecord> => {
    assertOnlineForLiveWrite('record a payment');
    if (
      currentUser?.role !== 'Admin' &&
      currentUser?.role !== 'Accountant' &&
      currentUser?.role !== 'Receptionist' &&
      currentUser?.role !== 'Pharmacist'
    ) {
      await logAccessDenied('salesBilling', 'create', invoiceId);
      throw new Error('Unauthorized role for collecting invoice payments.');
    }

    const payId = buildDeterministicPharmacyDocId(idempotencyKey, 'pay');
    const today = getClinicToday();
    const timeStr = formatTime(new Date());
    const collector = collectedBy || currentUser?.name || 'Clinic Staff';

    if (isDemoMode || !firebaseUser) {
      if (idempotencyKey) {
        const existingPay = payments.find((p) => p.id === payId);
        if (existingPay) {
          if (existingPay.invoiceId !== invoiceId) {
            throw new Error('Duplicate payment idempotency key belongs to a different invoice.');
          }
          return existingPay;
        }
      }
      const inv = invoices.find((i) => i.id === invoiceId);
      if (!inv) throw new Error('Invoice not found.');
      if (isCancelledInvoice(inv)) {
        throw new Error('Cannot collect payment against a cancelled invoice.');
      }

      const existingPaidPaise = getInvoicePaidPaise(inv, payments);
      const grandTotalPaise = toPaise(inv.grandTotal);
      const remainingPaise = Math.max(0, grandTotalPaise - existingPaidPaise);
      const payPaise = Math.min(remainingPaise, toPaise(amount));

      if (payPaise <= 0) {
        throw new Error('Payment amount must be greater than ₹0.00 and not exceed outstanding balance.');
      }

      const newTotalPaidPaise = existingPaidPaise + payPaise;
      const newStatus: Invoice['paymentStatus'] =
        newTotalPaidPaise >= grandTotalPaise ? 'Paid' : 'Partial';

      const newPayment: PaymentRecord = omitUndefined({
        id: payId,
        paymentId: `RCPT-2026-${501 + payments.length}`,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        patientId: inv.patientId,
        patientName: inv.patientName,
        amount: fromPaise(payPaise),
        paymentMode,
        paymentStatus: newStatus,
        transactionRef:
          transactionRef?.trim() ||
          `${paymentMode.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-6)}`,
        timestamp: `${today} ${timeStr}`,
        date: today,
        collectedBy: collector,
        verificationStatus: 'Recorded',
        branchId: inv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
        notes: notes?.trim() || undefined,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });

      setPayments((prev) => [newPayment, ...prev]);
      setInvoices((prev) =>
        prev.map((item) =>
          item.id === invoiceId
            ? {
                ...item,
                paidAmount: fromPaise(newTotalPaidPaise),
                paymentStatus: newStatus,
                paymentMode: item.paymentMode === 'Pending' ? paymentMode : item.paymentMode,
              }
            : item
        )
      );

      await logAction(
        'PAYMENT_COLLECTED',
        'Billing',
        `Collected ₹${fromPaise(payPaise).toFixed(2)} via ${paymentMode} for ${inv.invoiceNumber} (${newStatus})`,
        currentUser?.name,
        {
          targetId: newPayment.paymentId,
          metadata: { invoiceNumber: inv.invoiceNumber, amount: newPayment.amount },
        }
      );
      return newPayment;
    }

    let committedPayment: PaymentRecord | null = null;
    let committedInvoicePaid = 0;
    let committedInvoiceStatus: Invoice['paymentStatus'] = 'Partial';
    let wasIdempotentHit = false;

    try {
      await runTransaction(db, async (tx) => {
        committedPayment = null;
        committedInvoicePaid = 0;
        committedInvoiceStatus = 'Partial';
        wasIdempotentHit = false;

        const payRef = doc(db, 'payments', payId);
        const paySnap = await tx.get(payRef);
        if (paySnap.exists()) {
          const existingPay = paySnap.data() as PaymentRecord;
          if (!idempotencyKey) {
            throw new Error(`Payment record ${payId} already exists.`);
          }
          if (existingPay.invoiceId !== invoiceId) {
            throw new Error('Duplicate payment idempotency key belongs to a different invoice.');
          }
          committedPayment = existingPay;
          wasIdempotentHit = true;
          return;
        }

        const invRef = doc(db, 'invoices', invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Invoice not found.');
        const liveInv = invSnap.data() as Invoice;
        if (isCancelledInvoice(liveInv)) {
          throw new Error('Cannot collect payment against a cancelled invoice.');
        }

        const existingPaidPaise = toPaise(liveInv.paidAmount || 0);
        const grandTotalPaise = toPaise(liveInv.grandTotal);
        const remainingPaise = Math.max(0, grandTotalPaise - existingPaidPaise);
        const payPaise = Math.min(remainingPaise, toPaise(amount));

        if (payPaise <= 0) {
          throw new Error(
            'Payment amount must be greater than ₹0.00 and not exceed outstanding balance.'
          );
        }

        const newTotalPaidPaise = existingPaidPaise + payPaise;
        const newStatus: Invoice['paymentStatus'] =
          newTotalPaidPaise >= grandTotalPaise ? 'Paid' : 'Partial';

        const newPayment: PaymentRecord = omitUndefined({
          id: payId,
          paymentId: `RCPT-2026-${501 + payments.length}`,
          invoiceId: liveInv.id,
          invoiceNumber: liveInv.invoiceNumber,
          patientId: liveInv.patientId,
          patientName: liveInv.patientName,
          amount: fromPaise(payPaise),
          paymentMode,
          paymentStatus: newStatus,
          transactionRef:
            transactionRef?.trim() ||
            `${paymentMode.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-6)}`,
          timestamp: `${today} ${timeStr}`,
          date: today,
          collectedBy: collector,
          verificationStatus: 'Recorded',
          branchId: liveInv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
          notes: notes?.trim() || undefined,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        });

        tx.set(payRef, newPayment);
        tx.update(invRef, {
          paidAmount: fromPaise(newTotalPaidPaise),
          paymentStatus: newStatus,
          ...(liveInv.paymentMode === 'Pending' ? { paymentMode } : {}),
        });

        committedPayment = newPayment;
        committedInvoicePaid = fromPaise(newTotalPaidPaise);
        committedInvoiceStatus = newStatus;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Payment was not recorded.');
      }
      throw error;
    }

    if (!committedPayment) {
      throw new Error('Payment transaction did not complete.');
    }
    const finalPayment = committedPayment as PaymentRecord;

    if (!wasIdempotentHit) {
      setPayments((prev) =>
        prev.some((p) => p.id === finalPayment.id) ? prev : [finalPayment, ...prev]
      );
      setInvoices((prev) =>
        prev.map((item) =>
          item.id === invoiceId
            ? {
                ...item,
                paidAmount: committedInvoicePaid,
                paymentStatus: committedInvoiceStatus,
                paymentMode: item.paymentMode === 'Pending' ? paymentMode : item.paymentMode,
              }
            : item
        )
      );

      await logAction(
        'PAYMENT_COLLECTED',
        'Billing',
        `Collected ₹${finalPayment.amount.toFixed(2)} via ${paymentMode} for ${finalPayment.invoiceNumber} (${committedInvoiceStatus})`,
        currentUser?.name,
        {
          targetId: finalPayment.paymentId,
          metadata: { invoiceNumber: finalPayment.invoiceNumber, amount: finalPayment.amount },
        }
      );
    }

    return finalPayment;
  };

  const createBillingRefund: DataContextType['createBillingRefund'] = async (
    data,
    autoApprove = false
  ) => {
    assertOnlineForLiveWrite('process a billing refund');
    if (
      currentUser?.role !== 'Admin' &&
      currentUser?.role !== 'Accountant' &&
      currentUser?.role !== 'Receptionist' &&
      currentUser?.role !== 'Pharmacist'
    ) {
      await logAccessDenied('salesBilling', 'create', data.invoiceId);
      throw new Error('Unauthorized role for creating a refund or medicine return.');
    }

    const { returnItems: reqReturnItems, idempotencyKey, ...rawRefund } = data;
    const refundId = buildDeterministicPharmacyDocId(idempotencyKey, 'ref');
    const today = getClinicToday();
    const nowIso = new Date().toISOString();
    const canAutoApprove =
      autoApprove && (currentUser?.role === 'Admin' || currentUser?.role === 'Accountant');

    const applyApprovedReturnStock = (args: {
      liveInv: Invoice;
      normalizedItems: MedicineReturnItem[];
      medMap: Map<string, Medicine>;
      batchMap: Map<string, MedicineBatch>;
      refId: string;
      refNumber: string;
    }) => {
      const { liveInv, normalizedItems, medMap, batchMap, refId, refNumber } = args;
      const workingMeds = new Map<string, Medicine>(
        Array.from(medMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const workingBatches = new Map<string, MedicineBatch>(
        Array.from(batchMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const touchedBatches = new Map<string, MedicineBatch>();
      const touchedMeds = new Map<string, Medicine>();
      const movements: StockMovementRecord[] = [];

      for (let i = 0; i < normalizedItems.length; i += 1) {
        const ri = normalizedItems[i];
        const med = workingMeds.get(ri.medicineId);
        if (!med) continue;

        const targetBatchId = ri.batchId || `bat-${med.id}-primary`;
        const existingBatch = workingBatches.get(targetBatchId);
        const prevBatchStock = existingBatch?.stock ?? med.stock;

        if (ri.restockEligible) {
          const updatedBatch: MedicineBatch = existingBatch
            ? { ...existingBatch, stock: existingBatch.stock + ri.quantity }
            : {
                id: targetBatchId,
                medicineId: med.id,
                medicineName: med.name,
                batchNumber: ri.batchNumber || med.batchNumber,
                expiryDate: ri.expiryDate || med.expiryDate,
                mrp: med.mrp,
                sellingPrice: med.sellingPrice,
                purchasePrice: med.purchasePrice,
                stock: ri.quantity,
                unit: med.unit,
                rackLocation: med.rackLocation,
                receivedDate: today,
                branchId: liveInv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
              };
          workingBatches.set(updatedBatch.id, updatedBatch);
          touchedBatches.set(updatedBatch.id, updatedBatch);

          const nextMed: Medicine = { ...med, stock: med.stock + ri.quantity };
          workingMeds.set(med.id, nextMed);
          touchedMeds.set(med.id, nextMed);

          movements.push(
            omitUndefined({
              id: `mov-ret-${refId}-${i}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: updatedBatch.id,
              batchNumber: updatedBatch.batchNumber,
              expiryDate: updatedBatch.expiryDate,
              type: 'RETURN_RESTOCK',
              quantityDelta: ri.quantity,
              previousStock: prevBatchStock,
              newStock: updatedBatch.stock,
              referenceType: 'Refund',
              referenceId: refId,
              reason: `Medicine return restocked (${refNumber} / ${liveInv.invoiceNumber})`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: currentUser?.name || 'Finance Staff',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
              branchId: liveInv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
            })
          );
        } else {
          movements.push(
            omitUndefined({
              id: `mov-retq-${refId}-${i}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: targetBatchId,
              batchNumber: ri.batchNumber || med.batchNumber,
              expiryDate: ri.expiryDate || med.expiryDate,
              type: 'RETURN_QUARANTINE',
              quantityDelta: 0,
              previousStock: prevBatchStock,
              newStock: prevBatchStock,
              referenceType: 'Refund',
              referenceId: refId,
              reason: `Returned medicine quarantined (${ri.condition}) - not restocked (${refNumber})`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: currentUser?.name || 'Finance Staff',
              performedByRole: currentUser?.role,
              createdAt: nowIso,
              branchId: liveInv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
            })
          );
        }
      }

      return {
        updatedBatches: Array.from(touchedBatches.values()),
        updatedMeds: Array.from(touchedMeds.values()),
        movements,
      };
    };

    if (isDemoMode || !firebaseUser) {
      if (idempotencyKey) {
        const existingRef = refunds.find((r) => r.id === refundId);
        if (existingRef) {
          if (existingRef.invoiceId !== rawRefund.invoiceId) {
            throw new Error('Duplicate refund idempotency key belongs to a different invoice.');
          }
          return existingRef;
        }
      }

      const inv = invoices.find((i) => i.id === rawRefund.invoiceId);
      if (!inv) throw new Error('Referenced invoice not found.');
      const existingForInv = refunds.filter((r) => r.invoiceId === inv.id);
      const paidPaise = getInvoicePaidPaise(inv, payments);

      const retVal = validateMedicineReturnAndReversal({
        invoice: inv,
        existingRefundsForInvoice: existingForInv,
        requestedReturnItems: reqReturnItems || [],
        requestedRefundAmount: rawRefund.amount,
        paidPaise,
        todayIso: today,
        clinicSettings,
      });

      const refundNumber = `CRN-2026-${String(refunds.length + 1).padStart(3, '0')}`;
      const newRefund: BillingRefund = omitUndefined({
        ...rawRefund,
        id: refundId,
        refundNumber,
        date: today,
        status: canAutoApprove ? 'Approved' : 'Pending',
        approvedBy: canAutoApprove ? rawRefund.createdBy : undefined,
        verificationStatus: 'Recorded',
        branchId: inv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
        returnItems:
          retVal.normalizedReturnItems.length > 0 ? retVal.normalizedReturnItems : undefined,
        restockApplied: canAutoApprove && retVal.normalizedReturnItems.length > 0,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      });

      setRefunds((prev) => [newRefund, ...prev]);

      if (canAutoApprove) {
        const updatedRefunded = fromPaise(
          toPaise(inv.refundedAmount || 0) + toPaise(newRefund.amount)
        );
        setInvoices((prev) =>
          prev.map((item) =>
            item.id === inv.id
              ? {
                  ...item,
                  refundedAmount: updatedRefunded,
                  returnedQtyByItem:
                    retVal.normalizedReturnItems.length > 0
                      ? retVal.nextReturnedQtyByItem
                      : item.returnedQtyByItem,
                }
              : item
          )
        );
        if (inv.diagnosticOrderId && toPaise(updatedRefunded) >= toPaise(inv.grandTotal)) {
          setDiagnosticOrders((prev) =>
            prev.map((o) =>
              o.id === inv.diagnosticOrderId
                ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
                : o
            )
          );
        }
        if (inv.imagingOrderId && toPaise(updatedRefunded) >= toPaise(inv.grandTotal)) {
          setImagingOrders((prev) =>
            prev.map((o) =>
              o.id === inv.imagingOrderId
                ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
                : o
            )
          );
        }
        if (inv.vaccinationRecordId && toPaise(updatedRefunded) >= toPaise(inv.grandTotal)) {
          setVaccinationRecords((prev) =>
            prev.map((v) =>
              v.id === inv.vaccinationRecordId
                ? { ...v, billingStatus: 'Refunded', updatedAt: nowIso }
                : v
            )
          );
        }
        if (retVal.normalizedReturnItems.length > 0) {
          const medMap = new Map(medicines.map((m) => [m.id, m]));
          const batchMap = new Map(medicineBatches.map((b) => [b.id, b]));
          const stockRes = applyApprovedReturnStock({
            liveInv: inv,
            normalizedItems: retVal.normalizedReturnItems,
            medMap,
            batchMap,
            refId: newRefund.id,
            refNumber: newRefund.refundNumber,
          });
          if (stockRes.updatedMeds.length > 0) {
            const umMap = new Map(stockRes.updatedMeds.map((m) => [m.id, m]));
            setMedicines((prev) => prev.map((m) => umMap.get(m.id) || m));
          }
          if (stockRes.updatedBatches.length > 0) {
            const ubMap = new Map(stockRes.updatedBatches.map((b) => [b.id, b]));
            setMedicineBatches((prev) => {
              const mapped = prev.map((b) => ubMap.get(b.id) || b);
              const missing = stockRes.updatedBatches.filter(
                (b) => !prev.some((x) => x.id === b.id)
              );
              return missing.length > 0 ? [...missing, ...mapped] : mapped;
            });
          }
          if (stockRes.movements.length > 0) {
            setStockMovements((prev) => [...stockRes.movements, ...prev]);
          }
        }
      }

      await logAction(
        canAutoApprove ? 'REFUND_APPROVED' : 'REFUND_REQUESTED',
        'Billing',
        `${newRefund.refundNumber} (₹${newRefund.amount.toFixed(2)}) for ${newRefund.invoiceNumber}`,
        currentUser?.name,
        {
          targetId: newRefund.refundNumber,
          metadata: {
            amount: newRefund.amount,
            returnCount: retVal.normalizedReturnItems.length,
          },
        }
      );
      return newRefund;
    }

    // Live Firestore atomic refund + optional restock transaction
    const existingRefsSnap = await getDocs(
      query(collection(db, 'refunds'), where('invoiceId', '==', rawRefund.invoiceId))
    );
    const existingRefIds = existingRefsSnap.docs.map((d) => d.id);

    const invPreview = invoices.find((i) => i.id === rawRefund.invoiceId);
    const targetMedIds = new Set<string>();
    const targetBatchIds = new Set<string>();
    if (canAutoApprove && reqReturnItems && invPreview) {
      for (const reqIt of reqReturnItems) {
        const invIt = invPreview.items[reqIt.invoiceItemIndex];
        if (invIt) {
          targetMedIds.add(invIt.medicineId);
          targetBatchIds.add(invIt.batchId || `bat-${invIt.medicineId}-primary`);
        }
      }
    }

    let committedRefund: BillingRefund | null = null;
    let committedReturnedQty: Record<string, number> | undefined;
    let committedRefundedAmount: number | undefined;
    let committedMeds: Medicine[] = [];
    let committedBatches: MedicineBatch[] = [];
    let committedMovements: StockMovementRecord[] = [];
    let committedRefundedDiagOrderId: string | undefined;
    let committedRefundedImgOrderId: string | undefined;
    let committedRefundedVacRecId: string | undefined;
    let wasIdempotentHit = false;

    try {
      await runTransaction(db, async (tx) => {
        committedRefund = null;
        committedReturnedQty = undefined;
        committedRefundedAmount = undefined;
        committedMeds = [];
        committedBatches = [];
        committedMovements = [];
        committedRefundedDiagOrderId = undefined;
        committedRefundedImgOrderId = undefined;
        committedRefundedVacRecId = undefined;
        wasIdempotentHit = false;

        // 1. Idempotency check FIRST
        const refDocRef = doc(db, 'refunds', refundId);
        const existingRefSnap = await tx.get(refDocRef);
        if (existingRefSnap.exists()) {
          const existingRef = existingRefSnap.data() as BillingRefund;
          if (!idempotencyKey) {
            throw new Error(`Refund record ${refundId} already exists.`);
          }
          if (existingRef.invoiceId !== rawRefund.invoiceId) {
            throw new Error('Duplicate refund idempotency key belongs to a different invoice.');
          }
          committedRefund = existingRef;
          wasIdempotentHit = true;
          return;
        }

        // 2. Read invoice & existing invoice refunds
        const invRef = doc(db, 'invoices', rawRefund.invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Referenced invoice not found.');
        const liveInv = invSnap.data() as Invoice;

        let liveDiagOrdSnap: any = null;
        if (canAutoApprove && liveInv.diagnosticOrderId) {
          liveDiagOrdSnap = await tx.get(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId));
        }
        let liveImgOrdSnap: any = null;
        if (canAutoApprove && liveInv.imagingOrderId) {
          liveImgOrdSnap = await tx.get(doc(db, 'imagingOrders', liveInv.imagingOrderId));
        }
        let liveVacRecSnap: any = null;
        if (canAutoApprove && liveInv.vaccinationRecordId) {
          liveVacRecSnap = await tx.get(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId));
        }

        const existingRefundSnaps = await Promise.all(
          existingRefIds.map((rid) => tx.get(doc(db, 'refunds', rid)))
        );
        const existingForInv: BillingRefund[] = [];
        for (const rs of existingRefundSnaps) {
          if (rs.exists()) existingForInv.push(rs.data() as BillingRefund);
        }

        // 3. Read medicines & batches BEFORE writes if auto-approving with return items
        const medMap = new Map<string, Medicine>();
        const batchMap = new Map<string, MedicineBatch>();
        if (canAutoApprove && reqReturnItems && reqReturnItems.length > 0) {
          const allMedIds = new Set<string>(targetMedIds);
          const allBatchIds = new Set<string>(targetBatchIds);
          for (const reqIt of reqReturnItems) {
            const invIt = liveInv.items[reqIt.invoiceItemIndex];
            if (invIt) {
              allMedIds.add(invIt.medicineId);
              allBatchIds.add(invIt.batchId || `bat-${invIt.medicineId}-primary`);
            }
          }
          const medSnaps = await Promise.all(
            Array.from(allMedIds).map((id) => tx.get(doc(db, 'medicines', id)))
          );
          for (const ms of medSnaps) {
            if (ms.exists()) medMap.set(ms.id, ms.data() as Medicine);
          }
          const batchSnaps = await Promise.all(
            Array.from(allBatchIds).map((id) => tx.get(doc(db, 'medicineBatches', id)))
          );
          for (const bs of batchSnaps) {
            if (bs.exists()) batchMap.set(bs.id, bs.data() as MedicineBatch);
          }
        }

        const paidPaise = toPaise(liveInv.paidAmount || 0);
        const retVal = validateMedicineReturnAndReversal({
          invoice: liveInv,
          existingRefundsForInvoice: existingForInv,
          requestedReturnItems: reqReturnItems || [],
          requestedRefundAmount: rawRefund.amount,
          paidPaise,
          todayIso: today,
          clinicSettings,
        });

        const refundNumber = `CRN-2026-${String(refunds.length + 1).padStart(3, '0')}`;
        const newRefund: BillingRefund = omitUndefined({
          ...rawRefund,
          id: refundId,
          refundNumber,
          date: today,
          status: canAutoApprove ? 'Approved' : 'Pending',
          approvedBy: canAutoApprove ? rawRefund.createdBy : undefined,
          verificationStatus: 'Recorded',
          branchId: liveInv.branchId || activeBranchId || DEFAULT_BRANCH_ID,
          returnItems:
            retVal.normalizedReturnItems.length > 0 ? retVal.normalizedReturnItems : undefined,
          restockApplied: canAutoApprove && retVal.normalizedReturnItems.length > 0,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        });

        // All writes after reads
        tx.set(refDocRef, newRefund);

        if (canAutoApprove) {
          const updatedRefundedPaise =
            toPaise(liveInv.refundedAmount || 0) + toPaise(newRefund.amount);
          const updatedRefunded = fromPaise(updatedRefundedPaise);
          const invPatch: Record<string, any> = { refundedAmount: updatedRefunded };
          if (retVal.normalizedReturnItems.length > 0) {
            invPatch.returnedQtyByItem = retVal.nextReturnedQtyByItem;
            committedReturnedQty = retVal.nextReturnedQtyByItem;
          }
          tx.update(invRef, invPatch);
          committedRefundedAmount = updatedRefunded;
          if (
            liveInv.diagnosticOrderId &&
            liveDiagOrdSnap?.exists() &&
            updatedRefundedPaise >= toPaise(liveInv.grandTotal)
          ) {
            tx.update(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId), {
              billingStatus: 'Refunded',
              updatedAt: nowIso,
            });
            committedRefundedDiagOrderId = liveInv.diagnosticOrderId;
          }
          if (
            liveInv.imagingOrderId &&
            liveImgOrdSnap?.exists() &&
            updatedRefundedPaise >= toPaise(liveInv.grandTotal)
          ) {
            tx.update(doc(db, 'imagingOrders', liveInv.imagingOrderId), {
              billingStatus: 'Refunded',
              updatedAt: nowIso,
            });
            committedRefundedImgOrderId = liveInv.imagingOrderId;
          }
          if (
            liveInv.vaccinationRecordId &&
            liveVacRecSnap?.exists() &&
            updatedRefundedPaise >= toPaise(liveInv.grandTotal)
          ) {
            tx.update(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId), {
              billingStatus: 'Refunded',
              updatedAt: nowIso,
            });
            committedRefundedVacRecId = liveInv.vaccinationRecordId;
          }

          if (retVal.normalizedReturnItems.length > 0) {
            const stockRes = applyApprovedReturnStock({
              liveInv,
              normalizedItems: retVal.normalizedReturnItems,
              medMap,
              batchMap,
              refId: newRefund.id,
              refNumber: newRefund.refundNumber,
            });
            for (const b of stockRes.updatedBatches) {
              tx.set(doc(db, 'medicineBatches', b.id), omitUndefined(b));
            }
            for (const m of stockRes.updatedMeds) {
              tx.update(doc(db, 'medicines', m.id), { stock: m.stock });
            }
            for (const mov of stockRes.movements) {
              tx.set(doc(db, 'stockMovements', mov.id), mov);
            }
            committedMeds = stockRes.updatedMeds;
            committedBatches = stockRes.updatedBatches;
            committedMovements = stockRes.movements;
          }
        }

        committedRefund = newRefund;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Refund request was not saved.');
      }
      throw error;
    }

    if (!committedRefund) {
      throw new Error('Refund transaction did not complete.');
    }
    const finalRefund = committedRefund as BillingRefund;

    if (!wasIdempotentHit) {
      setRefunds((prev) =>
        prev.some((r) => r.id === finalRefund.id) ? prev : [finalRefund, ...prev]
      );
      if (committedRefundedAmount !== undefined) {
        setInvoices((prev) =>
          prev.map((item) =>
            item.id === finalRefund.invoiceId
              ? {
                  ...item,
                  refundedAmount: committedRefundedAmount,
                  ...(committedReturnedQty ? { returnedQtyByItem: committedReturnedQty } : {}),
                }
              : item
          )
        );
      }
      if (committedRefundedDiagOrderId) {
        setDiagnosticOrders((prev) =>
          prev.map((o) =>
            o.id === committedRefundedDiagOrderId
              ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
              : o
          )
        );
      }
      if (committedRefundedImgOrderId) {
        setImagingOrders((prev) =>
          prev.map((o) =>
            o.id === committedRefundedImgOrderId
              ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
              : o
          )
        );
      }
      if (committedRefundedVacRecId) {
        setVaccinationRecords((prev) =>
          prev.map((v) =>
            v.id === committedRefundedVacRecId
              ? { ...v, billingStatus: 'Refunded', updatedAt: nowIso }
              : v
          )
        );
      }
      if (committedMeds.length > 0) {
        const mMap = new Map(committedMeds.map((m) => [m.id, m]));
        setMedicines((prev) => prev.map((m) => mMap.get(m.id) || m));
      }
      if (committedBatches.length > 0) {
        const bMap = new Map(committedBatches.map((b) => [b.id, b]));
        setMedicineBatches((prev) => {
          const mapped = prev.map((b) => bMap.get(b.id) || b);
          const missing = committedBatches.filter((b) => !prev.some((x) => x.id === b.id));
          return missing.length > 0 ? [...missing, ...mapped] : mapped;
        });
      }
      if (committedMovements.length > 0) {
        setStockMovements((prev) => [...committedMovements, ...prev]);
      }

      await logAction(
        canAutoApprove ? 'REFUND_APPROVED' : 'REFUND_REQUESTED',
        'Billing',
        `${finalRefund.refundNumber} (₹${finalRefund.amount.toFixed(2)}) for ${finalRefund.invoiceNumber}`,
        currentUser?.name,
        {
          targetId: finalRefund.refundNumber,
          metadata: {
            amount: finalRefund.amount,
            returnCount: finalRefund.returnItems?.length || 0,
          },
        }
      );
    }

    return finalRefund;
  };

  const reviewBillingRefund = async (
    refundId: string,
    decision: 'Approved' | 'Rejected',
    actorName: string,
    notes?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('review a billing refund');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Accountant') {
      await logAccessDenied('salesBilling', 'approve', refundId);
      throw new Error('Only Admin or Accountant can approve or reject refund requests.');
    }

    const target = refunds.find((r) => r.id === refundId);
    if (!target || target.status !== 'Pending') return;

    const today = getClinicToday();
    const nowIso = new Date().toISOString();

    const applyReviewRestock = (args: {
      liveRefund: BillingRefund;
      liveInv: Invoice;
      medMap: Map<string, Medicine>;
      batchMap: Map<string, MedicineBatch>;
    }) => {
      const { liveRefund, liveInv, medMap, batchMap } = args;
      const workingMeds = new Map<string, Medicine>(
        Array.from(medMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const workingBatches = new Map<string, MedicineBatch>(
        Array.from(batchMap.entries()).map(([k, v]) => [k, { ...v }])
      );
      const touchedBatches = new Map<string, MedicineBatch>();
      const touchedMeds = new Map<string, Medicine>();
      const movements: StockMovementRecord[] = [];
      const nextReturnedQtyByItem: Record<string, number> = {
        ...(liveInv.returnedQtyByItem || {}),
      };

      const rItems = liveRefund.returnItems || [];
      for (let i = 0; i < rItems.length; i += 1) {
        const ri = rItems[i];
        const key = String(ri.invoiceItemIndex);
        nextReturnedQtyByItem[key] = (nextReturnedQtyByItem[key] || 0) + ri.quantity;

        const invItem = liveInv.items[ri.invoiceItemIndex];
        if (invItem && nextReturnedQtyByItem[key] > invItem.quantity) {
          throw new Error(
            `Cannot approve return for ${ri.medicineName}: cumulative returned qty (${nextReturnedQtyByItem[key]}) exceeds billed qty (${invItem.quantity}).`
          );
        }

        const med = workingMeds.get(ri.medicineId);
        if (!med) continue;
        const targetBatchId = ri.batchId || `bat-${med.id}-primary`;
        const existingBatch = workingBatches.get(targetBatchId);
        const prevBatchStock = existingBatch?.stock ?? med.stock;

        const canRestock = evaluateReturnItemResaleEligibility({
          condition: ri.condition,
          expiryDate: ri.expiryDate,
          todayIso: today,
          clinicSettings,
        });

        if (canRestock) {
          const updatedBatch: MedicineBatch = existingBatch
            ? { ...existingBatch, stock: existingBatch.stock + ri.quantity }
            : {
                id: targetBatchId,
                medicineId: med.id,
                medicineName: med.name,
                batchNumber: ri.batchNumber || med.batchNumber,
                expiryDate: ri.expiryDate || med.expiryDate,
                mrp: med.mrp,
                sellingPrice: med.sellingPrice,
                purchasePrice: med.purchasePrice,
                stock: ri.quantity,
                unit: med.unit,
                rackLocation: med.rackLocation,
                receivedDate: today,
              };
          workingBatches.set(updatedBatch.id, updatedBatch);
          touchedBatches.set(updatedBatch.id, updatedBatch);

          const nextMed: Medicine = { ...med, stock: med.stock + ri.quantity };
          workingMeds.set(med.id, nextMed);
          touchedMeds.set(med.id, nextMed);

          movements.push(
            omitUndefined({
              id: `mov-ret-${liveRefund.id}-${i}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: updatedBatch.id,
              batchNumber: updatedBatch.batchNumber,
              expiryDate: updatedBatch.expiryDate,
              type: 'RETURN_RESTOCK',
              quantityDelta: ri.quantity,
              previousStock: prevBatchStock,
              newStock: updatedBatch.stock,
              referenceType: 'Refund',
              referenceId: liveRefund.id,
              reason: `Approved return restock (${liveRefund.refundNumber})`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: actorName,
              performedByRole: currentUser?.role,
              createdAt: nowIso,
            })
          );
        } else {
          movements.push(
            omitUndefined({
              id: `mov-retq-${liveRefund.id}-${i}`,
              medicineId: med.id,
              medicineName: med.name,
              batchId: targetBatchId,
              batchNumber: ri.batchNumber || med.batchNumber,
              expiryDate: ri.expiryDate || med.expiryDate,
              type: 'RETURN_QUARANTINE',
              quantityDelta: 0,
              previousStock: prevBatchStock,
              newStock: prevBatchStock,
              referenceType: 'Refund',
              referenceId: liveRefund.id,
              reason: `Approved return quarantined (${ri.condition}) - not restocked (${liveRefund.refundNumber})`,
              performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
              performedByName: actorName,
              performedByRole: currentUser?.role,
              createdAt: nowIso,
            })
          );
        }
      }

      return {
        nextReturnedQtyByItem,
        updatedBatches: Array.from(touchedBatches.values()),
        updatedMeds: Array.from(touchedMeds.values()),
        movements,
      };
    };

    if (isDemoMode || !firebaseUser) {
      if (decision === 'Approved') {
        const inv = invoices.find((i) => i.id === target.invoiceId);
        if (!inv) throw new Error('Referenced invoice not found.');
        const updatedRefunded = fromPaise(
          toPaise(inv.refundedAmount || 0) + toPaise(target.amount)
        );
        const medMap = new Map(medicines.map((m) => [m.id, m]));
        const batchMap = new Map(medicineBatches.map((b) => [b.id, b]));
        const stockRes = applyReviewRestock({
          liveRefund: target,
          liveInv: inv,
          medMap,
          batchMap,
        });

        setInvoices((prev) =>
          prev.map((i) =>
            i.id === target.invoiceId
              ? {
                  ...i,
                  refundedAmount: updatedRefunded,
                  ...(target.returnItems?.length
                    ? { returnedQtyByItem: stockRes.nextReturnedQtyByItem }
                    : {}),
                }
              : i
          )
        );
        if (inv.diagnosticOrderId && toPaise(updatedRefunded) >= toPaise(inv.grandTotal)) {
          setDiagnosticOrders((prev) =>
            prev.map((o) =>
              o.id === inv.diagnosticOrderId
                ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
                : o
            )
          );
        }
        if (inv.imagingOrderId && toPaise(updatedRefunded) >= toPaise(inv.grandTotal)) {
          setImagingOrders((prev) =>
            prev.map((o) =>
              o.id === inv.imagingOrderId
                ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
                : o
            )
          );
        }
        if (stockRes.updatedMeds.length > 0) {
          const mMap = new Map(stockRes.updatedMeds.map((m) => [m.id, m]));
          setMedicines((prev) => prev.map((m) => mMap.get(m.id) || m));
        }
        if (stockRes.updatedBatches.length > 0) {
          const bMap = new Map(stockRes.updatedBatches.map((b) => [b.id, b]));
          setMedicineBatches((prev) => {
            const mapped = prev.map((b) => bMap.get(b.id) || b);
            const missing = stockRes.updatedBatches.filter(
              (b) => !prev.some((x) => x.id === b.id)
            );
            return missing.length > 0 ? [...missing, ...mapped] : mapped;
          });
        }
        if (stockRes.movements.length > 0) {
          setStockMovements((prev) => [...stockRes.movements, ...prev]);
        }
      }

      setRefunds((prev) =>
        prev.map((r) =>
          r.id === refundId
            ? {
                ...r,
                status: decision,
                approvedBy: actorName,
                notes: notes || r.notes,
                restockApplied: decision === 'Approved' && Boolean(target.returnItems?.length),
              }
            : r
        )
      );

      await logAction(
        `REFUND_${decision.toUpperCase()}`,
        'Billing',
        `${decision} refund ${target.refundNumber} (₹${target.amount.toFixed(2)}) by ${actorName}`,
        currentUser?.name,
        { targetId: target.refundNumber, metadata: { amount: target.amount, decision } }
      );
      return;
    }

    const rItems = target.returnItems || [];
    const medIds = Array.from(new Set(rItems.map((ri) => ri.medicineId)));
    const batchIds = Array.from(
      new Set(rItems.map((ri) => ri.batchId || `bat-${ri.medicineId}-primary`))
    );

    let committedRefundedAmount: number | undefined;
    let committedReturnedQty: Record<string, number> | undefined;
    let committedMeds: Medicine[] = [];
    let committedBatches: MedicineBatch[] = [];
    let committedMovements: StockMovementRecord[] = [];
    let committedRestockApplied = false;
    let committedReviewedDiagOrderId: string | undefined;
    let committedReviewedImgOrderId: string | undefined;
    let committedReviewedVacRecId: string | undefined;

    try {
      await runTransaction(db, async (tx) => {
        committedRefundedAmount = undefined;
        committedReturnedQty = undefined;
        committedMeds = [];
        committedBatches = [];
        committedMovements = [];
        committedRestockApplied = false;
        committedReviewedDiagOrderId = undefined;
        committedReviewedImgOrderId = undefined;
        committedReviewedVacRecId = undefined;

        const refRef = doc(db, 'refunds', refundId);
        const refSnap = await tx.get(refRef);
        if (!refSnap.exists()) throw new Error('Refund request not found in Firestore.');
        const liveRefund = refSnap.data() as BillingRefund;
        if (liveRefund.status !== 'Pending') {
          throw new Error(`Refund ${liveRefund.refundNumber} has already been ${liveRefund.status.toLowerCase()}.`);
        }

        if (decision === 'Rejected') {
          tx.update(refRef, {
            status: 'Rejected',
            approvedBy: actorName,
            ...(notes ? { notes } : {}),
          });
          return;
        }

        const invRef = doc(db, 'invoices', liveRefund.invoiceId);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Referenced invoice not found.');
        const liveInv = invSnap.data() as Invoice;
        if (isCancelledInvoice(liveInv)) {
          throw new Error('Cannot approve refund on a cancelled invoice.');
        }

        let liveDiagOrdSnap: any = null;
        if (liveInv.diagnosticOrderId) {
          liveDiagOrdSnap = await tx.get(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId));
        }
        let liveImgOrdSnap: any = null;
        if (liveInv.imagingOrderId) {
          liveImgOrdSnap = await tx.get(doc(db, 'imagingOrders', liveInv.imagingOrderId));
        }
        let liveVacRecSnap: any = null;
        if (liveInv.vaccinationRecordId) {
          liveVacRecSnap = await tx.get(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId));
        }

        const paidPaise = toPaise(liveInv.paidAmount || 0);
        const alreadyRefundedPaise = toPaise(liveInv.refundedAmount || 0);
        const reqPaise = toPaise(liveRefund.amount);
        if (alreadyRefundedPaise + reqPaise > paidPaise) {
          throw new Error('Refund approval exceeds remaining collected invoice payment.');
        }

        const medSnaps = await Promise.all(medIds.map((id) => tx.get(doc(db, 'medicines', id))));
        const medMap = new Map<string, Medicine>();
        for (const ms of medSnaps) {
          if (ms.exists()) medMap.set(ms.id, ms.data() as Medicine);
        }
        const batchSnaps = await Promise.all(
          batchIds.map((id) => tx.get(doc(db, 'medicineBatches', id)))
        );
        const batchMap = new Map<string, MedicineBatch>();
        for (const bs of batchSnaps) {
          if (bs.exists()) batchMap.set(bs.id, bs.data() as MedicineBatch);
        }

        const stockRes = applyReviewRestock({
          liveRefund,
          liveInv,
          medMap,
          batchMap,
        });

        const updatedRefundedPaise = alreadyRefundedPaise + reqPaise;
        const updatedRefunded = fromPaise(updatedRefundedPaise);
        const restockApplied = Boolean(liveRefund.returnItems?.length);

        tx.update(refRef, {
          status: 'Approved',
          approvedBy: actorName,
          restockApplied,
          ...(notes ? { notes } : {}),
        });
        tx.update(invRef, {
          refundedAmount: updatedRefunded,
          ...(liveRefund.returnItems?.length
            ? { returnedQtyByItem: stockRes.nextReturnedQtyByItem }
            : {}),
        });
        if (
          liveInv.diagnosticOrderId &&
          liveDiagOrdSnap?.exists() &&
          updatedRefundedPaise >= toPaise(liveInv.grandTotal)
        ) {
          tx.update(doc(db, 'diagnosticOrders', liveInv.diagnosticOrderId), {
            billingStatus: 'Refunded',
            updatedAt: nowIso,
          });
          committedReviewedDiagOrderId = liveInv.diagnosticOrderId;
        }
        if (
          liveInv.imagingOrderId &&
          liveImgOrdSnap?.exists() &&
          updatedRefundedPaise >= toPaise(liveInv.grandTotal)
        ) {
          tx.update(doc(db, 'imagingOrders', liveInv.imagingOrderId), {
            billingStatus: 'Refunded',
            updatedAt: nowIso,
          });
          committedReviewedImgOrderId = liveInv.imagingOrderId;
        }
        if (
          liveInv.vaccinationRecordId &&
          liveVacRecSnap?.exists() &&
          updatedRefundedPaise >= toPaise(liveInv.grandTotal)
        ) {
          tx.update(doc(db, 'vaccinationRecords', liveInv.vaccinationRecordId), {
            billingStatus: 'Refunded',
            updatedAt: nowIso,
          });
          committedReviewedVacRecId = liveInv.vaccinationRecordId;
        }

        for (const b of stockRes.updatedBatches) {
          tx.set(doc(db, 'medicineBatches', b.id), omitUndefined(b));
        }
        for (const m of stockRes.updatedMeds) {
          tx.update(doc(db, 'medicines', m.id), { stock: m.stock });
        }
        for (const mov of stockRes.movements) {
          tx.set(doc(db, 'stockMovements', mov.id), mov);
        }

        committedRefundedAmount = updatedRefunded;
        if (liveRefund.returnItems?.length) {
          committedReturnedQty = stockRes.nextReturnedQtyByItem;
        }
        committedMeds = stockRes.updatedMeds;
        committedBatches = stockRes.updatedBatches;
        committedMovements = stockRes.movements;
        committedRestockApplied = restockApplied;
      });
      reportConnectivitySuccess();
    } catch (error) {
      reportConnectivityFailure(error);
      if (isLikelyNetworkError(error)) {
        throw new Error('Network connection lost. Refund review was rolled back.');
      }
      throw error;
    }

    setRefunds((prev) =>
      prev.map((r) =>
        r.id === refundId
          ? {
              ...r,
              status: decision,
              approvedBy: actorName,
              notes: notes || r.notes,
              restockApplied: committedRestockApplied,
            }
          : r
      )
    );
    if (committedRefundedAmount !== undefined) {
      setInvoices((prev) =>
        prev.map((i) =>
          i.id === target.invoiceId
            ? {
                ...i,
                refundedAmount: committedRefundedAmount,
                ...(committedReturnedQty ? { returnedQtyByItem: committedReturnedQty } : {}),
              }
            : i
        )
      );
    }
    if (committedReviewedDiagOrderId) {
      setDiagnosticOrders((prev) =>
        prev.map((o) =>
          o.id === committedReviewedDiagOrderId
            ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
            : o
        )
      );
    }
    if (committedReviewedImgOrderId) {
      setImagingOrders((prev) =>
        prev.map((o) =>
          o.id === committedReviewedImgOrderId
            ? { ...o, billingStatus: 'Refunded', updatedAt: nowIso }
            : o
        )
      );
    }
    if (committedReviewedVacRecId) {
      setVaccinationRecords((prev) =>
        prev.map((v) =>
          v.id === committedReviewedVacRecId
            ? { ...v, billingStatus: 'Refunded', updatedAt: nowIso }
            : v
        )
      );
    }
    if (committedMeds.length > 0) {
      const mMap = new Map(committedMeds.map((m) => [m.id, m]));
      setMedicines((prev) => prev.map((m) => mMap.get(m.id) || m));
    }
    if (committedBatches.length > 0) {
      const bMap = new Map(committedBatches.map((b) => [b.id, b]));
      setMedicineBatches((prev) => {
        const mapped = prev.map((b) => bMap.get(b.id) || b);
        const missing = committedBatches.filter((b) => !prev.some((x) => x.id === b.id));
        return missing.length > 0 ? [...missing, ...mapped] : mapped;
      });
    }
    if (committedMovements.length > 0) {
      setStockMovements((prev) => [...committedMovements, ...prev]);
    }

    await logAction(
      `REFUND_${decision.toUpperCase()}`,
      'Billing',
      `${decision} refund ${target.refundNumber} (₹${target.amount.toFixed(2)}) by ${actorName}`,
      currentUser?.name,
      { targetId: target.refundNumber, metadata: { amount: target.amount, decision } }
    );
  };

  const resolveDoctorMeta = (doctorName: string, explicitDoctorId?: string) => {
    const cleanName = doctorName.trim();
    const matched =
      (explicitDoctorId ? doctors.find((d) => d.id === explicitDoctorId) : undefined) ||
      doctors.find((d) => d.name.trim().toLowerCase() === cleanName.toLowerCase());
    return {
      docSetting: matched,
      canonicalDoctorName: matched?.name || cleanName,
      doctorId: matched?.id || explicitDoctorId,
      stableDoctorKey: matched?.id || explicitDoctorId || cleanName,
    };
  };

  const sanitizeFirestoreDocId = (raw: string, prefix: string): string => {
    const clean = raw.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const withPrefix = clean.startsWith(prefix) ? clean : `${prefix}${clean}`;
    return withPrefix.slice(0, 120);
  };

  const bookAppointment = async (
    data: Omit<Appointment, 'id' | 'tokenNumber' | 'status'> & { idempotencyKey?: string }
  ): Promise<Appointment> => {
    assertOnlineForLiveWrite('book an appointment');

    if (!isValidClinicDateString(data.date)) {
      throw new Error('Please choose a valid appointment date (YYYY-MM-DD).');
    }
    const normalizedTime = normalizeAppointmentTime(data.time);
    const startMins = normalizedTime ? parseTimeToMinutes(normalizedTime) : null;
    if (!normalizedTime || startMins === null) {
      throw new Error('Please enter a valid appointment time (e.g. 11:30 AM or 14:30).');
    }

    const targetBranchId = data.branchId || activeBranchId || DEFAULT_BRANCH_ID;
    const targetBranch = branches.find((b) => b.id === targetBranchId);
    if (!targetBranch) {
      throw new Error(`Invalid or unknown clinic branch (${targetBranchId}).`);
    }
    if (!targetBranch.active) {
      throw new Error(`Cannot book appointment at inactive branch (${targetBranch.name}).`);
    }

    const { docSetting, canonicalDoctorName, doctorId, stableDoctorKey } = resolveDoctorMeta(
      data.doctorName,
      data.doctorId
    );

    if (docSetting) {
      const branchCheck = validateAppointmentBranch({
        branch: targetBranch,
        doctor: docSetting,
        date: data.date,
        time: normalizedTime,
        approvedLeaves: leaveRequests,
      });
      if (!branchCheck.valid) {
        throw new Error(branchCheck.reason || 'Doctor or branch schedule validation failed.');
      }
    }

    const docAvail = isDoctorAvailableForAppointment({
      doctorId,
      doctorName: canonicalDoctorName,
      date: data.date,
      time: normalizedTime,
      doctorSchedules: dutySchedules,
      approvedLeaves: leaveRequests,
      clinicDoctors: doctors,
    });
    if (!docAvail.available) {
      throw new Error(docAvail.reason || 'Doctor is not available at the requested date/time.');
    }

    const duration = Math.max(
      5,
      Number(data.durationMinutes) ||
        docSetting?.slotDurationMinutes ||
        clinicSettings.defaultSlotDurationMinutes ||
        15
    );
    const endMins = Math.min(1440, startMins + duration);
    const step = docSetting?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;
    const coveredSlots = getAppointmentCoveredSlots(
      canonicalDoctorName,
      data.date,
      normalizedTime,
      duration,
      step
    );

    const recordId = data.idempotencyKey
      ? sanitizeFirestoreDocId(data.idempotencyKey, 'apt-')
      : `apt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const matchesDoctor = (a: Appointment) =>
      a.doctorName === canonicalDoctorName || (Boolean(doctorId) && a.doctorId === doctorId);

    const legacyIntervalsForDay: DoctorDayScheduleInterval[] = appointments
      .filter((a) => a.id !== recordId && a.date === data.date && matchesDoctor(a) && a.status !== 'Cancelled')
      .map((a): DoctorDayScheduleInterval | null => {
        const sM = parseTimeToMinutes(a.time);
        const dur = Math.max(
          5,
          Number(a.durationMinutes) ||
            docSetting?.slotDurationMinutes ||
            clinicSettings.defaultSlotDurationMinutes ||
            15
        );
        return sM !== null
          ? {
              appointmentId: a.id,
              startMinutes: sM,
              endMinutes: Math.min(1440, sM + dur),
              time: normalizeAppointmentTime(a.time) || a.time,
              status: 'Booked' as const,
            }
          : null;
      })
      .filter((x): x is DoctorDayScheduleInterval => x !== null);

    const existingMaxToken = appointments
      .filter((a) => a.date === data.date && matchesDoctor(a))
      .reduce((max, a) => Math.max(max, Number(a.tokenNumber) || 0), 0);

    let assignedToken = 1;
    let isRetry = false;
    let existingAppointment: Appointment | null = null;
    const nowIso = new Date().toISOString();

    if (firebaseUser && !isDemoMode) {
      try {
        const slotRefs = coveredSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
        const counterId = buildQueueCounterId(stableDoctorKey, data.date);
        const queueCounterRef = doc(db, 'queueCounters', counterId);
        const scheduleId = buildDoctorDayScheduleId(stableDoctorKey, data.date);
        const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);
        const aptRef = doc(db, 'appointments', recordId);

        await runTransaction(db, async (transaction) => {
          // Reset attempt-scoped state in case Firestore retries transaction on contention
          isRetry = false;
          existingAppointment = null;
          assignedToken = 1;

          // --- 1. ALL READS FIRST ---
          const aptSnap = await transaction.get(aptRef);
          if (aptSnap.exists()) {
            const existing = aptSnap.data() as Appointment;
            const isSameRequest = Boolean(
              (data.idempotencyKey && existing.idempotencyKey === data.idempotencyKey) ||
                (existing.patientId === data.patientId &&
                  existing.doctorName === canonicalDoctorName &&
                  existing.date === data.date &&
                  (normalizeAppointmentTime(existing.time) || existing.time) === normalizedTime)
            );

            if (isSameRequest) {
              isRetry = true;
              existingAppointment = existing;
              assignedToken = existing.tokenNumber;
              return; // Idempotent retry: zero counter increment, zero writes
            }
            throw new Error(
              `Appointment record ID ${recordId} already exists for a different booking request.`
            );
          }

          const scheduleSnap = await transaction.get(scheduleRef);
          const slotSnaps = await Promise.all(slotRefs.map((r) => transaction.get(r)));
          const counterSnap = await transaction.get(queueCounterRef);

          // --- 2. VALIDATIONS AFTER READS ---
          const existingIntervals: DoctorDayScheduleInterval[] = scheduleSnap.exists()
            ? ((scheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
                (iv) => iv.status === 'Booked' && iv.appointmentId !== recordId
              )
            : legacyIntervalsForDay;

          const overlappingInterval = existingIntervals.find(
            (iv) => Math.max(startMins, iv.startMinutes) < Math.min(endMins, iv.endMinutes)
          );
          if (overlappingInterval) {
            throw new Error(
              `${canonicalDoctorName} already has a confirmed appointment (${overlappingInterval.time}) overlapping with ${normalizedTime} on ${data.date}. Please pick another time slot.`
            );
          }

          for (const sSnap of slotSnaps) {
            if (sSnap.exists()) {
              const sData = sSnap.data() as AppointmentSlotRecord;
              if (sData?.status === 'Booked' && sData?.appointmentId !== recordId) {
                throw new Error(
                  `${canonicalDoctorName} already has a confirmed appointment covering ${normalizedTime} on ${data.date}. Please pick another time slot.`
                );
              }
            }
          }

          const nextSeq = counterSnap.exists()
            ? Math.max(1, Number(counterSnap.data()?.nextSequence) || 1)
            : Math.max(1, existingMaxToken + 1);
          assignedToken = nextSeq;

          // --- 3. ALL WRITES AFTER ALL READS ---
          transaction.set(
            queueCounterRef,
            omitUndefined({
              id: counterId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: data.date,
              nextSequence: nextSeq + 1,
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          transaction.set(
            scheduleRef,
            omitUndefined({
              id: scheduleId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: data.date,
              bookedIntervals: [
                ...existingIntervals,
                {
                  appointmentId: recordId,
                  startMinutes: startMins,
                  endMinutes: endMins,
                  time: normalizedTime,
                  status: 'Booked' as const,
                },
              ],
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          coveredSlots.forEach((slotObj, idx) => {
            transaction.set(
              slotRefs[idx],
              omitUndefined({
                id: slotObj.slotId,
                doctorId,
                doctorName: canonicalDoctorName,
                date: data.date,
                time: slotObj.time,
                status: 'Booked' as const,
                appointmentId: recordId,
                updatedAt: nowIso,
              })
            );
          });

          const aptPayload: Appointment = omitUndefined({
            ...data,
            id: recordId,
            doctorId,
            doctorName: canonicalDoctorName,
            time: normalizedTime,
            tokenNumber: assignedToken,
            status: 'Scheduled',
            durationMinutes: duration,
            branchId: targetBranchId,
          });
          transaction.set(aptRef, aptPayload);
        });

        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Appointment was not saved to Firestore.');
        }
        if (
          error?.message &&
          (error.message.includes('already has a confirmed appointment') ||
            error.message.includes('already exists for a different booking request'))
        ) {
          throw error;
        }
        throw new Error(error?.message || 'Transaction failed while booking appointment slot.');
      }

      if (isRetry && existingAppointment) {
        const retriedApt = existingAppointment as Appointment;
        setAppointments((prev) =>
          prev.some((a) => a.id === retriedApt.id) ? prev : [...prev, retriedApt]
        );
        return retriedApt;
      }
    } else {
      // In-memory / Demo mode idempotency and interval overlap verification
      if (data.idempotencyKey) {
        const existing = appointments.find((a) => a.idempotencyKey === data.idempotencyKey);
        if (existing) {
          return existing;
        }
      }

      const conflicting = appointments.find((a) => {
        if (a.date !== data.date || !matchesDoctor(a) || a.status === 'Cancelled') {
          return false;
        }
        const existingDur =
          a.durationMinutes ||
          docSetting?.slotDurationMinutes ||
          clinicSettings.defaultSlotDurationMinutes ||
          15;
        return isAppointmentTimeOverlapping(normalizedTime, duration, a.time, existingDur);
      });
      if (conflicting) {
        throw new Error(
          `${canonicalDoctorName} already has a confirmed appointment overlapping with ${normalizedTime} on ${data.date}. Please select another time slot.`
        );
      }
      assignedToken = existingMaxToken + 1;
    }

    const newApt: Appointment = omitUndefined({
      ...data,
      id: recordId,
      doctorId,
      doctorName: canonicalDoctorName,
      time: normalizedTime,
      tokenNumber: assignedToken,
      status: 'Scheduled',
      durationMinutes: duration,
      branchId: targetBranchId,
    });

    setAppointments((prev) =>
      prev.some((a) => a.id === newApt.id) ? prev : [...prev, newApt]
    );
    setAppointmentSlots((prev) => {
      const coveredSet = new Set(coveredSlots.map((s) => s.slotId));
      const nextLocks: AppointmentSlotRecord[] = coveredSlots.map((s) => ({
        id: s.slotId,
        doctorId,
        doctorName: canonicalDoctorName,
        date: data.date,
        time: s.time,
        status: 'Booked',
        appointmentId: recordId,
        updatedAt: nowIso,
      }));
      return [...prev.filter((s) => !coveredSet.has(s.id)), ...nextLocks];
    });

    await logAction(
      'APPOINTMENT_BOOKED',
      'Appointments',
      `Booked Token #${assignedToken} for ${newApt.patientName} with ${newApt.doctorName}`,
      currentUser?.name,
      { targetId: newApt.id, metadata: { tokenNumber: assignedToken } }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'New Appointment Scheduled',
      message: `Token #${assignedToken} booked for ${newApt.doctorName} on ${newApt.date} (${newApt.time}).`,
      type: 'new_appointment',
      category: 'appointments',
      relatedRecordId: newApt.id,
      actionModule: 'appointments',
    }).catch(() => {});

    // Notify linked patient portal user cleanly without exposing symptoms
    const linkedPat = patients.find((p) => p.id === newApt.patientId);
    if (linkedPat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        'Appointment Scheduled',
        `Your appointment with ${newApt.doctorName} on ${newApt.date} at ${newApt.time} is scheduled (Token #${assignedToken}).`
      );
      createNotification({
        recipientUid: linkedPat.portalUid,
        title: safeMsg.title,
        message: safeMsg.message,
        type: 'new_appointment',
        category: 'appointments',
        relatedRecordId: newApt.id,
      }).catch(() => {});
    }

    return newApt;
  };

  const updateAppointmentStatus = async (
    id: string,
    status: Appointment['status']
  ): Promise<void> => {
    assertOnlineForLiveWrite('update appointment status');
    const targetApt = appointments.find((a) => a.id === id);
    if (!targetApt) {
      throw new Error('Appointment record not found.');
    }

    if (targetApt.status === status) {
      return; // Idempotent status transition
    }
    if (targetApt.status === 'Cancelled') {
      throw new Error('Cancelled appointments cannot be reopened or modified.');
    }
    if (targetApt.status === 'Completed') {
      throw new Error('Completed appointments cannot be modified or cancelled.');
    }

    const nowIso = new Date().toISOString();
    let releasedSlotIds: string[] = [];
    let alreadyInTargetStatus = false;

    if (firebaseUser && !isDemoMode) {
      try {
        const aptRef = doc(db, 'appointments', id);

        await runTransaction(db, async (transaction) => {
          alreadyInTargetStatus = false;
          releasedSlotIds = [];

          // --- 1. ALL READS FIRST ---
          const aptSnap = await transaction.get(aptRef);
          if (!aptSnap.exists()) {
            throw new Error('Appointment record was not found in Firestore.');
          }
          const currentData = aptSnap.data() as Appointment;
          if (currentData.status === status) {
            alreadyInTargetStatus = true;
            return;
          }
          if (currentData.status === 'Cancelled') {
            throw new Error('Cancelled appointments cannot be reopened or modified.');
          }
          if (currentData.status === 'Completed') {
            throw new Error('Completed appointments cannot be modified or cancelled.');
          }

          const { docSetting, canonicalDoctorName, doctorId, stableDoctorKey } = resolveDoctorMeta(
            currentData.doctorName,
            currentData.doctorId
          );
          const duration = Math.max(
            5,
            Number(currentData.durationMinutes) ||
              docSetting?.slotDurationMinutes ||
              clinicSettings.defaultSlotDurationMinutes ||
              15
          );
          const step =
            docSetting?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;

          let scheduleRef: ReturnType<typeof doc> | null = null;
          let scheduleSnap: any = null;
          let slotSnaps: any[] = [];

          if (status === 'Cancelled') {
            const coveredSlots = getAppointmentCoveredSlots(
              canonicalDoctorName,
              currentData.date,
              currentData.time,
              duration,
              step
            );
            const scheduleId = buildDoctorDayScheduleId(stableDoctorKey, currentData.date);
            scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);
            scheduleSnap = await transaction.get(scheduleRef);
            slotSnaps = await Promise.all(
              coveredSlots.map((s) => transaction.get(doc(db, 'appointmentSlots', s.slotId)))
            );
          }

          // --- 2. ALL WRITES AFTER ALL READS ---
          transaction.update(aptRef, {
            status,
            ...(status === 'Cancelled' ? { cancellationRequested: false } : {}),
          });

          if (status === 'Cancelled') {
            for (const sSnap of slotSnaps) {
              if (!sSnap.exists()) continue;
              const sData = sSnap.data() as AppointmentSlotRecord;
              const ownsSlot =
                sData.appointmentId === id ||
                (!sData.appointmentId &&
                  sData.doctorName === canonicalDoctorName &&
                  sData.date === currentData.date);
              if (sData.status === 'Booked' && ownsSlot) {
                releasedSlotIds.push(sSnap.id);
                transaction.set(
                  sSnap.ref,
                  omitUndefined({
                    id: sSnap.id,
                    doctorId,
                    doctorName: canonicalDoctorName,
                    date: currentData.date,
                    time: sData.time || currentData.time,
                    status: 'Cancelled' as const,
                    appointmentId: '',
                    updatedAt: nowIso,
                  })
                );
              }
            }

            if (scheduleRef && scheduleSnap?.exists()) {
              const prevIntervals = (scheduleSnap.data()?.bookedIntervals ||
                []) as DoctorDayScheduleInterval[];
              const remainingIntervals = prevIntervals.filter(
                (iv) => iv.appointmentId !== id && iv.status === 'Booked'
              );
              transaction.set(
                scheduleRef,
                omitUndefined({
                  id: scheduleRef.id,
                  doctorId,
                  doctorName: canonicalDoctorName,
                  date: currentData.date,
                  bookedIntervals: remainingIntervals,
                  lastAppointmentId: id,
                  updatedAt: nowIso,
                })
              );
            }
          }
        });

        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Appointment status was not updated in Firestore.');
        }
        throw new Error(error?.message || 'Failed to update appointment status in Firestore.');
      }
    } else if (status === 'Cancelled') {
      const { docSetting, canonicalDoctorName } = resolveDoctorMeta(
        targetApt.doctorName,
        targetApt.doctorId
      );
      const duration = Math.max(
        5,
        Number(targetApt.durationMinutes) ||
          docSetting?.slotDurationMinutes ||
          clinicSettings.defaultSlotDurationMinutes ||
          15
      );
      const step =
        docSetting?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;
      releasedSlotIds = getAppointmentCoveredSlotIds(
        canonicalDoctorName,
        targetApt.date,
        targetApt.time,
        duration,
        step
      );
    }

    if (alreadyInTargetStatus) {
      setAppointments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status } : a))
      );
      return;
    }

    setAppointments((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              ...(status === 'Cancelled' ? { cancellationRequested: false } : {}),
            }
          : a
      )
    );

    if (status === 'Cancelled' && releasedSlotIds.length > 0) {
      const releasedSet = new Set(releasedSlotIds);
      setAppointmentSlots((prev) =>
        prev.map((s) =>
          releasedSet.has(s.id) && (!s.appointmentId || s.appointmentId === id)
            ? { ...s, status: 'Cancelled', appointmentId: '', updatedAt: nowIso }
            : s
        )
      );
    }

    await logAction(
      'APPOINTMENT_STATUS_UPDATED',
      'Appointments',
      `Appointment ${id} (Token #${targetApt.tokenNumber}) updated to status '${status}'.`,
      currentUser?.name,
      { targetId: id, metadata: { status, tokenNumber: targetApt.tokenNumber } }
    );

    if (status === 'Cancelled') {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Appointment Cancelled',
        message: `Token #${targetApt.tokenNumber} for ${targetApt.doctorName} was cancelled.`,
        type: 'appointment_cancelled',
        category: 'appointments',
        relatedRecordId: id,
        actionModule: 'appointments',
      }).catch(() => {});
    } else if (status === 'In Consultation') {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Patient Checked In for Consultation',
        message: `Token #${targetApt.tokenNumber} is now active with ${targetApt.doctorName}.`,
        type: 'patient_checked_in',
        category: 'appointments',
        relatedRecordId: id,
        actionModule: 'consultations',
      }).catch(() => {});
    }

    const linkedPat = patients.find((p) => p.id === targetApt.patientId);
    if (linkedPat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        `Appointment Status: ${status}`,
        `Your appointment with ${targetApt.doctorName} on ${targetApt.date} (${targetApt.time}) is now ${status}.`
      );
      createNotification({
        recipientUid: linkedPat.portalUid,
        title: safeMsg.title,
        message: safeMsg.message,
        type: status === 'Cancelled' ? 'appointment_cancelled' : 'upcoming_appointment',
        category: 'appointments',
        relatedRecordId: id,
      }).catch(() => {});
    }
  };

  const rescheduleAppointment = async (
    appointmentId: string,
    newDate: string,
    newTime: string,
    reason?: string,
    newDoctorName?: string,
    newDoctorId?: string,
    rescheduleKey?: string,
    newBranchId?: string
  ): Promise<Appointment> => {
    assertOnlineForLiveWrite('reschedule an appointment');
    const targetApt = appointments.find((a) => a.id === appointmentId);
    if (!targetApt) {
      throw new Error('Appointment not found.');
    }

    const oldBranchId = resolveRecordBranchId(targetApt.branchId);
    const targetBranchId = newBranchId || oldBranchId;
    const targetBranch = branches.find((b) => b.id === targetBranchId);
    if (!targetBranch) {
      throw new Error(`Invalid destination clinic branch (${targetBranchId}).`);
    }
    if (!targetBranch.active) {
      throw new Error(`Cannot reschedule appointment to inactive branch (${targetBranch.name}).`);
    }

    const oldDocMeta = resolveDoctorMeta(targetApt.doctorName, targetApt.doctorId);
    const requestedDoctorName = newDoctorName?.trim();
    const isSwitchingByName = Boolean(
      requestedDoctorName &&
        requestedDoctorName.toLowerCase() !== targetApt.doctorName.trim().toLowerCase()
    );
    const destDocMeta = resolveDoctorMeta(
      requestedDoctorName || targetApt.doctorName,
      isSwitchingByName ? newDoctorId : (newDoctorId ?? targetApt.doctorId)
    );

    if (destDocMeta.docSetting) {
      const normalizedTargetTime = normalizeAppointmentTime(newTime) || newTime;
      const branchCheck = validateAppointmentBranch({
        branch: targetBranch,
        doctor: destDocMeta.docSetting,
        date: newDate,
        time: normalizedTargetTime,
        approvedLeaves: leaveRequests,
      });
      if (!branchCheck.valid) {
        throw new Error(branchCheck.reason || 'Destination branch/doctor availability check failed.');
      }
    }

    const docAvail = isDoctorAvailableForAppointment({
      doctorId: destDocMeta.doctorId,
      doctorName: destDocMeta.canonicalDoctorName,
      date: newDate,
      time: newTime,
      doctorSchedules: dutySchedules,
      approvedLeaves: leaveRequests,
      clinicDoctors: doctors,
    });
    if (!docAvail.available) {
      throw new Error(docAvail.reason || 'Doctor is not available at the new appointment date/time.');
    }

    const existingMaxTokenOnDestination = appointments
      .filter(
        (a) =>
          a.id !== appointmentId &&
          a.date === newDate &&
          (a.doctorName === destDocMeta.canonicalDoctorName ||
            (Boolean(destDocMeta.doctorId) && a.doctorId === destDocMeta.doctorId))
      )
      .reduce((max, a) => Math.max(max, Number(a.tokenNumber) || 0), 0);

    const preflightPlan = planAppointmentReschedule({
      currentAppointment: targetApt,
      targetDoctorName: destDocMeta.canonicalDoctorName,
      targetDoctorId: destDocMeta.doctorId,
      targetDepartment: destDocMeta.docSetting?.department,
      oldStableDoctorKey: oldDocMeta.stableDoctorKey,
      targetStableDoctorKey: destDocMeta.stableDoctorKey,
      oldStepMinutes:
        oldDocMeta.docSetting?.slotDurationMinutes ||
        clinicSettings.defaultSlotDurationMinutes ||
        15,
      targetStepMinutes:
        destDocMeta.docSetting?.slotDurationMinutes ||
        clinicSettings.defaultSlotDurationMinutes ||
        15,
      newDate,
      newTime,
      existingMaxTokenOnDestination,
      rescheduleKey,
    });

    const isBranchChanged = targetBranchId !== oldBranchId;
    if (preflightPlan.isAlreadyApplied && !isBranchChanged) {
      return targetApt; // Idempotent retry or unchanged destination
    }

    const matchesDestDoctor = (a: Appointment) =>
      a.doctorName === destDocMeta.canonicalDoctorName ||
      (Boolean(destDocMeta.doctorId) && a.doctorId === destDocMeta.doctorId);

    // Local overlap check for fast feedback + demo mode
    const conflicting = appointments.find((a) => {
      if (a.id === appointmentId || a.date !== newDate || !matchesDestDoctor(a) || a.status === 'Cancelled') {
        return false;
      }
      const existingDur =
        a.durationMinutes ||
        destDocMeta.docSetting?.slotDurationMinutes ||
        clinicSettings.defaultSlotDurationMinutes ||
        15;
      return isAppointmentTimeOverlapping(
        preflightPlan.newTimeNormalized,
        preflightPlan.durationMinutes,
        a.time,
        existingDur
      );
    });
    if (conflicting) {
      throw new Error(
        `${destDocMeta.canonicalDoctorName} already has an appointment overlapping with ${preflightPlan.newTimeNormalized} on ${newDate}. Please select another time slot.`
      );
    }

    const legacyIntervalsForDestDay: DoctorDayScheduleInterval[] = appointments
      .filter(
        (a) =>
          a.id !== appointmentId &&
          a.date === newDate &&
          matchesDestDoctor(a) &&
          a.status !== 'Cancelled'
      )
      .map((a): DoctorDayScheduleInterval | null => {
        const sM = parseTimeToMinutes(a.time);
        const dur = Math.max(
          5,
          Number(a.durationMinutes) ||
            destDocMeta.docSetting?.slotDurationMinutes ||
            clinicSettings.defaultSlotDurationMinutes ||
            15
        );
        return sM !== null
          ? {
              appointmentId: a.id,
              startMinutes: sM,
              endMinutes: Math.min(1440, sM + dur),
              time: normalizeAppointmentTime(a.time) || a.time,
              status: 'Booked' as const,
            }
          : null;
      })
      .filter((x): x is DoctorDayScheduleInterval => x !== null);

    const nowIso = new Date().toISOString();
    let assignedToken = preflightPlan.assignedToken;
    let releasedOldSlotIds: string[] = [];
    let reservedNewSlots = preflightPlan.newSlots;
    let authoritativeOldDate = targetApt.date;
    let authoritativeOldTime = preflightPlan.oldTimeNormalized;
    let authoritativeOldDoctorName = oldDocMeta.canonicalDoctorName;
    let authoritativeDestDoctorName = destDocMeta.canonicalDoctorName;
    let authoritativeDestDoctorId = destDocMeta.doctorId;
    let authoritativeDestDepartment = preflightPlan.destDepartment;
    let authoritativeDuration = preflightPlan.durationMinutes;
    let authoritativeNewTime = preflightPlan.newTimeNormalized;
    let isRetry = false;
    let retriedAppointment: Appointment | null = null;

    if (firebaseUser && !isDemoMode) {
      try {
        const aptRef = doc(db, 'appointments', appointmentId);

        await runTransaction(db, async (transaction) => {
          isRetry = false;
          retriedAppointment = null;
          assignedToken = targetApt.tokenNumber;
          releasedOldSlotIds = [];

          // --- 1. ALL READS FIRST ---
          const aptSnap = await transaction.get(aptRef);
          if (!aptSnap.exists()) {
            throw new Error('Appointment not found in database.');
          }
          const currentData = aptSnap.data() as Appointment;

          const txOldDocMeta = resolveDoctorMeta(currentData.doctorName, currentData.doctorId);
          const txSwitchingByName = Boolean(
            requestedDoctorName &&
              requestedDoctorName.toLowerCase() !== currentData.doctorName.trim().toLowerCase()
          );
          const txDestDocMeta = resolveDoctorMeta(
            requestedDoctorName || currentData.doctorName,
            txSwitchingByName ? newDoctorId : (newDoctorId ?? currentData.doctorId)
          );

          const basePlan = planAppointmentReschedule({
            currentAppointment: currentData,
            targetDoctorName: txDestDocMeta.canonicalDoctorName,
            targetDoctorId: txDestDocMeta.doctorId,
            targetDepartment: txDestDocMeta.docSetting?.department,
            oldStableDoctorKey: txOldDocMeta.stableDoctorKey,
            targetStableDoctorKey: txDestDocMeta.stableDoctorKey,
            oldStepMinutes:
              txOldDocMeta.docSetting?.slotDurationMinutes ||
              clinicSettings.defaultSlotDurationMinutes ||
              15,
            targetStepMinutes:
              txDestDocMeta.docSetting?.slotDurationMinutes ||
              clinicSettings.defaultSlotDurationMinutes ||
              15,
            newDate,
            newTime,
            existingMaxTokenOnDestination,
            rescheduleKey,
          });

          if (basePlan.isAlreadyApplied && !isBranchChanged) {
            isRetry = true;
            retriedAppointment = currentData;
            assignedToken = currentData.tokenNumber;
            return; // Idempotent retry: zero counter increment, zero writes
          }

          authoritativeOldDate = basePlan.oldDate;
          authoritativeOldTime = basePlan.oldTimeNormalized;
          authoritativeOldDoctorName = basePlan.oldCanonicalDoctorName;
          authoritativeDestDoctorName = basePlan.destCanonicalDoctorName;
          authoritativeDestDoctorId = basePlan.destDoctorId;
          authoritativeDestDepartment = basePlan.destDepartment;
          authoritativeDuration = basePlan.durationMinutes;
          authoritativeNewTime = basePlan.newTimeNormalized;
          reservedNewSlots = basePlan.newSlots;

          const slotsToReleaseRefs = basePlan.slotsToRelease.map((s) =>
            doc(db, 'appointmentSlots', s.slotId)
          );
          const newSlotRefs = basePlan.newSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
          const oldScheduleRef = doc(db, 'doctorDaySchedules', basePlan.oldScheduleId);
          const newScheduleRef = doc(db, 'doctorDaySchedules', basePlan.newScheduleId);
          const counterRef = doc(db, 'queueCounters', basePlan.destinationCounterId);

          const oldScheduleSnap = await transaction.get(oldScheduleRef);
          const newScheduleSnap =
            basePlan.oldScheduleId === basePlan.newScheduleId
              ? oldScheduleSnap
              : await transaction.get(newScheduleRef);
          const releaseSlotSnaps = await Promise.all(
            slotsToReleaseRefs.map((r) => transaction.get(r))
          );
          const newSlotSnaps = await Promise.all(newSlotRefs.map((r) => transaction.get(r)));
          const counterSnap = basePlan.requiresNewToken
            ? await transaction.get(counterRef)
            : null;

          // --- 2. VALIDATIONS AFTER READS ---
          const newDayIntervals: DoctorDayScheduleInterval[] = newScheduleSnap.exists()
            ? ((newScheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
                (iv) => iv.status === 'Booked' && iv.appointmentId !== appointmentId
              )
            : legacyIntervalsForDestDay;

          const overlappingInterval = newDayIntervals.find(
            (iv) =>
              Math.max(basePlan.newStartMinutes, iv.startMinutes) <
              Math.min(basePlan.newEndMinutes, iv.endMinutes)
          );
          if (overlappingInterval) {
            throw new Error(
              `${basePlan.destCanonicalDoctorName} already has a confirmed appointment (${overlappingInterval.time}) overlapping with ${basePlan.newTimeNormalized} on ${newDate}. Please pick another slot.`
            );
          }

          for (const sSnap of newSlotSnaps) {
            if (sSnap.exists()) {
              const sData = sSnap.data() as AppointmentSlotRecord;
              if (sData?.status === 'Booked' && sData?.appointmentId !== appointmentId) {
                throw new Error(
                  `${basePlan.destCanonicalDoctorName} already has a confirmed slot at ${basePlan.newTimeNormalized} on ${newDate}. Please pick another slot.`
                );
              }
            }
          }

          const finalPlan = planAppointmentReschedule({
            currentAppointment: currentData,
            targetDoctorName: txDestDocMeta.canonicalDoctorName,
            targetDoctorId: txDestDocMeta.doctorId,
            targetDepartment: txDestDocMeta.docSetting?.department,
            oldStableDoctorKey: txOldDocMeta.stableDoctorKey,
            targetStableDoctorKey: txDestDocMeta.stableDoctorKey,
            oldStepMinutes:
              txOldDocMeta.docSetting?.slotDurationMinutes ||
              clinicSettings.defaultSlotDurationMinutes ||
              15,
            targetStepMinutes:
              txDestDocMeta.docSetting?.slotDurationMinutes ||
              clinicSettings.defaultSlotDurationMinutes ||
              15,
            newDate,
            newTime,
            destinationCounterNextSequence:
              counterSnap && counterSnap.exists()
                ? Number(counterSnap.data()?.nextSequence)
                : undefined,
            existingMaxTokenOnDestination,
            rescheduleKey,
          });
          assignedToken = finalPlan.assignedToken;

          // --- 3. ALL WRITES AFTER ALL READS ---
          if (
            finalPlan.requiresNewToken &&
            finalPlan.nextDestinationCounterSequence !== null
          ) {
            transaction.set(
              counterRef,
              omitUndefined({
                id: finalPlan.destinationCounterId,
                doctorId: txDestDocMeta.doctorId,
                doctorName: finalPlan.destCanonicalDoctorName,
                date: newDate,
                nextSequence: finalPlan.nextDestinationCounterSequence,
                lastAppointmentId: appointmentId,
                updatedAt: nowIso,
              })
            );
          }

          // Release disjoint old slots only if owned by this appointment (never decrement old counter)
          for (const oSnap of releaseSlotSnaps) {
            if (!oSnap.exists()) continue;
            const oData = oSnap.data() as AppointmentSlotRecord;
            const ownsOldSlot =
              oData.appointmentId === appointmentId ||
              (!oData.appointmentId &&
                oData.doctorName === txOldDocMeta.canonicalDoctorName &&
                oData.date === currentData.date);
            if (oData.status === 'Booked' && ownsOldSlot) {
              releasedOldSlotIds.push(oSnap.id);
              transaction.set(
                oSnap.ref,
                omitUndefined({
                  id: oSnap.id,
                  doctorId: oData.doctorId ?? txOldDocMeta.doctorId,
                  doctorName: txOldDocMeta.canonicalDoctorName,
                  date: currentData.date,
                  time: oData.time || finalPlan.oldTimeNormalized,
                  status: 'Cancelled' as const,
                  appointmentId: '',
                  updatedAt: nowIso,
                })
              );
            }
          }

          // Reserve destination slots
          finalPlan.newSlots.forEach((slotObj, idx) => {
            transaction.set(
              newSlotRefs[idx],
              omitUndefined({
                id: slotObj.slotId,
                doctorId: txDestDocMeta.doctorId,
                doctorName: finalPlan.destCanonicalDoctorName,
                date: newDate,
                time: slotObj.time,
                status: 'Booked' as const,
                appointmentId,
                updatedAt: nowIso,
              })
            );
          });

          // Remove interval from old doctor/date schedule if transferred across doctor or date
          if (finalPlan.oldScheduleId !== finalPlan.newScheduleId && oldScheduleSnap.exists()) {
            const oldIntervals = ((oldScheduleSnap.data()?.bookedIntervals ||
              []) as DoctorDayScheduleInterval[]).filter(
              (iv) => iv.status === 'Booked' && iv.appointmentId !== appointmentId
            );
            transaction.set(
              oldScheduleRef,
              omitUndefined({
                id: finalPlan.oldScheduleId,
                doctorId: txOldDocMeta.doctorId,
                doctorName: txOldDocMeta.canonicalDoctorName,
                date: currentData.date,
                bookedIntervals: oldIntervals,
                lastAppointmentId: appointmentId,
                updatedAt: nowIso,
              })
            );
          }

          // Update destination day schedule
          transaction.set(
            newScheduleRef,
            omitUndefined({
              id: finalPlan.newScheduleId,
              doctorId: txDestDocMeta.doctorId,
              doctorName: finalPlan.destCanonicalDoctorName,
              date: newDate,
              bookedIntervals: [
                ...newDayIntervals,
                {
                  appointmentId,
                  startMinutes: finalPlan.newStartMinutes,
                  endMinutes: finalPlan.newEndMinutes,
                  time: finalPlan.newTimeNormalized,
                  status: 'Booked' as const,
                },
              ],
              lastAppointmentId: appointmentId,
              updatedAt: nowIso,
            })
          );

          transaction.update(
            aptRef,
            omitUndefined({
              date: newDate,
              time: finalPlan.newTimeNormalized,
              tokenNumber: assignedToken,
              durationMinutes: finalPlan.durationMinutes,
              branchId: targetBranchId,
              rescheduledAt: nowIso,
              ...(reason?.trim() ? { rescheduleReason: reason.trim() } : {}),
              ...(rescheduleKey ? { rescheduleKey } : {}),
              ...(finalPlan.isDoctorChanged
                ? {
                    doctorName: finalPlan.destCanonicalDoctorName,
                    department: finalPlan.destDepartment,
                    ...(txDestDocMeta.doctorId ? { doctorId: txDestDocMeta.doctorId } : {}),
                  }
                : {}),
            })
          );
        });

        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Appointment reschedule was not saved to Firestore.');
        }
        throw new Error(error?.message || 'Transaction failed while rescheduling appointment.');
      }

      if (isRetry && retriedAppointment) {
        const synced = retriedAppointment as Appointment;
        setAppointments((prev) => prev.map((a) => (a.id === synced.id ? synced : a)));
        return synced;
      }
    } else {
      releasedOldSlotIds = preflightPlan.slotsToRelease.map((s) => s.slotId);
      reservedNewSlots = preflightPlan.newSlots;
      assignedToken = preflightPlan.assignedToken;
    }

    const updatedApt: Appointment = omitUndefined({
      ...targetApt,
      doctorId: authoritativeDestDoctorId,
      doctorName: authoritativeDestDoctorName,
      department: authoritativeDestDepartment,
      branchId: targetBranchId,
      date: newDate,
      time: authoritativeNewTime,
      tokenNumber: assignedToken,
      durationMinutes: authoritativeDuration,
      rescheduledAt: nowIso,
      ...(reason?.trim() ? { rescheduleReason: reason.trim() } : {}),
      ...(rescheduleKey ? { rescheduleKey } : {}),
    });

    setAppointments((prev) => prev.map((a) => (a.id === appointmentId ? updatedApt : a)));
    setAppointmentSlots((prev) => {
      const releasedSet = new Set(releasedOldSlotIds);
      const reservedSet = new Set(reservedNewSlots.map((s) => s.slotId));
      const updatedExisting = prev
        .filter((s) => !reservedSet.has(s.id))
        .map((s) =>
          releasedSet.has(s.id) && (!s.appointmentId || s.appointmentId === appointmentId)
            ? { ...s, status: 'Cancelled' as const, appointmentId: '', updatedAt: nowIso }
            : s
        );
      const newLocks: AppointmentSlotRecord[] = reservedNewSlots.map((s) => ({
        id: s.slotId,
        doctorId: authoritativeDestDoctorId,
        doctorName: authoritativeDestDoctorName,
        date: newDate,
        time: s.time,
        status: 'Booked',
        appointmentId,
        updatedAt: nowIso,
      }));
      return [...updatedExisting, ...newLocks];
    });

    await logAction(
      'APPOINTMENT_RESCHEDULED',
      'Appointments',
      `Appointment for ${targetApt.patientName} rescheduled from ${authoritativeOldDoctorName} (${authoritativeOldDate} ${authoritativeOldTime}) to ${authoritativeDestDoctorName} (${newDate} ${authoritativeNewTime}, Token #${assignedToken}).`,
      currentUser?.name,
      {
        targetId: appointmentId,
        metadata: {
          oldDoctorName: authoritativeOldDoctorName,
          newDoctorName: authoritativeDestDoctorName,
          oldDate: authoritativeOldDate,
          newDate,
          oldTime: authoritativeOldTime,
          newTime: authoritativeNewTime,
          tokenNumber: assignedToken,
        },
      }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'Appointment Rescheduled',
      message: `Appointment for ${targetApt.patientName} rescheduled to ${newDate} at ${authoritativeNewTime} with ${authoritativeDestDoctorName} (Token #${assignedToken}).`,
      type: 'new_appointment',
      category: 'appointments',
      relatedRecordId: appointmentId,
      actionModule: 'appointments',
    }).catch(() => {});

    const linkedPat = patients.find((p) => p.id === targetApt.patientId);
    if (linkedPat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        'Appointment Rescheduled',
        `Your appointment with ${authoritativeDestDoctorName} has been rescheduled to ${newDate} at ${authoritativeNewTime} (Token #${assignedToken}).`
      );
      createNotification({
        recipientUid: linkedPat.portalUid,
        title: safeMsg.title,
        message: safeMsg.message,
        type: 'upcoming_appointment',
        category: 'appointments',
        relatedRecordId: appointmentId,
      }).catch(() => {});
    }

    return updatedApt;
  };

  const addConsultation = async (
    data: Omit<Consultation, 'id' | 'date'> & {
      idempotencyKey?: string;
      allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
    }
  ): Promise<Consultation> => {
    assertOnlineForLiveWrite('save consultation and prescription');
    if (currentUser?.role && !['Admin', 'Doctor', 'Receptionist'].includes(currentUser.role)) {
      await logAccessDenied('consultations', 'create', data.patientId);
      throw new Error('Access denied: unauthorized role cannot create consultation records.');
    }

    const targetPatient = assertActivePatientForEncounter(
      patients.find((p) => p.id === data.patientId),
      'save a new consultation'
    );

    let status: PrescriptionApprovalStatus;
    try {
      status = resolvePrescriptionStatusForActor(currentUser, data.prescriptionStatus);
    } catch (authErr: any) {
      await logAccessDenied('prescriptions', 'approve', data.patientId, authErr?.message);
      throw authErr;
    }

    const patAllergies = patientAllergies.filter(
      (a) =>
        isRecordOwnedByPatient(a.patientId, targetPatient.id, targetPatient.patientId) ||
        a.patientId === targetPatient.id
    );
    const allergyCheck = checkPrescriptionAllergies(
      (data.prescriptions || []).map((p) => ({ name: p.medicineName })),
      patAllergies
    );
    let verifiedAck: AllergyWarningAcknowledgement | undefined = undefined;
    const nowIso = new Date().toISOString();

    if (status === 'Approved' && allergyCheck.hasWarnings) {
      const ack = data.allergyWarningAcknowledgement;
      if (
        !ack ||
        !ack.proceededDespiteWarning ||
        (ack.clinicalJustification || '').trim().length < 5 ||
        (ack.benefitRiskAssessment || '').trim().length < 5
      ) {
        throw new Error(
          `Allergy safety alert: ${allergyCheck.warnings.length} potential allergy warning(s) detected. Doctor acknowledgement with clinical justification and benefit-risk assessment is required before approving this prescription.`
        );
      }
      verifiedAck = {
        acknowledgedByDoctorUid: currentUser?.id || firebaseUser?.uid || 'doctor',
        acknowledgedByDoctorName: currentUser?.name || data.doctorName,
        acknowledgedAt: nowIso,
        clinicalJustification: ack.clinicalJustification.trim(),
        benefitRiskAssessment: ack.benefitRiskAssessment.trim(),
        proceededDespiteWarning: true,
        warningsAcknowledged: allergyCheck.warnings,
      };
    }

    const today = getClinicToday();
    const recordId = buildConsultationDocId(data.idempotencyKey, 'con');
    const matchedDoc = doctors.find(
      (d) =>
        (data.doctorId && d.id === data.doctorId) ||
        d.name.toLowerCase() === data.doctorName.toLowerCase()
    );

    let newCons: Consultation = {
      ...data,
      id: recordId,
      branchId: data.branchId || activeBranchId || DEFAULT_BRANCH_ID,
      patientId: targetPatient.id,
      patientName: targetPatient.name,
      doctorId: data.doctorId || matchedDoc?.id,
      doctorName: matchedDoc?.name || data.doctorName,
      date: today,
      prescriptionStatus: status,
      createdAt: nowIso,
      createdByUid: currentUser?.id || firebaseUser?.uid || 'staff',
      createdByName: currentUser?.name || data.doctorName,
      updatedAt: nowIso,
      updatedByUid: currentUser?.id || firebaseUser?.uid || 'staff',
      updatedByName: currentUser?.name || data.doctorName,
      revisionNumber: 1,
      ...(allergyCheck.hasWarnings ? { allergyCheckSnapshot: allergyCheck } : {}),
      ...(verifiedAck ? { allergyWarningAcknowledgement: verifiedAck } : {}),
      ...(status === 'Approved'
        ? {
            approvedAt: nowIso,
            approvedByUid: currentUser?.id || firebaseUser?.uid || 'doctor',
            approvedByName: currentUser?.name || data.doctorName,
          }
        : {}),
    };

    if (firebaseUser && !isDemoMode) {
      try {
        newCons = await runTransaction(db, async (tx) => {
          const patientRef = doc(db, 'patients', targetPatient.id);
          const consRef = doc(db, 'consultations', recordId);
          const visitSubRef = doc(db, 'patients', targetPatient.id, 'visits', recordId);
          const rxRef = doc(db, 'prescriptions', recordId);

          const [patientSnap, existingConsSnap] = await Promise.all([
            tx.get(patientRef),
            tx.get(consRef),
          ]);

          if (!patientSnap.exists()) {
            throw new Error(`Patient ${targetPatient.id} not found in Firestore.`);
          }
          if ((patientSnap.data() as Patient).status === 'Archived') {
            throw new Error(
              `Patient ${targetPatient.name} is Archived. Reactivate before creating a consultation.`
            );
          }

          if (existingConsSnap.exists()) {
            const existingData = existingConsSnap.data() as Consultation;
            if (data.idempotencyKey && existingData.idempotencyKey === data.idempotencyKey) {
              return existingData;
            }
            throw new Error(
              `Consultation record ${recordId} already exists and belongs to a different submission.`
            );
          }

          tx.set(consRef, omitUndefined(newCons as unknown as Record<string, unknown>));
          tx.set(
            visitSubRef,
            omitUndefined(stripConsultationPrescriptionsToVisit(newCons) as unknown as Record<string, unknown>)
          );
          tx.update(patientRef, {
            lastVisit: today,
            updatedAt: nowIso,
          });
          if (status === 'Approved') {
            tx.set(
              rxRef,
              omitUndefined(
                buildPrescriptionRecordFromConsultation(newCons) as unknown as Record<string, unknown>
              )
            );
          }
          return newCons;
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Consultation record was not saved to Firestore.');
        }
        throw error instanceof Error
          ? error
          : new Error('Unable to save consultation record in Firestore.');
      }
    }

    setConsultations((prev) =>
      prev.some((c) => c.id === newCons.id)
        ? prev.map((c) => (c.id === newCons.id ? newCons : c))
        : [newCons, ...prev]
    );
    if (newCons.prescriptionStatus === 'Approved') {
      const rxRec = buildPrescriptionRecordFromConsultation(newCons);
      setPrescriptions((prev) =>
        prev.some((r) => r.id === rxRec.id)
          ? prev.map((r) => (r.id === rxRec.id ? rxRec : r))
          : [rxRec, ...prev]
      );
    }
    setPatients((prev) =>
      prev.map((p) => (p.id === targetPatient.id ? { ...p, lastVisit: today } : p))
    );

    if (data.appointmentId && newCons.prescriptionStatus === 'Approved') {
      updateAppointmentStatus(data.appointmentId, 'Completed').catch(() => {});
    }
    await logAction(
      'CONSULTATION_SAVED',
      'Consultations',
      `Consultation & prescription (${newCons.prescriptionStatus}) saved for ${targetPatient.name} (${newCons.prescriptions.length} medicine(s))`,
      currentUser?.name,
      {
        targetId: newCons.id,
        metadata: {
          patientId: targetPatient.id,
          prescriptionsCount: newCons.prescriptions.length,
          prescriptionStatus: newCons.prescriptionStatus || 'Draft',
        },
      }
    );

    if (verifiedAck) {
      await logAction(
        'ALLERGY_WARNING_ACKNOWLEDGED',
        'Consultations',
        `Dr. ${verifiedAck.acknowledgedByDoctorName} acknowledged ${verifiedAck.warningsAcknowledged.length} allergy warning(s) for ${targetPatient.name}. Justification: ${verifiedAck.clinicalJustification}`,
        currentUser?.name,
        {
          targetId: newCons.id,
          metadata: {
            patientId: targetPatient.id,
            warningCount: verifiedAck.warningsAcknowledged.length,
          },
        }
      );
    }

    if (newCons.prescriptionStatus === 'Approved') {
      if (targetPatient.portalUid) {
        const safeMsg = buildPrivacySafePatientNotificationText(
          'Approved Prescription Available',
          `A finalized consultation summary and prescription from ${newCons.doctorName} is ready in your patient portal.`
        );
        createNotification({
          recipientUid: targetPatient.portalUid,
          title: safeMsg.title,
          message: safeMsg.message,
          type: 'patient_prescription_ready',
          category: 'patient_portal',
          relatedRecordId: newCons.id,
        }).catch(() => {});
      }
    }

    return newCons;
  };

  const updateConsultationRecord = async (
    consultationId: string,
    updates: {
      vitals?: Consultation['vitals'];
      chiefComplaints?: string;
      diagnosis?: string;
      clinicalNotes?: string;
      followUpDays?: number;
      prescriptions?: Consultation['prescriptions'];
      prescriptionStatus?: PrescriptionApprovalStatus;
      allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
    },
    editReason: string
  ): Promise<Consultation> => {
    assertOnlineForLiveWrite('amend consultation record');
    try {
      assertDoctorCanApprovePrescription(currentUser);
    } catch (err: any) {
      await logAccessDenied('consultations', 'edit', consultationId, err?.message);
      throw err;
    }

    const existing = consultations.find((c) => c.id === consultationId);
    if (!existing) {
      throw new Error('Consultation record not found.');
    }

    const targetPat = patients.find((p) => p.id === existing.patientId);
    const effectiveRx = updates.prescriptions ?? existing.prescriptions;
    const effectiveStatus = updates.prescriptionStatus ?? existing.prescriptionStatus ?? 'Draft';
    const patAllergies = patientAllergies.filter(
      (a) =>
        isRecordOwnedByPatient(a.patientId, existing.patientId, targetPat?.patientId) ||
        a.patientId === existing.patientId
    );
    const allergyCheck = checkPrescriptionAllergies(
      effectiveRx.map((p) => ({ name: p.medicineName })),
      patAllergies
    );
    let verifiedAck = updates.allergyWarningAcknowledgement;
    if (effectiveStatus === 'Approved' && allergyCheck.hasWarnings) {
      if (!verifiedAck && !updates.prescriptions && existing.allergyWarningAcknowledgement?.proceededDespiteWarning) {
        verifiedAck = existing.allergyWarningAcknowledgement;
      }
      if (
        !verifiedAck ||
        !verifiedAck.proceededDespiteWarning ||
        (verifiedAck.clinicalJustification || '').trim().length < 5 ||
        (verifiedAck.benefitRiskAssessment || '').trim().length < 5
      ) {
        throw new Error(
          `Allergy safety alert: ${allergyCheck.warnings.length} potential allergy warning(s) detected. Doctor acknowledgement with clinical justification and benefit-risk assessment is required before approving this prescription.`
        );
      }
      verifiedAck = {
        acknowledgedByDoctorUid: currentUser!.id,
        acknowledgedByDoctorName: currentUser!.name,
        acknowledgedAt: new Date().toISOString(),
        clinicalJustification: verifiedAck.clinicalJustification.trim(),
        benefitRiskAssessment: verifiedAck.benefitRiskAssessment.trim(),
        proceededDespiteWarning: true,
        warningsAcknowledged: allergyCheck.warnings,
      };
    }

    const revised = buildConsultationRevisionUpdate({
      existing,
      updates: {
        ...updates,
        ...(allergyCheck.hasWarnings ? { allergyCheckSnapshot: allergyCheck } : {}),
        ...(verifiedAck ? { allergyWarningAcknowledgement: verifiedAck } : {}),
      },
      actor: {
        id: currentUser!.id,
        uid: currentUser!.id,
        name: currentUser!.name,
        role: currentUser!.role,
        status: currentUser!.status,
      },
      editReason,
    });

    if (firebaseUser && !isDemoMode) {
      try {
        await runTransaction(db, async (tx) => {
          const consRef = doc(db, 'consultations', consultationId);
          const visitSubRef = doc(db, 'patients', existing.patientId, 'visits', consultationId);
          const rxRef = doc(db, 'prescriptions', consultationId);

          const [consSnap, visitSnap] = await Promise.all([
            tx.get(consRef),
            tx.get(visitSubRef),
          ]);
          if (!consSnap.exists()) {
            throw new Error(`Consultation ${consultationId} does not exist in Firestore.`);
          }

          tx.set(consRef, omitUndefined(revised as unknown as Record<string, unknown>));
          if (visitSnap.exists()) {
            tx.set(
              visitSubRef,
              omitUndefined(
                stripConsultationPrescriptionsToVisit(revised) as unknown as Record<string, unknown>
              )
            );
          }
          tx.set(
            rxRef,
            omitUndefined(
              buildPrescriptionRecordFromConsultation(revised) as unknown as Record<string, unknown>
            )
          );
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        throw error instanceof Error
          ? error
          : new Error('Failed to save clinical amendment in Firestore.');
      }
    }

    setConsultations((prev) => prev.map((c) => (c.id === consultationId ? revised : c)));
    const nextRxRec = buildPrescriptionRecordFromConsultation(revised);
    setPrescriptions((prev) =>
      prev.some((r) => r.id === nextRxRec.id)
        ? prev.map((r) => (r.id === nextRxRec.id ? nextRxRec : r))
        : [nextRxRec, ...prev]
    );

    await logAction(
      existing.prescriptionStatus === 'Approved' ? 'APPROVED_RX_AMENDED' : 'CONSULTATION_REVISED',
      'Consultations',
      `Amended consultation ${consultationId} (Rev #${revised.revisionNumber}) by ${currentUser?.name}. Reason: ${editReason.trim()}`,
      currentUser?.name,
      {
        targetId: consultationId,
        metadata: {
          revisionNumber: revised.revisionNumber || 1,
          prescriptionStatus: revised.prescriptionStatus || 'Draft',
        },
      }
    );

    return revised;
  };

  const addExpense = async (
    data: Omit<Expense, 'id' | 'date'>,
    actorRole: string = currentUser?.role || 'Admin'
  ): Promise<Expense> => {
    assertOnlineForLiveWrite('record an expense');
    const today = getClinicToday();
    const timeStr = formatTime(new Date());
    const expenseCode = `EXP-2026-${String(expenses.length + 1).padStart(3, '0')}`;

    let initialStatus: ExpenseStatus = data.status || 'Pending Approval';
    let approvedBy = data.approvedBy;
    let approvedAt = data.approvedAt;
    let approvalReason = data.approvalReason;

    if (initialStatus !== 'Draft') {
      if (actorRole === 'Admin') {
        initialStatus = 'Approved';
        approvedBy = data.recordedBy;
        approvedAt = `${today} ${timeStr}`;
        approvalReason = approvalReason || 'Admin direct authorization';
      } else if (toPaise(data.amount) <= toPaise(expensePolicy.autoApproveLimit)) {
        initialStatus = 'Approved';
        approvedBy = 'Policy Auto-Approval';
        approvedAt = `${today} ${timeStr}`;
        approvalReason = `Auto-approved (<= ₹${expensePolicy.autoApproveLimit})`;
      } else {
        initialStatus = 'Pending Approval';
      }
    }

    const newExp: Expense = {
      ...data,
      id: `exp-${Date.now()}`,
      expenseId: data.expenseId || expenseCode,
      branchId: data.branchId || activeBranchId || DEFAULT_BRANCH_ID,
      date: today,
      status: initialStatus,
      approvedBy,
      approvedAt,
      approvalReason,
      verificationStatus: 'Recorded',
      createdAt: today,
      updatedAt: today,
    };

    const approvalEntry: ExpenseApproval = {
      id: `eapp-${Date.now()}`,
      approvalId: `APR-2026-${String(expenseApprovals.length + 1).padStart(3, '0')}`,
      expenseId: newExp.id,
      expenseCode: newExp.expenseId || expenseCode,
      expenseTitle: newExp.title,
      amount: newExp.amount,
      action:
        initialStatus === 'Draft'
          ? 'Created Draft'
          : initialStatus === 'Approved'
          ? 'Approved'
          : 'Submitted',
      previousStatus: 'New',
      newStatus: initialStatus,
      actorName: newExp.recordedBy,
      actorRole,
      reason: approvalReason || newExp.description || 'Expense entry logged',
      timestamp: `${today} ${timeStr}`,
    };

    setExpenses((prev) => [newExp, ...prev]);
    setExpenseApprovals((prev) => [approvalEntry, ...prev]);
    if (initialStatus === 'Pending Approval') {
      void createNotification({
        recipientRoles: ['Admin', 'Accountant'],
        title: 'Expense Approval Requested',
        message: `${newExp.expenseId || expenseCode} (${newExp.category}) for ${formatCurrency(newExp.amount)} awaits review.`,
        type: 'pending_expense_approval',
        category: 'approvals',
        relatedRecordId: newExp.expenseId,
        actionModule: 'expenses',
        priority: 'high',
      });
    }
    await logAction(
      'EXPENSE_LOGGED',
      'Expenses',
      `Logged ${initialStatus} expense ${newExp.expenseId}: ${newExp.title} (₹${newExp.amount.toFixed(2)})`,
      currentUser?.name,
      { targetId: newExp.expenseId, metadata: { amount: newExp.amount, status: initialStatus } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'expenses', newExp.id), newExp);
        await setDoc(doc(db, 'expenseApprovals', approvalEntry.id), approvalEntry);
      } catch (error) {
        console.warn('Firestore expense save notice:', error);
      }
    }

    return newExp;
  };

  const updateDraftExpense = async (
    id: string,
    updates: Partial<Expense>,
    actorName: string,
    actorRole: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update draft expense');
    const existing = expenses.find((e) => e.id === id);
    if (!existing) throw new Error('Expense record not found.');
    if ((existing.status || 'Approved') !== 'Draft') {
      throw new Error('Only Draft expenses can be edited. Finalized or submitted records are locked.');
    }

    const today = getClinicToday();
    const timeStr = formatTime(new Date());
    const updatedExp: Expense = {
      ...existing,
      ...updates,
      status: 'Draft',
      updatedAt: today,
    };

    const approvalEntry: ExpenseApproval = {
      id: `eapp-${Date.now()}`,
      approvalId: `APR-2026-${String(expenseApprovals.length + 1).padStart(3, '0')}`,
      expenseId: existing.id,
      expenseCode: existing.expenseId || existing.id,
      expenseTitle: updatedExp.title,
      amount: updatedExp.amount,
      action: 'Edited Draft',
      previousStatus: 'Draft',
      newStatus: 'Draft',
      actorName,
      actorRole,
      reason: 'Updated draft expense details',
      timestamp: `${today} ${timeStr}`,
    };

    setExpenses((prev) => prev.map((e) => (e.id === id ? updatedExp : e)));
    setExpenseApprovals((prev) => [approvalEntry, ...prev]);

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'expenses', id), { ...updates, updatedAt: today });
        await setDoc(doc(db, 'expenseApprovals', approvalEntry.id), approvalEntry);
      } catch (e) {
        console.warn('Draft expense update notice:', e);
      }
    }
  };

  const transitionExpenseStatus = async (
    id: string,
    newStatus: ExpenseStatus,
    actorName: string,
    actorRole: string,
    reason?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update expense status');
    const existing = expenses.find((e) => e.id === id);
    if (!existing) throw new Error('Expense record not found.');

    const prevStatus: ExpenseStatus = existing.status || 'Approved';
    if (prevStatus === 'Approved' || prevStatus === 'Rejected' || prevStatus === 'Cancelled') {
      throw new Error(`Expense is already ${prevStatus} and cannot be altered.`);
    }

    if (newStatus === 'Approved' || newStatus === 'Rejected') {
      if (actorRole !== 'Admin' && actorRole !== 'Accountant') {
        throw new Error('Only Admin or Accountant can approve or reject expenses.');
      }
      if (
        newStatus === 'Approved' &&
        actorRole === 'Accountant' &&
        toPaise(existing.amount) > toPaise(expensePolicy.accountantLimit)
      ) {
        throw new Error(
          `Expense exceeds Accountant approval limit (₹${expensePolicy.accountantLimit.toLocaleString()}). Requires Admin approval.`
        );
      }
      if (newStatus === 'Rejected' && !reason?.trim()) {
        throw new Error('A rejection reason is required.');
      }
    }

    const today = getClinicToday();
    const timeStr = formatTime(new Date());

    const actionMap: Record<ExpenseStatus, ExpenseApproval['action']> = {
      Draft: 'Created Draft',
      'Pending Approval': 'Submitted',
      Approved: 'Approved',
      Rejected: 'Rejected',
      Cancelled: 'Cancelled',
    };

    const updatedExp: Expense = {
      ...existing,
      status: newStatus,
      updatedAt: today,
      ...(newStatus === 'Approved'
        ? {
            approvedBy: actorName,
            approvedAt: `${today} ${timeStr}`,
            approvalReason: reason?.trim() || 'Approved after verification',
          }
        : {}),
      ...(newStatus === 'Rejected'
        ? {
            rejectionReason: reason?.trim(),
          }
        : {}),
    };

    const approvalEntry: ExpenseApproval = {
      id: `eapp-${Date.now()}`,
      approvalId: `APR-2026-${String(expenseApprovals.length + 1).padStart(3, '0')}`,
      expenseId: existing.id,
      expenseCode: existing.expenseId || existing.id,
      expenseTitle: existing.title,
      amount: existing.amount,
      action: actionMap[newStatus],
      previousStatus: prevStatus,
      newStatus,
      actorName,
      actorRole,
      reason: reason?.trim() || `${actionMap[newStatus]} by ${actorName}`,
      timestamp: `${today} ${timeStr}`,
    };

    setExpenses((prev) => prev.map((e) => (e.id === id ? updatedExp : e)));
    setExpenseApprovals((prev) => [approvalEntry, ...prev]);

    await logAction(
      `EXPENSE_${newStatus.toUpperCase().replace(/\s+/g, '_')}`,
      'Expenses',
      `${existing.expenseId || existing.title} transitioned ${prevStatus} -> ${newStatus} by ${actorName}`,
      currentUser?.name,
      { targetId: existing.expenseId || id, reason: reason?.trim(), metadata: { amount: existing.amount } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'expenses', id), {
          status: newStatus,
          updatedAt: today,
          ...(updatedExp.approvedBy ? { approvedBy: updatedExp.approvedBy } : {}),
          ...(updatedExp.approvedAt ? { approvedAt: updatedExp.approvedAt } : {}),
          ...(updatedExp.approvalReason ? { approvalReason: updatedExp.approvalReason } : {}),
          ...(updatedExp.rejectionReason ? { rejectionReason: updatedExp.rejectionReason } : {}),
        });
        await setDoc(doc(db, 'expenseApprovals', approvalEntry.id), approvalEntry);
      } catch (e) {
        console.warn('Expense transition persist notice:', e);
      }
    }
  };

  const updateExpensePolicy = async (
    policy: ExpenseApprovalPolicy,
    actorName: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update expense policy');
    setExpensePolicy(policy);
    await logAction(
      'EXPENSE_POLICY_UPDATED',
      'Expenses',
      `Updated approval limits (Auto: ₹${policy.autoApproveLimit}, Accountant cap: ₹${policy.accountantLimit}) by ${actorName}`,
      currentUser?.name,
      { targetId: 'expensePolicy' }
    );
    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'clinicSettings', 'expensePolicy'), {
          ...policy,
          updatedBy: actorName,
        });
      } catch (err) {
        reportConnectivityFailure(err);
      }
    }
  };

  const addSalaryPayment = async (
    data: Omit<SalaryPayment, 'id' | 'paymentId' | 'netAmount' | 'createdAt'>
  ): Promise<SalaryPayment> => {
    assertOnlineForLiveWrite('record salary payment');
    const netPaise = Math.max(0, toPaise(data.grossAmount) - toPaise(data.deductions));
    const today = getClinicToday();

    const newSal: SalaryPayment = {
      ...data,
      id: `sal-${Date.now()}`,
      paymentId: `SAL-2026-0${301 + salaryPayments.length}`,
      netAmount: fromPaise(netPaise),
      verificationStatus: 'Recorded',
      createdAt: today,
    };

    setSalaryPayments((prev) => [newSal, ...prev]);
    await logAction(
      'SALARY_PAYMENT_RECORDED',
      'Payroll',
      `Recorded salary disbursement ${newSal.paymentId} for ${newSal.staffName} (${newSal.salaryPeriod})`,
      currentUser?.name,
      { targetId: newSal.paymentId, metadata: { netAmount: newSal.netAmount } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'salaryPayments', newSal.id), newSal);
      } catch (e) {
        console.warn('Salary payment persist notice:', e);
      }
    }

    return newSal;
  };

  const updateReconciliationVerification = async (
    sourceType:
      | 'Patient Payment'
      | 'Patient Refund'
      | 'Supplier Payment'
      | 'Operating Expense'
      | 'Staff Salary',
    sourceId: string,
    status: VerificationStatus,
    verifiedBy: string,
    bankRef?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update reconciliation verification');
    const verifiedAt = `${getClinicToday()} ${formatTime(new Date())}`;

    if (sourceType === 'Patient Payment') {
      setPayments((prev) =>
        prev.map((p) =>
          p.id === sourceId
            ? {
                ...p,
                verificationStatus: status,
                verifiedBy,
                verifiedAt,
                bankStatementRef: bankRef || p.bankStatementRef,
              }
            : p
        )
      );
      if (firebaseUser && !isDemoMode) {
        updateDoc(doc(db, 'payments', sourceId), {
          verificationStatus: status,
          verifiedBy,
          verifiedAt,
          ...(bankRef ? { bankStatementRef: bankRef } : {}),
        }).catch(() => {});
      }
    } else if (sourceType === 'Patient Refund') {
      setRefunds((prev) =>
        prev.map((r) => (r.id === sourceId ? { ...r, verificationStatus: status } : r))
      );
      if (firebaseUser && !isDemoMode) {
        updateDoc(doc(db, 'refunds', sourceId), { verificationStatus: status }).catch(() => {});
      }
    } else if (sourceType === 'Supplier Payment') {
      setSupplierPayments((prev) =>
        prev.map((sp) =>
          sp.id === sourceId
            ? { ...sp, verificationStatus: status, verifiedBy, verifiedAt }
            : sp
        )
      );
      if (firebaseUser && !isDemoMode) {
        updateDoc(doc(db, 'supplierPayments', sourceId), {
          verificationStatus: status,
          verifiedBy,
          verifiedAt,
        }).catch(() => {});
      }
    } else if (sourceType === 'Operating Expense') {
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === sourceId ? { ...e, verificationStatus: status, verifiedBy } : e
        )
      );
      if (firebaseUser && !isDemoMode) {
        updateDoc(doc(db, 'expenses', sourceId), {
          verificationStatus: status,
          verifiedBy,
        }).catch(() => {});
      }
    } else if (sourceType === 'Staff Salary') {
      setSalaryPayments((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, verificationStatus: status } : s))
      );
      if (firebaseUser && !isDemoMode) {
        updateDoc(doc(db, 'salaryPayments', sourceId), { verificationStatus: status }).catch(
          () => {}
        );
      }
    }

    await logAction(
      'RECONCILIATION_UPDATED',
      'Finance',
      `Marked ${sourceType} (${sourceId}) as ${status} by ${verifiedBy}${bankRef ? ` [Ref: ${bankRef}]` : ''}`,
      currentUser?.name,
      { targetId: sourceId, metadata: { sourceType, status } }
    );
  };

  const addSupplier = async (
    data: Omit<Supplier, 'id' | 'supplierId' | 'balanceDue' | 'createdAt' | 'updatedAt'>
  ): Promise<Supplier> => {
    assertOnlineForLiveWrite('add a supplier');
    const nextIdNum = suppliers.length + 1;
    const today = getClinicToday();
    const newSup: Supplier = {
      ...data,
      id: `sup-${Date.now()}`,
      supplierId: `SUP-00${nextIdNum}`,
      balanceDue: data.openingBalance || 0,
      createdAt: today,
      updatedAt: today,
    };
    setSuppliers((prev) => [newSup, ...prev]);
    await logAction(
      'SUPPLIER_REGISTERED',
      'Suppliers',
      `Registered supplier: ${newSup.name} (${newSup.supplierId})`,
      currentUser?.name,
      { targetId: newSup.supplierId }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'suppliers', newSup.id), newSup);
      } catch (error) {
        console.warn('Firestore supplier save notice:', error);
      }
    }

    return newSup;
  };

  const updateSupplier = async (id: string, data: Partial<Supplier>): Promise<void> => {
    assertOnlineForLiveWrite('update supplier');
    const today = getClinicToday();
    setSuppliers((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...data, updatedAt: today } : s))
    );
    await logAction('SUPPLIER_UPDATED', 'Suppliers', `Updated supplier record (${id})`, currentUser?.name, {
      targetId: id,
    });
    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'suppliers', id), { ...data, updatedAt: today });
      } catch (e) {
        console.warn('Supplier update notice:', e);
      }
    }
  };

  const addPurchaseOrder = async (
    data: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'date' | 'status'>
  ): Promise<PurchaseOrder> => {
    assertOnlineForLiveWrite('create a purchase order');
    const nextPoNum = 315 + purchases.length;
    const today = getClinicToday();
    const newPo: PurchaseOrder = {
      ...data,
      id: `po-${Date.now()}`,
      orderNumber: `PO-2026-0${nextPoNum}`,
      date: today,
      status: 'Pending Approval',
    };
    setPurchases((prev) => [newPo, ...prev]);
    await logAction(
      'PO_CREATED',
      'Purchases',
      `Created Purchase Order ${newPo.orderNumber} for ${newPo.supplierName}`,
      currentUser?.name,
      { targetId: newPo.orderNumber }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'purchases', newPo.id), newPo);
      } catch (error) {
        console.warn('Firestore PO save notice:', error);
      }
    }

    return newPo;
  };

  const updatePOStatus = async (id: string, status: POStatus): Promise<void> => {
    assertOnlineForLiveWrite('update purchase order status');
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    await logAction(
      'PO_STATUS_UPDATED',
      'Purchases',
      `Purchase order ${id} status changed to '${status}'.`,
      currentUser?.name,
      { targetId: id, metadata: { status } }
    );
    if (firebaseUser && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'purchases', id), { status });
      } catch (e) {
        console.warn('PO status update notice:', e);
      }
    }
  };

  const receiveGoods = async (
    poId: string,
    receiptData: Omit<PurchaseReceipt, 'id' | 'receiptNumber'>
  ): Promise<PurchaseReceipt> => {
    assertOnlineForLiveWrite('record goods receipt');
    const today = getClinicToday();
    const nextGrnNum = 89 + purchaseReceipts.length;
    const receipt: PurchaseReceipt = {
      ...receiptData,
      receivedDate: receiptData.receivedDate || today,
      id: `rcpt-${Date.now()}`,
      receiptNumber: `GRN-2026-0${nextGrnNum}`,
    };

    const existingPo = purchases.find((po) => po.id === poId);
    const updatedPoItems = existingPo
      ? existingPo.items.map((it) => {
          const recItem = receipt.items.find((ri) => ri.medicineId === it.medicineId);
          return recItem ? { ...it, receivedQuantity: it.quantity } : it;
        })
      : [];

    setPurchaseReceipts((prev) => [receipt, ...prev]);

    setPurchases((prev) =>
      prev.map((po) =>
        po.id === poId
          ? {
              ...po,
              status: 'Received',
              receiptRef: receipt.receiptNumber,
              items: updatedPoItems,
            }
          : po
      )
    );

    const createdBatches: MedicineBatch[] = [];
    const createdMovements: StockMovementRecord[] = [];
    const medUpdates: Array<{ id: string; fields: Partial<Medicine> }> = [];
    const nowIso = new Date().toISOString();

    for (const ri of receipt.items) {
      const existingMed = medicines.find((m) => m.id === ri.medicineId);
      const addedQty = ri.receivedQty + ri.freeQty;
      const prevStock = existingMed?.stock || 0;
      const nextStock = prevStock + addedQty;
      const fields: Partial<Medicine> = {
        stock: nextStock,
        purchasePrice: ri.purchaseRate,
        mrp: ri.mrp,
        sellingPrice: ri.sellingPrice,
        batchNumber: ri.batchNumber,
        expiryDate: ri.expiryDate,
      };
      medUpdates.push({ id: ri.medicineId, fields });

      const targetBranchId = activeBranchId || DEFAULT_BRANCH_ID;
      const batchObj: MedicineBatch = {
        id: `bat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        medicineId: ri.medicineId,
        medicineName: ri.medicineName,
        batchNumber: ri.batchNumber,
        expiryDate: ri.expiryDate,
        mrp: ri.mrp,
        sellingPrice: ri.sellingPrice,
        purchasePrice: ri.purchaseRate,
        stock: addedQty,
        unit: existingMed?.unit || 'Strip (10 tabs)',
        rackLocation: existingMed?.rackLocation || 'Main Store',
        receivedDate: receipt.receivedDate,
        branchId: targetBranchId,
      };
      createdBatches.push(batchObj);

      if (addedQty > 0) {
        createdMovements.push(
          omitUndefined({
            id: `mov-grn-${receipt.id}-${batchObj.id}`,
            medicineId: ri.medicineId,
            medicineName: ri.medicineName,
            batchId: batchObj.id,
            batchNumber: batchObj.batchNumber,
            expiryDate: batchObj.expiryDate,
            type: 'INWARD_GRN',
            quantityDelta: addedQty,
            previousStock: prevStock,
            newStock: nextStock,
            referenceType: 'PurchaseReceipt',
            referenceId: receipt.id,
            reason: `GRN ${receipt.receiptNumber} from ${receipt.supplierName}`,
            performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
            performedByName: currentUser?.name || 'Pharmacy Staff',
            performedByRole: currentUser?.role,
            createdAt: nowIso,
            branchId: targetBranchId,
          })
        );
      }
    }

    setMedicines((prev) =>
      prev.map((m) => {
        const upd = medUpdates.find((u) => u.id === m.id);
        return upd ? { ...m, ...upd.fields } : m;
      })
    );
    if (createdBatches.length > 0) {
      setMedicineBatches((prev) => [...createdBatches, ...prev]);
    }
    if (createdMovements.length > 0) {
      setStockMovements((prev) => [...createdMovements, ...prev]);
    }

    const totalValPaise = receipt.items.reduce(
      (acc, x) => acc + x.receivedQty * toPaise(x.purchaseRate),
      0
    );
    const taxPaise = Math.round(totalValPaise * 0.05);
    const freightPaise = 25000;
    const grandTotalPaise = totalValPaise + taxPaise + freightPaise;

    const newInv: PurchaseInvoice = {
      id: `pinv-${Date.now()}`,
      invoiceNumber: `PINV-2026-${Math.floor(100 + Math.random() * 900)}`,
      supplierId: receipt.supplierId,
      supplierName: receipt.supplierName,
      receiptRef: receipt.receiptNumber,
      date: today,
      items: receipt.items,
      subtotal: fromPaise(totalValPaise),
      discount: 0,
      taxAmount: fromPaise(taxPaise),
      freight: fromPaise(freightPaise),
      grandTotal: fromPaise(grandTotalPaise),
      paidAmount: 0,
      outstandingAmount: fromPaise(grandTotalPaise),
      paymentStatus: 'Unpaid',
    };

    setPurchaseInvoices((prev) => [newInv, ...prev]);

    const targetSup = suppliers.find((s) => s.id === receipt.supplierId);
    const nextSupBalance = targetSup
      ? fromPaise(toPaise(targetSup.balanceDue) + grandTotalPaise)
      : undefined;

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === receipt.supplierId && nextSupBalance !== undefined
          ? { ...s, balanceDue: nextSupBalance, updatedAt: today }
          : s
      )
    );

    const newLedger: SupplierLedgerEntry = {
      id: `led-${Date.now()}`,
      supplierId: receipt.supplierId,
      date: today,
      type: 'Purchase Invoice',
      referenceNumber: newInv.invoiceNumber,
      debit: newInv.grandTotal,
      credit: 0,
      balance: nextSupBalance ?? 0,
      notes: `GRN Inward ${receipt.receiptNumber}`,
    };
    setSupplierLedger((prev) => [newLedger, ...prev]);

    await logAction(
      'GOODS_RECEIVED',
      'Purchases',
      `Confirmed GRN ${receipt.receiptNumber} from ${receipt.supplierName} (${receipt.items.length} SKUs)`,
      currentUser?.name,
      { targetId: receipt.receiptNumber }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'purchaseReceipts', receipt.id), omitUndefined(receipt));
        await setDoc(doc(db, 'purchaseInvoices', newInv.id), omitUndefined(newInv));
        if (existingPo) {
          await updateDoc(doc(db, 'purchases', poId), {
            status: 'Received',
            receiptRef: receipt.receiptNumber,
            items: updatedPoItems,
          });
        }
        for (const u of medUpdates) {
          await updateDoc(doc(db, 'medicines', u.id), omitUndefined(u.fields));
        }
        for (const b of createdBatches) {
          await setDoc(doc(db, 'medicineBatches', b.id), omitUndefined(b));
        }
        for (const mv of createdMovements) {
          await setDoc(doc(db, 'stockMovements', mv.id), mv);
        }
        if (nextSupBalance !== undefined) {
          await updateDoc(doc(db, 'suppliers', receipt.supplierId), {
            balanceDue: nextSupBalance,
            updatedAt: today,
          });
        }
      } catch (e) {
        console.warn('Receipt persist notice:', e);
      }
    }

    return receipt;
  };

  const addSupplierPayment = async (
    payData: Omit<SupplierPayment, 'id' | 'paymentId' | 'date'>
  ): Promise<SupplierPayment> => {
    assertOnlineForLiveWrite('record supplier payment');
    const today = getClinicToday();
    const pay: SupplierPayment = {
      ...payData,
      id: `pay-${Date.now()}`,
      paymentId: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
      date: today,
      verificationStatus: 'Recorded',
    };

    const targetSup = suppliers.find((s) => s.id === pay.supplierId);
    const nextSupBalance = targetSup
      ? fromPaise(Math.max(0, toPaise(targetSup.balanceDue) - toPaise(pay.amount)))
      : undefined;

    setSupplierPayments((prev) => [pay, ...prev]);

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === pay.supplierId && nextSupBalance !== undefined
          ? { ...s, balanceDue: nextSupBalance, updatedAt: today }
          : s
      )
    );

    const led: SupplierLedgerEntry = {
      id: `led-${Date.now()}`,
      supplierId: pay.supplierId,
      date: today,
      type: 'Payment Made',
      referenceNumber: pay.paymentId,
      debit: 0,
      credit: pay.amount,
      balance: nextSupBalance ?? 0,
      notes: `Paid via ${pay.paymentMethod} (${pay.paymentRef || 'Direct'})`,
    };
    setSupplierLedger((prev) => [led, ...prev]);

    await logAction(
      'SUPPLIER_PAYMENT',
      'Accounts',
      `Recorded payment of ₹${pay.amount.toLocaleString()} to ${pay.supplierName}`,
      currentUser?.name,
      { targetId: pay.paymentId, metadata: { amount: pay.amount } }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'supplierPayments', pay.id), pay);
        if (nextSupBalance !== undefined) {
          await updateDoc(doc(db, 'suppliers', pay.supplierId), {
            balanceDue: nextSupBalance,
            updatedAt: today,
          });
        }
      } catch (e) {
        console.warn('Payment persist notice:', e);
      }
    }

    return pay;
  };

  const addPurchaseReturn = async (
    retData: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'date'>
  ): Promise<PurchaseReturn> => {
    assertOnlineForLiveWrite('record purchase return');
    const today = getClinicToday();
    const ret: PurchaseReturn = {
      ...retData,
      id: `ret-${Date.now()}`,
      returnNumber: `RET-2026-${Math.floor(100 + Math.random() * 900)}`,
      date: today,
    };

    setPurchaseReturns((prev) => [ret, ...prev]);

    const matchedMed =
      ret.status === 'Approved'
        ? medicines.find((m) =>
            m.name.toLowerCase().includes(ret.medicineName.toLowerCase())
          )
        : undefined;
    const prevMedStock = matchedMed?.stock ?? 0;
    const nextMedStock = matchedMed
      ? Math.max(0, matchedMed.stock - ret.returnQty)
      : undefined;

    const matchedBatch =
      matchedMed && ret.status === 'Approved'
        ? medicineBatches.find(
            (b) =>
              b.medicineId === matchedMed.id &&
              b.batchNumber.toLowerCase() === (ret.batchNumber || '').toLowerCase()
          ) || medicineBatches.find((b) => b.medicineId === matchedMed.id && b.stock > 0)
        : undefined;
    const nextBatchStock = matchedBatch
      ? Math.max(0, matchedBatch.stock - ret.returnQty)
      : undefined;

    const returnMovement: StockMovementRecord | null =
      ret.status === 'Approved' && matchedMed && nextMedStock !== undefined
        ? omitUndefined({
            id: `mov-pret-${ret.id}`,
            medicineId: matchedMed.id,
            medicineName: matchedMed.name,
            batchId: matchedBatch?.id || `bat-${matchedMed.id}-primary`,
            batchNumber: matchedBatch?.batchNumber || ret.batchNumber || matchedMed.batchNumber,
            expiryDate: matchedBatch?.expiryDate || matchedMed.expiryDate,
            type: 'PURCHASE_RETURN',
            quantityDelta: -ret.returnQty,
            previousStock: matchedBatch ? matchedBatch.stock : prevMedStock,
            newStock: nextBatchStock ?? nextMedStock,
            referenceType: 'PurchaseReturn',
            referenceId: ret.id,
            reason: `Purchase return ${ret.returnNumber} to ${ret.supplierName}`,
            performedByUid: firebaseUser?.uid || currentUser?.uid || currentUser?.id,
            performedByName: currentUser?.name || 'Pharmacy Staff',
            performedByRole: currentUser?.role,
            createdAt: new Date().toISOString(),
          })
        : null;

    const targetSup =
      ret.status === 'Approved'
        ? suppliers.find((s) => s.id === ret.supplierId)
        : undefined;
    const nextSupBalance = targetSup
      ? fromPaise(Math.max(0, toPaise(targetSup.balanceDue) - toPaise(ret.creditAmount)))
      : undefined;

    if (ret.status === 'Approved') {
      if (matchedMed && nextMedStock !== undefined) {
        setMedicines((prev) =>
          prev.map((m) => (m.id === matchedMed.id ? { ...m, stock: nextMedStock } : m))
        );
      }
      if (matchedBatch && nextBatchStock !== undefined) {
        setMedicineBatches((prev) =>
          prev.map((b) => (b.id === matchedBatch.id ? { ...b, stock: nextBatchStock } : b))
        );
      }
      if (returnMovement) {
        setStockMovements((prev) => [returnMovement, ...prev]);
      }

      if (targetSup && nextSupBalance !== undefined) {
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === ret.supplierId
              ? { ...s, balanceDue: nextSupBalance, updatedAt: today }
              : s
          )
        );
      }
    }

    await logAction(
      'PURCHASE_RETURN',
      'Purchases',
      `Logged return of ${ret.returnQty} units of ${ret.medicineName} to ${ret.supplierName}`,
      currentUser?.name,
      { targetId: ret.returnNumber }
    );

    if (firebaseUser && !isDemoMode) {
      try {
        await setDoc(doc(db, 'purchaseReturns', ret.id), omitUndefined(ret));
        if (ret.status === 'Approved') {
          if (matchedMed && nextMedStock !== undefined) {
            await updateDoc(doc(db, 'medicines', matchedMed.id), { stock: nextMedStock });
          }
          if (matchedBatch && nextBatchStock !== undefined) {
            await updateDoc(doc(db, 'medicineBatches', matchedBatch.id), {
              stock: nextBatchStock,
            }).catch(() => {});
          }
          if (returnMovement) {
            await setDoc(doc(db, 'stockMovements', returnMovement.id), returnMovement);
          }
          if (targetSup && nextSupBalance !== undefined) {
            await updateDoc(doc(db, 'suppliers', ret.supplierId), {
              balanceDue: nextSupBalance,
              updatedAt: today,
            });
          }
        }
      } catch (e) {
        console.warn('Return persist notice:', e);
      }
    }

    return ret;
  };

  const syncBoundedAnalyticsWindow = useCallback(
    async (startDate: string, endDate: string): Promise<void> => {
      if (!firebaseUser || isDemoMode) return;
      setIsSyncing(true);
      try {
        const res = await queryAnalyticsWindowFromFirestore(startDate, endDate, 200);
        const mergeById = <T extends { id: string }>(prev: T[], incoming: T[]): T[] => {
          if (incoming.length === 0) return prev;
          const map = new Map<string, T>();
          for (const item of prev) map.set(item.id, item);
          for (const item of incoming) map.set(item.id, item);
          return Array.from(map.values());
        };
        setAppointments((prev) => mergeById(prev, res.appointments));
        setInvoices((prev) => mergeById(prev, res.invoices));
        setPayments((prev) => mergeById(prev, res.payments));
        setRefunds((prev) => mergeById(prev, res.refunds));
        setExpenses((prev) => mergeById(prev, res.expenses));
        setPurchases((prev) => mergeById(prev, res.purchases));
        setSupplierPayments((prev) => mergeById(prev, res.supplierPayments));
        reportConnectivitySuccess();
      } catch (err) {
        reportConnectivityFailure(err);
        throw err;
      } finally {
        setIsSyncing(false);
      }
    },
    [firebaseUser, isDemoMode]
  );

  const recordReportExportAudit = useCallback(
    async (params: {
      reportId: BiReportId;
      reportTitle: string;
      format: 'CSV' | 'PDF_PRINT';
      dateRangeLabel: string;
      rowCount: number;
    }): Promise<void> => {
      if (!canPerform('reports', 'export')) {
        await logAccessDenied(
          'reports',
          'export',
          params.reportId,
          `Role '${currentUser?.role || 'Unknown'}' lacks permission 'reports.export'.`
        );
        throw new Error(
          `Export denied: your role (${currentUser?.role || 'Staff'}) does not have report export permission.`
        );
      }

      await logAction(
        'REPORT_EXPORTED',
        'Reports',
        `Exported ${params.reportTitle} (${params.format}, ${params.rowCount} rows) for ${params.dateRangeLabel}`,
        currentUser?.name,
        {
          targetId: params.reportId,
          metadata: {
            format: params.format,
            dateRange: params.dateRangeLabel,
            rowCount: params.rowCount,
          },
        }
      );

      if (firebaseUser && !isDemoMode && currentUser) {
        const exportRec: ReportExportAuditRecord = {
          id: `rexp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          reportId: params.reportId,
          reportTitle: params.reportTitle.slice(0, 128),
          format: params.format,
          dateRangeLabel: params.dateRangeLabel.slice(0, 128),
          rowCount: params.rowCount,
          exportedByUid: firebaseUser.uid,
          exportedByName: currentUser.name.slice(0, 128),
          exportedByRole: currentUser.role,
          exportedAt: new Date().toISOString(),
        };
        await appendReportExportAuditInFirestore(exportRec).catch(() => {});
      }
    },
    [canPerform, currentUser, firebaseUser, isDemoMode, logAccessDenied, logAction]
  );

  // =========================================================================
  // PHASE 13: PATIENT PORTAL & STAFF LINKING GOVERNANCE ACTIONS
  // =========================================================================

  const refreshPatientWorkspace = useCallback(async () => {
    if (!isPatientSession) return;
    if (firebaseUser && !isDemoMode) {
      try {
        await refreshPatientAccount();
        if (isPatientActiveLinked && patientAccount?.linkedPatientDocId) {
          const scoped = await loadPatientScopedWorkspaceFromFirestore({
            uid: firebaseUser.uid,
            linkedPatientDocId: patientAccount.linkedPatientDocId,
            linkedPatientCode: patientAccount.linkedPatientId,
          });
          setMyPatientRecord(scoped.patient);
          setPatientScopedAppointments(scoped.appointments);
          setPatientScopedConsultations(
            scoped.consultations.filter((c) =>
              isConsultationApprovedForPatient(
                c,
                patientAccount.linkedPatientDocId,
                patientAccount.linkedPatientId
              )
            )
          );
          setPatientScopedInvoices(scoped.invoices);
          setPatientScopedPayments(scoped.payments);
          setPatientScopedRefunds(scoped.refunds);
          setAppointmentSlots(scoped.slotLocks);
          setPatientCorrectionRequests(scoped.correctionRequests);
          setPatientScopedNotifications(scoped.notifications);
          setPatientScopedFollowUps(
            getPatientVisibleFollowUps(
              scoped.followUps,
              patientAccount.linkedPatientDocId,
              patientAccount.linkedPatientId,
              getClinicToday()
            )
          );
          setMyPatientCommPreferences(scoped.communicationPreferences);
          setPatientConsents(scoped.consents);
          setPatientConsentHistory(scoped.consentHistory);
          setPatientScopedLabResults(
            filterReleasedLabResultsForPatient(
              scoped.labResults,
              patientAccount.linkedPatientDocId,
              patientAccount.linkedPatientId
            )
          );
          setPatientScopedVaccinationsRaw(scoped.vaccinations);
          setPatientScopedFeedbackRaw(scoped.feedback);
          setPatientScopedComplaintsRaw(scoped.complaints);
          setPatientScopedCertificatesRaw(scoped.certificates);
          setPatientScopedExternalRecordsRaw(scoped.externalRecords);
          setPatientScopedAllergiesRaw(scoped.allergies);
          setPatientScopedAdrsRaw(scoped.adverseReactions);
          setPatientScopedChronicRaw(scoped.chronicConditions);
          setPatientScopedMonPlansRaw(scoped.monitoringPlans);
          setPatientScopedReviewsRaw(scoped.chronicReviews);
          setPatientScopedMeasurementsRaw(scoped.selfMeasurements);
        }
        reportConnectivitySuccess();
      } catch (err) {
        reportConnectivityFailure(err);
        throw err;
      }
    }
  }, [
    isPatientSession,
    firebaseUser,
    isDemoMode,
    refreshPatientAccount,
    isPatientActiveLinked,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
  ]);

  const submitPatientLinkRequest = async (params: {
    claimedPatientCode?: string;
    claimedName: string;
    claimedPhone: string;
    claimedDobOrAge?: string;
    notes?: string;
  }): Promise<PatientLinkRequest> => {
    assertOnlineForLiveWrite('submit verification request');
    if (!patientAccount) {
      throw new Error('You must sign in with a patient account first.');
    }
    if (firebaseUser && !firebaseUser.emailVerified) {
      throw new Error('Please verify your email address before requesting patient record linking.');
    }

    const req: PatientLinkRequest = {
      id: `plink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      patientUid: patientAccount.uid,
      patientEmail: patientAccount.email,
      patientName: patientAccount.name,
      claimedPatientCode: params.claimedPatientCode?.trim() || undefined,
      claimedName: params.claimedName.trim(),
      claimedPhone: params.claimedPhone.trim(),
      claimedDobOrAge: params.claimedDobOrAge?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await submitPatientLinkRequestInFirestore(req);
      if (!ok) {
        throw new Error('Unable to submit verification request. Please try again.');
      }
      await refreshPatientAccount();
      await appendAuditLogInFirestore(
        createAuditLogRecord({
          actorUid: firebaseUser.uid,
          userName: patientAccount.name,
          userRole: 'Receptionist',
          action: 'PATIENT_LINK_REQUESTED',
          module: 'PatientPortal',
          targetId: req.id,
          result: 'Success',
          details: `Patient account (${patientAccount.email}) submitted record-linking verification request.`,
        })
      ).catch(() => {});
    }

    setPatientLinkRequests((prev) => [req, ...prev]);
    setPatientAccounts((prev) =>
      prev.map((a) =>
        a.uid === patientAccount.uid
          ? {
              ...a,
              status: 'pending_verification',
              claimedPatientCode: req.claimedPatientCode,
              claimedPhone: req.claimedPhone,
              claimedDobOrAge: req.claimedDobOrAge,
              linkRequestedAt: req.createdAt,
            }
          : a
      )
    );
    return req;
  };

  const approvePatientLinkRequest = async (
    requestId: string,
    patientDocId: string,
    reviewNotes?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('approve patient portal link');
    if (!canPerform('patients', 'edit') && currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'approve', requestId);
      throw new Error('Only authorized clinic staff (Admin or Receptionist) can approve patient portal links.');
    }

    const req = patientLinkRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Patient link request not found.');
    const targetPatient = patients.find((p) => p.id === patientDocId);
    if (!targetPatient) throw new Error('Selected clinical patient record not found.');

    // Anti-duplicate guard in local cache + Firestore lock
    const existingActiveForPatient = patientAccounts.find(
      (a) =>
        a.linkedPatientDocId === targetPatient.id &&
        a.status === 'active' &&
        a.uid !== req.patientUid
    );
    if (existingActiveForPatient || (targetPatient.portalUid && targetPatient.portalUid !== req.patientUid)) {
      throw new Error(
        `Patient ${targetPatient.patientId} (${targetPatient.name}) is already linked to another active portal account.`
      );
    }

    if (firebaseUser && !isDemoMode) {
      await approvePatientLinkInFirestore({
        requestId,
        patientUid: req.patientUid,
        patientDoc: targetPatient,
        reviewerUid: firebaseUser.uid,
        reviewerName: currentUser?.name || 'Clinic Staff',
        reviewNotes,
      });
    }

    const nowIso = new Date().toISOString();
    setPatients((prev) =>
      prev.map((p) => (p.id === targetPatient.id ? { ...p, portalUid: req.patientUid } : p))
    );
    setPatientLinkRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Approved',
              resolvedPatientDocId: targetPatient.id,
              resolvedPatientId: targetPatient.patientId,
              reviewedByName: currentUser?.name || 'Clinic Staff',
              reviewNotes: reviewNotes || 'Verified against clinic registry',
              reviewedAt: nowIso,
            }
          : r
      )
    );
    setPatientAccounts((prev) => {
      const exists = prev.some((a) => a.uid === req.patientUid);
      const updatedAcct: PatientAccount = {
        uid: req.patientUid,
        email: req.patientEmail,
        name: req.patientName,
        status: 'active',
        linkedPatientDocId: targetPatient.id,
        linkedPatientId: targetPatient.patientId,
        approvedByName: currentUser?.name || 'Clinic Staff',
        approvedAt: nowIso,
        createdAt: req.createdAt,
      };
      return exists
        ? prev.map((a) => (a.uid === req.patientUid ? { ...a, ...updatedAcct } : a))
        : [updatedAcct, ...prev];
    });

    await logAction(
      'PATIENT_PORTAL_LINK_APPROVED',
      'Patients',
      `Approved portal link for ${req.patientEmail} -> ${targetPatient.patientId} (${targetPatient.name})`,
      currentUser?.name,
      { targetId: targetPatient.patientId, metadata: { patientUid: req.patientUid } }
    );

    const safeNotif = buildPrivacySafePatientNotificationText(
      'Patient Portal Access Approved',
      `Your patient account has been verified and linked to SmartCare Clinic (${targetPatient.patientId}).`
    );
    createNotification({
      recipientUid: req.patientUid,
      recipientPatientId: targetPatient.id,
      title: safeNotif.title,
      message: safeNotif.message,
      type: 'patient_link_approved',
      category: 'patient_portal',
      relatedRecordId: targetPatient.patientId,
      isEssentialSecurity: true,
    }).catch(() => {});
  };

  const rejectPatientLinkRequest = async (requestId: string, reason: string): Promise<void> => {
    assertOnlineForLiveWrite('reject patient portal link');
    if (!canPerform('patients', 'edit') && currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'approve', requestId);
      throw new Error('Only authorized clinic staff can reject patient portal link requests.');
    }

    const req = patientLinkRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Link request not found.');

    if (firebaseUser && !isDemoMode) {
      await rejectPatientLinkInFirestore({
        requestId,
        patientUid: req.patientUid,
        reviewerUid: firebaseUser.uid,
        reviewerName: currentUser?.name || 'Clinic Staff',
        reason,
      });
    }

    const nowIso = new Date().toISOString();
    setPatientLinkRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'Rejected',
              reviewedByName: currentUser?.name || 'Clinic Staff',
              reviewNotes: reason,
              reviewedAt: nowIso,
            }
          : r
      )
    );
    setPatientAccounts((prev) =>
      prev.map((a) =>
        a.uid === req.patientUid
          ? { ...a, status: 'rejected', rejectionReason: reason, approvedAt: nowIso }
          : a
      )
    );

    await logAction(
      'PATIENT_PORTAL_LINK_REJECTED',
      'Patients',
      `Rejected portal link request ${requestId} for ${req.patientEmail}: ${reason}`,
      currentUser?.name,
      { targetId: requestId }
    );
  };

  const updatePatientPortalAccess = async (
    patientUid: string,
    status: 'active' | 'suspended' | 'unlinked',
    reason?: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('update patient portal access');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'manage', patientUid);
      throw new Error('Only authorized clinic staff can update patient portal access.');
    }

    const acct = patientAccounts.find((a) => a.uid === patientUid);
    if (firebaseUser && !isDemoMode) {
      await updatePatientPortalAccessStatusInFirestore({
        patientUid,
        linkedPatientDocId: acct?.linkedPatientDocId,
        status,
        reviewerUid: firebaseUser.uid,
        reviewerName: currentUser?.name || 'Clinic Staff',
        reason,
      });
    }

    setPatientAccounts((prev) =>
      prev.map((a) =>
        a.uid === patientUid
          ? {
              ...a,
              status,
              ...(status === 'unlinked'
                ? { linkedPatientDocId: undefined, linkedPatientId: undefined }
                : {}),
              ...(reason ? { rejectionReason: reason } : {}),
            }
          : a
      )
    );

    if (status === 'unlinked' && acct?.linkedPatientDocId) {
      setPatients((prev) =>
        prev.map((p) => (p.id === acct.linkedPatientDocId ? { ...p, portalUid: undefined } : p))
      );
    }

    await logAction(
      `PATIENT_PORTAL_${status.toUpperCase()}`,
      'Patients',
      `Patient portal access (${patientUid}) updated to '${status}'.`,
      currentUser?.name,
      { targetId: patientUid }
    );
  };

  const updateOwnPatientContact = async (updates: {
    phone: string;
    address: string;
    emergencyContact: { name: string; relationship: string; phone: string };
  }): Promise<void> => {
    assertOnlineForLiveWrite('update contact information');
    if (!isPatientSession || !isPatientActiveLinked || !myPatientRecord) {
      throw new Error('Only verified, linked patients can update their contact profile.');
    }

    const check = validatePermittedContactUpdate(updates as unknown as Record<string, unknown>);
    if (!check.valid) {
      throw new Error(check.error);
    }

    if (firebaseUser && !isDemoPatient) {
      await updateOwnPatientContactInFirestore(myPatientRecord.id, check.sanitized);
      await appendAuditLogInFirestore(
        createAuditLogRecord({
          actorUid: firebaseUser.uid,
          userName: myPatientRecord.name,
          userRole: 'Receptionist',
          action: 'PATIENT_CONTACT_UPDATED',
          module: 'PatientPortal',
          targetId: myPatientRecord.patientId,
          result: 'Success',
          details: `Patient updated permitted contact/emergency info for ${myPatientRecord.patientId}.`,
        })
      ).catch(() => {});
    }

    setMyPatientRecord((prev) => (prev ? { ...prev, ...check.sanitized } : prev));
    setPatients((prev) =>
      prev.map((p) => (p.id === myPatientRecord.id ? { ...p, ...check.sanitized } : p))
    );
  };

  const submitPatientCorrectionRequest = async (params: {
    fieldName: PatientCorrectionRequest['fieldName'];
    currentValue?: string;
    requestedValue: string;
    reason: string;
  }): Promise<PatientCorrectionRequest> => {
    assertOnlineForLiveWrite('submit a correction request');
    if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
      throw new Error('Verified active patient profile required.');
    }
    if (!params.requestedValue.trim() || !params.reason.trim()) {
      throw new Error('Please enter both the requested value and reason for correction.');
    }

    const req: PatientCorrectionRequest = {
      id: `pcorr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      patientUid: patientAccount.uid,
      patientDocId: myPatientRecord.id,
      patientId: myPatientRecord.patientId,
      patientName: myPatientRecord.name,
      fieldName: params.fieldName,
      currentValue: params.currentValue,
      requestedValue: params.requestedValue.trim(),
      reason: params.reason.trim(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    if (firebaseUser && !isDemoPatient) {
      await submitPatientCorrectionRequestInFirestore(req);
    }

    setPatientCorrectionRequests((prev) => [req, ...prev]);

    await logAction(
      'PATIENT_CORRECTION_REQUESTED',
      'PatientPortal',
      `Correction request for ${myPatientRecord.patientId} (${params.fieldName}) submitted for staff review.`,
      myPatientRecord.name,
      { targetId: req.id }
    );

    return req;
  };

  const reviewPatientCorrectionRequest = async (
    requestId: string,
    decision: 'Approved' | 'Rejected',
    reviewNotes: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('review patient correction request');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'approve', requestId);
      throw new Error('Only authorized clinic staff can review patient correction requests.');
    }

    const req = patientCorrectionRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Correction request not found.');
    const pat = patients.find((p) => p.id === req.patientDocId);

    const patientUpdates: Partial<Patient> = {};
    if (decision === 'Approved' && pat) {
      if (req.fieldName === 'name') patientUpdates.name = req.requestedValue;
      if (req.fieldName === 'age') {
        const parsed = Number(req.requestedValue);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 130) patientUpdates.age = parsed;
      }
      if (
        req.fieldName === 'gender' &&
        (req.requestedValue === 'Male' || req.requestedValue === 'Female' || req.requestedValue === 'Other')
      ) {
        patientUpdates.gender = req.requestedValue;
      }
      if (req.fieldName === 'bloodGroup') {
        patientUpdates.bloodGroup = req.requestedValue as Patient['bloodGroup'];
      }
      if (req.fieldName === 'allergies') {
        patientUpdates.allergies = req.requestedValue
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      if (req.fieldName === 'chronicConditions') {
        patientUpdates.chronicConditions = req.requestedValue
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }

    if (firebaseUser && !isDemoMode) {
      await reviewCorrectionRequestInFirestore({
        requestId,
        decision,
        reviewerName: currentUser?.name || 'Clinic Staff',
        reviewNotes,
        patientDocId: pat?.id,
        patientUpdates,
      });
    }

    const nowIso = new Date().toISOString();
    if (decision === 'Approved' && pat && Object.keys(patientUpdates).length > 0) {
      setPatients((prev) =>
        prev.map((p) => (p.id === pat.id ? { ...p, ...patientUpdates } : p))
      );
    }
    setPatientCorrectionRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: decision,
              reviewedByName: currentUser?.name || 'Clinic Staff',
              reviewNotes,
              reviewedAt: nowIso,
            }
          : r
      )
    );

    await logAction(
      `PATIENT_CORRECTION_${decision.toUpperCase()}`,
      'Patients',
      `${decision} correction request ${requestId} (${req.fieldName}) for ${req.patientId}.`,
      currentUser?.name,
      { targetId: req.patientId }
    );

    const targetAcct = patientAccounts.find((a) => a.uid === req.patientUid);
    if (targetAcct) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        `Profile Request ${decision}`,
        `Your submitted profile update request for ${req.patientId} was ${decision.toLowerCase()} by clinic administration.`
      );
      createNotification({
        recipientUid: req.patientUid,
        title: safeMsg.title,
        message: safeMsg.message,
        type: 'patient_announcement',
        category: 'patient_portal',
        relatedRecordId: requestId,
      }).catch(() => {});
    }
  };

  const bookPatientPortalAppointment = async (params: {
    doctorName: string;
    department: string;
    date: string;
    time: string;
    type: Appointment['type'];
    symptoms: string;
    idempotencyKey?: string;
  }): Promise<Appointment> => {
    assertOnlineForLiveWrite('book an appointment');
    if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
      throw new Error('Only verified, staff-linked patient accounts can book appointments.');
    }
    if (!isValidClinicDateString(params.date)) {
      throw new Error('Please choose a valid appointment date.');
    }

    const { docSetting: doctor, canonicalDoctorName, doctorId, stableDoctorKey } =
      resolveDoctorMeta(params.doctorName);

    const { slots, closedReason } = computeDoctorAvailableSlots({
      doctor,
      date: params.date,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
    if (closedReason) {
      throw new Error(closedReason);
    }
    const chosenSlot = slots.find((s) => s.time.toUpperCase() === params.time.trim().toUpperCase());
    if (!chosenSlot || !chosenSlot.available) {
      throw new Error('Selected slot is no longer available. Please choose another available time.');
    }

    const duration = Math.max(
      5,
      doctor?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15
    );
    const step = doctor?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;
    const startMins = parseTimeToMinutes(chosenSlot.time);
    if (startMins === null) {
      throw new Error('Invalid appointment slot time.');
    }
    const endMins = Math.min(1440, startMins + duration);
    const coveredSlots = getAppointmentCoveredSlots(
      canonicalDoctorName,
      params.date,
      chosenSlot.time,
      duration,
      step
    );

    const recordId = params.idempotencyKey
      ? sanitizeFirestoreDocId(params.idempotencyKey, 'apt-')
      : `apt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const nowIso = new Date().toISOString();
    let assignedToken = Math.max(
      1,
      appointments
        .filter((a) => a.date === params.date && a.doctorName === canonicalDoctorName)
        .reduce((max, a) => Math.max(max, Number(a.tokenNumber) || 0), 0) + 1
    );
    let isRetry = false;
    let existingAppointment: Appointment | null = null;

    if (firebaseUser && !isDemoPatient) {
      const aptRef = doc(db, 'appointments', recordId);
      const slotRefs = coveredSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
      const counterId = buildQueueCounterId(stableDoctorKey, params.date);
      const counterRef = doc(db, 'queueCounters', counterId);
      const scheduleId = buildDoctorDayScheduleId(stableDoctorKey, params.date);
      const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);

      try {
        await runTransaction(db, async (transaction) => {
          isRetry = false;
          existingAppointment = null;

          // --- 1. ALL READS FIRST ---
          const aptSnap = await transaction.get(aptRef);
          if (aptSnap.exists()) {
            const existing = aptSnap.data() as Appointment;
            const isSameRequest = Boolean(
              (params.idempotencyKey && existing.idempotencyKey === params.idempotencyKey) ||
                (existing.patientUid === patientAccount.uid &&
                  existing.doctorName === canonicalDoctorName &&
                  existing.date === params.date &&
                  existing.time === chosenSlot.time)
            );
            if (isSameRequest) {
              isRetry = true;
              existingAppointment = existing;
              assignedToken = existing.tokenNumber;
              return;
            }
            throw new Error('Duplicate booking request ID detected. Please refresh and try again.');
          }

          const scheduleSnap = await transaction.get(scheduleRef);
          const slotSnaps = await Promise.all(slotRefs.map((r) => transaction.get(r)));
          const counterSnap = await transaction.get(counterRef);

          // --- 2. VALIDATIONS ---
          const existingIntervals: DoctorDayScheduleInterval[] = scheduleSnap.exists()
            ? ((scheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
                (iv) => iv.status === 'Booked' && iv.appointmentId !== recordId
              )
            : [];
          const overlap = existingIntervals.find(
            (iv) => Math.max(startMins, iv.startMinutes) < Math.min(endMins, iv.endMinutes)
          );
          if (overlap) {
            throw new Error('This appointment slot was just booked by another patient. Please pick another time.');
          }
          for (const sSnap of slotSnaps) {
            if (sSnap.exists() && (sSnap.data() as AppointmentSlotRecord).status === 'Booked') {
              throw new Error('This appointment slot was just booked by another patient. Please pick another time.');
            }
          }

          const nextSeq = counterSnap.exists()
            ? Math.max(1, Number(counterSnap.data()?.nextSequence) || 1)
            : 1;
          assignedToken = nextSeq;

          // --- 3. ALL WRITES ---
          transaction.set(
            counterRef,
            omitUndefined({
              id: counterId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: params.date,
              nextSequence: nextSeq + 1,
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          transaction.set(
            scheduleRef,
            omitUndefined({
              id: scheduleId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: params.date,
              bookedIntervals: [
                ...existingIntervals,
                {
                  appointmentId: recordId,
                  startMinutes: startMins,
                  endMinutes: endMins,
                  time: chosenSlot.time,
                  status: 'Booked' as const,
                },
              ],
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          coveredSlots.forEach((slotObj, idx) => {
            transaction.set(
              slotRefs[idx],
              omitUndefined({
                id: slotObj.slotId,
                doctorName: canonicalDoctorName,
                date: params.date,
                time: slotObj.time,
                status: 'Booked' as const,
                bookedByUid: patientAccount.uid,
                appointmentId: recordId,
                updatedAt: nowIso,
              })
            );
          });

          const aptPayload: Appointment = omitUndefined({
            id: recordId,
            tokenNumber: assignedToken,
            patientId: myPatientRecord.id,
            patientName: myPatientRecord.name,
            patientPhone: myPatientRecord.phone,
            doctorId,
            doctorName: canonicalDoctorName,
            department: params.department || doctor?.department || 'General Internal Medicine',
            date: params.date,
            time: chosenSlot.time,
            type: params.type,
            status: 'Scheduled',
            symptoms: params.symptoms.trim() || 'Online patient portal booking',
            fee: doctor?.consultationFee ?? clinicSettings.defaultConsultationFee,
            bookingSource: 'Patient Portal',
            patientUid: patientAccount.uid,
            cancellationRequested: false,
            durationMinutes: duration,
            idempotencyKey: params.idempotencyKey,
          });
          transaction.set(aptRef, aptPayload);
        });

        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Your appointment booking was not saved.');
        }
        throw new Error(error?.message || 'Unable to book appointment slot.');
      }

      if (isRetry && existingAppointment) {
        const retried = existingAppointment as Appointment;
        setPatientScopedAppointments((prev) =>
          prev.some((a) => a.id === retried.id) ? prev : [retried, ...prev]
        );
        return retried;
      }
    } else if (params.idempotencyKey) {
      const existing = patientScopedAppointments.find(
        (a) => a.idempotencyKey === params.idempotencyKey
      );
      if (existing) return existing;
    }

    const newApt: Appointment = omitUndefined({
      id: recordId,
      tokenNumber: assignedToken,
      patientId: myPatientRecord.id,
      patientName: myPatientRecord.name,
      patientPhone: myPatientRecord.phone,
      doctorId,
      doctorName: canonicalDoctorName,
      department: params.department || doctor?.department || 'General Internal Medicine',
      date: params.date,
      time: chosenSlot.time,
      type: params.type,
      status: 'Scheduled',
      symptoms: params.symptoms.trim() || 'Online patient portal booking',
      fee: doctor?.consultationFee ?? clinicSettings.defaultConsultationFee,
      bookingSource: 'Patient Portal',
      patientUid: patientAccount.uid,
      cancellationRequested: false,
      durationMinutes: duration,
      idempotencyKey: params.idempotencyKey,
    });

    if (firebaseUser && !isDemoPatient) {
      const safeStaffNotif = createSafeNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Online Portal Appointment Booked',
        message: `New Patient Portal appointment (Token #${assignedToken}) scheduled with ${newApt.doctorName} on ${newApt.date} (${newApt.time}).`,
        type: 'new_appointment',
        category: 'appointments',
        relatedRecordId: newApt.id,
        createdByUid: firebaseUser.uid,
      });
      await createNotificationInFirestore(safeStaffNotif).catch(() => {});
    }

    const coveredSet = new Set(coveredSlots.map((s) => s.slotId));
    const newSlotLocks: AppointmentSlotRecord[] = coveredSlots.map((s) => ({
      id: s.slotId,
      doctorName: newApt.doctorName,
      date: newApt.date,
      time: s.time,
      status: 'Booked',
      bookedByUid: patientAccount.uid,
      appointmentId: newApt.id,
      updatedAt: nowIso,
    }));

    setAppointmentSlots((prev) => [...prev.filter((s) => !coveredSet.has(s.id)), ...newSlotLocks]);
    setPatientScopedAppointments((prev) =>
      prev.some((a) => a.id === newApt.id) ? prev : [newApt, ...prev]
    );
    setAppointments((prev) =>
      prev.some((a) => a.id === newApt.id) ? prev : [newApt, ...prev]
    );

    const patientConfirmNotif = createSafeNotification({
      recipientUid: patientAccount.uid,
      title: 'Appointment Request Confirmed',
      message: `Your appointment with ${newApt.doctorName} on ${newApt.date} at ${newApt.time} is scheduled (Token #${assignedToken}).`,
      type: 'new_appointment',
      category: 'appointments',
      relatedRecordId: newApt.id,
    });
    setPatientScopedNotifications((prev) => [patientConfirmNotif, ...prev]);

    return newApt;
  };

  const bookFollowUpFromPatientPortal: DataContextType['bookFollowUpFromPatientPortal'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('book follow-up appointment');
    if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
      throw new Error('Only verified, staff-linked patient accounts can book follow-up slots.');
    }

    const targetFu = patientScopedFollowUps.find((f) => f.id === params.followUpId);
    if (!targetFu || !targetFu.doctorApproved) {
      throw new Error('Only doctor-approved follow-up recommendations linked to your record can be booked.');
    }
    if (targetFu.status === 'Completed' || targetFu.status === 'Cancelled') {
      throw new Error(`Follow-up is ${targetFu.status} and cannot be booked.`);
    }
    if (targetFu.status === 'Scheduled' && targetFu.scheduledAppointmentId) {
      const existingApt = patientScopedAppointments.find(
        (a) => a.id === targetFu.scheduledAppointmentId
      );
      if (existingApt && params.idempotencyKey && existingApt.idempotencyKey === params.idempotencyKey) {
        return { appointment: existingApt, followUp: targetFu };
      }
      throw new Error('An appointment has already been scheduled for this follow-up.');
    }
    if (!isValidClinicDateString(params.date)) {
      throw new Error('Please choose a valid appointment date.');
    }

    const { docSetting: doctor, canonicalDoctorName, doctorId, stableDoctorKey } =
      resolveDoctorMeta(targetFu.doctorName, targetFu.doctorId);

    const { slots, closedReason } = computeDoctorAvailableSlots({
      doctor,
      date: params.date,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
    if (closedReason) {
      throw new Error(closedReason);
    }
    const chosenSlot = slots.find((s) => s.time.toUpperCase() === params.time.trim().toUpperCase());
    if (!chosenSlot || !chosenSlot.available) {
      throw new Error('Selected slot is no longer available. Please choose another available time.');
    }

    const duration = Math.max(
      5,
      doctor?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15
    );
    const step = doctor?.slotDurationMinutes || clinicSettings.defaultSlotDurationMinutes || 15;
    const startMins = parseTimeToMinutes(chosenSlot.time);
    if (startMins === null) {
      throw new Error('Invalid appointment slot time.');
    }
    const endMins = Math.min(1440, startMins + duration);
    const coveredSlots = getAppointmentCoveredSlots(
      canonicalDoctorName,
      params.date,
      chosenSlot.time,
      duration,
      step
    );

    const recordId = params.idempotencyKey
      ? sanitizeFirestoreDocId(params.idempotencyKey, 'apt-pfu-')
      : sanitizeFirestoreDocId(`pfu_${targetFu.id}_${params.date}_${chosenSlot.time}`, 'apt-pfu-');
    const nowIso = new Date().toISOString();
    let assignedToken = Math.max(
      1,
      appointments
        .filter((a) => a.date === params.date && a.doctorName === canonicalDoctorName)
        .reduce((max, a) => Math.max(max, Number(a.tokenNumber) || 0), 0) + 1
    );
    let isRetry = false;
    let existingAppointment: Appointment | null = null;

    if (firebaseUser && !isDemoPatient) {
      const fuRef = doc(db, 'followUps', targetFu.id);
      const aptRef = doc(db, 'appointments', recordId);
      const slotRefs = coveredSlots.map((s) => doc(db, 'appointmentSlots', s.slotId));
      const counterId = buildQueueCounterId(stableDoctorKey, params.date);
      const counterRef = doc(db, 'queueCounters', counterId);
      const scheduleId = buildDoctorDayScheduleId(stableDoctorKey, params.date);
      const scheduleRef = doc(db, 'doctorDaySchedules', scheduleId);

      try {
        await runTransaction(db, async (tx) => {
          isRetry = false;
          existingAppointment = null;

          const [fuSnap, aptSnap, scheduleSnap, counterSnap, ...slotSnaps] = await Promise.all([
            tx.get(fuRef),
            tx.get(aptRef),
            tx.get(scheduleRef),
            tx.get(counterRef),
            ...slotRefs.map((r) => tx.get(r)),
          ]);

          if (!fuSnap.exists()) {
            throw new Error('Follow-up recommendation was not found.');
          }
          const liveFu = fuSnap.data() as FollowUpRecommendation;
          if (
            !liveFu.doctorApproved ||
            !isRecordOwnedByPatient(liveFu.patientId, myPatientRecord.id, myPatientRecord.patientId)
          ) {
            throw new Error('Access denied: follow-up is not approved for your patient record.');
          }
          if (liveFu.status === 'Scheduled' && liveFu.scheduledAppointmentId) {
            if (aptSnap.exists()) {
              isRetry = true;
              existingAppointment = aptSnap.data() as Appointment;
              assignedToken = existingAppointment.tokenNumber;
              return;
            }
            throw new Error('This follow-up already has a scheduled appointment.');
          }
          if (liveFu.status !== 'Pending') {
            throw new Error(`Follow-up is ${liveFu.status} and cannot be booked.`);
          }

          if (aptSnap.exists()) {
            const existing = aptSnap.data() as Appointment;
            if (params.idempotencyKey && existing.idempotencyKey === params.idempotencyKey) {
              isRetry = true;
              existingAppointment = existing;
              assignedToken = existing.tokenNumber;
              return;
            }
            throw new Error('Duplicate booking request ID detected.');
          }

          const existingIntervals: DoctorDayScheduleInterval[] = scheduleSnap.exists()
            ? ((scheduleSnap.data()?.bookedIntervals || []) as DoctorDayScheduleInterval[]).filter(
                (iv) => iv.status === 'Booked' && iv.appointmentId !== recordId
              )
            : [];
          const overlap = existingIntervals.find(
            (iv) => Math.max(startMins, iv.startMinutes) < Math.min(endMins, iv.endMinutes)
          );
          if (overlap) {
            throw new Error('This appointment slot was just booked. Please pick another time.');
          }
          for (const sSnap of slotSnaps) {
            if (sSnap.exists() && (sSnap.data() as AppointmentSlotRecord).status === 'Booked') {
              throw new Error('This appointment slot was just booked. Please pick another time.');
            }
          }

          const nextSeq = counterSnap.exists()
            ? Math.max(1, Number(counterSnap.data()?.nextSequence) || 1)
            : 1;
          assignedToken = nextSeq;

          tx.set(
            counterRef,
            omitUndefined({
              id: counterId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: params.date,
              nextSequence: nextSeq + 1,
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          tx.set(
            scheduleRef,
            omitUndefined({
              id: scheduleId,
              doctorId,
              doctorName: canonicalDoctorName,
              date: params.date,
              bookedIntervals: [
                ...existingIntervals,
                {
                  appointmentId: recordId,
                  startMinutes: startMins,
                  endMinutes: endMins,
                  time: chosenSlot.time,
                  status: 'Booked' as const,
                },
              ],
              lastAppointmentId: recordId,
              updatedAt: nowIso,
            })
          );

          coveredSlots.forEach((slotObj, idx) => {
            tx.set(
              slotRefs[idx],
              omitUndefined({
                id: slotObj.slotId,
                doctorName: canonicalDoctorName,
                date: params.date,
                time: slotObj.time,
                status: 'Booked' as const,
                bookedByUid: patientAccount.uid,
                appointmentId: recordId,
                updatedAt: nowIso,
              })
            );
          });

          const aptPayload: Appointment = omitUndefined({
            id: recordId,
            tokenNumber: assignedToken,
            patientId: myPatientRecord.id,
            patientName: myPatientRecord.name,
            patientPhone: myPatientRecord.phone,
            doctorId,
            doctorName: canonicalDoctorName,
            department: targetFu.department || doctor?.department || 'General Internal Medicine',
            date: params.date,
            time: chosenSlot.time,
            type: 'Follow-up',
            status: 'Scheduled',
            symptoms: `Follow-up appointment booking (Ref ${targetFu.id})`,
            fee: doctor?.consultationFee ?? clinicSettings.defaultConsultationFee,
            bookingSource: 'Patient Portal',
            patientUid: patientAccount.uid,
            followUpId: targetFu.id,
            cancellationRequested: false,
            durationMinutes: duration,
            idempotencyKey: params.idempotencyKey,
          });
          tx.set(aptRef, aptPayload);

          tx.update(fuRef, {
            status: 'Scheduled',
            scheduledAppointmentId: recordId,
            scheduledDate: params.date,
            scheduledTime: chosenSlot.time,
            updatedAt: nowIso,
            updatedByUid: patientAccount.uid,
            updatedByName: myPatientRecord.name,
          });
        });

        reportConnectivitySuccess();
      } catch (error: any) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Follow-up booking was not saved.');
        }
        throw new Error(error?.message || 'Unable to book follow-up appointment.');
      }

      if (isRetry && existingAppointment) {
        const retriedApt = existingAppointment as Appointment;
        const retriedFu: PatientPortalFollowUpView = {
          ...targetFu,
          status: 'Scheduled',
          scheduledAppointmentId: retriedApt.id,
          scheduledDate: retriedApt.date,
          scheduledTime: retriedApt.time,
          updatedAt: nowIso,
        };
        setPatientScopedAppointments((prev) =>
          prev.some((a) => a.id === retriedApt.id) ? prev : [retriedApt, ...prev]
        );
        setPatientScopedFollowUps((prev) =>
          prev.map((f) => (f.id === retriedFu.id ? retriedFu : f))
        );
        return { appointment: retriedApt, followUp: retriedFu };
      }
    }

    const newApt: Appointment = omitUndefined({
      id: recordId,
      tokenNumber: assignedToken,
      patientId: myPatientRecord.id,
      patientName: myPatientRecord.name,
      patientPhone: myPatientRecord.phone,
      doctorId,
      doctorName: canonicalDoctorName,
      department: targetFu.department || doctor?.department || 'General Internal Medicine',
      date: params.date,
      time: chosenSlot.time,
      type: 'Follow-up',
      status: 'Scheduled',
      symptoms: `Follow-up appointment booking (Ref ${targetFu.id})`,
      fee: doctor?.consultationFee ?? clinicSettings.defaultConsultationFee,
      bookingSource: 'Patient Portal',
      patientUid: patientAccount.uid,
      followUpId: targetFu.id,
      cancellationRequested: false,
      durationMinutes: duration,
      idempotencyKey: params.idempotencyKey,
    });

    const updatedFuView: PatientPortalFollowUpView = {
      ...targetFu,
      status: 'Scheduled',
      scheduledAppointmentId: newApt.id,
      scheduledDate: newApt.date,
      scheduledTime: newApt.time,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoPatient) {
      const safeStaffNotif = createSafeNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Patient Portal Follow-up Scheduled',
        message: `Follow-up appointment (Token #${assignedToken}) booked via Patient Portal with ${newApt.doctorName} on ${newApt.date} (${newApt.time}).`,
        type: 'follow_up_reminder',
        category: 'appointments',
        relatedRecordId: targetFu.id,
        createdByUid: firebaseUser.uid,
      });
      await createNotificationInFirestore(safeStaffNotif).catch(() => {});
    }

    const coveredSet = new Set(coveredSlots.map((s) => s.slotId));
    const newSlotLocks: AppointmentSlotRecord[] = coveredSlots.map((s) => ({
      id: s.slotId,
      doctorName: newApt.doctorName,
      date: newApt.date,
      time: s.time,
      status: 'Booked',
      bookedByUid: patientAccount.uid,
      appointmentId: newApt.id,
      updatedAt: nowIso,
    }));

    setAppointmentSlots((prev) => [...prev.filter((s) => !coveredSet.has(s.id)), ...newSlotLocks]);
    setPatientScopedAppointments((prev) =>
      prev.some((a) => a.id === newApt.id) ? prev : [newApt, ...prev]
    );
    setAppointments((prev) =>
      prev.some((a) => a.id === newApt.id) ? prev : [newApt, ...prev]
    );
    setPatientScopedFollowUps((prev) =>
      prev.map((f) => (f.id === updatedFuView.id ? updatedFuView : f))
    );

    const patientConfirmNotif = createSafeNotification({
      recipientUid: patientAccount.uid,
      title: 'Follow-up Appointment Scheduled',
      message: `Your follow-up with ${newApt.doctorName} on ${newApt.date} at ${newApt.time} is scheduled (Token #${assignedToken}).`,
      type: 'follow_up_reminder',
      category: 'appointments',
      relatedRecordId: targetFu.id,
    });
    setPatientScopedNotifications((prev) => [patientConfirmNotif, ...prev]);

    return { appointment: newApt, followUp: updatedFuView };
  };

  const requestPatientAppointmentCancellation = async (
    appointmentId: string,
    reason: string
  ): Promise<void> => {
    assertOnlineForLiveWrite('request appointment cancellation');
    if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
      throw new Error('Verified active patient session required.');
    }
    const target = patientScopedAppointments.find((a) => a.id === appointmentId);
    if (!target || !isRecordOwnedByPatient(target.patientId, myPatientRecord.id, myPatientRecord.patientId)) {
      throw new Error('Unauthorized appointment reference.');
    }
    const policy = evaluateAppointmentCancellation(target, getClinicToday());
    if (!policy.allowed) {
      throw new Error(policy.reason || 'Appointment cannot be cancelled.');
    }

    const cleanReason = reason.trim() || 'Requested by patient via Patient Portal';
    if (firebaseUser && !isDemoPatient) {
      await requestAppointmentCancellationInFirestore(appointmentId, cleanReason);
      const staffAlert = createSafeNotification({
        recipientRoles: ['Admin', 'Receptionist'],
        title: 'Patient Cancellation Requested',
        message: `Patient portal cancellation request received for appointment on ${target.date} (${target.time}) with ${target.doctorName}.`,
        type: 'appointment_cancelled',
        category: 'appointments',
        relatedRecordId: appointmentId,
        createdByUid: firebaseUser.uid,
      });
      await createNotificationInFirestore(staffAlert).catch(() => {});
    }

    const requestedAt = new Date().toISOString();
    const updater = (a: Appointment) =>
      a.id === appointmentId
        ? {
            ...a,
            cancellationRequested: true,
            cancellationReason: cleanReason,
            cancellationRequestedAt: requestedAt,
          }
        : a;

    setPatientScopedAppointments((prev) => prev.map(updater));
    setAppointments((prev) => prev.map(updater));
  };

  const setConsultationApprovalStatus = async (
    consultationId: string,
    status: PrescriptionApprovalStatus,
    allergyWarningAcknowledgement?: AllergyWarningAcknowledgement
  ): Promise<void> => {
    assertOnlineForLiveWrite('update prescription approval status');
    try {
      assertDoctorCanApprovePrescription(currentUser);
    } catch (err: any) {
      await logAccessDenied('prescriptions', 'approve', consultationId, err?.message);
      throw err;
    }

    const target = consultations.find((c) => c.id === consultationId);
    if (!target) throw new Error('Consultation record not found.');

    const nowIso = new Date().toISOString();
    const actorUid = currentUser!.id;
    const actorName = currentUser!.name;

    const targetPat = patients.find((p) => p.id === target.patientId);
    const patAllergies = patientAllergies.filter(
      (a) =>
        isRecordOwnedByPatient(a.patientId, target.patientId, targetPat?.patientId) ||
        a.patientId === target.patientId
    );
    const allergyCheck = checkPrescriptionAllergies(
      (target.prescriptions || []).map((p) => ({ name: p.medicineName })),
      patAllergies
    );
    let verifiedAck = allergyWarningAcknowledgement || target.allergyWarningAcknowledgement;
    if (status === 'Approved' && allergyCheck.hasWarnings) {
      if (
        !verifiedAck ||
        !verifiedAck.proceededDespiteWarning ||
        (verifiedAck.clinicalJustification || '').trim().length < 5 ||
        (verifiedAck.benefitRiskAssessment || '').trim().length < 5
      ) {
        throw new Error(
          `Allergy safety alert: ${allergyCheck.warnings.length} potential allergy warning(s) detected. Doctor acknowledgement with clinical justification and benefit-risk assessment is required before approving this prescription.`
        );
      }
      verifiedAck = {
        acknowledgedByDoctorUid: actorUid,
        acknowledgedByDoctorName: actorName,
        acknowledgedAt: nowIso,
        clinicalJustification: verifiedAck.clinicalJustification.trim(),
        benefitRiskAssessment: verifiedAck.benefitRiskAssessment.trim(),
        proceededDespiteWarning: true,
        warningsAcknowledged: allergyCheck.warnings,
      };
    }

    const updatedCons: Consultation = {
      ...target,
      prescriptionStatus: status,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: actorName,
      ...(allergyCheck.hasWarnings ? { allergyCheckSnapshot: allergyCheck } : {}),
      ...(status === 'Approved'
        ? {
            approvedAt: nowIso,
            approvedByUid: actorUid,
            approvedByName: actorName,
            ...(verifiedAck ? { allergyWarningAcknowledgement: verifiedAck } : {}),
          }
        : {}),
    };

    if (firebaseUser && !isDemoMode) {
      try {
        await runTransaction(db, async (tx) => {
          const consRef = doc(db, 'consultations', consultationId);
          const visitSubRef = doc(db, 'patients', target.patientId, 'visits', consultationId);
          const rxRef = doc(db, 'prescriptions', consultationId);

          const [consSnap, visitSnap] = await Promise.all([
            tx.get(consRef),
            tx.get(visitSubRef),
          ]);
          if (!consSnap.exists()) {
            throw new Error(`Consultation ${consultationId} not found in Firestore.`);
          }

          const patch: Record<string, unknown> = {
            prescriptionStatus: status,
            updatedAt: nowIso,
            updatedByUid: actorUid,
            updatedByName: actorName,
            ...(allergyCheck.hasWarnings ? { allergyCheckSnapshot: allergyCheck } : {}),
          };
          if (status === 'Approved') {
            patch.approvedAt = nowIso;
            patch.approvedByUid = actorUid;
            patch.approvedByName = actorName;
            if (verifiedAck) {
              patch.allergyWarningAcknowledgement = verifiedAck;
            }
          }

          tx.update(consRef, omitUndefined(patch));
          if (visitSnap.exists()) {
            tx.update(visitSubRef, omitUndefined(patch));
          }
          tx.set(
            rxRef,
            omitUndefined(
              buildPrescriptionRecordFromConsultation(updatedCons) as unknown as Record<string, unknown>
            )
          );
        });
        reportConnectivitySuccess();
      } catch (error) {
        reportConnectivityFailure(error);
        if (isLikelyNetworkError(error)) {
          throw new Error('Network connection lost. Prescription status was not updated.');
        }
        throw error instanceof Error
          ? error
          : new Error('Failed to update prescription approval status in Firestore.');
      }
    }

    setConsultations((prev) =>
      prev.map((c) => (c.id === consultationId ? updatedCons : c))
    );
    const updatedRx = buildPrescriptionRecordFromConsultation(updatedCons);
    setPrescriptions((prev) =>
      prev.some((r) => r.id === updatedRx.id)
        ? prev.map((r) => (r.id === updatedRx.id ? updatedRx : r))
        : [updatedRx, ...prev]
    );

    await logAction(
      status === 'Approved' ? 'PRESCRIPTION_APPROVED' : 'PRESCRIPTION_HELD_AS_DRAFT',
      'Prescriptions',
      `Consultation ${consultationId} prescription status set to '${status}' by Dr. ${actorName}.`,
      actorName,
      { targetId: consultationId }
    );

    if (status === 'Approved') {
      const pat = patients.find((p) => p.id === target.patientId);
      if (pat?.portalUid) {
        const safeMsg = buildPrivacySafePatientNotificationText(
          'Approved Prescription Available',
          `Your doctor-approved prescription from ${target.doctorName} (${target.date}) is now ready in your portal.`
        );
        createNotification({
          recipientUid: pat.portalUid,
          title: safeMsg.title,
          message: safeMsg.message,
          type: 'patient_prescription_ready',
          category: 'patient_portal',
          relatedRecordId: consultationId,
        }).catch(() => {});
      }
    }
  };

  const markPatientNotificationRead = async (notifId: string): Promise<void> => {
    const uid = patientAccount?.uid;
    if (!uid) return;
    setPatientScopedNotifications((prev) =>
      prev.map((n) =>
        n.id === notifId && !n.readByUids.includes(uid)
          ? { ...n, readByUids: [...n.readByUids, uid] }
          : n
      )
    );
    const nowIso = new Date().toISOString();
    const matchingComms = communicationHistory.filter(
      (c) => c.notificationId === notifId && c.deliveryStatus === 'In-App Created'
    );
    if (matchingComms.length > 0) {
      setCommunicationHistory((prev) =>
        prev.map((c) =>
          c.notificationId === notifId && c.deliveryStatus === 'In-App Created'
            ? { ...c, deliveryStatus: 'Read by Recipient', updatedAt: nowIso }
            : c
        )
      );
    }
    if (firebaseUser && !isDemoPatient) {
      await markNotificationReadInFirestore(notifId, uid).catch(() => {});
      await Promise.all(
        matchingComms.map((c) =>
          markCommunicationHistoryStatusInFirestore({
            commId: c.id,
            deliveryStatus: 'Read by Recipient',
            updatedAt: nowIso,
          }).catch(() => {})
        )
      );
    }
  };

  const markAllPatientNotificationsRead = async (): Promise<void> => {
    const uid = patientAccount?.uid;
    if (!uid) return;
    const unreadIds = patientScopedNotifications
      .filter((n) => !n.readByUids.includes(uid))
      .map((n) => n.id);

    setPatientScopedNotifications((prev) =>
      prev.map((n) =>
        n.readByUids.includes(uid) ? n : { ...n, readByUids: [...n.readByUids, uid] }
      )
    );

    const nowIso = new Date().toISOString();
    const matchingComms = communicationHistory.filter(
      (c) =>
        c.notificationId &&
        unreadIds.includes(c.notificationId) &&
        c.deliveryStatus === 'In-App Created'
    );
    if (matchingComms.length > 0) {
      setCommunicationHistory((prev) =>
        prev.map((c) =>
          c.notificationId &&
          unreadIds.includes(c.notificationId) &&
          c.deliveryStatus === 'In-App Created'
            ? { ...c, deliveryStatus: 'Read by Recipient', updatedAt: nowIso }
            : c
        )
      );
    }

    if (firebaseUser && !isDemoPatient) {
      await Promise.all(
        unreadIds.map((id) => markNotificationReadInFirestore(id, uid).catch(() => {}))
      );
      await Promise.all(
        matchingComms.map((c) =>
          markCommunicationHistoryStatusInFirestore({
            commId: c.id,
            deliveryStatus: 'Read by Recipient',
            updatedAt: nowIso,
          }).catch(() => {})
        )
      );
    }
  };

  // Phase 29: Patient Communication Preferences, Explicit Consent & Staff Controls
  const updatePatientCommunicationPreferences: DataContextType['updatePatientCommunicationPreferences'] =
    async (updates) => {
      assertOnlineForLiveWrite('update communication preferences');
      if (!isPatientSession || !patientAccount) {
        throw new Error('Verified patient session required to update communication preferences.');
      }
      const actorUid =
        firebaseUser && !isDemoPatient ? firebaseUser.uid : patientAccount.uid;
      const base = normalizePatientCommunicationPreferences(
        myPatientCommPreferences,
        actorUid,
        myPatientRecord?.id || patientAccount.linkedPatientDocId,
        myPatientRecord?.patientId || patientAccount.linkedPatientId
      );
      const nextPrefs = normalizePatientCommunicationPreferences(
        {
          ...base,
          ...updates,
          accountSecurity: true,
          updatedAt: new Date().toISOString(),
          updatedByUid: actorUid,
          updatedByRole: 'Patient',
        },
        actorUid,
        myPatientRecord?.id || patientAccount.linkedPatientDocId,
        myPatientRecord?.patientId || patientAccount.linkedPatientId
      );

      if (firebaseUser && !isDemoPatient) {
        const ok = await savePatientCommPreferencesInFirestore(nextPrefs);
        if (!ok) {
          throw new Error('Unable to save communication preferences to Firestore.');
        }
        await appendAuditLogInFirestore(
          createAuditLogRecord({
            action: 'PATIENT_COMM_PREFERENCES_UPDATED',
            module: 'Patient Portal',
            details: `Patient updated notification preferences (appointments=${nextPrefs.appointmentReminders}, followUps=${nextPrefs.followUpReminders}, rx=${nextPrefs.prescriptionReady}, billing=${nextPrefs.billingAndPayment}, announcements=${nextPrefs.generalAnnouncements}; accountSecurity locked true).`,
            userName: patientAccount.name,
            userRole: 'Receptionist',
            actorUid,
            targetId: nextPrefs.patientCode || nextPrefs.patientDocId || actorUid,
          })
        ).catch(() => {});
      } else {
        setAuditLogs((prev) => [
          createAuditLogRecord({
            action: 'PATIENT_COMM_PREFERENCES_UPDATED',
            module: 'Patient Portal',
            details: `Patient updated notification preferences (announcements=${nextPrefs.generalAnnouncements}; accountSecurity locked true).`,
            userName: patientAccount.name,
            userRole: 'Receptionist',
            actorUid,
            targetId: nextPrefs.patientCode || nextPrefs.patientDocId || actorUid,
          }),
          ...prev,
        ]);
      }

      setMyPatientCommPreferences(nextPrefs);
      setPatientCommPreferencesList((prev) => {
        const exists = prev.some((p) => p.patientUid === nextPrefs.patientUid);
        return exists
          ? prev.map((p) => (p.patientUid === nextPrefs.patientUid ? nextPrefs : p))
          : [nextPrefs, ...prev];
      });
      return nextPrefs;
    };

  const recordPatientConsentChange: DataContextType['recordPatientConsentChange'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update communication consent');
    const isPatientActor = isPatientSession && Boolean(patientAccount);
    const actorUid = isPatientActor
      ? firebaseUser && !isDemoPatient
        ? firebaseUser.uid
        : patientAccount!.uid
      : firebaseUser && !isDemoMode
      ? firebaseUser.uid
      : currentUser?.id || '';
    const actorName = isPatientActor
      ? patientAccount!.name
      : currentUser?.name || 'Clinic Staff';

    if (!actorUid) {
      throw new Error('Authenticated user session required to update consent.');
    }

    const existing = patientConsents.find(
      (c) => c.patientUid === params.patientUid && c.purpose === params.purpose
    );

    const { record, historyEntry } = prepareConsentChange({
      patientUid: params.patientUid,
      patientDocId: params.patientDocId,
      patientCode: params.patientCode,
      patientName: params.patientName,
      purpose: params.purpose,
      channel: params.channel,
      action: params.action,
      existingRecord: existing,
      actorUid,
      actorName,
      actorType: isPatientActor ? 'Patient' : 'Staff',
      actorRole: isPatientActor ? undefined : currentUser?.role,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await savePatientConsentChangeInFirestore({ record, historyEntry });
      if (!ok) {
        throw new Error('Unable to record communication consent change.');
      }
      await appendAuditLogInFirestore(
        createAuditLogRecord({
          action:
            params.action === 'Granted'
              ? 'PATIENT_CONSENT_GRANTED'
              : 'PATIENT_CONSENT_WITHDRAWN',
          module: isPatientActor ? 'Patient Portal' : 'Notifications & Consent',
          details: `${record.responsibleActorType} recorded consent ${params.action} for purpose ${params.purpose} via ${params.channel}.`,
          userName: actorName,
          userRole: currentUser?.role || 'Receptionist',
          actorUid,
          targetId: record.patientCode || record.patientDocId,
        })
      ).catch(() => {});
    } else {
      await logAction(
        params.action === 'Granted'
          ? 'PATIENT_CONSENT_GRANTED'
          : 'PATIENT_CONSENT_WITHDRAWN',
        isPatientActor ? 'Patient Portal' : 'Notifications & Consent',
        `${record.responsibleActorType} recorded consent ${params.action} for purpose ${params.purpose} via ${params.channel}.`,
        actorName,
        { targetId: record.patientCode || record.patientDocId }
      );
    }

    setPatientConsents((prev) => {
      const exists = prev.some((c) => c.id === record.id);
      return exists ? prev.map((c) => (c.id === record.id ? record : c)) : [record, ...prev];
    });
    setPatientConsentHistory((prev) => [historyEntry, ...prev]);

    // Sync announcement toggle automatically if general_clinic_announcements consent is granted or withdrawn by patient
    if (
      params.purpose === 'general_clinic_announcements' &&
      isPatientActor &&
      myPatientCommPreferences
    ) {
      const syncedPrefs = normalizePatientCommunicationPreferences(
        {
          ...myPatientCommPreferences,
          generalAnnouncements: params.action === 'Granted',
          updatedAt: record.updatedAt,
          updatedByUid: actorUid,
          updatedByRole: 'Patient',
        },
        params.patientUid,
        params.patientDocId,
        params.patientCode
      );
      setMyPatientCommPreferences(syncedPrefs);
      if (firebaseUser && !isDemoPatient) {
        await savePatientCommPreferencesInFirestore(syncedPrefs).catch(() => {});
      }
    }

    return { record, historyEntry };
  };

  const sendPatientAnnouncement: DataContextType['sendPatientAnnouncement'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('send patient announcement');
    if (isPatientSession || !currentUser || !canRoleManageAnnouncements(currentUser.role)) {
      throw new Error(
        'Access denied: only authorized Clinic Admins or Receptionists can issue clinic announcements.'
      );
    }

    const sanitized = validateSanitizedAnnouncement({
      title: params.title,
      message: params.message,
      actorRole: currentUser.role,
    });
    const actorUid =
      firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const activeLinkedPatients = patientAccounts.filter(
      (a) =>
        a.status === 'active' &&
        a.linkedPatientDocId &&
        (!params.targetPatientUid || a.uid === params.targetPatientUid)
    );

    // Fallback in demo mode when patientAccounts is empty so demo linked pat-1 is evaluated honestly
    const targetList =
      activeLinkedPatients.length > 0
        ? activeLinkedPatients
        : isDemoMode && (!params.targetPatientUid || params.targetPatientUid === 'demo-patient-pat-1')
        ? [
            {
              uid: 'demo-patient-pat-1',
              email: 'aarav.mehta@example.com',
              name: 'Aarav Mehta',
              status: 'active' as const,
              linkedPatientDocId: 'pat-1',
              linkedPatientId: 'SC-2026-1041',
              createdAt: '2026-03-01T00:00:00.000Z',
            },
          ]
        : [];

    if (targetList.length === 0) {
      throw new Error('No active verified patient portal accounts matched the recipient scope.');
    }

    let sentCount = 0;
    let suppressedCount = 0;
    let duplicateSkippedCount = 0;

    for (const acct of targetList) {
      const patPrefs =
        patientCommPreferencesList.find((p) => p.patientUid === acct.uid) || null;
      const patConsents = patientConsents.filter((c) => c.patientUid === acct.uid);
      const eligibility = evaluatePatientCommunicationEligibility({
        type: 'patient_announcement',
        preferences: patPrefs,
        consents: patConsents,
        patientUid: acct.uid,
      });

      const dedupKey = params.dedupKey
        ? `${params.dedupKey.trim()}_${acct.uid}`.slice(0, 128)
        : `ann_${acct.uid}_${sanitized.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`;

      const existingDup = shouldSuppressDuplicateNotification(
        notifications,
        {
          type: 'patient_announcement',
          recipientUid: acct.uid,
          recipientRoles: [],
          relatedRecordId: undefined,
          title: sanitized.title,
          dedupKey,
          createdAt: new Date().toISOString(),
        },
        60
      );
      if (existingDup) {
        duplicateSkippedCount += 1;
        continue;
      }

      const notif = createSafeNotification({
        recipientUid: acct.uid,
        recipientPatientId: acct.linkedPatientDocId,
        title: sanitized.title,
        message: sanitized.message,
        type: 'patient_announcement',
        category: 'patient_portal',
        createdByUid: actorUid,
        priority: params.priority || 'normal',
        dedupKey,
      });

      const commRecord = buildCommunicationHistoryRecord({
        category: 'general_announcement',
        intendedRecipientType: 'Patient',
        intendedRecipientUid: acct.uid,
        intendedRecipientPatientId: acct.linkedPatientDocId,
        intendedRecipientCode: acct.linkedPatientId,
        intendedRecipientLabel: `${acct.name}${acct.linkedPatientId ? ` (${acct.linkedPatientId})` : ''}`,
        notificationId: eligibility.allowed ? notif.id : undefined,
        title: sanitized.title,
        preview: eligibility.allowed
          ? sanitized.message
          : `Suppressed prior to dispatch (${eligibility.deliveryStatus}).`,
        deliveryStatus: eligibility.deliveryStatus,
        responsibleUid: actorUid,
        responsibleName: currentUser.name,
        responsibleRole: currentUser.role,
        consentStatusAtTime: eligibility.consentStatusAtTime,
        consentPurpose: 'general_clinic_announcements',
        dedupKey,
      });

      setCommunicationHistory((prev) => [commRecord, ...prev]);
      if (firebaseUser && !isDemoMode) {
        await createCommunicationHistoryInFirestore(commRecord).catch(() => {});
      }

      if (eligibility.allowed) {
        sentCount += 1;
        setNotifications((prev) => [notif, ...prev]);
        if (firebaseUser && !isDemoMode) {
          await createNotificationInFirestore(notif).catch(() => {});
        }
      } else {
        suppressedCount += 1;
      }
    }

    await logAction(
      'PATIENT_ANNOUNCEMENT_PROCESSED',
      'Notifications & Consent',
      `Processed clinic announcement "${sanitized.title}": ${sentCount} in-app created, ${suppressedCount} suppressed due to missing consent/preference, ${duplicateSkippedCount} deduplicated.`,
      currentUser.name,
      { targetId: params.targetPatientUid || 'opted_in_patients' }
    );

    return { sentCount, suppressedCount, duplicateSkippedCount };
  };

  const correctCommunicationHistoryMetadata: DataContextType['correctCommunicationHistoryMetadata'] =
    async (params) => {
      assertOnlineForLiveWrite('correct communication metadata');
      if (isPatientSession || !currentUser || !canRoleCorrectCommunicationMetadata(currentUser.role)) {
        throw new Error(
          'Access denied: only Clinic Admins can correct communication metadata.'
        );
      }
      const existing = communicationHistory.find((c) => c.id === params.commId);
      if (!existing) {
        throw new Error('Communication history record not found.');
      }
      const actorUid =
        firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
      const updated = applyCommunicationMetadataCorrection({
        record: existing,
        actorUid,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        field: params.field,
        newValue: params.newValue,
        reason: params.reason,
      });

      if (firebaseUser && !isDemoMode) {
        const ok = await correctCommunicationMetadataInFirestore(updated);
        if (!ok) {
          throw new Error('Unable to save communication metadata correction.');
        }
      }

      setCommunicationHistory((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );

      await logAction(
        'COMMUNICATION_METADATA_CORRECTED',
        'Notifications & Consent',
        `Corrected ${params.field} on communication ${updated.id} (${updated.intendedRecipientLabel}). Reason: ${params.reason.trim()}`,
        currentUser.name,
        { targetId: updated.id, reason: params.reason.trim() }
      );

      return updated;
    };

  // --- Phase 30: Patient Document Management & Secure Private File Access ---

  const getDocumentStorageAdapter = useCallback(() => {
    if (isDemoMode || isDemoPatient || !firebaseUser) {
      return demoDocumentStorageRef.current!;
    }
    return new CloudflareR2DocumentStorageAdapter({
      endpointUrl: getConfiguredR2PresignEndpoint(),
      getBearerToken: async () => {
        if (!firebaseUser) return null;
        return await firebaseUser.getIdToken();
      },
    });
  }, [isDemoMode, isDemoPatient, firebaseUser]);

  const appendDocumentEventSafe = async (event: PatientDocumentAuditEvent) => {
    setPatientDocumentEventsRaw((prev) => [event, ...prev]);
    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      await appendDocumentAuditEventInFirestore(event).catch(() => {});
    }
  };

  const uploadPatientDocument: DataContextType['uploadPatientDocument'] = async (params) => {
    assertOnlineForLiveWrite('upload patient document');
    if (isPatientSession || !currentUser) {
      throw new Error('Only authenticated clinic staff may upload clinical documents.');
    }

    const actorUid = firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const targetPatient = patients.find(
      (p) => p.id === params.patientId || p.patientId === params.patientId
    );
    const filename = params.file?.name || params.filename || '';
    const mimeType = params.file?.type || params.mimeType || '';
    const bytes = params.bytes
      ? params.bytes
      : params.file
      ? new Uint8Array(await params.file.arrayBuffer())
      : new Uint8Array(0);
    const sizeBytes = params.file ? params.file.size : bytes.byteLength;

    const validation = validateDocumentUploadCandidate({
      filename,
      mimeType,
      sizeBytes,
      category: params.category,
      accessClassification: params.accessClassification,
      actorRole: currentUser.role,
      patient: targetPatient,
    });

    const nowIso = new Date().toISOString();

    if (!validation.valid || !targetPatient) {
      const failEvent = buildDocumentAuditEvent({
        id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        documentId: 'rejected_upload',
        patientId: targetPatient?.id || params.patientId || 'unknown',
        patientCode: targetPatient?.patientId,
        patientName: targetPatient?.name,
        action: 'upload_failed',
        actorUid,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        timestamp: nowIso,
        outcome: validation.error?.startsWith('Access denied') ? 'Denied' : 'Failure',
        details: validation.error || 'Document upload validation failed.',
      });
      await appendDocumentEventSafe(failEvent);
      await logAction(
        'PATIENT_DOCUMENT_UPLOAD_FAILED',
        'Medical Documents',
        validation.error || 'Document upload validation rejected.',
        currentUser.name,
        {
          targetId: targetPatient?.id || params.patientId,
          result: validation.error?.startsWith('Access denied') ? 'Denied' : 'Failure',
        }
      );
      throw new Error(validation.error || 'Document validation failed.');
    }

    const sha256Checksum = await computeBinarySha256Hex(bytes);

    const dupCheck = findDuplicatePatientDocument({
      existingDocuments: patientDocumentsRaw,
      patientId: targetPatient.id,
      sha256Checksum,
      category: params.category,
      idempotencyKey: params.idempotencyKey,
    });

    if (dupCheck.type === 'idempotent_retry' && dupCheck.existing) {
      return { document: dupCheck.existing, deduplicated: true };
    }
    if (dupCheck.type === 'duplicate_content' && dupCheck.existing) {
      const dupMsg = `Duplicate document blocked: an active ${params.category} with identical SHA-256 checksum already exists (${dupCheck.existing.originalFilename}).`;
      const failEvent = buildDocumentAuditEvent({
        id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        documentId: dupCheck.existing.id,
        patientId: targetPatient.id,
        patientCode: targetPatient.patientId,
        patientName: targetPatient.name,
        action: 'upload_failed',
        actorUid,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        timestamp: nowIso,
        outcome: 'Failure',
        details: dupMsg,
      });
      await appendDocumentEventSafe(failEvent);
      throw new Error(dupMsg);
    }

    const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storageObjectKey = buildSafeStorageObjectKey({
      clinicId: CLINIC_ID,
      patientId: targetPatient.id,
      documentId: docId,
      sanitizedFilename: validation.sanitizedFilename,
    });

    const normalizedAccess = normalizeAccessClassificationForUpload({
      role: currentUser.role,
      requestedClassification: params.accessClassification,
      requestPatientApproved: Boolean(params.patientApproved),
    });

    const storageAdapter = getDocumentStorageAdapter();

    try {
      await storageAdapter.uploadObject({
        storageObjectKey,
        bytes,
        mimeType,
        sha256Checksum,
        patientId: targetPatient.id,
        documentId: docId,
      });
    } catch (storageErr: any) {
      const storageMsg =
        storageErr?.message ||
        'Private object storage upload failed. Firestore metadata record was NOT created.';
      const failEvent = buildDocumentAuditEvent({
        id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        documentId: docId,
        patientId: targetPatient.id,
        patientCode: targetPatient.patientId,
        patientName: targetPatient.name,
        action: 'upload_failed',
        actorUid,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        timestamp: nowIso,
        outcome: 'Failure',
        storageObjectKey,
        details: `Storage upload aborted cleanly: ${storageMsg}`,
      });
      await appendDocumentEventSafe(failEvent);
      await logAction(
        'PATIENT_DOCUMENT_STORAGE_FAILED',
        'Medical Documents',
        storageMsg,
        currentUser.name,
        { targetId: docId, result: 'Failure' }
      );
      throw new Error(storageMsg);
    }

    const record: PatientDocumentRecord = {
      id: docId,
      patientId: targetPatient.id,
      patientCode: targetPatient.patientId,
      patientName: targetPatient.name,
      ...(params.consultationId ? { consultationId: params.consultationId } : {}),
      category: params.category,
      originalFilename: filename.split(/[\\/]/).pop() || validation.sanitizedFilename,
      sanitizedFilename: validation.sanitizedFilename,
      mimeType,
      fileSizeBytes: sizeBytes,
      uploadedAt: nowIso,
      uploadedByUid: actorUid,
      uploadedByName: currentUser.name,
      uploadedByRole: currentUser.role,
      storageProvider: storageAdapter.providerId,
      storageObjectKey,
      sha256Checksum,
      accessClassification: normalizedAccess.accessClassification,
      status: 'Active',
      patientApproved: normalizedAccess.patientApproved,
      ...(normalizedAccess.patientApproved
        ? {
            patientApprovedAt: nowIso,
            patientApprovedByUid: actorUid,
            patientApprovedByName: currentUser.name,
          }
        : {}),
      ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 280) } : {}),
      ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: currentUser.name,
    };

    const successEvent = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: record.id,
      patientId: record.patientId,
      patientCode: record.patientCode,
      patientName: record.patientName,
      action: 'upload_success',
      actorUid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      timestamp: nowIso,
      outcome: 'Success',
      storageObjectKey: record.storageObjectKey,
      sha256Verified: true,
      details: `Uploaded ${record.category} (${record.sanitizedFilename}, SHA-256 ${record.sha256Checksum.slice(0, 12)}…).`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await createPatientDocumentWithAuditInFirestore({
        document: record,
        auditEvent: successEvent,
      });
      if (!ok) {
        throw new Error('Failed to commit document metadata atomically to Firestore.');
      }
    }

    setPatientDocumentsRaw((prev) => [record, ...prev]);
    setPatientDocumentEventsRaw((prev) => [successEvent, ...prev]);

    await logAction(
      'PATIENT_DOCUMENT_UPLOADED',
      'Medical Documents',
      `Uploaded ${record.category} "${record.sanitizedFilename}" for ${record.patientName} (${record.patientCode || record.patientId}).`,
      currentUser.name,
      { targetId: record.id }
    );

    return { document: record };
  };

  const downloadPatientDocument: DataContextType['downloadPatientDocument'] = async (
    documentId
  ) => {
    const actorUid = isPatientSession
      ? patientAccount?.uid || 'patient-unknown'
      : firebaseUser && !isDemoMode
      ? firebaseUser.uid
      : currentUser?.id || 'staff-unknown';
    const actorName = isPatientSession
      ? myPatientRecord?.name || patientAccount?.name || 'Patient'
      : currentUser?.name || 'Clinic Staff';
    const actorRole: StaffRole | 'Patient' = isPatientSession
      ? 'Patient'
      : currentUser?.role || 'Receptionist';
    const nowIso = new Date().toISOString();

    const pool = isPatientSession ? patientScopedDocumentsRaw : patientDocumentsRaw;
    const record = pool.find((d) => d.id === documentId);

    if (!record) {
      await appendDocumentEventSafe(
        buildDocumentAuditEvent({
          id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          documentId,
          patientId: myPatientRecord?.id || 'unknown',
          action: 'download_denied',
          actorUid,
          actorName,
          actorRole,
          timestamp: nowIso,
          outcome: 'Denied',
          details: 'Download rejected: document record not found or outside authorized scope.',
        })
      );
      throw new Error('Access denied or document not found.');
    }

    const authorized = isPatientSession
      ? canPatientViewDocument({
          patientDocId: myPatientRecord?.id || patientAccount?.linkedPatientDocId,
          patientCode: myPatientRecord?.patientId || patientAccount?.linkedPatientId,
          doc: record,
        })
      : canRoleDownloadDocument(currentUser?.role, record);

    if (!authorized) {
      await appendDocumentEventSafe(
        buildDocumentAuditEvent({
          id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          documentId: record.id,
          patientId: record.patientId,
          patientCode: record.patientCode,
          patientName: record.patientName,
          action: 'download_denied',
          actorUid,
          actorName,
          actorRole,
          timestamp: nowIso,
          outcome: 'Denied',
          storageObjectKey: record.storageObjectKey,
          details: `Unauthorized download blocked for role "${actorRole}" (status: ${record.status}, classification: ${record.accessClassification}).`,
        })
      );
      if (!isPatientSession) {
        await logAccessDenied(
          'Medical Documents',
          `Blocked unauthorized document download (${record.id}) for role ${actorRole}`,
          record.id
        );
      }
      throw new Error('Access denied: you are not authorized to download this medical document.');
    }

    assertOnlineForLiveWrite('download private medical document');

    const storageAdapter = getDocumentStorageAdapter();
    let bytes: Uint8Array;
    try {
      bytes = await storageAdapter.downloadObject({
        storageObjectKey: record.storageObjectKey,
        documentId: record.id,
        patientId: record.patientId,
      });
    } catch (downloadErr: any) {
      const msg = downloadErr?.message || 'Private storage download failed.';
      await appendDocumentEventSafe(
        buildDocumentAuditEvent({
          id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          documentId: record.id,
          patientId: record.patientId,
          patientCode: record.patientCode,
          patientName: record.patientName,
          action: 'download_denied',
          actorUid,
          actorName,
          actorRole,
          timestamp: nowIso,
          outcome: 'Failure',
          storageObjectKey: record.storageObjectKey,
          details: msg,
        })
      );
      throw new Error(msg);
    }

    const integrity = await verifyDownloadedBytesIntegrity(bytes, record.sha256Checksum);
    if (!integrity.valid) {
      await appendDocumentEventSafe(
        buildDocumentAuditEvent({
          id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          documentId: record.id,
          patientId: record.patientId,
          patientCode: record.patientCode,
          patientName: record.patientName,
          action: 'integrity_mismatch',
          actorUid,
          actorName,
          actorRole,
          timestamp: nowIso,
          outcome: 'Failure',
          storageObjectKey: record.storageObjectKey,
          sha256Verified: false,
          details: `SHA-256 checksum mismatch! Expected ${record.sha256Checksum.slice(0, 12)}…, received ${integrity.actualSha256.slice(0, 12)}…. Download aborted.`,
        })
      );
      throw new Error(
        'Security integrity error: downloaded file SHA-256 checksum does not match stored metadata. Download aborted.'
      );
    }

    await appendDocumentEventSafe(
      buildDocumentAuditEvent({
        id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        documentId: record.id,
        patientId: record.patientId,
        patientCode: record.patientCode,
        patientName: record.patientName,
        action: 'download_authorized',
        actorUid,
        actorName,
        actorRole,
        timestamp: nowIso,
        outcome: 'Success',
        storageObjectKey: record.storageObjectKey,
        sha256Verified: true,
        details: `Authorized download completed and SHA-256 verified (${record.sanitizedFilename}).`,
      })
    );

    if (!isPatientSession && currentUser) {
      await logAction(
        'PATIENT_DOCUMENT_DOWNLOADED',
        'Medical Documents',
        `Downloaded & SHA-256 verified "${record.sanitizedFilename}" for ${record.patientName}.`,
        currentUser.name,
        { targetId: record.id }
      );
    }

    return {
      bytes,
      filename: record.sanitizedFilename,
      mimeType: record.mimeType,
      sha256Verified: true,
      record,
    };
  };

  const setPatientDocumentApproval: DataContextType['setPatientDocumentApproval'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update patient portal document approval');
    if (isPatientSession || !currentUser || !canRoleApproveDocumentForPatient(currentUser.role)) {
      await logAccessDenied(
        'Medical Documents',
        'Blocked non-Doctor attempt to approve or revoke patient document portal visibility',
        params.documentId
      );
      throw new Error(
        'Access denied: only an active Doctor can approve or revoke Patient Portal document visibility.'
      );
    }

    const existing = patientDocumentsRaw.find((d) => d.id === params.documentId);
    if (!existing) throw new Error('Document record not found.');
    if (existing.status !== 'Active') {
      throw new Error('Only Active documents can be approved for Patient Portal visibility.');
    }

    const actorUid = firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const nowIso = new Date().toISOString();
    const updated: PatientDocumentRecord = {
      ...existing,
      patientApproved: params.approved,
      accessClassification: params.approved
        ? 'Patient Portal Approved'
        : existing.uploadedByRole === 'Receptionist'
        ? 'Reception Administrative'
        : 'Clinical Staff Only',
      ...(params.approved
        ? {
            patientApprovedAt: nowIso,
            patientApprovedByUid: actorUid,
            patientApprovedByName: currentUser.name,
          }
        : {}),
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: currentUser.name,
    };

    const event = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: updated.id,
      patientId: updated.patientId,
      patientCode: updated.patientCode,
      patientName: updated.patientName,
      action: params.approved ? 'patient_approved' : 'patient_approval_revoked',
      actorUid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      timestamp: nowIso,
      outcome: 'Success',
      details: params.approved
        ? `Doctor approved Patient Portal visibility for "${updated.sanitizedFilename}".`
        : `Doctor revoked Patient Portal visibility (${params.reason?.trim() || 'Clinical hold'}).`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientDocumentWithAuditInFirestore({
        updatedDoc: updated,
        auditEvent: event,
      });
      if (!ok) throw new Error('Unable to save document approval update.');
    }

    setPatientDocumentsRaw((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setPatientDocumentEventsRaw((prev) => [event, ...prev]);

    await logAction(
      params.approved ? 'PATIENT_DOCUMENT_APPROVED' : 'PATIENT_DOCUMENT_APPROVAL_REVOKED',
      'Medical Documents',
      `${params.approved ? 'Approved' : 'Revoked'} patient portal access for "${updated.sanitizedFilename}" (${updated.patientName}).`,
      currentUser.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const archivePatientDocument: DataContextType['archivePatientDocument'] = async (params) => {
    assertOnlineForLiveWrite('archive patient document');
    const existing = patientDocumentsRaw.find((d) => d.id === params.documentId);
    if (!existing) throw new Error('Document record not found.');
    if (
      isPatientSession ||
      !currentUser ||
      !canRoleArchiveOrRestoreDocument(currentUser.role, existing)
    ) {
      throw new Error('Access denied: only Doctor or Admin can archive patient documents.');
    }
    if (existing.status !== 'Active') {
      throw new Error(`Cannot archive document in status "${existing.status}".`);
    }
    const reason = (params.reason || '').trim();
    if (reason.length < 3) {
      throw new Error('Please enter an archive reason.');
    }

    const actorUid = firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const nowIso = new Date().toISOString();
    const updated: PatientDocumentRecord = {
      ...existing,
      status: 'Archived',
      patientApproved: false,
      accessClassification:
        existing.uploadedByRole === 'Receptionist'
          ? 'Reception Administrative'
          : 'Clinical Staff Only',
      archivedAt: nowIso,
      archivedByUid: actorUid,
      archivedByName: currentUser.name,
      archiveReason: reason,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: currentUser.name,
    };

    const event = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: updated.id,
      patientId: updated.patientId,
      patientCode: updated.patientCode,
      patientName: updated.patientName,
      action: 'archived',
      actorUid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      timestamp: nowIso,
      outcome: 'Success',
      details: `Archived "${updated.sanitizedFilename}". Reason: ${reason}`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientDocumentWithAuditInFirestore({
        updatedDoc: updated,
        auditEvent: event,
      });
      if (!ok) throw new Error('Unable to archive document in Firestore.');
    }

    setPatientDocumentsRaw((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setPatientDocumentEventsRaw((prev) => [event, ...prev]);

    await logAction(
      'PATIENT_DOCUMENT_ARCHIVED',
      'Medical Documents',
      `Archived "${updated.sanitizedFilename}" for ${updated.patientName}. Reason: ${reason}`,
      currentUser.name,
      { targetId: updated.id, reason }
    );
    return updated;
  };

  const restorePatientDocument: DataContextType['restorePatientDocument'] = async (params) => {
    assertOnlineForLiveWrite('restore archived document');
    const existing = patientDocumentsRaw.find((d) => d.id === params.documentId);
    if (!existing) throw new Error('Document record not found.');
    if (
      isPatientSession ||
      !currentUser ||
      !canRoleArchiveOrRestoreDocument(currentUser.role, existing)
    ) {
      throw new Error('Access denied: only Doctor or Admin can restore archived documents.');
    }
    if (existing.status !== 'Archived') {
      throw new Error('Only Archived documents can be restored.');
    }
    const reason = (params.reason || '').trim();
    if (reason.length < 3) {
      throw new Error('Please provide a restore reason.');
    }

    const actorUid = firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const nowIso = new Date().toISOString();
    const updated: PatientDocumentRecord = {
      ...existing,
      status: 'Active',
      patientApproved: false, // Restored archived docs remain internal until Doctor explicitly re-approves
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: currentUser.name,
    };

    const event = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: updated.id,
      patientId: updated.patientId,
      patientCode: updated.patientCode,
      patientName: updated.patientName,
      action: 'restored',
      actorUid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      timestamp: nowIso,
      outcome: 'Success',
      details: `Restored archived document "${updated.sanitizedFilename}". Reason: ${reason}`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientDocumentWithAuditInFirestore({
        updatedDoc: updated,
        auditEvent: event,
      });
      if (!ok) throw new Error('Unable to restore document in Firestore.');
    }

    setPatientDocumentsRaw((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setPatientDocumentEventsRaw((prev) => [event, ...prev]);

    await logAction(
      'PATIENT_DOCUMENT_RESTORED',
      'Medical Documents',
      `Restored "${updated.sanitizedFilename}" to Active status (${updated.patientName}). Reason: ${reason}`,
      currentUser.name,
      { targetId: updated.id, reason }
    );
    return updated;
  };

  const softDeletePatientDocument: DataContextType['softDeletePatientDocument'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('soft-delete patient document');
    if (isPatientSession || !currentUser || !canRoleSoftDeleteDocument(currentUser.role)) {
      await logAccessDenied(
        'Medical Documents',
        'Blocked non-Admin attempt to mark document as Deleted',
        params.documentId
      );
      throw new Error('Access denied: only Clinic Admins can mark documents as Deleted.');
    }
    const existing = patientDocumentsRaw.find((d) => d.id === params.documentId);
    if (!existing) throw new Error('Document record not found.');
    if (existing.status === 'Deleted') {
      throw new Error('Document is already marked as Deleted.');
    }
    const reason = (params.reason || '').trim();
    if (reason.length < 5) {
      throw new Error('Mandatory audit reason (at least 5 characters) is required to mark a document Deleted.');
    }

    const actorUid = firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id;
    const nowIso = new Date().toISOString();
    const updated: PatientDocumentRecord = {
      ...existing,
      status: 'Deleted',
      patientApproved: false,
      accessClassification: 'Doctor & Admin Only',
      deletedAt: nowIso,
      deletedByUid: actorUid,
      deletedByName: currentUser.name,
      deletionReason: reason,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      updatedByName: currentUser.name,
    };

    const event = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: updated.id,
      patientId: updated.patientId,
      patientCode: updated.patientCode,
      patientName: updated.patientName,
      action: 'soft_deleted',
      actorUid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      timestamp: nowIso,
      outcome: 'Success',
      details: `Marked "${updated.sanitizedFilename}" as Deleted (audit metadata preserved). Reason: ${reason}`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientDocumentWithAuditInFirestore({
        updatedDoc: updated,
        auditEvent: event,
      });
      if (!ok) throw new Error('Unable to mark document Deleted in Firestore.');
    }

    setPatientDocumentsRaw((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setPatientDocumentEventsRaw((prev) => [event, ...prev]);

    await logAction(
      'PATIENT_DOCUMENT_SOFT_DELETED',
      'Medical Documents',
      `Soft-deleted "${updated.sanitizedFilename}" (${updated.patientName}). Reason: ${reason}`,
      currentUser.name,
      { targetId: updated.id, reason }
    );
    return updated;
  };

  const recordDocumentViewEvent: DataContextType['recordDocumentViewEvent'] = async (
    documentId
  ) => {
    const pool = isPatientSession ? patientScopedDocumentsRaw : patientDocumentsRaw;
    const record = pool.find((d) => d.id === documentId);
    if (!record) return;
    const actorUid = isPatientSession
      ? patientAccount?.uid || 'patient'
      : firebaseUser && !isDemoMode
      ? firebaseUser.uid
      : currentUser?.id || 'staff';
    const actorName = isPatientSession
      ? myPatientRecord?.name || patientAccount?.name || 'Patient'
      : currentUser?.name || 'Clinic Staff';
    const actorRole: StaffRole | 'Patient' = isPatientSession
      ? 'Patient'
      : currentUser?.role || 'Doctor';

    await appendDocumentEventSafe(
      buildDocumentAuditEvent({
        id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        documentId: record.id,
        patientId: record.patientId,
        patientCode: record.patientCode,
        patientName: record.patientName,
        action: 'metadata_viewed',
        actorUid,
        actorName,
        actorRole,
        timestamp: new Date().toISOString(),
        outcome: 'Success',
        details: `Inspected document metadata (${record.sanitizedFilename}).`,
      })
    );
  };

  // =========================================================================
  // PHASE 34: LABORATORY & DIAGNOSTIC TEST MANAGEMENT ACTIONS
  // =========================================================================

  const buildLabActorContext = useCallback((): LabActorContext => {
    return {
      uid:
        firebaseUser && !isDemoMode && !isDemoPatient
          ? firebaseUser.uid
          : currentUser?.uid || currentUser?.id || 'demo-staff',
      name: currentUser?.name || 'Clinic Staff',
      role: currentUser?.role,
      status: currentUser?.status || 'active',
      department: currentUser?.department,
      labAuthorized: currentUser?.labAuthorized,
      branchId: currentUser?.branchId,
      branchIds: currentUser?.branchIds,
    };
  }, [firebaseUser, isDemoMode, isDemoPatient, currentUser]);

  const saveDiagnosticTest: DataContextType['saveDiagnosticTest'] = async (data) => {
    assertOnlineForLiveWrite('save diagnostic test catalogue');
    const actor = buildLabActorContext();
    const canManageCatalog =
      actor.role === 'Admin' || actor.role === 'Doctor' || actor.labAuthorized === true;
    if (isPatientSession || !canManageCatalog) {
      await logAccessDenied('laboratory', 'edit', data.testCode);
      throw new Error(
        'Access denied: only Admin, Doctor, or lab-authorized personnel can configure the diagnostic test catalogue.'
      );
    }

    const validated = validateDiagnosticTestInput(data, diagnosticTests, actor);
    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticTestInFirestore(validated);
      if (!ok) throw new Error('Unable to save diagnostic test catalogue item.');
    }

    setDiagnosticTests((prev) => {
      const exists = prev.some((t) => t.id === validated.id);
      return exists ? prev.map((t) => (t.id === validated.id ? validated : t)) : [validated, ...prev];
    });

    await logAction(
      'DIAGNOSTIC_TEST_SAVED',
      'Laboratory',
      `Saved diagnostic test ${validated.testCode} (${validated.name})`,
      actor.name,
      { targetId: validated.id, metadata: { price: validated.price, active: validated.active } }
    );
    return validated;
  };

  const saveDiagnosticPackage: DataContextType['saveDiagnosticPackage'] = async (data) => {
    assertOnlineForLiveWrite('save diagnostic test package');
    const actor = buildLabActorContext();
    const canManageCatalog =
      actor.role === 'Admin' || actor.role === 'Doctor' || actor.labAuthorized === true;
    if (isPatientSession || !canManageCatalog) {
      await logAccessDenied('laboratory', 'edit', data.packageCode);
      throw new Error(
        'Access denied: only Admin, Doctor, or lab-authorized personnel can configure test packages.'
      );
    }

    const code = (data.packageCode || '').trim().toUpperCase();
    const name = (data.name || '').trim();
    if (!code || code.length < 2) throw new Error('Package code is required.');
    if (!name || name.length < 2) throw new Error('Package name is required.');
    if (!Array.isArray(data.testIds) || data.testIds.length === 0) {
      throw new Error('Select at least one test to include in the diagnostic package.');
    }
    const dupPkg = diagnosticPackages.find(
      (p) => p.id !== data.id && p.packageCode.trim().toUpperCase() === code
    );
    if (dupPkg) {
      throw new Error(`Package code "${code}" already exists (${dupPkg.name}).`);
    }
    if (!Number.isFinite(data.packagePrice) || data.packagePrice < 0) {
      throw new Error('Package price must be zero or positive.');
    }
    if (!Number.isFinite(data.taxPercent) || data.taxPercent < 0 || data.taxPercent > 28) {
      throw new Error('Package tax percentage must be between 0% and 28%.');
    }
    const branchIds = Array.from(
      new Set((data.branchIds || [DEFAULT_BRANCH_ID]).map((b) => b.trim()).filter(Boolean))
    );
    if (branchIds.length === 0) {
      throw new Error('At least one clinic branch must be enabled for this package.');
    }

    const nowIso = new Date().toISOString();
    const existing = diagnosticPackages.find((p) => p.id === data.id);
    const savedPkg: DiagnosticTestPackage = {
      id: data.id || `diagpkg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      packageCode: code,
      name,
      description: (data.description || '').trim(),
      testIds: Array.from(new Set(data.testIds)),
      packagePrice: fromPaise(toPaise(data.packagePrice)),
      taxPercent: Number(data.taxPercent),
      active: Boolean(data.active),
      branchIds,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticPackageInFirestore(savedPkg);
      if (!ok) throw new Error('Unable to save diagnostic package.');
    }

    setDiagnosticPackages((prev) =>
      prev.some((p) => p.id === savedPkg.id)
        ? prev.map((p) => (p.id === savedPkg.id ? savedPkg : p))
        : [savedPkg, ...prev]
    );

    await logAction(
      'DIAGNOSTIC_PACKAGE_SAVED',
      'Laboratory',
      `Saved diagnostic package ${savedPkg.packageCode} (${savedPkg.name})`,
      actor.name,
      { targetId: savedPkg.id, metadata: { testCount: savedPkg.testIds.length } }
    );
    return savedPkg;
  };

  const createDiagnosticOrder: DataContextType['createDiagnosticOrder'] = async (params) => {
    assertOnlineForLiveWrite('create diagnostic test order');
    const actor = buildLabActorContext();
    const authCheck = canActorCreateClinicalDiagnosticOrder(actor);
    if (isPatientSession || !authCheck.allowed) {
      await logAccessDenied('laboratory', 'create', params.patientId, authCheck.reason);
      throw new Error(authCheck.reason || 'Only an active Doctor can create diagnostic orders.');
    }

    if (params.idempotencyKey) {
      const existing = diagnosticOrders.find((o) => o.idempotencyKey === params.idempotencyKey);
      if (existing) return existing;
    }

    const patient = patients.find((p) => p.id === params.patientId || p.patientId === params.patientId);
    if (!patient) throw new Error('Referenced patient profile not found.');
    const consultation = consultations.find((c) => c.id === params.consultationId);
    if (!consultation) throw new Error('Referenced consultation record not found.');

    const orderingBranchId = resolveRecordBranchId(
      params.orderingBranchId || consultation.branchId || activeBranchId
    );
    const performingBranchId = resolveRecordBranchId(params.performingBranchId || orderingBranchId);
    const isCrossBranch = orderingBranchId !== performingBranchId;

    const orderNum = `LAB-2026-${String(diagnosticOrders.length + 1).padStart(4, '0')}`;
    const order = buildDiagnosticOrderRecord({
      actor,
      patient,
      consultation,
      testsCatalog: diagnosticTests,
      packagesCatalog: diagnosticPackages,
      selectedTestIds: params.selectedTestIds,
      selectedPackageIds: params.selectedPackageIds,
      clinicalReason: params.clinicalReason,
      priority: params.priority,
      orderingBranchId,
      performingBranchId,
      crossBranchAuthorized: isCrossBranch ? params.crossBranchAuthorized : false,
      crossBranchAuthorizedByUid: isCrossBranch ? actor.uid : undefined,
      crossBranchAuthorizedByName: isCrossBranch ? actor.name : undefined,
      orderNumber: orderNum,
      id: params.idempotencyKey
        ? buildDeterministicPharmacyDocId(params.idempotencyKey, 'diagord')
        : undefined,
      idempotencyKey: params.idempotencyKey,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await createDiagnosticOrderInFirestore(order);
      if (!ok) throw new Error('Unable to save diagnostic order to Firestore.');
    }

    setDiagnosticOrders((prev) =>
      prev.some((o) => o.id === order.id) ? prev : [order, ...prev]
    );

    await logAction(
      'DIAGNOSTIC_ORDER_CREATED',
      'Laboratory',
      `Dr. ${actor.name} ordered ${order.tests.length} diagnostic test(s) (${order.orderNumber}) for ${order.patientName}`,
      actor.name,
      {
        targetId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          priority: order.priority,
          performingBranchId: order.performingBranchId,
        },
      }
    );

    if (isCrossBranch) {
      await logAction(
        'CROSS_BRANCH_LAB_PROCESSING',
        'Laboratory',
        `Authorized cross-branch diagnostic order ${order.orderNumber} (${orderingBranchId} -> ${performingBranchId})`,
        actor.name,
        { targetId: order.id }
      );
    }

    createNotification({
      recipientRoles: ['Admin', 'Pharmacist', 'Receptionist'],
      title: 'New Diagnostic Order Created',
      message: `${order.orderNumber} (${order.priority}) awaiting sample collection (${order.tests.length} test(s)).`,
      type: 'diagnostic_order_created',
      category: 'laboratory',
      relatedRecordId: order.id,
      actionModule: 'laboratory',
      priority: order.priority === 'STAT' ? 'high' : 'normal',
    }).catch(() => {});

    return order;
  };

  const cancelDiagnosticOrder: DataContextType['cancelDiagnosticOrder'] = async (params) => {
    assertOnlineForLiveWrite('cancel diagnostic order');
    const actor = buildLabActorContext();
    const auth = canActorCancelDiagnosticOrder(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'delete', params.orderId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to cancel diagnostic orders.');
    }

    const existing = diagnosticOrders.find((o) => o.id === params.orderId);
    if (!existing) throw new Error('Diagnostic order not found.');
    if (existing.status === 'Cancelled') throw new Error('Diagnostic order is already cancelled.');
    if (existing.billingStatus === 'Billed') {
      throw new Error(
        `Cannot cancel billed diagnostic order ${existing.orderNumber}. Cancel or refund invoice ${existing.billedInvoiceNumber || existing.billedInvoiceId} first.`
      );
    }
    const cleanReason = (params.reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Documented cancellation reason (minimum 3 characters) is required.');
    }

    const nowIso = new Date().toISOString();
    const updated: DiagnosticOrder = {
      ...existing,
      status: 'Cancelled',
      cancelledAt: nowIso,
      cancelledByUid: actor.uid,
      cancelledByName: actor.name,
      cancellationReason: cleanReason,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateDiagnosticOrderInFirestore(updated);
      if (!ok) throw new Error('Unable to update diagnostic order cancellation.');
    }

    setDiagnosticOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));

    await logAction(
      'DIAGNOSTIC_ORDER_CANCELLED',
      'Laboratory',
      `Cancelled diagnostic order ${updated.orderNumber}: ${cleanReason}`,
      actor.name,
      { targetId: updated.id, reason: cleanReason }
    );
    return updated;
  };

  const collectDiagnosticSample: DataContextType['collectDiagnosticSample'] = async (params) => {
    assertOnlineForLiveWrite('record sample collection');
    const actor = buildLabActorContext();
    const auth = canActorCollectSample(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'create', params.orderId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to collect laboratory samples.');
    }

    if (params.idempotencyKey) {
      const dupKeySample = diagnosticSamples.find(
        (s) => s.idempotencyKey === params.idempotencyKey
      );
      if (dupKeySample) return dupKeySample;
    }

    const order = diagnosticOrders.find((o) => o.id === params.orderId);
    if (!order) throw new Error('Referenced diagnostic order not found.');

    const sampleCode = `SMP-26-${String(diagnosticSamples.length + 1).padStart(4, '0')}`;
    const sample = buildSampleCollectionRecord({
      actor,
      order,
      sampleType: params.sampleType,
      existingSamples: diagnosticSamples,
      sampleCode,
      collectionStatus: params.collectionStatus,
      notes: params.notes,
      sampleWindowHours: params.sampleWindowHours,
      expiresAt: params.expiresAt,
      recollectionOfSampleId: params.recollectionOfSampleId,
      id: params.idempotencyKey
        ? buildDeterministicPharmacyDocId(params.idempotencyKey, 'labsmp')
        : undefined,
      idempotencyKey: params.idempotencyKey,
    });

    const nowIso = sample.updatedAt;
    const nextOrderStatus: DiagnosticOrder['status'] =
      sample.collectionStatus === 'Collected'
        ? 'Sample Collected'
        : sample.collectionStatus === 'Rejected' || sample.collectionStatus === 'Recollection Required'
          ? 'Sample Pending'
          : order.status;

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticSampleWithOrderSyncInFirestore({
        sample,
        nextOrderStatus,
        updatedAt: nowIso,
      });
      if (!ok) throw new Error('Unable to record laboratory sample collection.');
    }

    setDiagnosticSamples((prev) =>
      prev.some((s) => s.id === sample.id) ? prev : [sample, ...prev]
    );
    setDiagnosticOrders((prev) =>
      prev.map((o) =>
        o.id === order.id ? { ...o, status: nextOrderStatus, updatedAt: nowIso } : o
      )
    );

    await logAction(
      'LAB_SAMPLE_COLLECTED',
      'Laboratory',
      `Sample ${sample.sampleId} (${sample.sampleType}) marked "${sample.collectionStatus}" for order ${order.orderNumber}${sample.recollectionOfSampleId ? ` (recollection of ${sample.recollectionOfSampleId})` : ''}`,
      actor.name,
      { targetId: sample.id, metadata: { barcodeValue: sample.barcodeValue, expiresAt: sample.expiresAt } }
    );

    if (
      sample.collectionStatus === 'Rejected' ||
      sample.collectionStatus === 'Recollection Required'
    ) {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Sample Recollection Required',
        message: `${sample.sampleId} (${sample.sampleType}) requires recollection for order ${order.orderNumber}.`,
        type: 'sample_recollection_required',
        category: 'laboratory',
        relatedRecordId: order.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
    }
    return sample;
  };

  const updateDiagnosticSampleStatus: DataContextType['updateDiagnosticSampleStatus'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update sample status');
    const actor = buildLabActorContext();
    const auth = canActorCollectSample(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'edit', params.sampleId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to update laboratory sample status.');
    }

    const existing = diagnosticSamples.find((s) => s.id === params.sampleId);
    if (!existing) throw new Error('Laboratory sample record not found.');
    const order = diagnosticOrders.find((o) => o.id === existing.orderId);
    if (!order) throw new Error('Referenced diagnostic order not found.');

    const cleanNotes = (params.notes || '').trim();
    if (
      (params.status === 'Rejected' || params.status === 'Recollection Required') &&
      cleanNotes.length < 3
    ) {
      throw new Error('A documented reason is required when marking a sample Rejected or Recollection Required.');
    }

    const nowIso = new Date().toISOString();
    const updated: DiagnosticSample = {
      ...existing,
      collectionStatus: params.status,
      ...(params.status === 'Collected'
        ? {
            collectedAt: existing.collectedAt || nowIso,
            collectedByUid: existing.collectedByUid || actor.uid,
            collectedByName: existing.collectedByName || actor.name,
          }
        : {}),
      ...(params.status === 'Rejected' || params.status === 'Recollection Required'
        ? { rejectionReason: cleanNotes }
        : {}),
      trackingHistory: [
        ...(existing.trackingHistory || []),
        {
          timestamp: nowIso,
          status: params.status,
          actorUid: actor.uid,
          actorName: actor.name,
          notes: cleanNotes || `Sample status updated to ${params.status}`,
        },
      ],
      updatedAt: nowIso,
    };

    const nextOrderStatus: DiagnosticOrder['status'] =
      params.status === 'Collected'
        ? 'Sample Collected'
        : params.status === 'Rejected' || params.status === 'Recollection Required'
          ? 'Sample Pending'
          : order.status;

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticSampleWithOrderSyncInFirestore({
        sample: updated,
        nextOrderStatus,
        updatedAt: nowIso,
      });
      if (!ok) throw new Error('Unable to update laboratory sample status.');
    }

    setDiagnosticSamples((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setDiagnosticOrders((prev) =>
      prev.map((o) =>
        o.id === order.id ? { ...o, status: nextOrderStatus, updatedAt: nowIso } : o
      )
    );

    await logAction(
      'LAB_SAMPLE_STATUS_UPDATED',
      'Laboratory',
      `Updated sample ${updated.sampleId} status to "${params.status}" (${cleanNotes || 'Routine update'})`,
      actor.name,
      { targetId: updated.id }
    );

    if (params.status === 'Rejected' || params.status === 'Recollection Required') {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Sample Recollection Required',
        message: `${updated.sampleId} (${updated.sampleType}) requires recollection: ${cleanNotes}.`,
        type: 'sample_recollection_required',
        category: 'laboratory',
        relatedRecordId: order.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
    }

    return updated;
  };

  const saveDiagnosticLabResult: DataContextType['saveDiagnosticLabResult'] = async (params) => {
    assertOnlineForLiveWrite('save diagnostic laboratory results');
    const actor = buildLabActorContext();
    const procAuth = canActorProcessLabResults(actor);
    if (isPatientSession || !procAuth.allowed) {
      await logAccessDenied('laboratory', 'edit', params.orderId, procAuth.reason);
      throw new Error(procAuth.reason || 'Unauthorized to process laboratory results.');
    }

    const order = diagnosticOrders.find((o) => o.id === params.orderId);
    if (!order) throw new Error('Referenced diagnostic order not found.');
    const sample = diagnosticSamples.find((s) => s.id === params.sampleId);
    if (!sample) {
      createNotification({
        recipientRoles: ['Admin', 'Pharmacist', 'Doctor'],
        title: 'Missing Sample Blocked Result Entry',
        message: `Lab result entry blocked for order ${order.orderNumber}: missing sample record.`,
        type: 'lab_sample_mismatch',
        category: 'laboratory',
        relatedRecordId: order.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
      throw new Error('Referenced sample record not found.');
    }

    const sampleValidation = validateSampleForOrderProcessing({
      actor,
      order,
      sample,
      existingResultsForOrder: diagnosticResults,
    });
    if (!sampleValidation.valid) {
      await logAction(
        'LAB_SAMPLE_SAFETY_BLOCKED',
        'Laboratory',
        sampleValidation.reason || 'Sample safety check blocked result processing.',
        actor.name,
        {
          targetId: order.id,
          result: 'Denied',
          reason: sampleValidation.reason,
          metadata: { code: sampleValidation.code, sampleId: sample.id },
        }
      );
      if (sampleValidation.requiresRecollection) {
        createNotification({
          recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
          title: 'Sample Recollection Required',
          message: `Order ${order.orderNumber} / Sample ${sample.sampleId} requires recollection before testing.`,
          type: 'sample_recollection_required',
          category: 'laboratory',
          relatedRecordId: sample.id,
          actionModule: 'laboratory',
          priority: 'high',
        }).catch(() => {});
      } else {
        createNotification({
          recipientRoles: ['Admin', 'Doctor', 'Pharmacist'],
          title: 'Sample Verification Mismatch Blocked',
          message: `Order ${order.orderNumber} blocked sample ${sample.sampleId} (${sampleValidation.code}).`,
          type: 'lab_sample_mismatch',
          category: 'laboratory',
          relatedRecordId: sample.id,
          actionModule: 'laboratory',
          priority: 'high',
        }).catch(() => {});
      }
      throw new Error(sampleValidation.reason || 'Sample verification failed.');
    }

    const qcSafety = checkActiveQcSafetyForOrder({
      order,
      qcRecords: diagnosticQcRecords,
      performingBranchId: order.performingBranchId,
    });
    if (qcSafety.blocked) {
      await logAction(
        'LAB_QC_HOLD_BLOCKED',
        'Laboratory',
        qcSafety.reason || 'Active QC failure blocked patient result entry.',
        actor.name,
        { targetId: order.id, result: 'Denied', reason: qcSafety.reason }
      );
      throw new Error(qcSafety.reason || 'Active laboratory QC hold blocks test processing.');
    }

    const existingResult = diagnosticResults.find(
      (r) => r.orderId === order.id && r.sampleId === sample.id
    );

    const reportNumber =
      existingResult?.reportNumber ||
      `RPT-LAB-2026-${String(diagnosticResults.length + 1).padStart(4, '0')}`;
    let resultRecord = buildOrUpdateDiagnosticResultRecord({
      actor,
      order,
      sample,
      testsCatalog: diagnosticTests,
      existingResult,
      allResultsForOrder: diagnosticResults,
      qcRecords: diagnosticQcRecords,
      processingStatus: params.processingStatus,
      rawEntries: params.rawEntries,
      internalLabNotes: params.internalLabNotes,
      reportSummaryNotes: params.reportSummaryNotes,
      reportNumber,
    });

    const configuredRuleCheck = evaluateConfiguredCriticalRules(
      resultRecord.entries,
      diagnosticTests
    );
    const shouldFlagCritical =
      Boolean(params.criticalFlag) ||
      (configuredRuleCheck.triggered && resultRecord.processingStatus === 'Completed');

    let newCriticalAlert: CriticalResultAlert | null = null;
    if (shouldFlagCritical && !resultRecord.criticalAlertId) {
      const basis: CriticalBasis = params.criticalFlag
        ? params.criticalFlag.criticalBasis
        : 'Configured Clinical Rule';
      const justification = params.criticalFlag
        ? params.criticalFlag.clinicalJustification
        : `Matched clinic-configured critical rule(s): ${configuredRuleCheck.ruleSummary}`;
      const alertNumber = `CRIT-LAB-2026-${String(diagnosticCriticalAlerts.length + 1).padStart(4, '0')}`;
      newCriticalAlert = buildCriticalResultAlert({
        actor,
        result: resultRecord,
        order,
        alertNumber,
        criticalBasis: basis,
        clinicalJustification: justification,
        configuredRuleSummary: configuredRuleCheck.ruleSummary,
        policy: criticalEscalationPolicy,
      });
      resultRecord = {
        ...resultRecord,
        isCritical: true,
        criticalBasis: newCriticalAlert.criticalBasis,
        criticalFlaggedByUid: newCriticalAlert.flaggedByUid,
        criticalFlaggedByName: newCriticalAlert.flaggedByName,
        criticalFlaggedAt: newCriticalAlert.flaggedAt,
        criticalAlertId: newCriticalAlert.id,
        criticalAckStatus: newCriticalAlert.status,
      };
    }

    const nextOrderStatus: DiagnosticOrder['status'] =
      resultRecord.processingStatus === 'Completed'
        ? 'Completed'
        : resultRecord.processingStatus === 'Rejected'
          ? 'Sample Pending'
          : 'In Lab';

    if (firebaseUser && !isDemoMode) {
      const ok = await saveDiagnosticResultWithOrderSyncInFirestore({
        result: resultRecord,
        nextOrderStatus,
      });
      if (!ok) throw new Error('Unable to save laboratory result record.');
      if (newCriticalAlert) {
        await upsertCriticalResultAlertWithResultSyncInFirestore({
          alert: newCriticalAlert,
        });
      }
    }

    const visibleResult = redactDiagnosticResultForRole(resultRecord, actor) || resultRecord;
    setDiagnosticResults((prev) =>
      prev.some((r) => r.id === visibleResult.id)
        ? prev.map((r) => (r.id === visibleResult.id ? visibleResult : r))
        : [visibleResult, ...prev]
    );
    setDiagnosticOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? { ...o, status: nextOrderStatus, updatedAt: resultRecord.updatedAt }
          : o
      )
    );
    if (newCriticalAlert) {
      setDiagnosticCriticalAlerts((prev) => [newCriticalAlert!, ...prev]);
    }

    await logAction(
      'LAB_RESULT_SAVED',
      'Laboratory',
      `Saved lab processing (${resultRecord.processingStatus}) for ${resultRecord.reportNumber} (${order.orderNumber})`,
      actor.name,
      { targetId: resultRecord.id }
    );

    if (newCriticalAlert) {
      await logAction(
        'LAB_CRITICAL_ALERT_CREATED',
        'Laboratory',
        `Critical alert ${newCriticalAlert.alertNumber} raised for report ${resultRecord.reportNumber} (${order.orderNumber}) [${newCriticalAlert.criticalBasis}]`,
        actor.name,
        {
          targetId: newCriticalAlert.id,
          metadata: { resultId: resultRecord.id, basis: newCriticalAlert.criticalBasis },
        }
      );
      createNotification({
        recipientUid: order.doctorId || undefined,
        recipientRoles: ['Doctor', 'Admin'],
        title: 'Critical Lab Result Requires Doctor Acknowledgement',
        message: `Alert ${newCriticalAlert.alertNumber}: report ${resultRecord.reportNumber} for order ${order.orderNumber} flagged critical and awaits Doctor acknowledgement.`,
        type: 'lab_critical_result',
        category: 'laboratory',
        relatedRecordId: newCriticalAlert.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
    } else if (resultRecord.processingStatus === 'Completed') {
      createNotification({
        recipientRoles: ['Doctor', 'Admin'],
        title: 'Lab Results Ready for Doctor Verification',
        message: `Report ${resultRecord.reportNumber} for order ${order.orderNumber} is awaiting Doctor verification.`,
        type: 'lab_result_awaiting_verification',
        category: 'laboratory',
        relatedRecordId: resultRecord.id,
        actionModule: 'laboratory',
        priority: order.priority === 'STAT' ? 'high' : 'normal',
      }).catch(() => {});
    }
    return visibleResult;
  };

  const verifyDiagnosticResult: DataContextType['verifyDiagnosticResult'] = async (params) => {
    assertOnlineForLiveWrite('verify diagnostic results');
    const actor = buildLabActorContext();
    const existing = diagnosticResults.find((r) => r.id === params.resultId);
    if (!existing) throw new Error('Diagnostic result record not found.');

    const auth = canActorVerifyDiagnosticResult(actor, existing);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'approve', params.resultId, auth.reason);
      throw new Error(auth.reason || 'Only an authorized Doctor can verify laboratory results.');
    }

    const verified = verifyDiagnosticResultByDoctor({
      actor,
      result: existing,
      releaseToPatient: params.releaseToPatient,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveDiagnosticResultWithOrderSyncInFirestore({
        result: verified,
        nextOrderStatus: 'Verified',
      });
      if (!ok) throw new Error('Unable to save Doctor verification for laboratory result.');
    }

    setDiagnosticResults((prev) => prev.map((r) => (r.id === verified.id ? verified : r)));
    setDiagnosticOrders((prev) =>
      prev.map((o) =>
        o.id === verified.orderId
          ? { ...o, status: 'Verified', updatedAt: verified.updatedAt }
          : o
      )
    );

    await logAction(
      'LAB_RESULT_VERIFIED',
      'Laboratory',
      `Dr. ${actor.name} verified ${verified.reportNumber}${verified.releasedToPatient ? ' and released to Patient Portal' : ''}`,
      actor.name,
      { targetId: verified.id }
    );

    if (verified.releasedToPatient) {
      const pat = patients.find((p) => p.id === verified.patientId);
      if (pat?.portalUid) {
        createNotification({
          recipientUid: pat.portalUid,
          recipientPatientId: pat.id,
          title: 'Verified Lab Report Available',
          message: `Your doctor-verified diagnostic report ${verified.reportNumber} is now available in your Patient Portal.`,
          type: 'lab_report_released',
          category: 'laboratory',
          relatedRecordId: verified.id,
        }).catch(() => {});
      }
    }
    return verified;
  };

  const amendDiagnosticResult: DataContextType['amendDiagnosticResult'] = async (params) => {
    assertOnlineForLiveWrite('amend diagnostic results');
    const actor = buildLabActorContext();
    if (isPatientSession || actor.role !== 'Doctor') {
      await logAccessDenied('laboratory', 'edit', params.resultId);
      throw new Error('Only a licensed Doctor can amend verified diagnostic results.');
    }

    const existing = diagnosticResults.find((r) => r.id === params.resultId);
    if (!existing) throw new Error('Diagnostic result record not found.');

    const amended = amendVerifiedDiagnosticResult({
      actor,
      result: existing,
      testsCatalog: diagnosticTests,
      updatedEntries: params.updatedEntries,
      reason: params.reason,
      reportSummaryNotes: params.reportSummaryNotes,
      reverifyImmediately: params.reverifyImmediately,
    });

    const nextOrderStatus: DiagnosticOrder['status'] =
      amended.verificationStatus === 'Verified' ? 'Verified' : 'Completed';

    if (firebaseUser && !isDemoMode) {
      const ok = await saveDiagnosticResultWithOrderSyncInFirestore({
        result: amended,
        nextOrderStatus,
      });
      if (!ok) throw new Error('Unable to save diagnostic result amendment.');
    }

    setDiagnosticResults((prev) => prev.map((r) => (r.id === amended.id ? amended : r)));
    setDiagnosticOrders((prev) =>
      prev.map((o) =>
        o.id === amended.orderId
          ? { ...o, status: nextOrderStatus, updatedAt: amended.updatedAt }
          : o
      )
    );

    await logAction(
      'LAB_RESULT_AMENDED',
      'Laboratory',
      `Dr. ${actor.name} amended ${amended.reportNumber} (Rev ${amended.revisionNumber}). Reason: ${params.reason.trim()}`,
      actor.name,
      {
        targetId: amended.id,
        reason: params.reason.trim(),
        metadata: {
          revisionNumber: amended.revisionNumber,
          reverified: amended.verificationStatus === 'Verified',
        },
      }
    );

    // Re-notify the responsible doctor when a verified result is amended
    createNotification({
      recipientUid: existing.doctorId || undefined,
      recipientRoles: ['Doctor', 'Admin'],
      title: `Verified Lab Result Amended (Rev ${amended.revisionNumber})`,
      message: `Report ${amended.reportNumber} (${amended.orderNumber}) was amended by ${actor.name}. Status: ${amended.verificationStatus}.`,
      type: 'lab_result_amended',
      category: 'laboratory',
      relatedRecordId: `${amended.id}_rev_${amended.revisionNumber}`,
      actionModule: 'laboratory',
      priority: 'high',
    }).catch(() => {});

    // Notify patient portal only if re-verified & released
    if (amended.verificationStatus === 'Verified' && amended.releasedToPatient) {
      const pat = patients.find((p) => p.id === amended.patientId);
      if (pat?.portalUid) {
        createNotification({
          recipientUid: pat.portalUid,
          recipientPatientId: pat.id,
          title: 'Updated Verified Lab Report Available',
          message: `An updated doctor-verified revision (Rev ${amended.revisionNumber}) of report ${amended.reportNumber} is available in your Patient Portal.`,
          type: 'lab_report_released',
          category: 'laboratory',
          relatedRecordId: `${amended.id}_rev_${amended.revisionNumber}`,
        }).catch(() => {});
      }
    }

    return amended;
  };

  const releaseDiagnosticResultToPatient: DataContextType['releaseDiagnosticResultToPatient'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update patient release status');
    const actor = buildLabActorContext();
    if (isPatientSession || actor.role !== 'Doctor') {
      await logAccessDenied('laboratory', 'approve', params.resultId);
      throw new Error('Only an authorized Doctor can release or unrelease laboratory reports to the Patient Portal.');
    }

    const existing = diagnosticResults.find((r) => r.id === params.resultId);
    if (!existing) throw new Error('Diagnostic result record not found.');
    if (params.released && existing.verificationStatus !== 'Verified') {
      throw new Error('Laboratory results must be Doctor Verified before releasing to the Patient Portal.');
    }

    const nowIso = new Date().toISOString();
    const updated: DiagnosticResultRecord = {
      ...existing,
      releasedToPatient: params.released,
      ...(params.released
        ? { releasedAt: nowIso, releasedByUid: actor.uid, releasedByName: actor.name }
        : {}),
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await saveDiagnosticResultWithOrderSyncInFirestore({
        result: updated,
        nextOrderStatus: updated.verificationStatus === 'Verified' ? 'Verified' : 'Completed',
      });
      if (!ok) throw new Error('Unable to update patient portal release status.');
    }

    setDiagnosticResults((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      params.released ? 'LAB_REPORT_RELEASED' : 'LAB_REPORT_WITHHELD',
      'Laboratory',
      `Dr. ${actor.name} ${params.released ? 'released' : 'revoked release of'} ${updated.reportNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    if (params.released) {
      const pat = patients.find((p) => p.id === updated.patientId);
      if (pat?.portalUid) {
        createNotification({
          recipientUid: pat.portalUid,
          recipientPatientId: pat.id,
          title: 'Verified Lab Report Available',
          message: `Your doctor-verified diagnostic report ${updated.reportNumber} is now available in your Patient Portal.`,
          type: 'lab_report_released',
          category: 'laboratory',
          relatedRecordId: updated.id,
        }).catch(() => {});
      }
    }
    return updated;
  };

  // =========================================================================
  // PHASE 35: LAB QC MANAGEMENT, CRITICAL ALERTS & ESCALATION WORKFLOW
  // =========================================================================

  const saveDiagnosticQcConfig: DataContextType['saveDiagnosticQcConfig'] = async (data) => {
    assertOnlineForLiveWrite('configure laboratory QC settings');
    const actor = buildLabActorContext();
    const auth = canActorConfigureLabQc(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'manage', data.controlTestName, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to modify laboratory QC configuration.');
    }

    const normalized = normalizeQcConfigInput(data, actor);
    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticQcConfigInFirestore(normalized);
      if (!ok) throw new Error('Unable to save laboratory QC configuration.');
    }

    setDiagnosticQcConfigs((prev) =>
      prev.some((c) => c.id === normalized.id)
        ? prev.map((c) => (c.id === normalized.id ? normalized : c))
        : [normalized, ...prev]
    );

    await logAction(
      'LAB_QC_CONFIG_SAVED',
      'Laboratory',
      `Configured QC protocol "${normalized.controlTestName}" for ${normalized.diagnosticTestCode} (limits configured: ${normalized.qcLimitsConfigured ? 'Yes' : 'No'})`,
      actor.name,
      {
        targetId: normalized.id,
        metadata: {
          diagnosticTestId: normalized.diagnosticTestId,
          qcLimitsConfigured: normalized.qcLimitsConfigured,
          branchIds: normalized.branchIds,
        },
      }
    );
    return normalized;
  };

  const recordDiagnosticQc: DataContextType['recordDiagnosticQc'] = async (params) => {
    assertOnlineForLiveWrite('record laboratory QC measurement');
    const actor = buildLabActorContext();
    const auth = canActorRecordLabQc(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'create', params.qcConfigId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to record laboratory QC results.');
    }

    const cfg = diagnosticQcConfigs.find((c) => c.id === params.qcConfigId);
    if (!cfg) throw new Error('Referenced QC configuration not found.');

    const qcNumber = `QC-2026-${String(diagnosticQcRecords.length + 1).padStart(4, '0')}`;
    const qcRecord = buildDiagnosticQcRecord({
      actor,
      config: cfg,
      qcNumber,
      branchId: params.branchId,
      qcResult: params.qcResult,
      unit: params.unit,
      manualStatus: params.manualStatus,
      failureReason: params.failureReason,
      correctiveAction: params.correctiveAction,
      blocksTestProcessing: params.blocksTestProcessing,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticQcRecordInFirestore(qcRecord);
      if (!ok) throw new Error('Unable to save laboratory QC record.');
    }

    setDiagnosticQcRecords((prev) => [qcRecord, ...prev]);

    await logAction(
      'LAB_QC_RECORDED',
      'Laboratory',
      `Recorded QC ${qcRecord.qcNumber} (${qcRecord.controlTestName}): ${qcRecord.qcResult}${qcRecord.unit ? ` ${qcRecord.unit}` : ''} -> ${qcRecord.reviewStatus}`,
      actor.name,
      {
        targetId: qcRecord.id,
        metadata: {
          diagnosticTestCode: qcRecord.diagnosticTestCode,
          reviewStatus: qcRecord.reviewStatus,
          blocksTestProcessing: qcRecord.blocksTestProcessing,
        },
      }
    );

    if (
      qcRecord.reviewStatus === 'Failed' ||
      qcRecord.reviewStatus === 'Corrective Action Required'
    ) {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Pharmacist'],
        title: `Laboratory QC ${qcRecord.reviewStatus}`,
        message: `QC ${qcRecord.qcNumber} (${qcRecord.controlTestName}) for ${qcRecord.diagnosticTestCode} reported ${qcRecord.reviewStatus} at branch ${qcRecord.branchId}.`,
        type: 'lab_qc_failure',
        category: 'laboratory',
        relatedRecordId: qcRecord.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
    }
    return qcRecord;
  };

  const reviewDiagnosticQc: DataContextType['reviewDiagnosticQc'] = async (params) => {
    assertOnlineForLiveWrite('review laboratory QC record');
    const actor = buildLabActorContext();
    const existing = diagnosticQcRecords.find((r) => r.id === params.qcRecordId);
    if (!existing) throw new Error('Laboratory QC record not found.');

    const auth = canActorReviewLabQc(actor, existing);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'approve', params.qcRecordId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to review laboratory QC record.');
    }

    const updated = reviewDiagnosticQcRecord({
      actor,
      record: existing,
      newStatus: params.newStatus,
      failureReason: params.failureReason,
      correctiveAction: params.correctiveAction,
      blocksTestProcessing: params.blocksTestProcessing,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertDiagnosticQcRecordInFirestore(updated);
      if (!ok) throw new Error('Unable to update laboratory QC review.');
    }

    setDiagnosticQcRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'LAB_QC_REVIEWED',
      'Laboratory',
      `Reviewed QC ${updated.qcNumber}: ${existing.reviewStatus} -> ${updated.reviewStatus}`,
      actor.name,
      {
        targetId: updated.id,
        reason: updated.correctiveAction || updated.failureReason || params.notes,
        metadata: {
          previousStatus: existing.reviewStatus,
          newStatus: updated.reviewStatus,
          blocksTestProcessing: updated.blocksTestProcessing,
        },
      }
    );

    if (
      updated.reviewStatus === 'Failed' ||
      updated.reviewStatus === 'Corrective Action Required'
    ) {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Pharmacist'],
        title: `Laboratory QC ${updated.reviewStatus}`,
        message: `QC ${updated.qcNumber} (${updated.controlTestName}) reviewed as ${updated.reviewStatus}.`,
        type: 'lab_qc_failure',
        category: 'laboratory',
        relatedRecordId: updated.id,
        actionModule: 'laboratory',
        priority: 'high',
      }).catch(() => {});
    }
    return updated;
  };

  const flagCriticalDiagnosticResult: DataContextType['flagCriticalDiagnosticResult'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('flag critical laboratory result');
    const actor = buildLabActorContext();
    const auth = canActorFlagCriticalResult(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'edit', params.resultId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to flag critical diagnostic results.');
    }

    const result = diagnosticResults.find((r) => r.id === params.resultId);
    if (!result) throw new Error('Diagnostic result record not found.');
    if (result.criticalAlertId) {
      const existingAlert = diagnosticCriticalAlerts.find((a) => a.id === result.criticalAlertId);
      if (existingAlert) return existingAlert;
    }

    const order = diagnosticOrders.find((o) => o.id === result.orderId);
    if (!order) throw new Error('Associated diagnostic order not found.');

    const ruleEval = evaluateConfiguredCriticalRules(result.entries, diagnosticTests);
    const alertNumber = `CRIT-LAB-2026-${String(diagnosticCriticalAlerts.length + 1).padStart(4, '0')}`;
    const alert = buildCriticalResultAlert({
      actor,
      result,
      order,
      alertNumber,
      criticalBasis: params.criticalBasis,
      clinicalJustification: params.clinicalJustification,
      configuredRuleSummary: ruleEval.ruleSummary,
      policy: criticalEscalationPolicy,
    });

    const resultSync: Partial<DiagnosticResultRecord> = {
      isCritical: true,
      criticalBasis: alert.criticalBasis,
      criticalFlaggedByUid: alert.flaggedByUid,
      criticalFlaggedByName: alert.flaggedByName,
      criticalFlaggedAt: alert.flaggedAt,
      criticalAlertId: alert.id,
      criticalAckStatus: alert.status,
      updatedAt: alert.updatedAt,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertCriticalResultAlertWithResultSyncInFirestore({
        alert,
        resultSync,
      });
      if (!ok) throw new Error('Unable to record critical laboratory result alert.');
    }

    setDiagnosticCriticalAlerts((prev) => [alert, ...prev]);
    setDiagnosticResults((prev) =>
      prev.map((r) => (r.id === result.id ? { ...r, ...resultSync } : r))
    );

    await logAction(
      'LAB_CRITICAL_ALERT_CREATED',
      'Laboratory',
      `Critical alert ${alert.alertNumber} flagged on report ${result.reportNumber} (${order.orderNumber}) by ${actor.name}`,
      actor.name,
      { targetId: alert.id, metadata: { basis: alert.criticalBasis } }
    );

    createNotification({
      recipientUid: order.doctorId || undefined,
      recipientRoles: ['Doctor', 'Admin'],
      title: 'Critical Lab Result Requires Doctor Acknowledgement',
      message: `Alert ${alert.alertNumber}: report ${result.reportNumber} (${order.orderNumber}) requires Doctor acknowledgement.`,
      type: 'lab_critical_result',
      category: 'laboratory',
      relatedRecordId: alert.id,
      actionModule: 'laboratory',
      priority: 'high',
    }).catch(() => {});

    return alert;
  };

  const acknowledgeCriticalResult: DataContextType['acknowledgeCriticalResult'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('acknowledge critical laboratory result');
    const actor = buildLabActorContext();
    const existingAlert = diagnosticCriticalAlerts.find((a) => a.id === params.alertId);
    if (!existingAlert) throw new Error('Critical laboratory alert not found.');

    const auth = canActorAcknowledgeCriticalResult(actor, existingAlert);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'approve', params.alertId, auth.reason);
      throw new Error(auth.reason || 'Only an authorized Doctor can acknowledge critical results.');
    }

    const acked = acknowledgeCriticalResultAlert({
      actor,
      alert: existingAlert,
      acknowledgementNotes: params.acknowledgementNotes,
    });

    const resultSync: Partial<DiagnosticResultRecord> = {
      criticalAckStatus: 'Acknowledged',
      criticalAcknowledgedByName: acked.acknowledgedByName,
      criticalAcknowledgedAt: acked.acknowledgedAt,
      updatedAt: acked.updatedAt,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertCriticalResultAlertWithResultSyncInFirestore({
        alert: acked,
        resultSync,
      });
      if (!ok) throw new Error('Unable to record critical result acknowledgement.');
    }

    setDiagnosticCriticalAlerts((prev) =>
      prev.map((a) => (a.id === acked.id ? acked : a))
    );
    setDiagnosticResults((prev) =>
      prev.map((r) => (r.id === acked.resultId ? { ...r, ...resultSync } : r))
    );

    await logAction(
      'LAB_CRITICAL_ACKNOWLEDGED',
      'Laboratory',
      `Dr. ${actor.name} acknowledged critical alert ${acked.alertNumber} for report ${acked.reportNumber}`,
      actor.name,
      { targetId: acked.id, reason: acked.acknowledgementNotes }
    );

    return acked;
  };

  const escalateCriticalResult: DataContextType['escalateCriticalResult'] = async (params) => {
    assertOnlineForLiveWrite('escalate critical laboratory alert');
    const actor = buildLabActorContext();
    const existingAlert = diagnosticCriticalAlerts.find((a) => a.id === params.alertId);
    if (!existingAlert) throw new Error('Critical laboratory alert not found.');

    const auth = canActorEscalateCriticalAlert(actor);
    if (isPatientSession || !auth.allowed) {
      await logAccessDenied('laboratory', 'approve', params.alertId, auth.reason);
      throw new Error(auth.reason || 'Unauthorized to escalate critical laboratory alerts.');
    }

    const escalated = evaluateAndEscalateCriticalAlert({
      actor,
      alert: existingAlert,
      policy: criticalEscalationPolicy,
      forceManualEscalation: params.forceManualEscalation,
      escalationReason: params.escalationReason,
    });

    const resultSync: Partial<DiagnosticResultRecord> = {
      criticalAckStatus: 'Escalated',
      criticalEscalatedAt: escalated.escalatedAt,
      updatedAt: escalated.updatedAt,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertCriticalResultAlertWithResultSyncInFirestore({
        alert: escalated,
        resultSync,
      });
      if (!ok) throw new Error('Unable to escalate critical laboratory alert.');
    }

    setDiagnosticCriticalAlerts((prev) =>
      prev.map((a) => (a.id === escalated.id ? escalated : a))
    );
    setDiagnosticResults((prev) =>
      prev.map((r) => (r.id === escalated.resultId ? { ...r, ...resultSync } : r))
    );

    await logAction(
      'LAB_CRITICAL_ESCALATED',
      'Laboratory',
      `Escalated critical alert ${escalated.alertNumber} (${escalated.reportNumber}) to ${escalated.escalatedToName}`,
      actor.name,
      { targetId: escalated.id, reason: escalated.escalationReason }
    );

    createNotification({
      recipientUid: escalated.escalatedToUid || undefined,
      recipientRoles: ['Admin', 'Doctor'],
      title: 'Critical Result Escalated to Clinical Supervisor',
      message: `Unacknowledged critical alert ${escalated.alertNumber} (${escalated.reportNumber}) escalated to ${escalated.escalatedToName}.`,
      type: 'lab_critical_escalated',
      category: 'laboratory',
      relatedRecordId: escalated.id,
      actionModule: 'laboratory',
      priority: 'high',
    }).catch(() => {});

    return escalated;
  };

  const saveCriticalEscalationPolicy: DataContextType['saveCriticalEscalationPolicy'] = async (
    policyInput
  ) => {
    assertOnlineForLiveWrite('update critical alert escalation policy');
    const actor = buildLabActorContext();
    if (isPatientSession || actor.role !== 'Admin') {
      await logAccessDenied('laboratory', 'manage', 'labSafetyPolicy');
      throw new Error('Only an Administrator can configure critical alert escalation policy.');
    }
    if (policyInput.enabled && (!policyInput.escalationSupervisorUid || policyInput.escalationWindowMinutes <= 0)) {
      throw new Error('Select a clinical supervisor and specify a positive escalation window in minutes.');
    }

    const nowIso = new Date().toISOString();
    const saved: CriticalEscalationPolicy = {
      enabled: Boolean(policyInput.enabled),
      escalationWindowMinutes: Math.max(1, Number(policyInput.escalationWindowMinutes) || 30),
      escalationSupervisorUid: (policyInput.escalationSupervisorUid || '').trim(),
      escalationSupervisorName: (policyInput.escalationSupervisorName || '').trim(),
      escalationSupervisorRole: policyInput.escalationSupervisorRole === 'Doctor' ? 'Doctor' : 'Admin',
      ...(policyInput.branchId ? { branchId: policyInput.branchId } : {}),
      configuredByUid: criticalEscalationPolicy.configuredByUid || actor.uid,
      configuredByName: criticalEscalationPolicy.configuredByName || actor.name,
      configuredAt: criticalEscalationPolicy.configuredAt || nowIso,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await saveLabSafetyPolicyInFirestore(saved);
      if (!ok) throw new Error('Unable to save critical alert escalation policy.');
    }

    setCriticalEscalationPolicy(saved);
    await logAction(
      'LAB_ESCALATION_POLICY_SAVED',
      'Laboratory',
      `Updated critical alert escalation policy (${saved.enabled ? `enabled, ${saved.escalationWindowMinutes}m -> ${saved.escalationSupervisorName}` : 'disabled'})`,
      actor.name,
      { targetId: 'labSafetyPolicy' }
    );
    return saved;
  };

  // ============================================================================
  // PHASE 36: RADIOLOGY & IMAGING MANAGEMENT ACTIONS
  // ============================================================================

  const buildRadiologyActorContext = (): RadiologyActor => ({
    uid: firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser?.uid || currentUser?.id || 'system',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    labAuthorized: currentUser?.labAuthorized,
    branchId: currentUser?.branchId,
    branchIds: currentUser?.branchIds,
  });

  const findLinkedPatientAccountUid = (patientId: string): string | undefined =>
    patientAccounts.find((pa) => pa.linkedPatientDocId === patientId && pa.status === 'active')?.uid;

  const saveImagingTest: DataContextType['saveImagingTest'] = async (data) => {
    assertOnlineForLiveWrite('save imaging catalogue procedure');
    const actor = buildRadiologyActorContext();
    if (isPatientSession || !canManageImagingCatalog(actor)) {
      await logAccessDenied('radiology', 'manage', data.id || data.testCode);
      throw new Error('Only Admin, Doctor, or authorized Imaging Staff can modify the imaging catalogue.');
    }

    const validated = validateImagingTestInput({
      input: data,
      existingTests: imagingTests,
      editingId: data.id,
    });
    const record: ImagingTestCatalogItem = {
      ...validated,
      updatedByName: actor.name,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertImagingTestInFirestore(record);
      if (!ok) throw new Error('Failed to save imaging procedure in Firestore.');
    }

    setImagingTests((prev) =>
      prev.some((t) => t.id === record.id)
        ? prev.map((t) => (t.id === record.id ? record : t))
        : [...prev, record]
    );

    await logAction(
      'IMAGING_CATALOG_SAVED',
      'Radiology',
      `${record.testCode} (${record.name}, ${record.modality}) saved for branches [${record.branchIds.join(', ')}]`,
      actor.name,
      { targetId: record.id }
    );
    return record;
  };

  const createImagingOrder: DataContextType['createImagingOrder'] = async (params) => {
    assertOnlineForLiveWrite('create imaging order');
    const actor = buildRadiologyActorContext();
    if (isPatientSession || actor.role !== 'Doctor' || actor.status !== 'active') {
      await logAccessDenied('radiology', 'create', params.patientId);
      throw new Error('Only an active Doctor can create radiology and imaging orders.');
    }

    const patient = patients.find((p) => p.id === params.patientId || p.patientId === params.patientId);
    if (!patient) throw new Error('Selected patient record not found.');
    const consultation = consultations.find((c) => c.id === params.consultationId);
    if (!consultation) throw new Error('Referenced consultation record not found.');

    const ordBranch = resolveRecordBranchId(params.orderingBranchId || consultation.branchId || activeBranchId || DEFAULT_BRANCH_ID);
    const perfBranch = resolveRecordBranchId(params.performingBranchId || ordBranch);
    const orderNumber = `RAD-2026-${String(imagingOrders.length + 1).padStart(4, '0')}`;

    const { order, wasIdempotentHit } = buildImagingOrderRecord({
      actor,
      orderNumber,
      patient,
      consultation,
      catalog: imagingTests,
      selectedTestIds: params.selectedTestIds,
      clinicalIndication: params.clinicalIndication,
      priority: params.priority,
      orderingBranchId: ordBranch,
      performingBranchId: perfBranch,
      assignedFacility: params.assignedFacility,
      crossBranchAuthorized: params.crossBranchAuthorized,
      existingOrders: imagingOrders,
      idempotencyKey: params.idempotencyKey,
    });

    if (wasIdempotentHit) return order;

    if (firebaseUser && !isDemoMode) {
      const ok = await createImagingOrderInFirestore(order);
      if (!ok) throw new Error('Failed to create imaging order in Firestore.');
    }

    setImagingOrders((prev) => [order, ...prev]);

    await logAction(
      'IMAGING_ORDER_CREATED',
      'Radiology',
      `Created imaging order ${order.orderNumber} (${order.studies.map((s) => s.testCode).join(', ')}) for ${patient.name} (${patient.patientId})`,
      actor.name,
      { targetId: order.id, metadata: { priority: order.priority, branch: order.performingBranchId } }
    );

    createNotification({
      recipientRoles: ['Admin', 'Receptionist', 'Pharmacist'],
      title: 'New Radiology / Imaging Order',
      message: `Imaging order ${order.orderNumber} (${order.priority}) ordered for ${patient.patientId} at branch ${order.performingBranchId}.`,
      type: 'imaging_order_created',
      category: 'radiology',
      relatedRecordId: order.id,
      actionModule: 'radiology',
      priority: order.priority === 'STAT' || order.priority === 'Urgent' ? 'high' : 'normal',
    }).catch(() => {});

    return order;
  };

  const cancelImagingOrder: DataContextType['cancelImagingOrder'] = async (params) => {
    assertOnlineForLiveWrite('cancel imaging order');
    const actor = buildRadiologyActorContext();
    const existing = imagingOrders.find((o) => o.id === params.orderId);
    if (!existing) throw new Error('Imaging order not found.');

    if (isPatientSession || (actor.role !== 'Doctor' && actor.role !== 'Admin')) {
      await logAccessDenied('radiology', 'delete', existing.id);
      throw new Error('Only an active Doctor or Clinic Admin can cancel an imaging order.');
    }

    const cancelled = cancelImagingOrderDomain({
      actor,
      order: existing,
      reason: params.reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateImagingOrderInFirestore(cancelled);
      if (!ok) throw new Error('Failed to cancel imaging order in Firestore.');
    }

    setImagingOrders((prev) => prev.map((o) => (o.id === cancelled.id ? cancelled : o)));

    await logAction(
      'IMAGING_ORDER_CANCELLED',
      'Radiology',
      `Cancelled imaging order ${cancelled.orderNumber}. Reason: ${cancelled.cancellationReason}`,
      actor.name,
      { targetId: cancelled.id, reason: cancelled.cancellationReason }
    );

    createNotification({
      recipientRoles: ['Doctor', 'Receptionist', 'Admin'],
      title: 'Imaging Order Cancelled',
      message: `Imaging order ${cancelled.orderNumber} was cancelled (${cancelled.cancellationReason}).`,
      type: 'imaging_order_created',
      category: 'radiology',
      relatedRecordId: cancelled.id,
      actionModule: 'radiology',
      priority: 'normal',
    }).catch(() => {});

    return cancelled;
  };

  const scheduleImagingAppointment: DataContextType['scheduleImagingAppointment'] = async (params) => {
    assertOnlineForLiveWrite('schedule imaging appointment');
    const actor = buildRadiologyActorContext();
    const order = imagingOrders.find((o) => o.id === params.orderId);
    if (!order) throw new Error('Imaging order not found.');

    const appointmentNumber = `IAPT-2026-${String(imagingAppointments.length + 1).padStart(4, '0')}`;
    const { appointment, updatedOrder, wasIdempotentHit } = buildImagingAppointmentRecord({
      actor,
      appointmentNumber,
      order,
      catalog: imagingTests,
      existingAppointments: imagingAppointments,
      scheduledDate: params.scheduledDate,
      scheduledTime: params.scheduledTime,
      durationMinutes: params.durationMinutes,
      roomOrUnit: params.roomOrUnit,
      confirmImmediately: params.confirmImmediately,
      notes: params.notes,
      idempotencyKey: params.idempotencyKey,
    });

    if (wasIdempotentHit) return appointment;

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertImagingAppointmentWithOrderSyncInFirestore({
        appointment,
        orderUpdate: {
          status: updatedOrder.status,
          appointmentId: updatedOrder.appointmentId,
          workflowHistory: updatedOrder.workflowHistory,
          updatedAt: updatedOrder.updatedAt,
        },
      });
      if (!ok) throw new Error('Failed to save imaging appointment in Firestore.');
    }

    setImagingAppointments((prev) => [appointment, ...prev]);
    setImagingOrders((prev) =>
      prev.map((o) =>
        o.id === updatedOrder.id
          ? redactImagingOrderForRole(updatedOrder, actor) || updatedOrder
          : o
      )
    );

    await logAction(
      'IMAGING_APPOINTMENT_SCHEDULED',
      'Radiology',
      `Scheduled ${appointment.appointmentNumber} (${appointment.modality}) for ${order.orderNumber} on ${appointment.scheduledDate} ${appointment.scheduledTime}`,
      actor.name,
      { targetId: appointment.id }
    );

    const patUid = findLinkedPatientAccountUid(order.patientId);
    if (patUid) {
      createNotification({
        recipientUid: patUid,
        recipientRoles: ['Admin'],
        title: 'Imaging Appointment Scheduled',
        message: `${appointment.modality} appointment ${appointment.appointmentNumber} is scheduled for ${appointment.scheduledDate} at ${appointment.scheduledTime}. Review preparation instructions in Radiology.`,
        type: 'imaging_appointment_scheduled',
        category: 'radiology',
        relatedRecordId: appointment.id,
        actionModule: 'radiology',
        priority: 'normal',
      }).catch(() => {});
    }

    return appointment;
  };

  const rescheduleImagingAppointment: DataContextType['rescheduleImagingAppointment'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('reschedule imaging appointment');
    const actor = buildRadiologyActorContext();
    const existing = imagingAppointments.find((a) => a.id === params.appointmentId);
    if (!existing) throw new Error('Imaging appointment not found.');

    const updatedApt = rescheduleImagingAppointmentDomain({
      actor,
      appointment: existing,
      existingAppointments: imagingAppointments,
      newDate: params.newDate,
      newTime: params.newTime,
      durationMinutes: params.durationMinutes,
      roomOrUnit: params.roomOrUnit,
      reason: params.reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertImagingAppointmentWithOrderSyncInFirestore({
        appointment: updatedApt,
      });
      if (!ok) throw new Error('Failed to reschedule imaging appointment in Firestore.');
    }

    setImagingAppointments((prev) =>
      prev.map((a) => (a.id === updatedApt.id ? updatedApt : a))
    );

    await logAction(
      'IMAGING_APPOINTMENT_RESCHEDULED',
      'Radiology',
      `Rescheduled ${updatedApt.appointmentNumber} from ${existing.scheduledDate} ${existing.scheduledTime} to ${updatedApt.scheduledDate} ${updatedApt.scheduledTime}. Reason: ${params.reason}`,
      actor.name,
      { targetId: updatedApt.id, reason: params.reason }
    );

    const patUid = findLinkedPatientAccountUid(updatedApt.patientId);
    if (patUid) {
      createNotification({
        recipientUid: patUid,
        recipientRoles: ['Admin'],
        title: 'Imaging Appointment Rescheduled',
        message: `${updatedApt.modality} appointment ${updatedApt.appointmentNumber} moved to ${updatedApt.scheduledDate} at ${updatedApt.scheduledTime}.`,
        type: 'imaging_appointment_rescheduled',
        category: 'radiology',
        relatedRecordId: updatedApt.id,
        actionModule: 'radiology',
        priority: 'normal',
      }).catch(() => {});
    }

    return updatedApt;
  };

  const updateImagingAppointmentStatus: DataContextType['updateImagingAppointmentStatus'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update imaging appointment status');
    const actor = buildRadiologyActorContext();
    const existing = imagingAppointments.find((a) => a.id === params.appointmentId);
    if (!existing) throw new Error('Imaging appointment not found.');

    const updatedApt = updateImagingAppointmentStatusDomain({
      actor,
      appointment: existing,
      nextStatus: params.nextStatus,
      reason: params.reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertImagingAppointmentWithOrderSyncInFirestore({
        appointment: updatedApt,
      });
      if (!ok) throw new Error('Failed to update imaging appointment status in Firestore.');
    }

    setImagingAppointments((prev) =>
      prev.map((a) => (a.id === updatedApt.id ? updatedApt : a))
    );

    await logAction(
      params.nextStatus === 'Confirmed'
        ? 'IMAGING_APPOINTMENT_CONFIRMED'
        : 'IMAGING_APPOINTMENT_CANCELLED',
      'Radiology',
      `Imaging appointment ${updatedApt.appointmentNumber} updated to ${updatedApt.status}${params.reason ? `: ${params.reason}` : ''}`,
      actor.name,
      { targetId: updatedApt.id, reason: params.reason }
    );

    if (params.nextStatus === 'Cancelled') {
      const patUid = findLinkedPatientAccountUid(updatedApt.patientId);
      if (patUid) {
        createNotification({
          recipientUid: patUid,
          recipientRoles: ['Admin'],
          title: 'Imaging Appointment Cancelled',
          message: `Appointment ${updatedApt.appointmentNumber} (${updatedApt.modality}) has been cancelled.`,
          type: 'imaging_appointment_cancelled',
          category: 'radiology',
          relatedRecordId: updatedApt.id,
          actionModule: 'radiology',
          priority: 'normal',
        }).catch(() => {});
      }
    }

    return updatedApt;
  };

  const advanceImagingWorkflow: DataContextType['advanceImagingWorkflow'] = async (params) => {
    assertOnlineForLiveWrite('update imaging workflow');
    const actor = buildRadiologyActorContext();
    const order = imagingOrders.find((o) => o.id === params.orderId);
    if (!order) throw new Error('Imaging order not found.');

    const linkedApt = order.appointmentId
      ? imagingAppointments.find((a) => a.id === order.appointmentId) || null
      : null;

    const { updatedOrder, updatedAppointment } = transitionImagingOrderWorkflow({
      actor,
      order,
      nextStatus: params.nextStatus,
      notes: params.notes,
      appointment: linkedApt,
    });

    if (firebaseUser && !isDemoMode) {
      if (updatedAppointment) {
        const ok = await upsertImagingAppointmentWithOrderSyncInFirestore({
          appointment: updatedAppointment,
          orderUpdate: {
            status: updatedOrder.status,
            workflowHistory: updatedOrder.workflowHistory,
            updatedAt: updatedOrder.updatedAt,
          },
        });
        if (!ok) throw new Error('Failed to synchronize imaging workflow & appointment.');
      } else {
        const ok = await updateImagingOrderInFirestore(updatedOrder);
        if (!ok) throw new Error('Failed to update imaging workflow status.');
      }
    }

    setImagingOrders((prev) =>
      prev.map((o) =>
        o.id === updatedOrder.id
          ? redactImagingOrderForRole(updatedOrder, actor) || updatedOrder
          : o
      )
    );
    if (updatedAppointment) {
      setImagingAppointments((prev) =>
        prev.map((a) => (a.id === updatedAppointment.id ? updatedAppointment : a))
      );
    }

    await logAction(
      'IMAGING_WORKFLOW_UPDATED',
      'Radiology',
      `Order ${updatedOrder.orderNumber} transitioned to "${updatedOrder.status}" by ${actor.name}`,
      actor.name,
      { targetId: updatedOrder.id, metadata: { status: updatedOrder.status } }
    );

    if (updatedOrder.status === 'Images Acquired' || updatedOrder.status === 'Reporting Pending') {
      createNotification({
        recipientUid: updatedOrder.doctorId || undefined,
        recipientRoles: ['Doctor', 'Admin'],
        title: 'Imaging Acquisition Completed — Ready for Reporting',
        message: `${updatedOrder.orderNumber} is now "${updatedOrder.status}" and ready for clinical report review.`,
        type: 'imaging_procedure_updated',
        category: 'radiology',
        relatedRecordId: updatedOrder.id,
        actionModule: 'radiology',
        priority: updatedOrder.priority === 'STAT' ? 'high' : 'normal',
      }).catch(() => {});
    }

    return updatedOrder;
  };

  const saveImagingReportDraft: DataContextType['saveImagingReportDraft'] = async (params) => {
    assertOnlineForLiveWrite('save imaging report draft');
    const actor = buildRadiologyActorContext();
    const order = imagingOrders.find((o) => o.id === params.orderId);
    if (!order) throw new Error('Imaging order not found.');

    const existingReport = imagingReports.find((r) => r.orderId === order.id) || null;
    const reportNumber = `RPT-RAD-2026-${String(imagingReports.length + 1).padStart(4, '0')}`;

    const { report, updatedOrder } = buildOrUpdateImagingReportDraft({
      actor,
      order,
      existingReport,
      reportNumber,
      findings: params.findings,
      impression: params.impression,
      internalTechnologistNotes: params.internalTechnologistNotes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveImagingReportWithOrderSyncInFirestore({
        report,
        orderUpdate: {
          status: updatedOrder.status,
          reportId: updatedOrder.reportId,
          workflowHistory: updatedOrder.workflowHistory,
          updatedAt: updatedOrder.updatedAt,
        },
      });
      if (!ok) throw new Error('Failed to save imaging report draft.');
    }

    setImagingReports((prev) =>
      prev.some((r) => r.id === report.id)
        ? prev.map((r) => (r.id === report.id ? report : r))
        : [report, ...prev]
    );
    setImagingOrders((prev) =>
      prev.map((o) =>
        o.id === updatedOrder.id
          ? redactImagingOrderForRole(updatedOrder, actor) || updatedOrder
          : o
      )
    );

    await logAction(
      'IMAGING_REPORT_DRAFTED',
      'Radiology',
      `Saved imaging report draft ${report.reportNumber} for order ${order.orderNumber}`,
      actor.name,
      { targetId: report.id }
    );

    return report;
  };

  const verifyImagingReport: DataContextType['verifyImagingReport'] = async (params) => {
    assertOnlineForLiveWrite('verify imaging report');
    const actor = buildRadiologyActorContext();
    const existingReport = imagingReports.find((r) => r.id === params.reportId);
    if (!existingReport) throw new Error('Imaging report not found.');
    const order = imagingOrders.find((o) => o.id === existingReport.orderId);
    if (!order) throw new Error('Associated imaging order not found.');

    const { report, updatedOrder } = verifyImagingReportByDoctor({
      actor,
      report: existingReport,
      order,
      releaseToPatient: params.releaseToPatient,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveImagingReportWithOrderSyncInFirestore({
        report,
        orderUpdate: {
          status: updatedOrder.status,
          reportId: updatedOrder.reportId,
          workflowHistory: updatedOrder.workflowHistory,
          updatedAt: updatedOrder.updatedAt,
        },
      });
      if (!ok) throw new Error('Failed to verify imaging report in Firestore.');
    }

    setImagingReports((prev) => prev.map((r) => (r.id === report.id ? report : r)));
    setImagingOrders((prev) =>
      prev.map((o) =>
        o.id === updatedOrder.id
          ? redactImagingOrderForRole(updatedOrder, actor) || updatedOrder
          : o
      )
    );

    await logAction(
      report.releasedToPatient ? 'IMAGING_REPORT_RELEASED' : 'IMAGING_REPORT_VERIFIED',
      'Radiology',
      `Dr. ${actor.name} verified report ${report.reportNumber} (${order.orderNumber})${report.releasedToPatient ? ' and released to Patient Portal' : ''}`,
      actor.name,
      { targetId: report.id }
    );

    createNotification({
      recipientRoles: ['Doctor', 'Admin', 'Receptionist'],
      title: report.releasedToPatient ? 'Imaging Report Verified & Released' : 'Imaging Report Verified',
      message: `Radiology report ${report.reportNumber} (${order.orderNumber}) has been verified by ${actor.name}.`,
      type: report.releasedToPatient ? 'imaging_report_released' : 'imaging_report_verified',
      category: 'radiology',
      relatedRecordId: report.id,
      actionModule: 'radiology',
      priority: 'normal',
    }).catch(() => {});

    if (report.releasedToPatient) {
      const patUid = findLinkedPatientAccountUid(report.patientId);
      if (patUid) {
        createNotification({
          recipientUid: patUid,
          recipientRoles: ['Admin'],
          title: 'Imaging Report Ready',
          message: `Your verified imaging report ${report.reportNumber} is now available in the Radiology section of your portal.`,
          type: 'imaging_report_released',
          category: 'radiology',
          relatedRecordId: report.id,
          actionModule: 'radiology',
          priority: 'normal',
        }).catch(() => {});
      }
    }

    return report;
  };

  const amendImagingReport: DataContextType['amendImagingReport'] = async (params) => {
    assertOnlineForLiveWrite('amend verified imaging report');
    const actor = buildRadiologyActorContext();
    const existingReport = imagingReports.find((r) => r.id === params.reportId);
    if (!existingReport) throw new Error('Imaging report not found.');
    const order = imagingOrders.find((o) => o.id === existingReport.orderId);
    if (!order) throw new Error('Associated imaging order not found.');

    const { report, updatedOrder } = amendVerifiedImagingReport({
      actor,
      report: existingReport,
      order,
      findings: params.findings,
      impression: params.impression,
      amendmentReason: params.amendmentReason,
      reverifyAndKeepRelease: params.reverifyAndKeepRelease,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveImagingReportWithOrderSyncInFirestore({
        report,
        orderUpdate: {
          status: updatedOrder.status,
          workflowHistory: updatedOrder.workflowHistory,
          updatedAt: updatedOrder.updatedAt,
        },
      });
      if (!ok) throw new Error('Failed to save amended imaging report.');
    }

    setImagingReports((prev) => prev.map((r) => (r.id === report.id ? report : r)));
    setImagingOrders((prev) =>
      prev.map((o) =>
        o.id === updatedOrder.id
          ? redactImagingOrderForRole(updatedOrder, actor) || updatedOrder
          : o
      )
    );

    await logAction(
      'IMAGING_REPORT_AMENDED',
      'Radiology',
      `Amended imaging report ${report.reportNumber} (Rev #${report.revisionNumber}). Reason: ${report.lastAmendmentReason}`,
      actor.name,
      { targetId: report.id, reason: report.lastAmendmentReason }
    );

    createNotification({
      recipientUid: order.doctorId || undefined,
      recipientRoles: ['Doctor', 'Admin'],
      title: 'Imaging Report Amended',
      message: `Imaging report ${report.reportNumber} (${order.orderNumber}) was amended to Revision #${report.revisionNumber}.`,
      type: 'imaging_report_amended',
      category: 'radiology',
      relatedRecordId: report.id,
      actionModule: 'radiology',
      priority: 'high',
    }).catch(() => {});

    return report;
  };

  const attachImagingReportDocument: DataContextType['attachImagingReportDocument'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('attach imaging report file');
    const actor = buildRadiologyActorContext();
    const existingReport = imagingReports.find((r) => r.id === params.reportId);
    if (!existingReport) throw new Error('Imaging report not found.');
    const order = imagingOrders.find((o) => o.id === existingReport.orderId);
    if (!order) throw new Error('Associated imaging order not found.');

    const canPatientPortalApprove =
      Boolean(params.patientApproved) && actor.role === 'Doctor';

    const { document: uploadedDoc } = await uploadPatientDocument({
      patientId: existingReport.patientId,
      consultationId: existingReport.consultationId,
      category: 'Diagnostic Report',
      accessClassification: canPatientPortalApprove
        ? 'Patient Portal Approved'
        : 'Clinical Staff Only',
      patientApproved: canPatientPortalApprove,
      file: params.file,
      notes:
        params.notes?.trim() ||
        `Radiology report attachment for ${existingReport.reportNumber} (${order.orderNumber})`,
    });

    const updatedReport = attachDocumentToImagingReport({
      actor,
      report: existingReport,
      attachment: {
        documentId: uploadedDoc.id,
        originalFilename: uploadedDoc.originalFilename,
        mimeType: uploadedDoc.mimeType,
        fileSizeBytes: uploadedDoc.fileSizeBytes,
        sha256Checksum: uploadedDoc.sha256Checksum,
        storageProvider: uploadedDoc.storageProvider,
        uploadedAt: uploadedDoc.uploadedAt,
        uploadedByName: actor.name,
        patientApproved: uploadedDoc.patientApproved,
      },
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveImagingReportWithOrderSyncInFirestore({
        report: updatedReport,
      });
      if (!ok) throw new Error('Failed to link uploaded attachment metadata to imaging report.');
    }

    setImagingReports((prev) =>
      prev.map((r) => (r.id === updatedReport.id ? updatedReport : r))
    );

    await logAction(
      'IMAGING_ATTACHMENT_LINKED',
      'Radiology',
      `Linked attachment "${uploadedDoc.originalFilename}" (SHA-256 ${uploadedDoc.sha256Checksum.slice(0, 12)}…) to report ${updatedReport.reportNumber}`,
      actor.name,
      { targetId: updatedReport.id }
    );

    return updatedReport;
  };

  // ==========================================
  // Phase 38: Clinical Referrals & Specialist Directory Methods
  // ==========================================

  const buildReferralActor = (): ReferralActor => ({
    uid: currentUser?.uid || currentUser?.id || 'user',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId,
    branchIds: currentUser?.branchIds,
  });

  const saveSpecialistDirectoryEntry = async (
    entryInput: Omit<SpecialistDirectoryEntry, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ): Promise<SpecialistDirectoryEntry> => {
    if (currentUser?.role !== 'Admin') {
      await logAccessDenied('Specialist Directory', 'Only Administrator can manage the specialist directory');
      throw new Error('Unauthorized: Only administrators can create or update specialist directory entries.');
    }

    const actor = buildReferralActor();
    const entryRecord = validateSpecialistDirectoryInput({
      actor,
      input: entryInput,
      existingSpecialists: specialists,
      editingId: entryInput.id,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await upsertSpecialistDirectoryEntryInFirestore(entryRecord);
      if (!ok) throw new Error('Failed to save specialist directory entry in Firestore.');
    }

    setSpecialists((prev) => {
      const exists = prev.some((s) => s.id === entryRecord.id);
      return exists ? prev.map((s) => (s.id === entryRecord.id ? entryRecord : s)) : [entryRecord, ...prev];
    });

    await logAction(
      'SPECIALIST_DIRECTORY_SAVED',
      'Clinical Referrals',
      `Saved specialist directory entry: ${entryRecord.name} (${entryRecord.department})`,
      currentUser?.name || 'Administrator',
      { targetId: entryRecord.id }
    );

    return entryRecord;
  };

  const createReferral = async (params: {
    patientId: string;
    consultationId?: string;
    destinationType?: 'Internal Specialist' | 'External Specialist' | 'Department' | 'External Facility';
    specialistId?: string;
    destinationDepartment: string;
    destinationFacilityName?: string;
    destinationBranchId?: string;
    clinicalReason: string;
    priority: ReferralPriority;
    requestedService: string;
    followUpInstructions?: string;
    idempotencyKey?: string;
    autoApprove?: boolean;
    allowDuplicateRepeatReferral?: boolean;
  }): Promise<ClinicalReferralRecord> => {
    if (currentUser?.role !== 'Doctor') {
      await logAccessDenied('Clinical Referrals', 'Only doctors can create clinical referrals');
      throw new Error('Unauthorized: Only authorized doctors can create clinical referrals.');
    }

    const patient = patients.find((p) => p.id === params.patientId);
    if (!patient) {
      throw new Error(`Referral patient not found: ${params.patientId}`);
    }

    const consultation = params.consultationId
      ? consultations.find((c) => c.id === params.consultationId)
      : consultations.find((c) => c.patientId === patient.id);
    if (!consultation) {
      throw new Error('A valid consultation record is required to create a clinical referral.');
    }

    const specialist = params.specialistId ? specialists.find((s) => s.id === params.specialistId) : undefined;
    const destinationType =
      params.destinationType ||
      (specialist ? 'Internal Specialist' : params.destinationFacilityName ? 'External Facility' : 'Department');
    const referralNumber = `REF-2026-${String(referrals.length + 1).padStart(4, '0')}`;
    const todayStr = getClinicToday();
    const actor = buildReferralActor();

    const { referral: record, wasIdempotentHit } = buildClinicalReferralRecord({
      actor,
      referralNumber,
      patient,
      consultation,
      destinationType,
      destinationSpecialistId: specialist?.id,
      destinationSpecialistName: specialist?.name,
      destinationDepartment: params.destinationDepartment,
      destinationBranchId: params.destinationBranchId,
      destinationFacilityName: params.destinationFacilityName,
      referralDate: todayStr,
      priority: params.priority,
      clinicalReason: params.clinicalReason,
      requestedService: params.requestedService,
      followUpInstructions: params.followUpInstructions,
      initialStatus: params.autoApprove === false ? 'Draft' : 'Approved',
      existingReferrals: referrals,
      idempotencyKey: params.idempotencyKey,
      allowDuplicateRepeatReferral: params.allowDuplicateRepeatReferral,
    });

    if (wasIdempotentHit) {
      return record;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await createClinicalReferralInFirestore(record);
      if (!ok) throw new Error('Failed to create clinical referral in Firestore.');
    }

    setReferrals((prev) => [record, ...prev]);

    await logAction(
      'REFERRAL_CREATED',
      'Clinical Referrals',
      `Created clinical referral ${record.referralNumber} for ${record.patientName} (${record.priority} to ${record.destinationDepartment})`,
      actor.name,
      { targetId: record.id }
    );

    createNotification({
      recipientRoles: ['Receptionist', 'Admin'],
      title: `New Referral: ${record.referralNumber}`,
      message: `Referral created for ${record.patientName} (${record.destinationDepartment} - ${record.priority}).`,
      type: 'referral_created',
      category: 'referrals',
      relatedRecordId: record.id,
      actionModule: 'referrals',
      priority: record.priority === 'Emergency' || record.priority === 'Urgent' ? 'high' : 'normal',
    });

    return record;
  };

  const updateReferralStatus = async (params: {
    referralId: string;
    nextStatus: ReferralStatus;
    reason?: string;
    notes?: string;
  }): Promise<ClinicalReferralRecord> => {
    const existing = referrals.find((r) => r.id === params.referralId);
    if (!existing) {
      throw new Error(`Referral not found: ${params.referralId}`);
    }

    const actor = buildReferralActor();

    const updated = transitionReferralStatus({
      referral: existing,
      nextStatus: params.nextStatus,
      actor,
      reason: params.reason,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalReferralInFirestore(updated.id, {
        status: updated.status,
        cancellationReason: updated.cancellationReason,
        declineReason: updated.declineReason,
        releasedToPatient: updated.releasedToPatient,
        releasedAt: updated.releasedAt,
        releasedByUid: updated.releasedByUid,
        releasedByName: updated.releasedByName,
        workflowHistory: updated.workflowHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update clinical referral in Firestore.');
    }

    setReferrals((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'REFERRAL_STATUS_UPDATED',
      'Clinical Referrals',
      `Referral ${updated.referralNumber} transitioned to ${updated.status}${params.reason ? ` (Reason: ${params.reason})` : ''}`,
      actor.name,
      { targetId: updated.id }
    );

    const notifType: NotificationType =
      params.nextStatus === 'Approved'
        ? 'referral_approved'
        : params.nextStatus === 'Accepted'
        ? 'referral_accepted'
        : params.nextStatus === 'Declined'
        ? 'referral_declined'
        : 'referral_created';

    createNotification({
      recipientUid: updated.referringDoctorId,
      title: `Referral ${updated.referralNumber} Updated`,
      message: `Referral for ${updated.patientName} transitioned to ${updated.status}.`,
      type: notifType,
      category: 'referrals',
      relatedRecordId: updated.id,
      actionModule: 'referrals',
      priority: updated.priority === 'Emergency' ? 'high' : 'normal',
    });

    return updated;
  };

  const attachReferralDocument = async (params: {
    referralId: string;
    documentId: string;
    isApprovedForSharing: boolean;
  }): Promise<ClinicalReferralRecord> => {
    const existing = referrals.find((r) => r.id === params.referralId);
    if (!existing) {
      throw new Error(`Referral not found: ${params.referralId}`);
    }

    const docRecord = patientDocuments.find((d) => d.id === params.documentId);
    if (!docRecord) {
      throw new Error(`Patient document not found: ${params.documentId}`);
    }

    const actor = buildReferralActor();

    const updated = attachDocumentToReferral({
      referral: existing,
      actor,
      document: {
        id: docRecord.id,
        patientId: docRecord.patientId,
        originalFilename: docRecord.originalFilename,
        category: docRecord.category,
        mimeType: docRecord.mimeType,
        fileSizeBytes: docRecord.fileSizeBytes,
        patientApproved: params.isApprovedForSharing,
      },
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalReferralInFirestore(updated.id, {
        attachments: updated.attachments,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to attach document to referral in Firestore.');
    }

    setReferrals((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'REFERRAL_DOCUMENT_ATTACHED',
      'Clinical Referrals',
      `Attached document "${docRecord.originalFilename}" to referral ${updated.referralNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    return updated;
  };

  const linkReferralAppointment = async (params: {
    referralId: string;
    appointmentId: string;
    scheduledDate?: string;
    scheduledTime?: string;
  }): Promise<ClinicalReferralRecord> => {
    const existing = referrals.find((r) => r.id === params.referralId);
    if (!existing) {
      throw new Error(`Referral not found: ${params.referralId}`);
    }

    const appointment = appointments.find((a) => a.id === params.appointmentId);
    if (!appointment) {
      throw new Error(`Appointment not found: ${params.appointmentId}`);
    }

    const actor = buildReferralActor();

    const updated = linkAppointmentToReferral({
      referral: existing,
      actor,
      appointment,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalReferralInFirestore(updated.id, {
        appointmentId: updated.appointmentId,
        appointmentNumber: updated.appointmentNumber,
        appointmentDate: updated.appointmentDate,
        appointmentTime: updated.appointmentTime,
        status: updated.status,
        workflowHistory: updated.workflowHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to link appointment to referral in Firestore.');
    }

    setReferrals((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'REFERRAL_APPOINTMENT_LINKED',
      'Clinical Referrals',
      `Linked appointment ${appointment.id} on ${appointment.date} ${appointment.time} to referral ${updated.referralNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.referringDoctorId,
      title: `Appointment Scheduled: ${updated.referralNumber}`,
      message: `Appointment scheduled for ${updated.patientName} on ${appointment.date} at ${appointment.time}.`,
      type: 'referral_appointment_scheduled',
      category: 'referrals',
      relatedRecordId: updated.id,
      actionModule: 'referrals',
    });

    return updated;
  };

  const recordReferralOutcome = async (params: {
    referralId: string;
    specialistResponse?: string;
    summary: string;
    recommendations: string;
    followUpPlan: string;
    completionNotes?: string;
  }): Promise<ClinicalReferralRecord> => {
    const existing = referrals.find((r) => r.id === params.referralId);
    if (!existing) {
      throw new Error(`Referral not found: ${params.referralId}`);
    }

    const actor = buildReferralActor();

    const updated = recordReferralOutcomeInDomain({
      referral: existing,
      actor,
      outcome: {
        specialistResponse: params.specialistResponse || params.summary,
        assessmentSummary: params.summary,
        recommendations: params.recommendations,
        followUpPlan: params.followUpPlan,
        completionNotes: params.completionNotes,
      },
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalReferralInFirestore(updated.id, {
        outcome: updated.outcome,
        status: updated.status,
        workflowHistory: updated.workflowHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to record referral outcome in Firestore.');
    }

    setReferrals((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'REFERRAL_OUTCOME_RECORDED',
      'Clinical Referrals',
      `Recorded specialist consultation outcome for referral ${updated.referralNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.referringDoctorId,
      title: `Referral Outcome Recorded: ${updated.referralNumber}`,
      message: `Specialist feedback recorded for ${updated.patientName}. Status is now Completed.`,
      type: 'referral_outcome_recorded',
      category: 'referrals',
      relatedRecordId: updated.id,
      actionModule: 'referrals',
    });

    return updated;
  };

  // ==========================================
  // Phase 39: Clinical Care Plans Methods
  // ==========================================

  const buildCarePlanActor = (): CarePlanActor => ({
    uid: currentUser?.uid || currentUser?.id || 'user',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId,
    branchIds: currentUser?.branchIds,
  });

  const saveCarePlan = async (params: {
    patientId: string;
    consultationId: string;
    creationDate: string;
    plannedReviewDate: string;
    objectives: Array<{ title: string; description: string; targetDate?: string; status?: CarePlanObjectiveStatus }>;
    careInstructions: string;
    lifestyleGuidance: string;
    plannedProcedures?: string[];
    reviewMilestones?: string[];
    linkedPrescriptionIds?: string[];
    linkedAppointmentIds?: string[];
    initialStatus?: CarePlanStatus;
    idempotencyKey?: string;
    allowDuplicatePlan?: boolean;
  }): Promise<ClinicalCarePlanRecord> => {
    if (currentUser?.role !== 'Doctor') {
      await logAccessDenied('Clinical Care Plans', 'Only doctors can create clinical care plans');
      throw new Error('Unauthorized: Only authorized doctors can create clinical care plans.');
    }

    const patient = patients.find((p) => p.id === params.patientId);
    if (!patient) {
      throw new Error(`Care plan patient not found: ${params.patientId}`);
    }

    const consultation = consultations.find((c) => c.id === params.consultationId);
    if (!consultation) {
      throw new Error(`Consultation not found: ${params.consultationId}`);
    }

    const carePlanNumber = `CP-2026-${String(carePlans.length + 1).padStart(4, '0')}`;
    const actor = buildCarePlanActor();

    const { carePlan: record, wasIdempotentHit } = buildClinicalCarePlanRecord({
      actor,
      carePlanNumber,
      patient,
      consultation,
      creationDate: params.creationDate,
      plannedReviewDate: params.plannedReviewDate,
      objectives: params.objectives,
      careInstructions: params.careInstructions,
      lifestyleGuidance: params.lifestyleGuidance,
      plannedProcedures: params.plannedProcedures,
      reviewMilestones: params.reviewMilestones,
      linkedPrescriptionIds: params.linkedPrescriptionIds,
      linkedAppointmentIds: params.linkedAppointmentIds,
      initialStatus: params.initialStatus || 'Active',
      existingCarePlans: carePlans,
      idempotencyKey: params.idempotencyKey,
      allowDuplicatePlan: params.allowDuplicatePlan,
    });

    if (wasIdempotentHit) {
      return record;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await createClinicalCarePlanInFirestore(record);
      if (!ok) throw new Error('Failed to create clinical care plan in Firestore.');
    }

    setCarePlans((prev) => [record, ...prev]);

    await logAction(
      'CARE_PLAN_CREATED',
      'Clinical Care Plans',
      `Created clinical care plan ${record.carePlanNumber} for ${record.patientName} (${record.department})`,
      actor.name,
      { targetId: record.id }
    );

    createNotification({
      recipientRoles: ['Receptionist', 'Admin', 'Doctor'],
      title: `New Care Plan: ${record.carePlanNumber}`,
      message: `Clinical care plan created for ${record.patientName} (${record.department}).`,
      type: 'care_plan_created',
      category: 'care_plans',
      relatedRecordId: record.id,
      actionModule: 'carePlans',
      priority: 'normal',
    });

    return record;
  };

  const updateCarePlanStatus = async (params: {
    carePlanId: string;
    nextStatus: CarePlanStatus;
    reason?: string;
    notes?: string;
  }): Promise<ClinicalCarePlanRecord> => {
    const existing = carePlans.find((cp) => cp.id === params.carePlanId);
    if (!existing) {
      throw new Error(`Care plan not found: ${params.carePlanId}`);
    }

    const actor = buildCarePlanActor();
    const updated = transitionCarePlanStatus({
      actor,
      carePlan: existing,
      nextStatus: params.nextStatus,
      reason: params.reason,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalCarePlanInFirestore(updated.id, {
        status: updated.status,
        cancellationReason: updated.cancellationReason,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update clinical care plan in Firestore.');
    }

    setCarePlans((prev) => prev.map((cp) => (cp.id === updated.id ? updated : cp)));

    await logAction(
      'CARE_PLAN_STATUS_UPDATED',
      'Clinical Care Plans',
      `Care plan ${updated.carePlanNumber} transitioned to ${updated.status}${params.reason ? ` (Reason: ${params.reason})` : ''}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.doctorId,
      title: `Care Plan ${updated.carePlanNumber} Updated`,
      message: `Care plan for ${updated.patientName} transitioned to ${updated.status}.`,
      type: 'care_plan_updated',
      category: 'care_plans',
      relatedRecordId: updated.id,
      actionModule: 'carePlans',
      priority: 'normal',
    });

    return updated;
  };

  const addCarePlanProgress = async (params: {
    carePlanId: string;
    goalProgressSummary: string;
    completionStatus: CarePlanProgressRecord['completionStatus'];
    reviewNotes: string;
  }): Promise<ClinicalCarePlanRecord> => {
    const existing = carePlans.find((cp) => cp.id === params.carePlanId);
    if (!existing) {
      throw new Error(`Care plan not found: ${params.carePlanId}`);
    }

    const actor = buildCarePlanActor();
    const updated = addCarePlanProgressUpdate({
      actor,
      carePlan: existing,
      goalProgressSummary: params.goalProgressSummary,
      completionStatus: params.completionStatus,
      reviewNotes: params.reviewNotes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalCarePlanInFirestore(updated.id, {
        progressUpdates: updated.progressUpdates,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to add care plan progress update in Firestore.');
    }

    setCarePlans((prev) => prev.map((cp) => (cp.id === updated.id ? updated : cp)));

    await logAction(
      'CARE_PLAN_PROGRESS_ADDED',
      'Clinical Care Plans',
      `Added progress update to care plan ${updated.carePlanNumber} (${params.completionStatus})`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.doctorId,
      title: `Care Plan Progress: ${updated.carePlanNumber}`,
      message: `Progress update recorded for ${updated.patientName} (${params.completionStatus}).`,
      type: 'care_plan_progress_added',
      category: 'care_plans',
      relatedRecordId: updated.id,
      actionModule: 'carePlans',
      priority: 'normal',
    });

    return updated;
  };

  const amendCarePlan = async (params: {
    carePlanId: string;
    updates: Partial<Pick<ClinicalCarePlanRecord, 'careInstructions' | 'lifestyleGuidance' | 'objectives' | 'plannedProcedures' | 'reviewMilestones' | 'plannedReviewDate'>>;
    changeReason: string;
  }): Promise<ClinicalCarePlanRecord> => {
    const existing = carePlans.find((cp) => cp.id === params.carePlanId);
    if (!existing) {
      throw new Error(`Care plan not found: ${params.carePlanId}`);
    }

    const actor = buildCarePlanActor();
    const updated = amendCarePlanRecord({
      actor,
      carePlan: existing,
      updates: params.updates,
      changeReason: params.changeReason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalCarePlanInFirestore(updated.id, {
        ...params.updates,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to amend clinical care plan in Firestore.');
    }

    setCarePlans((prev) => prev.map((cp) => (cp.id === updated.id ? updated : cp)));

    await logAction(
      'CARE_PLAN_AMENDED',
      'Clinical Care Plans',
      `Amended care plan ${updated.carePlanNumber}: ${params.changeReason}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.doctorId,
      title: `Care Plan Amended: ${updated.carePlanNumber}`,
      message: `Care plan for ${updated.patientName} was amended: ${params.changeReason}`,
      type: 'care_plan_updated',
      category: 'care_plans',
      relatedRecordId: updated.id,
      actionModule: 'carePlans',
      priority: 'normal',
    });

    return updated;
  };

  // ==========================================
  // Phase 40: Clinical Procedures Methods
  // ==========================================

  const buildProcedureActor = (): ProcedureActor => ({
    uid: currentUser?.uid || currentUser?.id || 'user',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId,
    branchIds: currentUser?.branchIds,
  });

  const saveProcedureCatalogueItem = async (item: ProcedureCatalogueItem): Promise<void> => {
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Doctor') {
      await logAccessDenied('Clinical Procedures', 'Only admin or doctor can manage catalogue');
      throw new Error('Unauthorized: Only administrators or doctors can manage procedure catalogue.');
    }
    const validated = validateProcedureCatalogueItem(item);
    const itemToSave: ProcedureCatalogueItem = {
      ...item,
      ...validated,
    };
    if (firebaseUser && !isDemoMode) {
      const ok = await saveProcedureCatalogueItemInFirestore(itemToSave);
      if (!ok) throw new Error('Failed to save procedure catalogue item in Firestore.');
    }
    setProcedureCatalogue((prev) => {
      const idx = prev.findIndex((p) => p.id === itemToSave.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = itemToSave;
        return copy;
      }
      return [itemToSave, ...prev];
    });
    await logAction(
      'PROCEDURE_CATALOGUE_SAVED',
      'Clinical Procedures',
      `Saved procedure catalogue item "${itemToSave.name}" (₹${(itemToSave.billingAmountPaise / 100).toFixed(2)})`,
      currentUser?.name || 'Staff'
    );
  };

  const scheduleClinicalProcedure = async (params: {
    procedureNumber: string;
    patientId: string;
    catalogueItemId: string;
    scheduledDateTime: string;
    department: string;
    consultationId?: string;
    branchId?: string;
  }): Promise<ClinicalProcedureRecord> => {
    const actor = buildProcedureActor();
    const patient = patients.find((p) => p.id === params.patientId);
    if (!patient) throw new Error(`Patient not found: ${params.patientId}`);
    const catalogueItem = procedureCatalogue.find((c) => c.id === params.catalogueItemId);
    if (!catalogueItem) throw new Error(`Catalogue item not found: ${params.catalogueItemId}`);

    const { procedure: record } = buildClinicalProcedureRecord({
      actor,
      procedureNumber: params.procedureNumber,
      patient,
      catalogueItem,
      scheduledDateTime: params.scheduledDateTime,
      department: params.department,
      consultationId: params.consultationId,
      branchId: params.branchId,
      existingProcedures: procedures,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await createClinicalProcedureInFirestore(record);
      if (!ok) throw new Error('Failed to create clinical procedure in Firestore.');
    }

    setProcedures((prev) => [record, ...prev]);

    await logAction(
      'PROCEDURE_SCHEDULED',
      'Clinical Procedures',
      `Scheduled procedure ${record.procedureNumber} (${record.procedureName}) for ${record.patientName}`,
      actor.name,
      { targetId: record.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: `Procedure Scheduled: ${record.procedureNumber}`,
      message: `Procedure ${record.procedureName} scheduled for ${record.patientName}.`,
      type: 'procedure_scheduled',
      category: 'procedures',
      relatedRecordId: record.id,
      actionModule: 'procedures',
      priority: 'normal',
    });

    return record;
  };

  const approveClinicalProcedure = async (procedureId: string): Promise<ClinicalProcedureRecord> => {
    if (currentUser?.role !== 'Doctor' && currentUser?.role !== 'Admin') {
      await logAccessDenied('Clinical Procedures', 'Only doctors can approve clinical procedures');
      throw new Error('Unauthorized: Only authorized doctors can approve clinical procedures.');
    }
    const existing = procedures.find((p) => p.id === procedureId);
    if (!existing) throw new Error(`Procedure not found: ${procedureId}`);

    const nowIso = new Date().toISOString();
    const actor = buildProcedureActor();
    const newVersion = {
      versionNumber: (existing.versionHistory?.length || 1) + 1,
      modifiedAt: nowIso,
      modifiedByUid: actor.uid,
      modifiedByName: actor.name,
      modifiedByRole: actor.role,
      changeReason: 'Doctor clinical approval',
      snapshotSummary: `Approved procedure ${existing.procedureNumber}.`,
    };

    const updated: ClinicalProcedureRecord = {
      ...existing,
      status: 'Approved',
      versionHistory: [...(existing.versionHistory || []), newVersion],
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        status: updated.status,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update clinical procedure in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    await logAction(
      'PROCEDURE_APPROVED',
      'Clinical Procedures',
      `Doctor approved procedure ${updated.procedureNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: `Procedure Approved: ${updated.procedureNumber}`,
      message: `Procedure ${updated.procedureName} for ${updated.patientName} was approved.`,
      type: 'procedure_approved',
      category: 'procedures',
      relatedRecordId: updated.id,
      actionModule: 'procedures',
      priority: 'normal',
    });

    return updated;
  };

  const updateProcedureChecklist = async (params: {
    procedureId: string;
    checklistId: string;
    completed: boolean;
  }): Promise<ClinicalProcedureRecord> => {
    const existing = procedures.find((p) => p.id === params.procedureId);
    if (!existing) throw new Error(`Procedure not found: ${params.procedureId}`);

    const actor = buildProcedureActor();
    const nowIso = new Date().toISOString();
    const updatedChecklist = existing.checklist.map((c) => {
      if (c.id === params.checklistId) {
        return {
          ...c,
          completed: params.completed,
          completedByUid: params.completed ? actor.uid : undefined,
          completedByName: params.completed ? actor.name : undefined,
          completedAt: params.completed ? nowIso : undefined,
        };
      }
      return c;
    });

    const allCompleted = updatedChecklist.every((c) => c.completed);
    const nextStatus = allCompleted && existing.status === 'Approved' ? 'Ready for Procedure' : existing.status;

    const updated: ClinicalProcedureRecord = {
      ...existing,
      checklist: updatedChecklist,
      status: nextStatus,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        checklist: updated.checklist,
        status: updated.status,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update procedure checklist in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    return updated;
  };

  const updateProcedureConsent = async (params: {
    procedureId: string;
    consentObtained: boolean;
  }): Promise<ClinicalProcedureRecord> => {
    const existing = procedures.find((p) => p.id === params.procedureId);
    if (!existing) throw new Error(`Procedure not found: ${params.procedureId}`);

    const nowIso = new Date().toISOString();
    const updated: ClinicalProcedureRecord = {
      ...existing,
      consentObtained: params.consentObtained,
      consentObtainedAt: params.consentObtained ? nowIso : undefined,
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        consentObtained: updated.consentObtained,
        consentObtainedAt: updated.consentObtainedAt,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update procedure consent in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    return updated;
  };

  const documentProcedure = async (params: {
    procedureId: string;
    clinicalNotes: string;
    outcome: string;
    complications?: string;
    postProcedureInstructions: string;
    followUpRecommendations?: string;
  }): Promise<ClinicalProcedureRecord> => {
    if (currentUser?.role !== 'Doctor' && currentUser?.role !== 'Admin') {
      await logAccessDenied('Clinical Procedures', 'Only doctor can finalize procedure documentation');
      throw new Error('Unauthorized: Only authorized doctors can finalize clinical procedure documentation.');
    }
    const existing = procedures.find((p) => p.id === params.procedureId);
    if (!existing) throw new Error(`Procedure not found: ${params.procedureId}`);

    const actor = buildProcedureActor();
    const nowIso = new Date().toISOString();
    const docRecord = {
      performedAt: nowIso,
      performedByUid: actor.uid,
      performedByName: actor.name,
      clinicalNotes: params.clinicalNotes,
      outcome: params.outcome,
      complications: params.complications,
      postProcedureInstructions: params.postProcedureInstructions,
      followUpRecommendations: params.followUpRecommendations,
      approvedByDoctorUid: actor.uid,
      approvedByDoctorName: actor.name,
      approvedAt: nowIso,
    };

    const newVersion = {
      versionNumber: (existing.versionHistory?.length || 1) + 1,
      modifiedAt: nowIso,
      modifiedByUid: actor.uid,
      modifiedByName: actor.name,
      modifiedByRole: actor.role,
      changeReason: 'Finalized clinical procedure documentation',
      snapshotSummary: `Procedure completed with outcome: ${params.outcome}`,
    };

    const updated: ClinicalProcedureRecord = {
      ...existing,
      status: 'Completed',
      documentation: docRecord,
      versionHistory: [...(existing.versionHistory || []), newVersion],
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        status: updated.status,
        documentation: updated.documentation,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to save procedure documentation in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    await logAction(
      'PROCEDURE_DOCUMENTED',
      'Clinical Procedures',
      `Completed and documented procedure ${updated.procedureNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: `Procedure Completed: ${updated.procedureNumber}`,
      message: `Documentation recorded for ${updated.procedureName} (${updated.patientName}).`,
      type: 'procedure_documented',
      category: 'procedures',
      relatedRecordId: updated.id,
      actionModule: 'procedures',
      priority: 'normal',
    });

    return updated;
  };

  const updateProcedureStatus = async (params: {
    procedureId: string;
    newStatus: ProcedureStatus;
    reason?: string;
  }): Promise<ClinicalProcedureRecord> => {
    const existing = procedures.find((p) => p.id === params.procedureId);
    if (!existing) throw new Error(`Procedure not found: ${params.procedureId}`);

    const actor = buildProcedureActor();
    const nowIso = new Date().toISOString();
    const newVersion = {
      versionNumber: (existing.versionHistory?.length || 1) + 1,
      modifiedAt: nowIso,
      modifiedByUid: actor.uid,
      modifiedByName: actor.name,
      modifiedByRole: actor.role,
      changeReason: params.reason || `Status changed to ${params.newStatus}`,
      snapshotSummary: `Transitioned procedure to ${params.newStatus}`,
    };

    const updated: ClinicalProcedureRecord = {
      ...existing,
      status: params.newStatus,
      cancellationReason: params.newStatus === 'Cancelled' ? params.reason : existing.cancellationReason,
      versionHistory: [...(existing.versionHistory || []), newVersion],
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        status: updated.status,
        cancellationReason: updated.cancellationReason,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update procedure status in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    return updated;
  };

  const rescheduleClinicalProcedure = async (params: {
    procedureId: string;
    newDateTime: string;
    reason: string;
  }): Promise<ClinicalProcedureRecord> => {
    const existing = procedures.find((p) => p.id === params.procedureId);
    if (!existing) throw new Error(`Procedure not found: ${params.procedureId}`);

    const actor = buildProcedureActor();
    const nowIso = new Date().toISOString();
    const reschedEntry = {
      rescheduledAt: nowIso,
      previousDateTime: existing.scheduledDateTime,
      newDateTime: params.newDateTime,
      reason: params.reason,
      rescheduledBy: actor.name,
    };

    const newVersion = {
      versionNumber: (existing.versionHistory?.length || 1) + 1,
      modifiedAt: nowIso,
      modifiedByUid: actor.uid,
      modifiedByName: actor.name,
      modifiedByRole: actor.role,
      changeReason: `Rescheduled to ${params.newDateTime}: ${params.reason}`,
      snapshotSummary: `Rescheduled procedure from ${existing.scheduledDateTime} to ${params.newDateTime}.`,
    };

    const updated: ClinicalProcedureRecord = {
      ...existing,
      scheduledDateTime: params.newDateTime,
      reschedulingHistory: [...(existing.reschedulingHistory || []), reschedEntry],
      versionHistory: [...(existing.versionHistory || []), newVersion],
      updatedAt: nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await updateClinicalProcedureInFirestore(updated.id, {
        scheduledDateTime: updated.scheduledDateTime,
        reschedulingHistory: updated.reschedulingHistory,
        versionHistory: updated.versionHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to reschedule procedure in Firestore.');
    }

    setProcedures((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    return updated;
  };

  // ==========================================
  // Phase 41: Vaccination & Immunization Methods
  // ==========================================

  const buildVaccinationActor = (): VaccinationActor => ({
    uid: firebaseUser?.uid || currentUser?.uid || currentUser?.id || 'user',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId || activeBranchId,
    branchIds: currentUser?.branchIds,
  });

  const saveVaccineCatalogueItem = async (
    item: VaccineCatalogueItem
  ): Promise<VaccineCatalogueItem> => {
    assertOnlineForLiveWrite('save vaccine catalogue item');
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Doctor') {
      await logAccessDenied('vaccinations', 'create', item.id);
      throw new Error(
        'Unauthorized: Only Clinic Administrators or Doctors can configure the vaccine catalogue.'
      );
    }
    const validated = validateVaccineCatalogueItem(item);
    const nowIso = new Date().toISOString();
    const isDoctorActor = currentUser?.role === 'Doctor' || currentUser?.role === 'Admin';
    const itemToSave: VaccineCatalogueItem = {
      ...item,
      ...validated,
      doctorApproved: item.doctorApproved ?? isDoctorActor,
      reviewedByDoctorUid:
        item.reviewedByDoctorUid || (isDoctorActor ? buildVaccinationActor().uid : undefined),
      reviewedByDoctorName:
        item.reviewedByDoctorName || (isDoctorActor ? currentUser?.name : undefined),
      reviewedAt: item.reviewedAt || (isDoctorActor ? nowIso : undefined),
      updatedAt: nowIso,
      createdAt: item.createdAt || nowIso,
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await saveVaccineCatalogueItemInFirestore(itemToSave);
      if (!ok) throw new Error('Failed to save vaccine catalogue item in Firestore.');
    }

    setVaccineCatalogue((prev) => {
      const idx = prev.findIndex((v) => v.id === itemToSave.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = itemToSave;
        return copy;
      }
      return [itemToSave, ...prev];
    });

    await logAction(
      'VACCINE_CATALOGUE_SAVED',
      'Vaccinations',
      `Saved vaccine catalogue item "${itemToSave.name}" (₹${(itemToSave.billingAmountPaise / 100).toFixed(2)})`,
      currentUser?.name || 'Staff',
      { targetId: itemToSave.id }
    );

    return itemToSave;
  };

  const approveVaccineCatalogueItem = async (
    itemId: string
  ): Promise<VaccineCatalogueItem> => {
    assertOnlineForLiveWrite('approve vaccine catalogue configuration');
    const actor = buildVaccinationActor();
    const existing = vaccineCatalogue.find((v) => v.id === itemId);
    if (!existing) throw new Error(`Vaccine catalogue item not found: ${itemId}`);

    const approved = approveVaccineCatalogueItemDomain({ item: existing, doctorActor: actor });
    if (firebaseUser && !isDemoMode) {
      const ok = await saveVaccineCatalogueItemInFirestore(approved);
      if (!ok) throw new Error('Failed to approve vaccine catalogue item in Firestore.');
    }

    setVaccineCatalogue((prev) => prev.map((v) => (v.id === approved.id ? approved : v)));

    await logAction(
      'VACCINE_CATALOGUE_APPROVED',
      'Vaccinations',
      `Doctor approved vaccine configuration "${approved.name}"`,
      actor.name,
      { targetId: approved.id }
    );

    return approved;
  };

  const scheduleVaccination = async (params: {
    patientId: string;
    catalogueItemId: string;
    doseNumber: number;
    scheduledDateTime: string;
    doctorId?: string;
    doctorName?: string;
    linkedAppointmentId?: string;
    branchId?: string;
    idempotencyKey?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('schedule vaccination');
    const actor = buildVaccinationActor();
    const patient = patients.find(
      (p) => p.id === params.patientId || p.patientId === params.patientId
    );
    if (!patient) throw new Error(`Patient not found: ${params.patientId}`);
    const catalogueItem = vaccineCatalogue.find((v) => v.id === params.catalogueItemId);
    if (!catalogueItem) throw new Error(`Vaccine not found: ${params.catalogueItemId}`);

    const seqNum = vaccinationRecords.length + 1;
    const vacNum = `VAC-2026-${String(seqNum).padStart(4, '0')}`;

    const { record, wasIdempotentHit } = buildVaccinationScheduleRecord({
      actor,
      vaccinationNumber: vacNum,
      patient,
      catalogueItem,
      doseNumber: params.doseNumber,
      scheduledDateTime: params.scheduledDateTime,
      doctorId: params.doctorId,
      doctorName: params.doctorName,
      linkedAppointmentId: params.linkedAppointmentId,
      medicineId: catalogueItem.linkedMedicineId,
      branchId: params.branchId || activeBranchId,
      existingRecords: vaccinationRecords,
      existingAppointments: appointments,
      idempotencyKey: params.idempotencyKey,
    });

    if (wasIdempotentHit) {
      return record;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await createVaccinationRecordInFirestore(record);
      if (!ok) throw new Error('Failed to create vaccination record in Firestore.');
    }

    setVaccinationRecords((prev) =>
      prev.some((r) => r.id === record.id) ? prev : [record, ...prev]
    );

    await logAction(
      'VACCINATION_SCHEDULED',
      'Vaccinations',
      `Scheduled ${record.vaccineName} (Dose ${record.doseNumber}/${record.totalDosesInSeries}) for ${record.patientName} [${record.vaccinationNumber}]`,
      actor.name,
      { targetId: record.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: `Vaccination Scheduled: ${record.vaccinationNumber}`,
      message: `${record.vaccineName} Dose ${record.doseNumber} scheduled for ${record.patientName}.`,
      type: 'vaccination_scheduled',
      category: 'vaccinations',
      relatedRecordId: record.id,
      actionModule: 'vaccinations',
      dedupKey: `vac-sched-staff-${record.id}`,
    }).catch(() => {});

    if (patient.portalUid) {
      createNotification({
        recipientUid: patient.portalUid,
        recipientPatientId: patient.id,
        recipientRoles: [],
        title: 'Vaccination Visit Scheduled',
        message: 'You have an upcoming immunization appointment at SmartCare Clinic. Open your portal to view details.',
        type: 'vaccination_scheduled',
        category: 'vaccinations',
        relatedRecordId: record.id,
        dedupKey: `vac-sched-pat-${record.id}`,
      }).catch(() => {});
    }

    return record;
  };

  const recordVaccinationConsent = async (params: {
    recordId: string;
    action: 'Granted' | 'Withdrawn';
    acknowledgedBy: string;
    relationship: 'Self' | 'Parent' | 'Guardian';
    notes?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('update vaccination consent');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = recordVaccinationConsentChange({
      record: existing,
      actor,
      action: params.action,
      acknowledgedBy: params.acknowledgedBy,
      relationship: params.relationship,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        consentObtained: updated.consentObtained,
        consentWithdrawn: updated.consentWithdrawn,
        consentObtainedAt: updated.consentObtainedAt,
        consentWithdrawnAt: updated.consentWithdrawnAt,
        consentId: updated.consentId,
        consentAcknowledgedBy: updated.consentAcknowledgedBy,
        consentRelationship: updated.consentRelationship,
        consentNotes: updated.consentNotes,
        consentHistory: updated.consentHistory,
        safetyChecklist: updated.safetyChecklist,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to save vaccination consent in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      params.action === 'Granted' ? 'VACCINATION_CONSENT_GRANTED' : 'VACCINATION_CONSENT_WITHDRAWN',
      'Vaccinations',
      `Vaccination consent ${params.action.toLowerCase()} by ${updated.consentAcknowledgedBy} (${updated.consentRelationship}) for ${updated.vaccinationNumber}`,
      actor.name,
      { targetId: updated.id }
    );

    return updated;
  };

  const updateVaccinationChecklist = async (params: {
    recordId: string;
    itemId: string;
    verified: boolean;
    notes?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('update vaccination checklist');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = updateVaccinationChecklistItem({
      record: existing,
      actor,
      itemId: params.itemId,
      verified: params.verified,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        safetyChecklist: updated.safetyChecklist,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update vaccination safety checklist in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    return updated;
  };

  const administerVaccination = async (params: {
    recordId: string;
    batchId: string;
    doctorAuthorizerUid?: string;
    administrationSite: string;
    route?: VaccineAdministrationRoute;
    doseVolumeMl?: string;
    screeningObservations: string;
    clinicalNotes?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('administer clinical vaccination');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    let doctorAuthorizer: VaccinationActor = actor;
    if (params.doctorAuthorizerUid && params.doctorAuthorizerUid !== actor.uid) {
      const staffMatch = staff.find(
        (s) => s.uid === params.doctorAuthorizerUid || s.id === params.doctorAuthorizerUid
      );
      if (!staffMatch) {
        throw new Error('Selected authorizing doctor was not found in active staff directory.');
      }
      doctorAuthorizer = {
        uid: staffMatch.uid || staffMatch.id,
        name: staffMatch.name,
        role: staffMatch.role,
        status: staffMatch.employmentStatus === 'Active' ? 'active' : 'inactive',
        branchId: staffMatch.branchId,
        branchIds: staffMatch.branchIds,
      };
    }

    const catalogueItem = vaccineCatalogue.find((v) => v.id === existing.catalogueItemId);
    const currentDateStr = getClinicToday();

    let updatedRecord: VaccinationRecord;
    let updatedBatch: MedicineBatch;
    let updatedMedicine: Medicine | undefined;
    let stockMovement: StockMovementRecord;

    if (firebaseUser && !isDemoMode) {
      const txRes = await administerVaccinationInFirestore({
        recordId: existing.id,
        batchId: params.batchId,
        actor,
        doctorAuthorizer,
        manufacturer: catalogueItem?.manufacturer,
        administrationSite: params.administrationSite,
        route: params.route || catalogueItem?.routeOfAdministration,
        doseVolumeMl: params.doseVolumeMl,
        screeningObservations: params.screeningObservations,
        clinicalNotes: params.clinicalNotes,
        currentDateStr,
      });
      updatedRecord = txRes.updatedRecord;
      updatedBatch = txRes.updatedBatch;
      updatedMedicine = txRes.updatedMedicine;
      stockMovement = txRes.stockMovement;
    } else {
      const batch = medicineBatches.find((b) => b.id === params.batchId);
      if (!batch) {
        throw new Error(`Vaccine batch (${params.batchId}) not found in pharmacy inventory.`);
      }
      const medicine = medicines.find((m) => m.id === batch.medicineId) || null;
      const nowIso = new Date().toISOString();
      updatedRecord = validateAndRecordAdministration({
        record: existing,
        actor,
        doctorAuthorizer,
        batch,
        manufacturer: catalogueItem?.manufacturer,
        administeredAt: nowIso,
        administrationSite: params.administrationSite,
        route: params.route || catalogueItem?.routeOfAdministration,
        doseVolumeMl: params.doseVolumeMl,
        screeningObservations: params.screeningObservations,
        clinicalNotes: params.clinicalNotes,
        currentDateStr,
      });
      const deduction = buildVaccinationStockDeduction({
        record: updatedRecord,
        batch,
        medicine,
        actor,
        nowIso,
      });
      updatedBatch = deduction.updatedBatch;
      updatedMedicine = deduction.updatedMedicine;
      stockMovement = deduction.stockMovement;
    }

    setVaccinationRecords((prev) =>
      prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r))
    );
    setMedicineBatches((prev) =>
      prev.map((b) => (b.id === updatedBatch.id ? updatedBatch : b))
    );
    if (updatedMedicine) {
      setMedicines((prev) =>
        prev.map((m) => (m.id === updatedMedicine!.id ? updatedMedicine! : m))
      );
    }
    setStockMovements((prev) => [stockMovement, ...prev]);

    await logAction(
      'VACCINATION_ADMINISTERED',
      'Vaccinations',
      `Administered ${updatedRecord.vaccineName} Dose ${updatedRecord.doseNumber} [${updatedRecord.vaccinationNumber}] Lot ${updatedRecord.batchNumber} (Authorized by ${updatedRecord.authorizedByDoctorName})`,
      actor.name,
      { targetId: updatedRecord.id, metadata: { batchId: updatedBatch.id, movementId: stockMovement.id } }
    );

    const linkedPatient = patients.find((p) => p.id === updatedRecord.patientId);
    if (linkedPatient?.portalUid) {
      createNotification({
        recipientUid: linkedPatient.portalUid,
        recipientPatientId: linkedPatient.id,
        recipientRoles: [],
        title: 'Immunization Record Updated',
        message: 'Your clinic immunization record has been updated and is available in the Patient Portal.',
        type: 'vaccination_administered',
        category: 'vaccinations',
        relatedRecordId: updatedRecord.id,
        dedupKey: `vac-admin-pat-${updatedRecord.id}`,
      }).catch(() => {});
    }

    return updatedRecord;
  };

  const recommendNextDose = async (params: {
    recordId: string;
    recommendedDate: string;
    notes?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('recommend next vaccine dose');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = recommendNextVaccineDose({
      record: existing,
      doctorActor: actor,
      recommendedDate: params.recommendedDate,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        nextDoseRecommended: updated.nextDoseRecommended,
        nextDoseNumber: updated.nextDoseNumber,
        nextDoseRecommendedDate: updated.nextDoseRecommendedDate,
        nextDoseDoctorNotes: updated.nextDoseDoctorNotes,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to save next-dose recommendation in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'VACCINATION_NEXT_DOSE_RECOMMENDED',
      'Vaccinations',
      `Doctor recommended Dose ${updated.nextDoseNumber} for ${updated.patientName} on ${updated.nextDoseRecommendedDate}`,
      actor.name,
      { targetId: updated.id }
    );

    const linkedPatient = patients.find((p) => p.id === updated.patientId);
    if (linkedPatient?.portalUid) {
      createNotification({
        recipientUid: linkedPatient.portalUid,
        recipientPatientId: linkedPatient.id,
        recipientRoles: [],
        title: 'Next Immunization Dose Recommended',
        message: `Your doctor recommended your next immunization follow-up date (${updated.nextDoseRecommendedDate}). View details in the Patient Portal.`,
        type: 'vaccination_next_dose_recommended',
        category: 'vaccinations',
        relatedRecordId: updated.id,
        dedupKey: `vac-next-pat-${updated.id}-${updated.nextDoseRecommendedDate}`,
      }).catch(() => {});
    }

    return updated;
  };

  const updateVaccinationStatus = async (params: {
    recordId: string;
    nextStatus: 'Confirmed' | 'Missed' | 'Cancelled';
    reason?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('update vaccination status');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = updateVaccinationStatusHelper({
      record: existing,
      actor,
      nextStatus: params.nextStatus,
      reason: params.reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        status: updated.status,
        cancellationReason: updated.cancellationReason,
        clinicalNotes: updated.clinicalNotes,
        releasedToPatient: updated.releasedToPatient,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update vaccination status in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      `VACCINATION_${params.nextStatus.toUpperCase()}`,
      'Vaccinations',
      `Vaccination ${updated.vaccinationNumber} marked ${params.nextStatus}${params.reason ? `: ${params.reason}` : ''}`,
      actor.name,
      { targetId: updated.id }
    );

    if (params.nextStatus === 'Cancelled' || params.nextStatus === 'Missed') {
      const linkedPatient = patients.find((p) => p.id === updated.patientId);
      if (linkedPatient?.portalUid) {
        createNotification({
          recipientUid: linkedPatient.portalUid,
          recipientPatientId: linkedPatient.id,
          recipientRoles: [],
          title:
            params.nextStatus === 'Cancelled'
              ? 'Vaccination Appointment Cancelled'
              : 'Missed Vaccination Follow-up Notice',
          message:
            params.nextStatus === 'Cancelled'
              ? 'A scheduled clinic immunization visit has been cancelled. Contact clinic desk to reschedule.'
              : 'Your scheduled clinic immunization visit was missed. Please contact reception to reschedule.',
          type: 'vaccination_cancelled',
          category: 'vaccinations',
          relatedRecordId: updated.id,
          dedupKey: `vac-${params.nextStatus.toLowerCase()}-pat-${updated.id}`,
        }).catch(() => {});
      }
    }

    return updated;
  };

  const rescheduleVaccination = async (params: {
    recordId: string;
    newScheduledDateTime: string;
    doctorId?: string;
    doctorName?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('reschedule vaccination');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = rescheduleVaccinationRecordHelper({
      record: existing,
      actor,
      newScheduledDateTime: params.newScheduledDateTime,
      existingRecords: vaccinationRecords,
      doctorId: params.doctorId,
      doctorName: params.doctorName,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        scheduledDateTime: updated.scheduledDateTime,
        doctorId: updated.doctorId,
        doctorName: updated.doctorName,
        status: updated.status,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to reschedule vaccination in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'VACCINATION_RESCHEDULED',
      'Vaccinations',
      `Rescheduled vaccination ${updated.vaccinationNumber} to ${updated.scheduledDateTime}`,
      actor.name,
      { targetId: updated.id }
    );

    const linkedPatient = patients.find((p) => p.id === updated.patientId);
    if (linkedPatient?.portalUid) {
      createNotification({
        recipientUid: linkedPatient.portalUid,
        recipientPatientId: linkedPatient.id,
        recipientRoles: [],
        title: 'Vaccination Visit Rescheduled',
        message: 'Your clinic immunization visit has been rescheduled. View updated timing in your portal.',
        type: 'vaccination_scheduled',
        category: 'vaccinations',
        relatedRecordId: updated.id,
        dedupKey: `vac-resched-pat-${updated.id}-${updated.scheduledDateTime}`,
      }).catch(() => {});
    }

    return updated;
  };

  const amendVaccination = async (params: {
    recordId: string;
    reason: string;
    newStatus?: VaccinationDoseStatus;
    clinicalNotes?: string;
  }): Promise<VaccinationRecord> => {
    assertOnlineForLiveWrite('amend vaccination record');
    const actor = buildVaccinationActor();
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const updated = amendVaccinationRecord({
      record: existing,
      actor,
      reason: params.reason,
      newStatus: params.newStatus,
      clinicalNotes: params.clinicalNotes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateVaccinationRecordInFirestore(updated.id, {
        status: updated.status,
        clinicalNotes: updated.clinicalNotes,
        amendmentHistory: updated.amendmentHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to amend vaccination record in Firestore.');
    }

    setVaccinationRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    await logAction(
      'VACCINATION_AMENDED',
      'Vaccinations',
      `Amended vaccination ${updated.vaccinationNumber}: ${params.reason.trim()}`,
      actor.name,
      { targetId: updated.id }
    );

    return updated;
  };

  const billVaccinationRecord = async (params: {
    recordId: string;
    paymentMode: PaymentMode;
    paidAmount?: number;
    discountAmount?: number;
    notes?: string;
  }): Promise<{ invoice: Invoice; record: VaccinationRecord }> => {
    const existing = vaccinationRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error(`Vaccination record not found: ${params.recordId}`);

    const catalogueItem = vaccineCatalogue.find((v) => v.id === existing.catalogueItemId);
    const payload = buildVaccinationBillingPayload({
      record: existing,
      catalogueItem,
    });

    const discountPaise = toPaise(params.discountAmount || 0);
    const grandTotalPaise = Math.max(0, payload.totalAmountPaise - discountPaise);
    const grandTotal = fromPaise(grandTotalPaise);

    const invoice = await addInvoice({
      patientId: existing.patientId,
      patientName: existing.patientName,
      patientPhone: existing.patientPhone,
      doctorName: existing.doctorName || existing.authorizedByDoctorName,
      type: 'vaccination_service',
      consultationFee: payload.administrationChargeInr,
      serviceCategory: 'Procedures',
      serviceDescription: `${payload.lineSummary}${
        payload.administrationChargeInr > 0
          ? ` (Vaccine ₹${payload.vaccineChargeInr.toFixed(2)} + Admin Fee ₹${payload.administrationChargeInr.toFixed(2)})`
          : ''
      }`,
      serviceFee: payload.vaccineChargeInr,
      items: [],
      subtotal: payload.totalAmountInr,
      discountAmount: fromPaise(discountPaise),
      taxAmount: 0,
      grandTotal,
      paidAmount:
        params.paidAmount !== undefined
          ? params.paidAmount
          : params.paymentMode === 'Pending'
          ? 0
          : grandTotal,
      paymentMode: params.paymentMode,
      paymentStatus: params.paymentMode === 'Pending' ? 'Pending' : 'Paid',
      billedBy: currentUser?.name || 'Billing Desk',
      vaccinationRecordId: existing.id,
      notes: params.notes || `Immunization fee for ${existing.vaccinationNumber}`,
      idempotencyKey: payload.idempotencyKey,
      branchId: existing.branchId,
    });

    const updatedRecord: VaccinationRecord = {
      ...existing,
      billingStatus: 'Billed',
      billedInvoiceId: invoice.id,
      billedInvoiceNumber: invoice.invoiceNumber,
      updatedAt: new Date().toISOString(),
    };

    return { invoice, record: updatedRecord };
  };

  const toggleBatchRecallOrQuarantine = async (params: {
    batchId: string;
    recalled?: boolean;
    quarantined?: boolean;
    recallReason?: string;
  }): Promise<MedicineBatch> => {
    assertOnlineForLiveWrite('update batch recall or quarantine status');
    if (
      currentUser?.role !== 'Admin' &&
      currentUser?.role !== 'Pharmacist'
    ) {
      await logAccessDenied('medicineInventory', 'edit', params.batchId);
      throw new Error(
        'Unauthorized: Only Admin or Pharmacist can update batch recall or quarantine status.'
      );
    }
    const existing = medicineBatches.find((b) => b.id === params.batchId);
    if (!existing) throw new Error(`Batch not found: ${params.batchId}`);

    const updates = {
      recalled: params.recalled ?? existing.recalled ?? false,
      quarantined: params.quarantined ?? existing.quarantined ?? false,
      recallReason: params.recallReason?.trim() || existing.recallReason || '',
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await toggleBatchRecallOrQuarantineInFirestore(existing.id, updates);
      if (!ok) throw new Error('Failed to update batch safety status in Firestore.');
    }

    const updatedBatch: MedicineBatch = {
      ...existing,
      recalled: updates.recalled,
      quarantined: updates.quarantined,
      ...(updates.recallReason ? { recallReason: updates.recallReason } : { recallReason: undefined }),
    };

    setMedicineBatches((prev) =>
      prev.map((b) => (b.id === updatedBatch.id ? updatedBatch : b))
    );

    await logAction(
      updates.recalled || updates.quarantined ? 'BATCH_SAFETY_FLAGGED' : 'BATCH_SAFETY_CLEARED',
      'Pharmacy Inventory',
      `Batch ${updatedBatch.batchNumber} (${updatedBatch.medicineName}) recall=${updates.recalled}, quarantine=${updates.quarantined}${updates.recallReason ? ` (${updates.recallReason})` : ''}`,
      currentUser?.name || 'Staff',
      { targetId: updatedBatch.id }
    );

    return updatedBatch;
  };

  // =========================================================================
  // PHASE 42: PATIENT FEEDBACK, COMPLAINTS & SERVICE QUALITY MANAGEMENT
  // =========================================================================

  const buildQualityStaffActor = (): ServiceQualityActor => {
    if (isPatientSession || !currentUser) {
      throw new Error('Unauthorized: Authenticated clinic staff session required.');
    }
    return {
      uid: firebaseUser?.uid || currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status || 'active',
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
    };
  };

  const logPatientQualityAudit = async (params: {
    action: string;
    details: string;
    targetId: string;
    patientUid: string;
    patientName: string;
    metadata?: Record<string, unknown>;
  }) => {
    const newLog = createAuditLogRecord({
      actorUid: params.patientUid,
      userName: params.patientName,
      userRole: 'Patient',
      action: params.action,
      module: 'ServiceQuality',
      targetId: params.targetId,
      result: 'Success',
      metadata: params.metadata,
      details: params.details,
    });
    setAuditLogs((prev) => [newLog, ...prev]);
    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      await appendAuditLogInFirestore(newLog).catch(() => {});
    }
  };

  const saveFeedbackConfig = async (
    input: Partial<FeedbackConfig>
  ): Promise<FeedbackConfig> => {
    assertOnlineForLiveWrite('save feedback configuration');
    const actor = buildQualityStaffActor();
    const nextConfig = validateFeedbackConfigInput(input, actor);

    if (firebaseUser && !isDemoMode) {
      const ok = await saveFeedbackConfigInFirestore(nextConfig);
      if (!ok) throw new Error('Failed to persist feedback configuration in Firestore.');
    }

    setFeedbackConfig(nextConfig);
    await logAction(
      'SERVICE_QUALITY_CONFIG_SAVED',
      'ServiceQuality',
      `Updated feedback rating scale (${nextConfig.ratingScaleMin}-${nextConfig.ratingScaleMax}), throttle (${nextConfig.maxSubmissionsPerWindow}/${nextConfig.throttleWindowMinutes}m), retention (${nextConfig.retentionPolicyDays}d).`,
      actor.name,
      { targetId: nextConfig.id }
    );
    return nextConfig;
  };

  const saveComplaintCategory = async (
    input: Partial<ComplaintCategoryConfig>
  ): Promise<ComplaintCategoryConfig> => {
    assertOnlineForLiveWrite('save complaint category');
    const actor = buildQualityStaffActor();
    const category = validateComplaintCategoryInput(input, actor);

    if (firebaseUser && !isDemoMode) {
      const ok = await saveComplaintCategoryInFirestore(category);
      if (!ok) throw new Error('Failed to persist complaint category in Firestore.');
    }

    setComplaintCategories((prev) => {
      const idx = prev.findIndex((c) => c.id === category.id);
      if (idx >= 0) {
        return prev.map((c) => (c.id === category.id ? category : c));
      }
      return [...prev, category];
    });

    await logAction(
      'COMPLAINT_CATEGORY_SAVED',
      'ServiceQuality',
      `Saved complaint category "${category.name}" (Priority: ${category.defaultPriority}, Active: ${category.active}).`,
      actor.name,
      { targetId: category.id }
    );
    return category;
  };

  const saveComplaintEscalationPolicy = async (
    input: Partial<ComplaintEscalationPolicy>
  ): Promise<ComplaintEscalationPolicy> => {
    assertOnlineForLiveWrite('save complaint escalation policy');
    const actor = buildQualityStaffActor();
    const policy = validateEscalationPolicyInput(input, actor);

    if (firebaseUser && !isDemoMode) {
      const ok = await saveComplaintEscalationPolicyInFirestore(policy);
      if (!ok) throw new Error('Failed to persist complaint escalation policy in Firestore.');
    }

    setComplaintEscalationPolicies((prev) => {
      const idx = prev.findIndex((p) => p.id === policy.id || p.priority === policy.priority);
      if (idx >= 0) {
        return prev.map((p, i) => (i === idx ? policy : p));
      }
      return [...prev, policy];
    });

    await logAction(
      'COMPLAINT_ESCALATION_POLICY_SAVED',
      'ServiceQuality',
      `Updated escalation SLA for ${policy.priority}: response ${policy.slaResponseHours}h, resolution ${policy.slaResolutionHours}h, escalate to ${policy.autoEscalateToRole}.`,
      actor.name,
      { targetId: policy.id }
    );
    return policy;
  };

  const submitPatientFeedback: DataContextType['submitPatientFeedback'] = async (params) => {
    assertOnlineForLiveWrite('submit patient feedback');
    if (!isPatientSession || !myPatientRecord || !patientAccount) {
      throw new Error('Only signed-in linked patients may submit feedback.');
    }
    const patientUid = firebaseUser?.uid || patientAccount.uid;
    const appointment = params.appointmentId
      ? patientScopedAppointments.find((a) => a.id === params.appointmentId) || null
      : null;
    if (params.appointmentId && !appointment) {
      throw new Error('Selected appointment was not found for your account.');
    }
    const invoice = params.invoiceId
      ? patientScopedInvoices.find((inv) => inv.id === params.invoiceId) || null
      : null;
    if (params.invoiceId && !invoice) {
      throw new Error('Selected invoice was not found for your account.');
    }

    const existingPool =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedFeedbackRaw
        : patientFeedback;
    const seq = existingPool.length + 1;
    const feedbackNumber = `FB-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const { record, wasIdempotentHit, isCorrectionResubmission } = buildPatientFeedbackRecord({
      feedbackNumber,
      patient: myPatientRecord,
      patientUid,
      branchId:
        appointment?.branchId ||
        invoice?.branchId ||
        params.branchId ||
        activeBranchId ||
        DEFAULT_BRANCH_ID,
      appointment,
      invoice,
      aspectRatings: params.aspectRatings,
      overallRating: params.overallRating,
      comments: params.comments,
      config: feedbackConfig,
      existingFeedback: existingPool,
      idempotencyKey: params.idempotencyKey,
    });

    if (wasIdempotentHit) {
      return record;
    }

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await savePatientFeedbackInFirestore(record, isCorrectionResubmission);
      if (!ok) throw new Error('Failed to save feedback in Firestore.');
    }

    setPatientFeedback((prev) => {
      const idx = prev.findIndex((f) => f.id === record.id);
      if (idx >= 0) return prev.map((f) => (f.id === record.id ? record : f));
      return [record, ...prev];
    });
    setPatientScopedFeedbackRaw((prev) => {
      const clean = { ...record, idempotencyKey: undefined };
      const idx = prev.findIndex((f) => f.id === clean.id);
      if (idx >= 0) return prev.map((f) => (f.id === clean.id ? clean : f));
      return [clean, ...prev];
    });

    await logPatientQualityAudit({
      action: isCorrectionResubmission ? 'FEEDBACK_CORRECTED' : 'FEEDBACK_SUBMITTED',
      details: `Patient submitted service feedback ${record.feedbackNumber} (${record.overallRating}/${record.ratingScaleMax}) for branch ${record.branchId}.`,
      targetId: record.id,
      patientUid,
      patientName: myPatientRecord.name,
      metadata: { branchId: record.branchId },
    });

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
      title: isCorrectionResubmission ? 'Updated Patient Feedback' : 'New Patient Feedback',
      message: `Service feedback ${record.feedbackNumber} (${record.overallRating}/${record.ratingScaleMax}) received.`,
      type: 'feedback_submitted',
      category: 'service_quality',
      relatedRecordId: record.id,
      dedupKey: `fb-${record.id}-${record.updatedAt}`,
    }).catch(() => {});

    return record;
  };

  const enableFeedbackCorrection: DataContextType['enableFeedbackCorrection'] = async ({
    feedbackId,
    reason,
  }) => {
    assertOnlineForLiveWrite('enable feedback correction');
    const actor = buildQualityStaffActor();
    const existing = patientFeedback.find((f) => f.id === feedbackId);
    if (!existing) throw new Error(`Feedback record not found: ${feedbackId}`);

    const updated = enableFeedbackCorrectionHelper({
      feedback: existing,
      adminActor: actor,
      reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await savePatientFeedbackInFirestore(updated, true);
      if (!ok) throw new Error('Failed to update feedback correction workflow in Firestore.');
    }

    setPatientFeedback((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setPatientScopedFeedbackRaw((prev) =>
      prev.map((f) => (f.id === updated.id ? { ...updated, idempotencyKey: undefined } : f))
    );

    await logAction(
      'FEEDBACK_CORRECTION_ENABLED',
      'ServiceQuality',
      `Enabled correction workflow for feedback ${updated.feedbackNumber}: ${reason.trim()}`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const markFeedbackReviewed: DataContextType['markFeedbackReviewed'] = async (feedbackId) => {
    assertOnlineForLiveWrite('mark feedback reviewed');
    const actor = buildQualityStaffActor();
    if (!canManageComplaints(actor)) {
      throw new Error('Unauthorized: Staff role cannot review patient feedback.');
    }
    const existing = patientFeedback.find((f) => f.id === feedbackId);
    if (!existing) throw new Error(`Feedback record not found: ${feedbackId}`);

    const updated: PatientFeedbackRecord = {
      ...existing,
      status: 'Reviewed',
      updatedAt: new Date().toISOString(),
    };

    if (firebaseUser && !isDemoMode) {
      const ok = await savePatientFeedbackInFirestore(updated, true);
      if (!ok) throw new Error('Failed to mark feedback as reviewed in Firestore.');
    }

    setPatientFeedback((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setPatientScopedFeedbackRaw((prev) =>
      prev.map((f) => (f.id === updated.id ? { ...updated, idempotencyKey: undefined } : f))
    );

    await logAction(
      'FEEDBACK_REVIEWED',
      'ServiceQuality',
      `Reviewed patient feedback ${updated.feedbackNumber}.`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const submitPatientComplaint: DataContextType['submitPatientComplaint'] = async (params) => {
    assertOnlineForLiveWrite('submit patient complaint');
    if (!isPatientSession || !myPatientRecord || !patientAccount) {
      throw new Error('Only signed-in linked patients may file service complaints.');
    }
    const patientUid = firebaseUser?.uid || patientAccount.uid;
    const category = complaintCategories.find((c) => c.id === params.categoryId);
    if (!category) {
      throw new Error('Selected complaint category was not found.');
    }
    if (params.relatedAppointmentId) {
      const ownsApt = patientScopedAppointments.some((a) => a.id === params.relatedAppointmentId);
      if (!ownsApt) {
        throw new Error('Selected appointment does not belong to your account.');
      }
    }

    const existingPool =
      firebaseUser && !isDemoMode && !isDemoPatient
        ? patientScopedComplaintsRaw.map((c) => ({ ...c, internalNotes: [] }))
        : patientComplaints;
    const seq = existingPool.length + 1;
    const complaintNumber = `CMP-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const matchedApt = params.relatedAppointmentId
      ? patientScopedAppointments.find((a) => a.id === params.relatedAppointmentId)
      : undefined;

    const { record, wasIdempotentHit } = buildPatientComplaintRecord({
      complaintNumber,
      patient: myPatientRecord,
      patientUid,
      branchId: matchedApt?.branchId || params.branchId || activeBranchId || DEFAULT_BRANCH_ID,
      category,
      description: params.description,
      priority: params.priority,
      relatedServiceType: params.relatedServiceType,
      relatedAppointmentId: params.relatedAppointmentId,
      relatedReferenceId: params.relatedReferenceId,
      policies: complaintEscalationPolicies,
      config: feedbackConfig,
      existingComplaints: existingPool,
      idempotencyKey: params.idempotencyKey,
    });

    const portalView = sanitizeComplaintForPatient(record);
    if (wasIdempotentHit) {
      return portalView;
    }

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await createPatientComplaintInFirestore(record);
      if (!ok) throw new Error('Failed to create complaint in Firestore.');
    }

    setPatientComplaints((prev) => [record, ...prev]);
    setPatientScopedComplaintsRaw((prev) => [portalView, ...prev]);

    await logPatientQualityAudit({
      action: 'COMPLAINT_SUBMITTED',
      details: `Patient submitted complaint ${record.complaintNumber} (${record.categoryName}, ${record.priority}).`,
      targetId: record.id,
      patientUid,
      patientName: myPatientRecord.name,
      metadata: { branchId: record.branchId, categoryId: record.categoryId },
    });

    // Notify staff
    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
      title: `New Complaint (${record.priority})`,
      message: `Complaint ${record.complaintNumber} submitted under ${record.categoryName}.`,
      type: 'complaint_submitted',
      category: 'service_quality',
      relatedRecordId: record.id,
      dedupKey: `cmp-sub-staff-${record.id}`,
    }).catch(() => {});

    // Consent-gated confirmation notification for patient
    createNotification({
      recipientUid: patientUid,
      recipientPatientId: myPatientRecord.id,
      recipientRoles: [],
      title: 'Complaint Registered',
      message: `Your complaint ${record.complaintNumber} (${record.categoryName}) has been logged for review.`,
      type: 'complaint_submitted',
      category: 'service_quality',
      relatedRecordId: record.id,
      dedupKey: `cmp-sub-pat-${record.id}`,
    }).catch(() => {});

    return portalView;
  };

  const assignPatientComplaint: DataContextType['assignPatientComplaint'] = async ({
    complaintId,
    assigneeStaffId,
    note,
  }) => {
    assertOnlineForLiveWrite('assign complaint');
    const actor = buildQualityStaffActor();
    const existing = patientComplaints.find((c) => c.id === complaintId);
    if (!existing) throw new Error(`Complaint not found: ${complaintId}`);

    const assignee = staff.find(
      (s) => s.id === assigneeStaffId || s.uid === assigneeStaffId
    );
    if (!assignee) throw new Error(`Staff member not found: ${assigneeStaffId}`);

    const updated = assignComplaintHelper({
      complaint: existing,
      staffActor: actor,
      assignee,
      note,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientComplaintInFirestore(updated.id, {
        status: updated.status,
        assignedToUid: updated.assignedToUid,
        assignedToName: updated.assignedToName,
        assignedToRole: updated.assignedToRole,
        assignedAt: updated.assignedAt,
        statusHistory: updated.statusHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to assign complaint in Firestore.');
    }

    setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setPatientScopedComplaintsRaw((prev) =>
      prev.map((c) => (c.id === updated.id ? sanitizeComplaintForPatient(updated) : c))
    );

    await logAction(
      'COMPLAINT_ASSIGNED',
      'ServiceQuality',
      `Assigned complaint ${updated.complaintNumber} to ${assignee.name} (${assignee.role}).`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.patientUid,
      recipientPatientId: updated.patientId,
      recipientRoles: [],
      title: 'Complaint Assigned for Review',
      message: `Your complaint ${updated.complaintNumber} has been assigned to the clinic service team.`,
      type: 'complaint_assigned',
      category: 'service_quality',
      relatedRecordId: updated.id,
      dedupKey: `cmp-assign-${updated.id}-${updated.assignedToUid}`,
    }).catch(() => {});

    return updated;
  };

  const addComplaintInternalNote: DataContextType['addComplaintInternalNote'] = async ({
    complaintId,
    note,
  }) => {
    assertOnlineForLiveWrite('add complaint internal note');
    const actor = buildQualityStaffActor();
    const existing = patientComplaints.find((c) => c.id === complaintId);
    if (!existing) throw new Error(`Complaint not found: ${complaintId}`);

    const updated = addComplaintInternalNoteHelper({
      complaint: existing,
      staffActor: actor,
      note,
    });
    const addedNote = updated.internalNotes[updated.internalNotes.length - 1];

    if (firebaseUser && !isDemoMode && addedNote) {
      const noteRecord: ComplaintInternalNoteRecord = {
        ...addedNote,
        complaintId: existing.id,
        branchId: existing.branchId,
      };
      const ok = await createComplaintInternalNoteInFirestore(noteRecord);
      if (!ok) throw new Error('Failed to save internal note in Firestore.');
    }

    setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

    await logAction(
      'COMPLAINT_INTERNAL_NOTE_ADDED',
      'ServiceQuality',
      `Added internal staff note on complaint ${updated.complaintNumber}.`,
      actor.name,
      { targetId: updated.id }
    );
    // Internal notes NEVER notify the patient and NEVER enter patientScopedComplaintsRaw
    return updated;
  };

  const transitionComplaintStatus: DataContextType['transitionComplaintStatus'] = async ({
    complaintId,
    nextStatus,
    patientVisibleMessage,
    resolutionSummary,
  }) => {
    assertOnlineForLiveWrite('update complaint status');
    const actor = buildQualityStaffActor();
    const existing = patientComplaints.find((c) => c.id === complaintId);
    if (!existing) throw new Error(`Complaint not found: ${complaintId}`);

    const updated = transitionComplaintStatusHelper({
      complaint: existing,
      staffActor: actor,
      nextStatus,
      patientVisibleMessage,
      resolutionSummary,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientComplaintInFirestore(updated.id, {
        status: updated.status,
        resolutionSummary: updated.resolutionSummary,
        resolvedAt: updated.resolvedAt,
        resolvedByUid: updated.resolvedByUid,
        resolvedByName: updated.resolvedByName,
        closedAt: updated.closedAt,
        patientResponses: updated.patientResponses,
        statusHistory: updated.statusHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to update complaint status in Firestore.');
    }

    setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setPatientScopedComplaintsRaw((prev) =>
      prev.map((c) => (c.id === updated.id ? sanitizeComplaintForPatient(updated) : c))
    );

    const auditAction =
      nextStatus === 'Resolved'
        ? 'COMPLAINT_RESOLVED'
        : nextStatus === 'Waiting for Patient'
        ? 'COMPLAINT_CLARIFICATION_REQUESTED'
        : 'COMPLAINT_STATUS_UPDATED';

    await logAction(
      auditAction,
      'ServiceQuality',
      `Complaint ${updated.complaintNumber} moved to ${nextStatus}.`,
      actor.name,
      { targetId: updated.id }
    );

    const notifType =
      nextStatus === 'Resolved'
        ? 'complaint_resolved'
        : nextStatus === 'Waiting for Patient'
        ? 'complaint_clarification_requested'
        : 'complaint_status_updated';

    createNotification({
      recipientUid: updated.patientUid,
      recipientPatientId: updated.patientId,
      recipientRoles: [],
      title:
        nextStatus === 'Resolved'
          ? 'Complaint Resolved'
          : nextStatus === 'Waiting for Patient'
          ? 'Clarification Requested on Complaint'
          : `Complaint Status: ${nextStatus}`,
      message:
        nextStatus === 'Resolved'
          ? `Your complaint ${updated.complaintNumber} has been marked Resolved. View the summary in your Patient Portal.`
          : nextStatus === 'Waiting for Patient'
          ? `Clinic team requested clarification on complaint ${updated.complaintNumber}. Reply in your Patient Portal.`
          : `Complaint ${updated.complaintNumber} status updated to ${nextStatus}.`,
      type: notifType,
      category: 'service_quality',
      relatedRecordId: updated.id,
      dedupKey: `cmp-st-${updated.id}-${nextStatus}-${updated.updatedAt}`,
    }).catch(() => {});

    return updated;
  };

  const submitPatientComplaintClarification: DataContextType['submitPatientComplaintClarification'] =
    async ({ complaintId, message }) => {
      assertOnlineForLiveWrite('submit complaint clarification');
      if (!isPatientSession || !myPatientRecord || !patientAccount) {
        throw new Error('Only signed-in linked patients may reply to complaints.');
      }
      const patientUid = firebaseUser?.uid || patientAccount.uid;
      const portalMatch = patientScopedComplaints.find((c) => c.id === complaintId);
      const staffMatch = patientComplaints.find((c) => c.id === complaintId);
      const baseRecord: PatientComplaintRecord | undefined =
        staffMatch || (portalMatch ? { ...portalMatch, internalNotes: [] } : undefined);
      if (!baseRecord) {
        throw new Error(`Complaint not found: ${complaintId}`);
      }

      const updated = submitPatientClarificationHelper({
        complaint: baseRecord,
        patientUid,
        patientDocId: myPatientRecord.id,
        patientName: myPatientRecord.name,
        message,
      });
      const portalView = sanitizeComplaintForPatient(updated);

      if (firebaseUser && !isDemoMode && !isDemoPatient) {
        const ok = await updatePatientComplaintInFirestore(updated.id, {
          status: updated.status,
          patientResponses: updated.patientResponses,
          statusHistory: updated.statusHistory,
          updatedAt: updated.updatedAt,
        });
        if (!ok) throw new Error('Failed to submit clarification reply in Firestore.');
      }

      setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setPatientScopedComplaintsRaw((prev) =>
        prev.map((c) => (c.id === updated.id ? portalView : c))
      );

      await logPatientQualityAudit({
        action: 'COMPLAINT_CLARIFICATION_SUBMITTED',
        details: `Patient submitted clarification reply on complaint ${updated.complaintNumber}.`,
        targetId: updated.id,
        patientUid,
        patientName: myPatientRecord.name,
        metadata: { branchId: updated.branchId },
      });

      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
        title: 'Patient Clarification Received',
        message: `Patient replied on complaint ${updated.complaintNumber}.`,
        type: 'complaint_clarification_submitted',
        category: 'service_quality',
        relatedRecordId: updated.id,
        dedupKey: `cmp-clar-${updated.id}-${updated.updatedAt}`,
      }).catch(() => {});

      return portalView;
    };

  const escalatePatientComplaint: DataContextType['escalatePatientComplaint'] = async ({
    complaintId,
    reason,
    targetPriority,
  }) => {
    assertOnlineForLiveWrite('escalate complaint');
    const actor = buildQualityStaffActor();
    const existing = patientComplaints.find((c) => c.id === complaintId);
    if (!existing) throw new Error(`Complaint not found: ${complaintId}`);

    const updated = escalateComplaintHelper({
      complaint: existing,
      staffActor: actor,
      reason,
      targetPriority,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientComplaintInFirestore(updated.id, {
        priority: updated.priority,
        escalated: updated.escalated,
        escalatedAt: updated.escalatedAt,
        escalatedReason: updated.escalatedReason,
        escalatedByUid: updated.escalatedByUid,
        statusHistory: updated.statusHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to escalate complaint in Firestore.');
    }

    setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setPatientScopedComplaintsRaw((prev) =>
      prev.map((c) => (c.id === updated.id ? sanitizeComplaintForPatient(updated) : c))
    );

    await logAction(
      'COMPLAINT_ESCALATED',
      'ServiceQuality',
      `Escalated complaint ${updated.complaintNumber} to ${updated.priority}: ${reason.trim()}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: `Escalated Complaint (${updated.priority})`,
      message: `Complaint ${updated.complaintNumber} has been escalated for priority attention.`,
      type: 'complaint_status_updated',
      category: 'service_quality',
      relatedRecordId: updated.id,
      dedupKey: `cmp-esc-${updated.id}-${updated.escalatedAt}`,
    }).catch(() => {});

    return updated;
  };

  const reopenPatientComplaint: DataContextType['reopenPatientComplaint'] = async ({
    complaintId,
    reason,
  }) => {
    assertOnlineForLiveWrite('reopen complaint');

    if (isPatientSession) {
      if (!myPatientRecord || !patientAccount) {
        throw new Error('Only signed-in linked patients may reopen complaints.');
      }
      const patientUid = firebaseUser?.uid || patientAccount.uid;
      const portalMatch = patientScopedComplaints.find((c) => c.id === complaintId);
      const staffMatch = patientComplaints.find((c) => c.id === complaintId);
      const baseRecord: PatientComplaintRecord | undefined =
        staffMatch || (portalMatch ? { ...portalMatch, internalNotes: [] } : undefined);
      if (!baseRecord) throw new Error(`Complaint not found: ${complaintId}`);

      const updated = reopenComplaintHelper({
        complaint: baseRecord,
        actorType: 'Patient',
        actorUid: patientUid,
        actorName: myPatientRecord.name,
        actorRole: 'Patient',
        patientDocId: myPatientRecord.id,
        reason,
      });
      const portalView = sanitizeComplaintForPatient(updated);

      if (firebaseUser && !isDemoMode && !isDemoPatient) {
        const ok = await updatePatientComplaintInFirestore(updated.id, {
          status: updated.status,
          reopenCount: updated.reopenCount,
          patientResponses: updated.patientResponses,
          statusHistory: updated.statusHistory,
          updatedAt: updated.updatedAt,
        });
        if (!ok) throw new Error('Failed to reopen complaint in Firestore.');
      }

      setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setPatientScopedComplaintsRaw((prev) =>
        prev.map((c) => (c.id === updated.id ? portalView : c))
      );

      await logPatientQualityAudit({
        action: 'COMPLAINT_REOPENED',
        details: `Patient reopened complaint ${updated.complaintNumber} (#${updated.reopenCount}): ${reason.trim()}`,
        targetId: updated.id,
        patientUid,
        patientName: myPatientRecord.name,
        metadata: { branchId: updated.branchId, reopenCount: updated.reopenCount },
      });

      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'],
        title: 'Complaint Reopened by Patient',
        message: `Complaint ${updated.complaintNumber} was reopened by the patient for further review.`,
        type: 'complaint_reopened',
        category: 'service_quality',
        relatedRecordId: updated.id,
        dedupKey: `cmp-reopen-pat-${updated.id}-${updated.reopenCount}`,
      }).catch(() => {});

      return portalView;
    }

    const actor = buildQualityStaffActor();
    const existing = patientComplaints.find((c) => c.id === complaintId);
    if (!existing) throw new Error(`Complaint not found: ${complaintId}`);

    const updated = reopenComplaintHelper({
      complaint: existing,
      actorType: 'Staff',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      staffActor: actor,
      reason,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updatePatientComplaintInFirestore(updated.id, {
        status: updated.status,
        reopenCount: updated.reopenCount,
        patientResponses: updated.patientResponses,
        statusHistory: updated.statusHistory,
        updatedAt: updated.updatedAt,
      });
      if (!ok) throw new Error('Failed to reopen complaint in Firestore.');
    }

    setPatientComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setPatientScopedComplaintsRaw((prev) =>
      prev.map((c) => (c.id === updated.id ? sanitizeComplaintForPatient(updated) : c))
    );

    await logAction(
      'COMPLAINT_REOPENED',
      'ServiceQuality',
      `Staff reopened complaint ${updated.complaintNumber} (#${updated.reopenCount}): ${reason.trim()}`,
      actor.name,
      { targetId: updated.id }
    );

    createNotification({
      recipientUid: updated.patientUid,
      recipientPatientId: updated.patientId,
      recipientRoles: [],
      title: 'Complaint Reopened',
      message: `Complaint ${updated.complaintNumber} has been reopened for follow-up review.`,
      type: 'complaint_reopened',
      category: 'service_quality',
      relatedRecordId: updated.id,
      dedupKey: `cmp-reopen-staff-${updated.id}-${updated.reopenCount}`,
    }).catch(() => {});

    return updated;
  };

  // --- Phase 43: Medical Certificates & Clinical Document Issuance Handlers ---

  const buildCertificateStaffActor = (): CertificateActorContext => {
    if (isPatientSession || !currentUser || !isAuthenticated) {
      throw new Error('Only authenticated clinic staff may perform certificate operations.');
    }
    const matchingDoctor = doctors.find(
      (d) =>
        d.name.toLowerCase() === currentUser.name.toLowerCase() ||
        (currentUser.staffId && d.staffId === currentUser.staffId)
    );
    const matchingStaff = staff.find(
      (s) =>
        (s.uid && s.uid === currentUser.id) ||
        s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: firebaseUser && !isDemoMode ? firebaseUser.uid : currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      qualification: matchingDoctor?.qualification || matchingStaff?.qualification,
      registrationNumber:
        matchingDoctor?.registrationNumber || matchingStaff?.licenseNumber,
    };
  };

  const resolvePatientPortalUidForCertificate = (patient: Patient): string | undefined => {
    if (patient.portalUid) return patient.portalUid;
    const matchedAcct = patientAccounts.find(
      (a) =>
        a.status === 'active' &&
        (a.linkedPatientDocId === patient.id || a.linkedPatientId === patient.patientId)
    );
    if (matchedAcct?.uid) return matchedAcct.uid;
    if ((isDemoMode || isDemoPatient) && patient.id === 'pat-1') {
      return 'demo-patient-pat-1';
    }
    return undefined;
  };

  const saveCertificateTemplate: DataContextType['saveCertificateTemplate'] = async (
    input
  ) => {
    assertOnlineForLiveWrite('configure certificate template');
    const actor = buildCertificateStaffActor();
    const existing = input.id
      ? certificateTemplates.find((t) => t.id === input.id)
      : certificateTemplates.find((t) => t.certificateType === input.certificateType);

    const validated = validateCertificateTemplateInput({
      actor,
      existing,
      certificateType: input.certificateType,
      title: input.title,
      description: input.description,
      guidanceNotes: input.guidanceNotes,
      defaultValidityRequired: input.defaultValidityRequired,
      requiresLeaveDates: input.requiresLeaveDates,
      requiresConsultation: input.requiresConsultation,
      active: input.active,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await saveCertificateTemplateInFirestore(validated, Boolean(existing));
      if (!ok) throw new Error('Failed to save certificate template in Firestore.');
    }

    setCertificateTemplates((prev) => {
      const idx = prev.findIndex((t) => t.id === validated.id);
      if (idx >= 0) {
        return prev.map((t) => (t.id === validated.id ? validated : t));
      }
      return [...prev, validated];
    });

    await logAction(
      'CERTIFICATE_TEMPLATE_SAVED',
      'MedicalCertificates',
      `${existing ? 'Updated' : 'Created'} certificate template "${validated.title}" (${validated.certificateType}).`,
      actor.name,
      { targetId: validated.id }
    );

    return validated;
  };

  const createCertificateDraft: DataContextType['createCertificateDraft'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('create medical certificate draft');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to prepare medical certificate draft'
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may author clinical certificates.'
      );
    }

    const targetPatient = patients.find(
      (p) => p.id === params.patientId || p.patientId === params.patientId
    );
    const targetConsultation = consultations.find((c) => c.id === params.consultationId);
    const branchId =
      params.branchId || targetConsultation?.branchId || activeBranchId || DEFAULT_BRANCH_ID;
    const branchObj = branches.find((b) => b.id === branchId) || activeBranch;

    if (!targetPatient || !targetConsultation) {
      throw new Error(
        'Valid clinic patient and recorded clinical consultation are required before creating a certificate.'
      );
    }

    const record = createCertificateDraftHelper({
      actor,
      existingCertificates: medicalCertificates,
      patient: targetPatient,
      consultation: targetConsultation,
      certificateType: params.certificateType,
      customDocumentTitle: params.customDocumentTitle,
      templateId: params.templateId,
      clinicName: clinicSettings.clinicName || 'SmartCare Clinic',
      branchId,
      branchName: branchObj?.name || branchId,
      issueDate: params.issueDate,
      validFrom: params.validFrom,
      validUntil: params.validUntil,
      leaveFromDate: params.leaveFromDate,
      leaveToDate: params.leaveToDate,
      clinicalStatements: params.clinicalStatements,
      restrictionsOrNotes: params.restrictionsOrNotes,
      patientPortalSummary: params.patientPortalSummary,
      initialStatus: params.initialStatus,
      idempotencyKey: params.idempotencyKey,
    });

    const isDupRetry = medicalCertificates.some((c) => c.id === record.id);
    if (isDupRetry) return record;

    if (firebaseUser && !isDemoMode) {
      const ok = await createMedicalCertificateDraftInFirestore(record);
      if (!ok) throw new Error('Failed to persist certificate draft in Firestore.');
    }

    setMedicalCertificates((prev) => [record, ...prev]);

    await logAction(
      'CERTIFICATE_DRAFT_CREATED',
      'MedicalCertificates',
      `Prepared ${record.certificateType} draft ${record.certificateReference} for ${record.patientName}.`,
      actor.name,
      { targetId: record.id }
    );

    if (record.status === 'Pending Doctor Approval') {
      createNotification({
        recipientRoles: ['Doctor'],
        title: 'Certificate Awaiting Doctor Approval',
        message: `Certificate ${record.certificateReference} (${record.certificateType}) is awaiting final physician approval.`,
        type: 'certificate_pending_approval',
        category: 'medical_certificates',
        relatedRecordId: record.id,
        actionModule: 'medicalCertificates',
        dedupKey: `cert-pend-${record.id}`,
      }).catch(() => {});
    }

    return record;
  };

  const updateCertificateDraft: DataContextType['updateCertificateDraft'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('update medical certificate draft');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to update medical certificate draft',
        params.certificateId
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may update clinical certificate drafts.'
      );
    }

    const existing = medicalCertificates.find((c) => c.id === params.certificateId);
    if (!existing) throw new Error(`Certificate not found: ${params.certificateId}`);

    const updated = updateCertificateDraftHelper({
      certificate: existing,
      actor,
      customDocumentTitle: params.customDocumentTitle,
      issueDate: params.issueDate,
      validFrom: params.validFrom,
      validUntil: params.validUntil,
      leaveFromDate: params.leaveFromDate,
      leaveToDate: params.leaveToDate,
      clinicalStatements: params.clinicalStatements,
      restrictionsOrNotes: params.restrictionsOrNotes,
      patientPortalSummary: params.patientPortalSummary,
      submitForApproval: params.submitForApproval,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateMedicalCertificateInFirestore(updated.id, {
        customDocumentTitle: updated.customDocumentTitle,
        issueDate: updated.issueDate,
        validFrom: updated.validFrom,
        validUntil: updated.validUntil,
        leaveFromDate: updated.leaveFromDate,
        leaveToDate: updated.leaveToDate,
        clinicalStatements: updated.clinicalStatements,
        restrictionsOrNotes: updated.restrictionsOrNotes,
        patientPortalSummary: updated.patientPortalSummary,
        status: updated.status,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
        updatedByName: updated.updatedByName,
      });
      if (!ok) throw new Error('Failed to update certificate draft in Firestore.');
    }

    setMedicalCertificates((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));

    await logAction(
      'CERTIFICATE_DRAFT_UPDATED',
      'MedicalCertificates',
      `Updated draft ${updated.certificateReference} (${updated.status}).`,
      actor.name,
      { targetId: updated.id }
    );

    return updated;
  };

  const approveCertificate: DataContextType['approveCertificate'] = async (certificateId) => {
    assertOnlineForLiveWrite('approve medical certificate');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to approve medical certificate',
        certificateId
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may approve clinical certificates.'
      );
    }

    const existing = medicalCertificates.find((c) => c.id === certificateId);
    if (!existing) throw new Error(`Certificate not found: ${certificateId}`);
    const patient = patients.find((p) => p.id === existing.patientId);
    const consultation = consultations.find((c) => c.id === existing.consultationId);
    if (!patient || !consultation) {
      throw new Error('Linked patient and consultation could not be resolved for approval.');
    }

    const approved = approveCertificateHelper({
      certificate: existing,
      actor,
      patient,
      consultation,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await updateMedicalCertificateInFirestore(approved.id, {
        doctorUid: approved.doctorUid,
        doctorName: approved.doctorName,
        doctorQualification: approved.doctorQualification,
        doctorRegistrationNumber: approved.doctorRegistrationNumber,
        status: approved.status,
        approvedAt: approved.approvedAt,
        approvedByUid: approved.approvedByUid,
        approvedByName: approved.approvedByName,
        approvedByRole: approved.approvedByRole,
        history: approved.history,
        updatedAt: approved.updatedAt,
        updatedByUid: approved.updatedByUid,
        updatedByName: approved.updatedByName,
      });
      if (!ok) throw new Error('Failed to record doctor approval in Firestore.');
    }

    setMedicalCertificates((prev) => prev.map((c) => (c.id === approved.id ? approved : c)));

    await logAction(
      'CERTIFICATE_APPROVED',
      'MedicalCertificates',
      `Doctor approved certificate ${approved.certificateReference} for ${approved.patientName}.`,
      actor.name,
      { targetId: approved.id }
    );

    return approved;
  };

  const issueCertificate: DataContextType['issueCertificate'] = async ({
    certificateId,
    approveAndIssue,
  }) => {
    assertOnlineForLiveWrite('issue medical certificate');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to issue medical certificate',
        certificateId
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may finalize and issue clinical certificates.'
      );
    }

    const existing = medicalCertificates.find((c) => c.id === certificateId);
    if (!existing) throw new Error(`Certificate not found: ${certificateId}`);
    const patient = patients.find((p) => p.id === existing.patientId);
    const consultation = consultations.find((c) => c.id === existing.consultationId);
    if (!patient || !consultation) {
      throw new Error('Linked patient and consultation could not be resolved for issuance.');
    }

    const nowIso = new Date().toISOString();
    const preparedApproved =
      existing.status === 'Approved'
        ? existing
        : approveAndIssue
        ? approveCertificateHelper({
            certificate: existing,
            actor,
            patient,
            consultation,
            nowIso,
          })
        : (() => {
            throw new Error(
              'Explicit Doctor approval is required before finalizing and issuing a certificate.'
            );
          })();

    const pdfCandidate: MedicalCertificateRecord = {
      ...preparedApproved,
      status: 'Issued',
      issuedAt: nowIso,
      issuedByUid: actor.uid,
      issuedByName: actor.name,
      issuedByRole: 'Doctor',
    };

    const pdfBytes = generateCertificatePdfBytes(pdfCandidate);
    const pdfSha256 = await computeBinarySha256Hex(pdfBytes);
    const docId = `doc_cert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const sanitizedFilename = `${preparedApproved.certificateReference}.pdf`;
    const storageObjectKey = buildSafeStorageObjectKey({
      clinicId: CLINIC_ID,
      patientId: patient.id,
      documentId: docId,
      sanitizedFilename,
    });

    const storageAdapter = getDocumentStorageAdapter();
    // Fail-closed: upload PDF binary to private storage FIRST before writing any Firestore metadata
    await storageAdapter.uploadObject({
      storageObjectKey,
      bytes: pdfBytes,
      mimeType: 'application/pdf',
      sha256Checksum: pdfSha256,
      patientId: patient.id,
      documentId: docId,
    });

    const finalizedCert = finalizeCertificateIssuanceHelper({
      certificate: preparedApproved,
      actor,
      patient,
      consultation,
      documentId: docId,
      storageObjectKey,
      storageProvider: storageAdapter.providerId,
      pdfSha256,
      pdfFileSizeBytes: pdfBytes.byteLength,
      nowIso,
    });

    const codeHash = await hashVerificationCode(finalizedCert.verificationCode);
    const verificationRecord = buildCertificateVerificationRecord(
      finalizedCert,
      codeHash,
      nowIso
    );

    const patientDocument: PatientDocumentRecord = {
      id: docId,
      patientId: patient.id,
      patientCode: patient.patientId,
      patientName: patient.name,
      consultationId: consultation.id,
      category: 'Medical Certificate',
      originalFilename: sanitizedFilename,
      sanitizedFilename,
      mimeType: 'application/pdf',
      fileSizeBytes: pdfBytes.byteLength,
      uploadedAt: nowIso,
      uploadedByUid: actor.uid,
      uploadedByName: actor.name,
      uploadedByRole: 'Doctor',
      storageProvider: storageAdapter.providerId,
      storageObjectKey,
      sha256Checksum: pdfSha256,
      accessClassification: 'Patient Portal Approved',
      status: 'Active',
      patientApproved: true,
      patientApprovedAt: nowIso,
      patientApprovedByUid: actor.uid,
      patientApprovedByName: actor.name,
      notes: `${finalizedCert.certificateType} (${finalizedCert.certificateReference}) issued by ${actor.name}.`,
      updatedAt: nowIso,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
    };

    const documentAuditEvent = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: patientDocument.id,
      patientId: patient.id,
      patientCode: patient.patientId,
      patientName: patient.name,
      action: 'upload_success',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: 'Doctor',
      timestamp: nowIso,
      outcome: 'Success',
      storageObjectKey,
      sha256Verified: true,
      details: `Issued private PDF for ${finalizedCert.certificateType} (${finalizedCert.certificateReference}, SHA-256 ${pdfSha256.slice(0, 12)}...).`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await issueCertificateWithVerificationInFirestore({
        certificate: finalizedCert,
        verificationRecord,
        patientDocument,
        documentAuditEvent,
      });
      if (!ok) {
        throw new Error(
          'Failed to atomically commit issued certificate, private PDF document, and verification record in Firestore.'
        );
      }
    }

    setMedicalCertificates((prev) =>
      prev.map((c) => (c.id === finalizedCert.id ? finalizedCert : c))
    );
    setCertificateVerifications((prev) => [
      verificationRecord,
      ...prev.filter((v) => v.id !== verificationRecord.id),
    ]);
    setPatientDocumentsRaw((prev) => [patientDocument, ...prev]);
    setPatientDocumentEventsRaw((prev) => [documentAuditEvent, ...prev]);

    await logAction(
      'CERTIFICATE_ISSUED',
      'MedicalCertificates',
      `Issued ${finalizedCert.certificateType} ${finalizedCert.certificateReference} for ${finalizedCert.patientName} (SHA-256 ${pdfSha256.slice(0, 12)}...).`,
      actor.name,
      { targetId: finalizedCert.id }
    );

    const patUid = resolvePatientPortalUidForCertificate(patient);
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: patient.id,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'Medical Certificate Issued',
      message: `${finalizedCert.certificateType} (${finalizedCert.certificateReference}) issued on ${finalizedCert.issueDate} is now available.`,
      type: 'certificate_issued',
      category: 'medical_certificates',
      relatedRecordId: finalizedCert.id,
      actionModule: 'medicalCertificates',
      dedupKey: `cert-iss-${finalizedCert.id}`,
    }).catch(() => {});

    return finalizedCert;
  };

  const replaceIssuedCertificate: DataContextType['replaceIssuedCertificate'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('replace issued medical certificate');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to issue replacement medical certificate',
        params.originalCertificateId
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may issue replacement clinical certificates.'
      );
    }

    const original = medicalCertificates.find((c) => c.id === params.originalCertificateId);
    if (!original) throw new Error(`Certificate not found: ${params.originalCertificateId}`);
    const patient = patients.find((p) => p.id === original.patientId);
    const consultation = consultations.find((c) => c.id === original.consultationId);
    if (!patient || !consultation) {
      throw new Error('Linked patient and consultation could not be resolved.');
    }

    const nowIso = new Date().toISOString();
    // Pre-build a provisional candidate to render deterministic PDF bytes first
    const storageAdapter = getDocumentStorageAdapter();
    const docId = `doc_cert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const provisionalPair = createReplacementCertificateHelper({
      original,
      existingCertificates: medicalCertificates,
      actor,
      patient,
      consultation,
      replacementReason: params.replacementReason,
      issueDate: params.issueDate,
      validFrom: params.validFrom,
      validUntil: params.validUntil,
      leaveFromDate: params.leaveFromDate,
      leaveToDate: params.leaveToDate,
      clinicalStatements: params.clinicalStatements,
      restrictionsOrNotes: params.restrictionsOrNotes,
      patientPortalSummary: params.patientPortalSummary,
      documentId: docId,
      storageObjectKey: 'pending-upload',
      storageProvider: storageAdapter.providerId,
      pdfSha256: '0'.repeat(64),
      pdfFileSizeBytes: 1,
      nowIso,
    });

    const sanitizedFilename = `${provisionalPair.replacement.certificateReference}.pdf`;
    const storageObjectKey = buildSafeStorageObjectKey({
      clinicId: CLINIC_ID,
      patientId: patient.id,
      documentId: docId,
      sanitizedFilename,
    });

    const pdfBytes = generateCertificatePdfBytes(provisionalPair.replacement);
    const pdfSha256 = await computeBinarySha256Hex(pdfBytes);

    // Upload replacement PDF binary to private storage BEFORE mutating Firestore state
    await storageAdapter.uploadObject({
      storageObjectKey,
      bytes: pdfBytes,
      mimeType: 'application/pdf',
      sha256Checksum: pdfSha256,
      patientId: patient.id,
      documentId: docId,
    });

    const replacementCert: MedicalCertificateRecord = {
      ...provisionalPair.replacement,
      documentId: docId,
      storageObjectKey,
      storageProvider: storageAdapter.providerId,
      pdfSha256,
      pdfFileSizeBytes: pdfBytes.byteLength,
    };
    const updatedOriginal: MedicalCertificateRecord = provisionalPair.updatedOriginal;

    const codeHash = await hashVerificationCode(replacementCert.verificationCode);
    const replacementVerification = buildCertificateVerificationRecord(
      replacementCert,
      codeHash,
      nowIso
    );

    const patientDocument: PatientDocumentRecord = {
      id: docId,
      patientId: patient.id,
      patientCode: patient.patientId,
      patientName: patient.name,
      consultationId: consultation.id,
      category: 'Medical Certificate',
      originalFilename: sanitizedFilename,
      sanitizedFilename,
      mimeType: 'application/pdf',
      fileSizeBytes: pdfBytes.byteLength,
      uploadedAt: nowIso,
      uploadedByUid: actor.uid,
      uploadedByName: actor.name,
      uploadedByRole: 'Doctor',
      storageProvider: storageAdapter.providerId,
      storageObjectKey,
      sha256Checksum: pdfSha256,
      accessClassification: 'Patient Portal Approved',
      status: 'Active',
      patientApproved: true,
      patientApprovedAt: nowIso,
      patientApprovedByUid: actor.uid,
      patientApprovedByName: actor.name,
      notes: `Replacement v${replacementCert.versionNumber} (${replacementCert.certificateReference}) for ${original.certificateReference}.`,
      updatedAt: nowIso,
      updatedByUid: actor.uid,
      updatedByName: actor.name,
    };

    const documentAuditEvent = buildDocumentAuditEvent({
      id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      documentId: patientDocument.id,
      patientId: patient.id,
      patientCode: patient.patientId,
      patientName: patient.name,
      action: 'upload_success',
      actorUid: actor.uid,
      actorName: actor.name,
      actorRole: 'Doctor',
      timestamp: nowIso,
      outcome: 'Success',
      storageObjectKey,
      sha256Verified: true,
      details: `Issued replacement certificate PDF ${replacementCert.certificateReference} superseding ${original.certificateReference}.`,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await replaceCertificateWithVerificationInFirestore({
        originalId: updatedOriginal.id,
        originalUpdates: {
          supersededByCertificateId: updatedOriginal.supersededByCertificateId,
          supersededByReference: updatedOriginal.supersededByReference,
          history: updatedOriginal.history,
          updatedAt: updatedOriginal.updatedAt,
          updatedByUid: updatedOriginal.updatedByUid,
          updatedByName: updatedOriginal.updatedByName,
        },
        originalVerificationReference: updatedOriginal.certificateReference,
        originalVerificationUpdates: {
          validityStatus: 'Superseded',
          supersededByReference: replacementCert.certificateReference,
          updatedAt: nowIso,
        },
        replacement: replacementCert,
        replacementVerification,
        patientDocument,
        documentAuditEvent,
      });
      if (!ok) {
        throw new Error('Failed to atomically replace medical certificate in Firestore.');
      }
    }

    setMedicalCertificates((prev) => [
      replacementCert,
      ...prev.map((c) => (c.id === updatedOriginal.id ? updatedOriginal : c)),
    ]);
    setCertificateVerifications((prev) => [
      replacementVerification,
      ...prev
        .filter((v) => v.id !== replacementVerification.id)
        .map((v) =>
          v.id === updatedOriginal.certificateReference
            ? {
                ...v,
                validityStatus: 'Superseded' as const,
                supersededByReference: replacementCert.certificateReference,
                updatedAt: nowIso,
              }
            : v
        ),
    ]);
    setPatientDocumentsRaw((prev) => [patientDocument, ...prev]);
    setPatientDocumentEventsRaw((prev) => [documentAuditEvent, ...prev]);

    await logAction(
      'CERTIFICATE_REPLACED',
      'MedicalCertificates',
      `Issued replacement ${replacementCert.certificateReference} (v${replacementCert.versionNumber}) superseding ${updatedOriginal.certificateReference}: ${params.replacementReason.trim()}`,
      actor.name,
      { targetId: replacementCert.id }
    );

    const patUid = resolvePatientPortalUidForCertificate(patient);
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: patient.id,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'Updated Medical Certificate Issued',
      message: `Certificate ${replacementCert.certificateReference} replaces previous certificate ${updatedOriginal.certificateReference}.`,
      type: 'certificate_replaced',
      category: 'medical_certificates',
      relatedRecordId: replacementCert.id,
      actionModule: 'medicalCertificates',
      dedupKey: `cert-rep-${replacementCert.id}`,
    }).catch(() => {});

    return { original: updatedOriginal, replacement: replacementCert };
  };

  const revokeIssuedCertificate: DataContextType['revokeIssuedCertificate'] = async ({
    certificateId,
    revocationReason,
  }) => {
    assertOnlineForLiveWrite('revoke issued medical certificate');
    const actor = buildCertificateStaffActor();
    if (!canDoctorApproveOrIssueCertificate(actor)) {
      await logAccessDenied(
        'MedicalCertificates',
        'Blocked non-Doctor attempt to revoke medical certificate',
        certificateId
      );
      throw new Error(
        'Access denied: only an active licensed Doctor may revoke an issued clinical certificate.'
      );
    }

    const existing = medicalCertificates.find((c) => c.id === certificateId);
    if (!existing) throw new Error(`Certificate not found: ${certificateId}`);

    const revoked = revokeCertificateHelper({
      certificate: existing,
      actor,
      revocationReason,
    });

    const linkedDoc = revoked.documentId
      ? patientDocumentsRaw.find((d) => d.id === revoked.documentId)
      : undefined;
    const nowIso = revoked.updatedAt;
    const docArchiveUpdates: Partial<PatientDocumentRecord> | undefined = linkedDoc
      ? {
          status: 'Archived',
          patientApproved: false,
          archivedAt: nowIso,
          archivedByUid: actor.uid,
          archivedByName: actor.name,
          archiveReason: `Certificate revoked: ${revocationReason.trim()}`.slice(0, 250),
          updatedAt: nowIso,
          updatedByUid: actor.uid,
          updatedByName: actor.name,
        }
      : undefined;
    const docAuditEvent = linkedDoc
      ? buildDocumentAuditEvent({
          id: `docevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          documentId: linkedDoc.id,
          patientId: linkedDoc.patientId,
          patientCode: linkedDoc.patientCode,
          patientName: linkedDoc.patientName,
          action: 'archived',
          actorUid: actor.uid,
          actorName: actor.name,
          actorRole: 'Doctor',
          timestamp: nowIso,
          outcome: 'Success',
          storageObjectKey: linkedDoc.storageObjectKey,
          details: `Archived PDF linked to revoked certificate ${revoked.certificateReference}.`,
        })
      : undefined;

    if (firebaseUser && !isDemoMode) {
      const ok = await revokeCertificateWithVerificationInFirestore({
        certificateId: revoked.id,
        certificateUpdates: {
          status: revoked.status,
          revokedAt: revoked.revokedAt,
          revokedByUid: revoked.revokedByUid,
          revokedByName: revoked.revokedByName,
          revocationReason: revoked.revocationReason,
          history: revoked.history,
          updatedAt: revoked.updatedAt,
          updatedByUid: revoked.updatedByUid,
          updatedByName: revoked.updatedByName,
        },
        verificationReference: revoked.certificateReference,
        verificationUpdates: {
          validityStatus: 'Revoked',
          revoked: true,
          revokedAt: revoked.revokedAt,
          updatedAt: revoked.updatedAt,
        },
        linkedDocumentId: linkedDoc?.id,
        documentArchiveUpdates: docArchiveUpdates,
        documentAuditEvent: docAuditEvent,
      });
      if (!ok) {
        throw new Error('Failed to atomically revoke certificate in Firestore.');
      }
    }

    setMedicalCertificates((prev) => prev.map((c) => (c.id === revoked.id ? revoked : c)));
    setCertificateVerifications((prev) =>
      prev.map((v) =>
        v.id === revoked.certificateReference
          ? {
              ...v,
              validityStatus: 'Revoked' as const,
              revoked: true,
              revokedAt: revoked.revokedAt,
              updatedAt: revoked.updatedAt,
            }
          : v
      )
    );
    if (linkedDoc && docArchiveUpdates) {
      setPatientDocumentsRaw((prev) =>
        prev.map((d) => (d.id === linkedDoc.id ? { ...d, ...docArchiveUpdates } : d))
      );
    }
    if (docAuditEvent) {
      setPatientDocumentEventsRaw((prev) => [docAuditEvent, ...prev]);
    }

    await logAction(
      'CERTIFICATE_REVOKED',
      'MedicalCertificates',
      `Revoked certificate ${revoked.certificateReference}: ${revocationReason.trim()}`,
      actor.name,
      { targetId: revoked.id }
    );

    const pat = patients.find((p) => p.id === revoked.patientId);
    const patUid = pat ? resolvePatientPortalUidForCertificate(pat) : undefined;
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: revoked.patientId,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'Medical Certificate Revoked',
      message: `Certificate ${revoked.certificateReference} was revoked on ${revoked.issueDate}.`,
      type: 'certificate_revoked',
      category: 'medical_certificates',
      relatedRecordId: revoked.id,
      actionModule: 'medicalCertificates',
      dedupKey: `cert-rev-${revoked.id}`,
    }).catch(() => {});

    return revoked;
  };

  const downloadCertificatePdf: DataContextType['downloadCertificatePdf'] = async (
    certificateId
  ) => {
    const record = isPatientSession
      ? patientScopedCertificates.find((c) => c.id === certificateId)
      : medicalCertificates.find((c) => c.id === certificateId);

    if (!record) {
      throw new Error('Access denied or certificate not found.');
    }

    if (isPatientSession) {
      const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
      const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
      if (!canPatientViewCertificate(record, pid, pCode) || record.status !== 'Issued') {
        throw new Error(
          'Access denied: only active issued certificates belonging to your record can be downloaded.'
        );
      }
    } else {
      const actor = buildCertificateStaffActor();
      if (!canActorViewCertificateRecord(actor, record)) {
        await logAccessDenied(
          'MedicalCertificates',
          `Blocked unauthorized certificate PDF download (${record.id}) for role ${actor.role}`,
          record.id
        );
        throw new Error('Access denied: you are not authorized to download this certificate.');
      }
      if (record.status !== 'Issued') {
        throw new Error(
          `Only final Issued certificates can be downloaded as official PDFs (current status: ${record.status}).`
        );
      }
    }

    if (record.documentId) {
      const result = await downloadPatientDocument(record.documentId);
      return {
        bytes: result.bytes,
        filename: result.filename,
        mimeType: result.mimeType,
        sha256Verified: result.sha256Verified,
      };
    }

    // Seeded demo-only fallback when viewing initial sample issued certificate without R2 backend
    if ((isDemoMode || isDemoPatient) && !firebaseUser) {
      const demoBytes = generateCertificatePdfBytes(record);
      return {
        bytes: demoBytes,
        filename: `${record.certificateReference}.pdf`,
        mimeType: 'application/pdf',
        sha256Verified: true,
      };
    }

    throw new Error(
      'Private PDF file reference is missing for this certificate. Live PDF download aborted safely.'
    );
  };

  const verifyCertificateReference: DataContextType['verifyCertificateReference'] = async ({
    certificateReference,
    verificationCode,
  }) => {
    const actorKey = isPatientSession
      ? patientAccount?.uid || firebaseUser?.uid || 'patient'
      : currentUser?.id || firebaseUser?.uid || 'staff';
    checkVerificationThrottle(actorKey);

    const cleanRef = certificateReference.trim().toUpperCase();
    let verificationRecord: CertificateVerificationRecord | null = null;
    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      verificationRecord = await getCertificateVerificationFromFirestore(cleanRef);
    } else {
      verificationRecord =
        certificateVerifications.find(
          (v) => v.certificateReference.toUpperCase() === cleanRef
        ) || null;
    }

    return verifyCertificateLookup({
      certificateReference: cleanRef,
      verificationCode,
      verificationRecord,
      todayStr: getClinicToday(),
    });
  };

  // --- Phase 44: Medical History Import, External Records & Reconciliation ---

  const intakeExternalRecord: DataContextType['intakeExternalRecord'] = async (params) => {
    const isPatient = isPatientSession;
    let actorUid = '';
    let actorName = '';
    let actorRole: StaffRole | 'Patient' = 'Patient';
    let actorBranchId = '';

    if (isPatient) {
      actorUid = patientAccount?.uid || firebaseUser?.uid || 'patient-unknown';
      actorName = myPatientRecord?.name || patientAccount?.name || 'Patient';
      actorRole = 'Patient';
      const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
      if (!pid || pid !== params.patientId) {
        throw new Error('Access denied: patients may only upload external records to their own profile.');
      }
      actorBranchId = (myPatientRecord as any)?.branchId || branches[0]?.id || 'branch-1';
    } else {
      if (!currentUser) throw new Error('Unauthenticated staff session.');
      if (currentUser.role === 'Pharmacist' || currentUser.role === 'Accountant') {
        throw new Error(`Access denied: role ${currentUser.role} is not permitted to register external records.`);
      }
      actorUid = currentUser.id || firebaseUser?.uid || 'staff-unknown';
      actorName = currentUser.name || 'Clinic Staff';
      actorRole = currentUser.role;
      actorBranchId = currentUser.branchId || branches[0]?.id || 'branch-1';
    }

    const patient = patients.find((p) => p.id === params.patientId) || myPatientRecord;
    if (!patient) throw new Error('Patient record not found.');

    const fileValidation = validateExternalRecordFile(params.file);
    if (!fileValidation.valid) {
      throw new Error(fileValidation.error || 'Invalid external document file.');
    }

    const fileBytes = params.file.data instanceof Uint8Array ? params.file.data : new Uint8Array(params.file.data);
    const sha256 = await computeBinarySha256Hex(fileBytes);

    const duplicateCheck = detectDuplicateExternalRecord(externalMedicalRecords, {
      patientId: patient.id,
      fileSha256: sha256,
      documentDate: params.documentDate,
      sourceOrganization: params.sourceOrganization,
      category: params.category,
    });
    if (duplicateCheck.isDuplicate) {
      throw new Error(duplicateCheck.message || 'Duplicate external record detected.');
    }

    const refSequence = externalMedicalRecords.length + 1;
    const recordReference = generateExternalRecordReference(refSequence);
    const storageKey = buildExternalRecordStorageKey(
      CLINIC_ID,
      patient.id,
      recordReference,
      params.file.name
    );

    const storageAdapter = getDocumentStorageAdapter();
    await storageAdapter.uploadObject({
      storageObjectKey: storageKey,
      bytes: fileBytes,
      mimeType: params.file.type,
      sha256Checksum: sha256,
      documentId: recordReference,
      patientId: patient.id,
    });

    const nowIso = new Date().toISOString();
    const branchName =
      branches.find((b) => b.id === ((patient as any).branchId || actorBranchId))?.name ||
      clinicSettings.clinicName ||
      'SmartCare Clinic';

    const record: ExternalMedicalRecord = {
      id: `ext_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      recordReference,
      patientId: patient.id,
      patientCode: patient.patientId,
      patientName: patient.name,
      patientDob: (patient as any).dob || '1990-01-01',
      patientGender: patient.gender,
      branchId: (patient as any).branchId || actorBranchId,
      branchName,
      category: params.category,
      sourceOrganization: params.sourceOrganization.trim(),
      facilityType: params.facilityType,
      documentDate: params.documentDate,
      uploadDate: nowIso,
      uploadedByUid: actorUid,
      uploadedByName: actorName,
      uploadedByRole: actorRole,
      intakeMethod: isPatient ? 'Patient Portal Upload' : 'Staff Registration',
      consentMethod: isPatient ? 'Patient Portal Direct Upload' : params.consentMethod,
      intakeNotes: params.intakeNotes?.trim() || undefined,
      fileName: params.file.name,
      fileMimeType: params.file.type,
      fileSizeBytes: params.file.size,
      storageObjectKey: storageKey,
      storageProvider: isDemoMode || isDemoPatient || !firebaseUser ? 'demo_memory_only' : 'cloudflare_r2_presigned',
      fileSha256: sha256,
      status: 'Received',
      history: [
        buildExternalRecordHistoryEntry(
          isPatient ? 'Portal Upload' : 'Intake',
          undefined,
          'Received',
          { uid: actorUid, name: actorName, role: actorRole },
          isPatient
            ? 'External record uploaded by patient via Patient Portal.'
            : `Intake registered at clinic desk. Consent: ${params.consentMethod}.`
        ),
      ],
      idempotencyKey: params.idempotencyKey,
      createdAt: nowIso,
      createdByUid: actorUid,
      updatedAt: nowIso,
      updatedByUid: actorUid,
    };

    const intakeValidation = validateExternalRecordIntake(record);
    if (!intakeValidation.valid) {
      throw new Error(`External record intake validation failed: ${intakeValidation.errors.join(', ')}`);
    }

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await createExternalRecordInFirestore(record);
      if (!ok) {
        throw new Error('Failed to persist external medical record in Firestore.');
      }
    }

    setExternalMedicalRecords((prev) => [record, ...prev]);
    if (isPatient) {
      setPatientScopedExternalRecordsRaw((prev) => [record, ...prev]);
    }

    await logAction(
      'EXTERNAL_RECORD_REGISTERED',
      'ExternalRecords',
      `Registered external record ${record.recordReference} (${record.category}) from ${record.sourceOrganization} for ${record.patientName}.`,
      actorName,
      { targetId: record.id }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor'],
      title: 'External Medical Record Uploaded',
      message: `External record ${record.recordReference} (${record.category}) received for patient ${record.patientName} (${record.sourceOrganization}).`,
      type: 'external_record_uploaded',
      category: 'external_records',
      relatedRecordId: record.id,
      actionModule: 'externalRecords',
      dedupKey: `ext-up-${record.id}`,
    }).catch(() => {});

    return record;
  };

  const claimExternalRecordReview: DataContextType['claimExternalRecordReview'] = async (recordId) => {
    if (!currentUser) throw new Error('Unauthenticated staff session.');
    if (currentUser.role !== 'Doctor' && currentUser.role !== 'Admin') {
      throw new Error('Access denied: only authorized doctors or administrators can claim external records for review.');
    }

    const existing = externalMedicalRecords.find((r) => r.id === recordId);
    if (!existing) throw new Error('External record not found.');

    const doctorActor = {
      uid: currentUser.id || firebaseUser?.uid || 'doctor-unknown',
      name: currentUser.name || 'Doctor',
      role: currentUser.role,
    };

    const { record: updated, error } = claimRecordForReviewHelper(existing, doctorActor);
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updateExternalRecordInFirestore(recordId, {
        status: updated.status,
        assignedDoctorUid: updated.assignedDoctorUid,
        assignedDoctorName: updated.assignedDoctorName,
        reviewClaimedAt: updated.reviewClaimedAt,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to update external record review status in Firestore.');
    }

    setExternalMedicalRecords((prev) => prev.map((r) => (r.id === recordId ? updated : r)));

    await logAction(
      'EXTERNAL_RECORD_CLAIMED',
      'ExternalRecords',
      `Dr. ${doctorActor.name} claimed external record ${updated.recordReference} for clinical review.`,
      doctorActor.name,
      { targetId: recordId }
    );

    return updated;
  };

  const acceptExternalRecord: DataContextType['acceptExternalRecord'] = async (params) => {
    if (!currentUser) throw new Error('Unauthenticated staff session.');
    if (currentUser.role !== 'Doctor') {
      throw new Error('Access denied: only a licensed Doctor can perform clinical reconciliation and accept external records.');
    }

    const existing = externalMedicalRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error('External record not found.');

    const doctorActor = {
      uid: currentUser.id || firebaseUser?.uid || 'doctor-unknown',
      name: currentUser.name || 'Doctor',
      role: currentUser.role,
    };

    const input: DoctorAcceptanceInput = {
      summary: params.summary,
      clinicalInterpretation: params.clinicalInterpretation,
      reconciledDiagnoses: params.reconciledDiagnoses || [],
      reconciledMedications: params.reconciledMedications || [],
      findings: params.findings || [],
      releaseToPatientPortal: params.releaseToPatientPortal !== false,
      notes: params.notes,
    };

    const { record: updated, error } = acceptExternalRecordHelper(existing, doctorActor, input);
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updateExternalRecordInFirestore(params.recordId, {
        status: updated.status,
        reconciliation: updated.reconciliation,
        assignedDoctorUid: updated.assignedDoctorUid,
        assignedDoctorName: updated.assignedDoctorName,
        timelineBadgeLabel: updated.timelineBadgeLabel,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to persist external record acceptance in Firestore.');
    }

    setExternalMedicalRecords((prev) => prev.map((r) => (r.id === params.recordId ? updated : r)));

    await logAction(
      'EXTERNAL_RECORD_ACCEPTED',
      'ExternalRecords',
      `Dr. ${doctorActor.name} accepted external record ${updated.recordReference} into patient timeline.`,
      doctorActor.name,
      { targetId: params.recordId }
    );

    const pat = patients.find((p) => p.id === updated.patientId);
    const patUid = pat ? resolvePatientPortalUidForCertificate(pat) : undefined;
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: updated.patientId,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'External Medical Record Verified',
      message: `Your external record (${updated.recordReference} - ${updated.category}) was reviewed and verified by Dr. ${doctorActor.name}.`,
      type: 'external_record_accepted',
      category: 'external_records',
      relatedRecordId: updated.id,
      actionModule: 'externalRecords',
      dedupKey: `ext-acc-${updated.id}`,
    }).catch(() => {});

    return updated;
  };

  const rejectExternalRecord: DataContextType['rejectExternalRecord'] = async (params) => {
    if (!currentUser) throw new Error('Unauthenticated staff session.');
    if (currentUser.role !== 'Doctor' && currentUser.role !== 'Admin') {
      throw new Error('Access denied: only authorized doctors or administrators can reject external records.');
    }

    const existing = externalMedicalRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error('External record not found.');

    const doctorActor = {
      uid: currentUser.id || firebaseUser?.uid || 'doctor-unknown',
      name: currentUser.name || 'Doctor',
      role: currentUser.role,
    };

    const { record: updated, error } = rejectExternalRecordHelper(existing, doctorActor, params.rejectionReason);
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updateExternalRecordInFirestore(params.recordId, {
        status: updated.status,
        rejectionReason: updated.rejectionReason,
        assignedDoctorUid: updated.assignedDoctorUid,
        assignedDoctorName: updated.assignedDoctorName,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to persist external record rejection in Firestore.');
    }

    setExternalMedicalRecords((prev) => prev.map((r) => (r.id === params.recordId ? updated : r)));

    await logAction(
      'EXTERNAL_RECORD_REJECTED',
      'ExternalRecords',
      `Rejected external record ${updated.recordReference}: ${params.rejectionReason.trim()}`,
      doctorActor.name,
      { targetId: params.recordId }
    );

    const pat = patients.find((p) => p.id === updated.patientId);
    const patUid = pat ? resolvePatientPortalUidForCertificate(pat) : undefined;
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: updated.patientId,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'External Record Review Update',
      message: `Your external record submission (${updated.recordReference}) could not be accepted: ${params.rejectionReason.trim()}`,
      type: 'external_record_rejected',
      category: 'external_records',
      relatedRecordId: updated.id,
      actionModule: 'externalRecords',
      dedupKey: `ext-rej-${updated.id}`,
    }).catch(() => {});

    return updated;
  };

  const requestExternalRecordClarification: DataContextType['requestExternalRecordClarification'] = async (params) => {
    if (!currentUser) throw new Error('Unauthenticated staff session.');
    if (currentUser.role !== 'Doctor' && currentUser.role !== 'Admin') {
      throw new Error('Access denied: only authorized doctors or administrators can request clarification.');
    }

    const existing = externalMedicalRecords.find((r) => r.id === params.recordId);
    if (!existing) throw new Error('External record not found.');

    const doctorActor = {
      uid: currentUser.id || firebaseUser?.uid || 'doctor-unknown',
      name: currentUser.name || 'Doctor',
      role: currentUser.role,
    };

    const { record: updated, error } = requestClarificationHelper(existing, doctorActor, params.clarificationMessage);
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updateExternalRecordInFirestore(params.recordId, {
        status: updated.status,
        clarificationRequest: updated.clarificationRequest,
        assignedDoctorUid: updated.assignedDoctorUid,
        assignedDoctorName: updated.assignedDoctorName,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to update clarification request in Firestore.');
    }

    setExternalMedicalRecords((prev) => prev.map((r) => (r.id === params.recordId ? updated : r)));

    const pat = patients.find((p) => p.id === updated.patientId);
    const patUid = pat ? resolvePatientPortalUidForCertificate(pat) : undefined;
    createNotification({
      ...(patUid ? { recipientUid: patUid } : {}),
      recipientPatientId: updated.patientId,
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'Clarification Needed on External Record',
      message: `Clarification requested regarding your external record (${updated.recordReference}): ${params.clarificationMessage.trim()}`,
      type: 'external_record_clarification_requested',
      category: 'external_records',
      relatedRecordId: updated.id,
      actionModule: 'externalRecords',
      dedupKey: `ext-clar-${updated.id}`,
    }).catch(() => {});

    return updated;
  };

  const downloadExternalRecordDocument: DataContextType['downloadExternalRecordDocument'] = async (recordId) => {
    const pool = isPatientSession ? patientScopedExternalRecords : externalMedicalRecords;
    const record = pool.find((r) => r.id === recordId);
    if (!record) throw new Error('External record not found or access denied.');

    if (isPatientSession) {
      const pid = myPatientRecord?.id || patientAccount?.linkedPatientDocId || '';
      const pCode = myPatientRecord?.patientId || patientAccount?.linkedPatientId || '';
      const matchesPatient =
        (pid && record.patientId === pid) ||
        (pCode && record.patientCode === pCode) ||
        (patientAccount?.uid && record.uploadedByUid === patientAccount.uid);
      if (!matchesPatient) {
        throw new Error('Access denied: you may only download external records attached to your own medical record.');
      }
    } else {
      if (!currentUser) throw new Error('Unauthenticated staff session.');
      if (currentUser.role === 'Pharmacist' || currentUser.role === 'Accountant') {
        throw new Error(`Access denied: role ${currentUser.role} is not authorized to view external documents.`);
      }
    }

    const storageAdapter = getDocumentStorageAdapter();
    const bytes = await storageAdapter.downloadObject({
      storageObjectKey: record.storageObjectKey,
      documentId: record.recordReference,
      patientId: record.patientId,
    });

    const integrity = await verifyDownloadedBytesIntegrity(bytes, record.fileSha256);
    if (!integrity.valid) {
      throw new Error(`Document integrity check failed: SHA-256 hash does not match original registered checksum.`);
    }

    return {
      bytes,
      filename: record.fileName,
      mimeType: record.fileMimeType,
      sha256: record.fileSha256,
      sha256Verified: true,
    };
  };

  // =========================================================================
  // PHASE 45: PATIENT ALLERGIES & ADVERSE DRUG REACTION (ADR) MANAGEMENT
  // =========================================================================

  const createPatientAllergy: DataContextType['createPatientAllergy'] = async (params) => {
    assertOnlineForLiveWrite('record patient allergy');
    const nowIso = new Date().toISOString();
    let targetPatient: Patient | null = null;
    let actorUid = '';
    let actorName = '';
    let actorRole: StaffRole | 'Patient' = 'Receptionist';
    let resolvedStatus: AllergyVerificationStatus = 'Patient Reported';
    let resolvedSource: AllergyInfoSource = params.source || 'Patient Reported';
    let resolvedBranchId = activeBranchId || DEFAULT_BRANCH_ID;

    if (isPatientSession) {
      if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
        throw new Error('Access denied: verified linked patient portal session required.');
      }
      if (params.patientId && params.patientId !== myPatientRecord.id && params.patientId !== myPatientRecord.patientId) {
        throw new Error('Access denied: patients may only submit allergies for their own profile.');
      }
      targetPatient = myPatientRecord;
      actorUid = patientAccount.uid || firebaseUser?.uid || myPatientRecord.id;
      actorName = myPatientRecord.name;
      actorRole = 'Patient';
      resolvedStatus = 'Patient Reported';
      resolvedSource = 'Patient Reported';
      resolvedBranchId = myPatientRecord.branchId || DEFAULT_BRANCH_ID;
    } else {
      if (!currentUser || currentUser.role === 'Accountant') {
        await logAccessDenied('allergiesAdr', 'create', params.patientId, 'Unauthorized role for allergy recording.');
        throw new Error('Access denied: role cannot create patient allergy records.');
      }
      if (!params.patientId) {
        throw new Error('Patient ID is required to record an allergy.');
      }
      targetPatient =
        patients.find((p) => p.id === params.patientId || p.patientId === params.patientId) || null;
      if (!targetPatient) {
        throw new Error('Patient record not found.');
      }
      resolvedBranchId = targetPatient.branchId || activeBranchId || DEFAULT_BRANCH_ID;
      if (!canStaffAccessBranch(currentUser, resolvedBranchId)) {
        await logAccessDenied('allergiesAdr', 'create', targetPatient.id, 'Cross-branch access denied.');
        throw new Error('Branch access denied: you are not authorized to record allergies for this branch.');
      }
      actorUid = currentUser.id || firebaseUser?.uid || 'staff';
      actorName = currentUser.name;
      actorRole = currentUser.role;

      const requestedStatus = params.initialStatus;
      if (requestedStatus === 'Doctor Verified' || requestedStatus === 'Ruled Out') {
        if (currentUser.role !== 'Doctor') {
          await logAccessDenied('allergiesAdr', 'verify', targetPatient.id, `Role ${currentUser.role} attempted direct Doctor verification.`);
          throw new Error('Doctor authorization required: non-doctor staff cannot create clinically verified or ruled-out allergies.');
        }
        resolvedStatus = requestedStatus;
      } else if (requestedStatus) {
        resolvedStatus = requestedStatus;
      } else {
        resolvedStatus = resolvedSource === 'Patient Reported' ? 'Patient Reported' : 'Pending Doctor Review';
      }
    }

    const recordId = `alg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const allergyRef = generateAllergyReference(
      (isPatientSession ? patientScopedAllergiesRaw.length : patientAllergies.length) + 1
    );
    const isDirectDoctorVerify = resolvedStatus === 'Doctor Verified' && actorRole === 'Doctor';
    const doctorDisplayName = actorName.startsWith('Dr.') ? actorName : `Dr. ${actorName}`;

    const newRecord: PatientAllergyRecord = {
      id: recordId,
      allergyReference: allergyRef,
      patientId: targetPatient.id,
      patientCode: targetPatient.patientId,
      patientName: targetPatient.name,
      substance: params.substance.trim(),
      ...(params.activeIngredients && params.activeIngredients.length > 0
        ? { activeIngredients: params.activeIngredients.map((i) => i.trim()).filter(Boolean) }
        : {}),
      category: params.category,
      reportedReaction: params.reportedReaction.trim(),
      severity: params.severity,
      ...(params.dateFirstReported ? { dateFirstReported: params.dateFirstReported } : {}),
      source: resolvedSource,
      status: resolvedStatus,
      ...(isDirectDoctorVerify
        ? {
            verifiedByDoctorUid: actorUid,
            verifiedByDoctorName: doctorDisplayName,
            verifiedAt: nowIso,
            clinicalAssessment: params.clinicalNotes?.trim() || 'Clinically verified at entry.',
          }
        : {}),
      recordedByUid: actorUid,
      recordedByName: actorRole === 'Doctor' ? doctorDisplayName : actorName,
      recordedByRole: actorRole,
      ...(params.clinicalNotes?.trim() && actorRole !== 'Patient'
        ? { clinicalNotes: params.clinicalNotes.trim() }
        : {}),
      branchId: resolvedBranchId,
      history: [
        buildAllergyHistoryEntry(
          isDirectDoctorVerify ? 'Doctor Verified' : 'Created',
          undefined,
          resolvedStatus,
          {
            uid: actorUid,
            name: actorRole === 'Doctor' ? doctorDisplayName : actorName,
            role: actorRole,
          },
          actorRole === 'Patient'
            ? 'Submitted by patient via Patient Portal (requires doctor review).'
            : isDirectDoctorVerify
            ? 'Clinically verified by attending doctor upon recording.'
            : `Recorded by ${actorRole} (${resolvedSource}).`
        ),
      ],
      createdAt: nowIso,
      createdByUid: actorUid,
      updatedAt: nowIso,
      updatedByUid: actorUid,
    };

    const validation = validateAllergyRecord(newRecord);
    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid allergy record.');
    }

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await createPatientAllergyInFirestore(newRecord);
      if (!ok) {
        throw new Error('Failed to persist patient allergy record in Firestore.');
      }
    }

    if (isPatientSession) {
      setPatientScopedAllergiesRaw((prev) => [newRecord, ...prev]);
    } else {
      setPatientAllergies((prev) => [newRecord, ...prev]);
    }

    if (!isPatientSession) {
      await logAction(
        isDirectDoctorVerify ? 'ALLERGY_VERIFIED' : 'ALLERGY_RECORDED',
        'AllergiesAdr',
        `Recorded ${newRecord.status} allergy (${newRecord.substance} - ${newRecord.severity}) for ${targetPatient.name}.`,
        actorName,
        {
          targetId: newRecord.id,
          metadata: {
            patientId: targetPatient.id,
            status: newRecord.status,
            severity: newRecord.severity,
          },
        }
      );
    }

    if (resolvedStatus !== 'Doctor Verified') {
      createNotification({
        recipientRoles: ['Doctor'],
        recipientPatientId: targetPatient.id,
        title: 'Allergy Verification Pending',
        message: `${newRecord.substance} (${newRecord.severity}) reported for ${targetPatient.name} awaits doctor verification.`,
        type: 'allergy_verification_pending',
        category: 'clinical_safety',
        relatedRecordId: newRecord.id,
        actionModule: 'allergiesAdr',
        priority: newRecord.severity === 'Severe' ? 'high' : 'normal',
        dedupKey: `alg-pending-${newRecord.id}`,
      }).catch(() => {});
    }

    return newRecord;
  };

  const verifyPatientAllergy: DataContextType['verifyPatientAllergy'] = async (params) => {
    assertOnlineForLiveWrite('verify patient allergy');
    if (!currentUser || currentUser.role !== 'Doctor' || currentUser.status !== 'active') {
      await logAccessDenied('allergiesAdr', 'verify', params.allergyId, 'Only an active Doctor can verify patient allergies.');
      throw new Error('Doctor authorization required. Only an active physician can clinically verify patient allergies.');
    }

    const existing = patientAllergies.find((a) => a.id === params.allergyId);
    if (!existing) throw new Error('Allergy record not found.');
    if (!canStaffAccessBranch(currentUser, existing.branchId || DEFAULT_BRANCH_ID)) {
      await logAccessDenied('allergiesAdr', 'verify', existing.id, 'Cross-branch access denied.');
      throw new Error('Branch access denied.');
    }

    const { allergy: updated, error } = verifyAllergyHelper(
      existing,
      {
        uid: currentUser.id || firebaseUser?.uid || 'doctor',
        name: currentUser.name,
        role: currentUser.role,
      },
      params.clinicalAssessment,
      params.newSeverity
    );
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updatePatientAllergyInFirestore(updated.id, {
        status: updated.status,
        severity: updated.severity,
        verifiedByDoctorUid: updated.verifiedByDoctorUid,
        verifiedByDoctorName: updated.verifiedByDoctorName,
        verifiedAt: updated.verifiedAt,
        clinicalAssessment: updated.clinicalAssessment,
        ruledOutReason: undefined,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to save allergy verification in Firestore.');
    }

    setPatientAllergies((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

    await logAction(
      'ALLERGY_VERIFIED',
      'AllergiesAdr',
      `Verified allergy ${updated.allergyReference} (${updated.substance} - ${updated.severity}) for ${updated.patientName}.`,
      currentUser.name,
      { targetId: updated.id, metadata: { patientId: updated.patientId, severity: updated.severity } }
    );

    const pat = patients.find((p) => p.id === updated.patientId);
    if (pat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        'Allergy Record Verified',
        `Your recorded allergy (${updated.substance}) has been clinically verified by ${updated.verifiedByDoctorName}.`
      );
      createNotification({
        recipientUid: pat.portalUid,
        recipientPatientId: pat.id,
        title: safeMsg.title,
        message: safeMsg.message,
        type: 'allergy_verified',
        category: 'clinical_safety',
        relatedRecordId: updated.id,
        dedupKey: `alg-ver-${updated.id}-${updated.updatedAt}`,
      }).catch(() => {});
    }

    return updated;
  };

  const ruleOutPatientAllergy: DataContextType['ruleOutPatientAllergy'] = async (params) => {
    assertOnlineForLiveWrite('rule out patient allergy');
    if (!currentUser || currentUser.role !== 'Doctor' || currentUser.status !== 'active') {
      await logAccessDenied('allergiesAdr', 'verify', params.allergyId, 'Only an active Doctor can rule out allergies.');
      throw new Error('Doctor authorization required. Only an active physician can rule out an allergy.');
    }

    const existing = patientAllergies.find((a) => a.id === params.allergyId);
    if (!existing) throw new Error('Allergy record not found.');
    if (!canStaffAccessBranch(currentUser, existing.branchId || DEFAULT_BRANCH_ID)) {
      await logAccessDenied('allergiesAdr', 'verify', existing.id, 'Cross-branch access denied.');
      throw new Error('Branch access denied.');
    }

    const { allergy: updated, error } = ruleOutAllergyHelper(
      existing,
      {
        uid: currentUser.id || firebaseUser?.uid || 'doctor',
        name: currentUser.name,
        role: currentUser.role,
      },
      params.ruledOutReason
    );
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updatePatientAllergyInFirestore(updated.id, {
        status: updated.status,
        ruledOutReason: updated.ruledOutReason,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to save ruled-out status in Firestore.');
    }

    setPatientAllergies((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

    await logAction(
      'ALLERGY_RULED_OUT',
      'AllergiesAdr',
      `Ruled out allergy ${updated.allergyReference} (${updated.substance}) for ${updated.patientName}. Reason: ${params.ruledOutReason.trim()}`,
      currentUser.name,
      { targetId: updated.id, metadata: { patientId: updated.patientId } }
    );

    return updated;
  };

  const updatePatientAllergyStatus: DataContextType['updatePatientAllergyStatus'] = async (params) => {
    assertOnlineForLiveWrite('update allergy verification status');
    if (!currentUser || currentUser.role !== 'Doctor' || currentUser.status !== 'active') {
      await logAccessDenied('allergiesAdr', 'verify', params.allergyId, 'Only an active Doctor can change allergy verification status.');
      throw new Error('Doctor authorization required. Only an active physician can change clinical verification status.');
    }

    const existing = patientAllergies.find((a) => a.id === params.allergyId);
    if (!existing) throw new Error('Allergy record not found.');
    if (!canStaffAccessBranch(currentUser, existing.branchId || DEFAULT_BRANCH_ID)) {
      await logAccessDenied('allergiesAdr', 'verify', existing.id, 'Cross-branch access denied.');
      throw new Error('Branch access denied.');
    }

    if (params.newStatus === 'Doctor Verified') {
      return verifyPatientAllergy({
        allergyId: params.allergyId,
        clinicalAssessment: params.reason,
      });
    }
    if (params.newStatus === 'Ruled Out') {
      return ruleOutPatientAllergy({
        allergyId: params.allergyId,
        ruledOutReason: params.reason,
      });
    }

    const { allergy: updated, error } = updateAllergyStatusHelper(
      existing,
      {
        uid: currentUser.id || firebaseUser?.uid || 'doctor',
        name: currentUser.name,
        role: currentUser.role,
      },
      params.newStatus,
      params.reason
    );
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updatePatientAllergyInFirestore(updated.id, {
        status: updated.status,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to update allergy status in Firestore.');
    }

    setPatientAllergies((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

    await logAction(
      'ALLERGY_STATUS_CHANGED',
      'AllergiesAdr',
      `Updated allergy ${updated.allergyReference} (${updated.substance}) status from ${existing.status} to ${updated.status}.`,
      currentUser.name,
      { targetId: updated.id, metadata: { patientId: updated.patientId, newStatus: updated.status } }
    );

    return updated;
  };

  const amendPatientAllergy: DataContextType['amendPatientAllergy'] = async (params) => {
    assertOnlineForLiveWrite('amend patient allergy record');
    if (!currentUser || isPatientSession || currentUser.role === 'Accountant') {
      await logAccessDenied('allergiesAdr', 'edit', params.allergyId);
      throw new Error('Access denied: unauthorized to amend allergy records.');
    }

    const existing = patientAllergies.find((a) => a.id === params.allergyId);
    if (!existing) throw new Error('Allergy record not found.');

    if (
      (existing.status === 'Doctor Verified' || existing.status === 'Ruled Out') &&
      currentUser.role !== 'Doctor'
    ) {
      await logAccessDenied(
        'allergiesAdr',
        'edit',
        existing.id,
        `Role ${currentUser.role} attempted to modify doctor-verified allergy.`
      );
      throw new Error('Access denied: only an authorized Doctor can modify a Doctor-verified or Ruled Out allergy record.');
    }

    if (currentUser.role === 'Pharmacist' && existing.status === 'Doctor Verified') {
      await logAccessDenied('allergiesAdr', 'edit', existing.id, 'Pharmacist blocked from modifying doctor-verified allergy.');
      throw new Error('Access denied: pharmacists cannot modify doctor-verified allergies.');
    }

    const cleanReason = (params.reason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('An amendment reason (at least 3 characters) is required.');
    }

    const nowIso = new Date().toISOString();
    const actorUid = currentUser.id || firebaseUser?.uid || 'staff';
    const nextSeverity = params.severity || existing.severity;
    const nextReaction = params.reportedReaction?.trim() || existing.reportedReaction;
    const nextNotes = params.clinicalNotes !== undefined ? params.clinicalNotes.trim() : existing.clinicalNotes;

    const updated: PatientAllergyRecord = {
      ...existing,
      reportedReaction: nextReaction,
      severity: nextSeverity,
      clinicalNotes: nextNotes,
      updatedAt: nowIso,
      updatedByUid: actorUid,
      history: [
        ...existing.history,
        buildAllergyHistoryEntry(
          'Amended',
          existing.status,
          existing.status,
          { uid: actorUid, name: currentUser.name, role: currentUser.role },
          cleanReason,
          {
            previousSeverity: existing.severity,
            newSeverity: nextSeverity,
            clinicalNotes: nextNotes,
          }
        ),
      ],
    };

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await updatePatientAllergyInFirestore(updated.id, {
        reportedReaction: updated.reportedReaction,
        severity: updated.severity,
        clinicalNotes: updated.clinicalNotes,
        history: updated.history,
        updatedAt: updated.updatedAt,
        updatedByUid: updated.updatedByUid,
      });
      if (!ok) throw new Error('Failed to save allergy amendment in Firestore.');
    }

    setPatientAllergies((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

    await logAction(
      'ALLERGY_AMENDED',
      'AllergiesAdr',
      `Amended allergy ${updated.allergyReference} (${updated.substance}). Reason: ${cleanReason}`,
      currentUser.name,
      { targetId: updated.id, metadata: { patientId: updated.patientId } }
    );

    return updated;
  };

  const reportAdverseDrugReaction: DataContextType['reportAdverseDrugReaction'] = async (params) => {
    assertOnlineForLiveWrite('report adverse drug reaction');
    const nowIso = new Date().toISOString();
    let targetPatient: Patient | null = null;
    let actorUid = '';
    let actorName = '';
    let actorRole: StaffRole | 'Patient' = 'Doctor';
    let reportingSource: AdrReportingSource = 'Doctor';
    let resolvedBranchId = activeBranchId || DEFAULT_BRANCH_ID;

    if (isPatientSession) {
      if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
        throw new Error('Access denied: verified linked patient portal session required.');
      }
      if (params.patientId && params.patientId !== myPatientRecord.id && params.patientId !== myPatientRecord.patientId) {
        throw new Error('Access denied: patients may only report adverse reactions for their own record.');
      }
      targetPatient = myPatientRecord;
      actorUid = patientAccount.uid || firebaseUser?.uid || myPatientRecord.id;
      actorName = myPatientRecord.name;
      actorRole = 'Patient';
      reportingSource = 'Patient';
      resolvedBranchId = myPatientRecord.branchId || DEFAULT_BRANCH_ID;
    } else {
      if (!currentUser || currentUser.role === 'Accountant') {
        await logAccessDenied('allergiesAdr', 'create', params.patientId, 'Unauthorized role for ADR reporting.');
        throw new Error('Access denied: role cannot report adverse drug reactions.');
      }
      if (!params.patientId) {
        throw new Error('Patient ID is required to report an adverse drug reaction.');
      }
      targetPatient =
        patients.find((p) => p.id === params.patientId || p.patientId === params.patientId) || null;
      if (!targetPatient) throw new Error('Patient record not found.');
      resolvedBranchId = targetPatient.branchId || activeBranchId || DEFAULT_BRANCH_ID;
      if (!canStaffAccessBranch(currentUser, resolvedBranchId)) {
        await logAccessDenied('allergiesAdr', 'create', targetPatient.id, 'Cross-branch ADR reporting denied.');
        throw new Error('Branch access denied.');
      }
      actorUid = currentUser.id || firebaseUser?.uid || 'staff';
      actorName = currentUser.name;
      actorRole = currentUser.role;
      reportingSource =
        currentUser.role === 'Doctor'
          ? 'Doctor'
          : currentUser.role === 'Pharmacist'
          ? 'Pharmacist'
          : 'Nurse / Staff';
    }

    const adrId = `adr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const adrRef = generateAdrReference(
      (isPatientSession ? patientScopedAdrsRaw.length : adverseDrugReactions.length) + 1
    );

    const newAdr: AdverseDrugReactionRecord = {
      id: adrId,
      adrReference: adrRef,
      patientId: targetPatient.id,
      patientCode: targetPatient.patientId,
      patientName: targetPatient.name,
      suspectedMedicine: params.suspectedMedicine.trim(),
      ...(params.suspectedBatchNumber?.trim() ? { suspectedBatchNumber: params.suspectedBatchNumber.trim() } : {}),
      ...(params.prescriptionId ? { prescriptionId: params.prescriptionId } : {}),
      ...(params.prescriptionReference ? { prescriptionReference: params.prescriptionReference } : {}),
      ...(params.dispensingId ? { dispensingId: params.dispensingId } : {}),
      ...(params.dispensingReference ? { dispensingReference: params.dispensingReference } : {}),
      reactionDescription: params.reactionDescription.trim(),
      ...(params.reactionType ? { reactionType: params.reactionType } : {}),
      severity: params.severity,
      reportedOnsetDate: params.reportedOnsetDate,
      resolutionStatus: 'Reported',
      reportingSource,
      reportedByUid: actorUid,
      reportedByName: actorName,
      reportedByRole: actorRole,
      ...(params.clinicalNotes?.trim() && actorRole !== 'Patient'
        ? { clinicalNotes: params.clinicalNotes.trim() }
        : {}),
      convertedToVerifiedAllergy: false,
      branchId: resolvedBranchId,
      history: [
        buildAdrHistoryEntry(
          'Reported',
          undefined,
          'Reported',
          { uid: actorUid, name: actorName, role: actorRole },
          `Suspected ADR reported for ${params.suspectedMedicine.trim()} (${params.severity}).`
        ),
      ],
      createdAt: nowIso,
      createdByUid: actorUid,
      updatedAt: nowIso,
      updatedByUid: actorUid,
    };

    const validation = validateAdrRecord(newAdr);
    if (!validation.valid) {
      throw new Error(validation.errors[0] || 'Invalid ADR record.');
    }

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await createAdrInFirestore(newAdr);
      if (!ok) {
        throw new Error('Failed to save ADR report in Firestore.');
      }
    }

    if (isPatientSession) {
      setPatientScopedAdrsRaw((prev) => [newAdr, ...prev]);
    } else {
      setAdverseDrugReactions((prev) => [newAdr, ...prev]);
    }

    if (!isPatientSession) {
      await logAction(
        'ADR_REPORTED',
        'AllergiesAdr',
        `Reported ADR ${newAdr.adrReference} (${newAdr.suspectedMedicine} - ${newAdr.severity}) for ${targetPatient.name}.`,
        actorName,
        {
          targetId: newAdr.id,
          metadata: {
            patientId: targetPatient.id,
            severity: newAdr.severity,
            batch: newAdr.suspectedBatchNumber,
          },
        }
      );
    }

    createNotification({
      recipientRoles: ['Doctor', 'Admin'],
      recipientPatientId: targetPatient.id,
      title: `ADR Reported: ${newAdr.suspectedMedicine}`,
      message: `${newAdr.severity} suspected adverse drug reaction reported for ${targetPatient.name} (${newAdr.adrReference}) awaiting doctor clinical assessment.`,
      type: 'adr_reported',
      category: 'clinical_safety',
      relatedRecordId: newAdr.id,
      actionModule: 'allergiesAdr',
      priority: newAdr.severity === 'Severe' || newAdr.severity === 'Life-Threatening' ? 'high' : 'normal',
      dedupKey: `adr-rep-${newAdr.id}`,
    }).catch(() => {});

    return newAdr;
  };

  const reviewAdverseDrugReaction: DataContextType['reviewAdverseDrugReaction'] = async (params) => {
    assertOnlineForLiveWrite('review adverse drug reaction');
    if (!currentUser || currentUser.role !== 'Doctor' || currentUser.status !== 'active') {
      await logAccessDenied('allergiesAdr', 'verify', params.adrId, 'Only an active Doctor can confirm or close ADR reports.');
      throw new Error('Doctor authorization required. Only an active physician can confirm or assess ADR causality.');
    }

    const existing = adverseDrugReactions.find((r) => r.id === params.adrId);
    if (!existing) throw new Error('ADR record not found.');
    if (!canStaffAccessBranch(currentUser, existing.branchId || DEFAULT_BRANCH_ID)) {
      await logAccessDenied('allergiesAdr', 'verify', existing.id, 'Cross-branch access denied.');
      throw new Error('Branch access denied.');
    }

    const { adr: updatedAdr, newAllergy, error } = reviewAdrHelper(
      existing,
      {
        uid: currentUser.id || firebaseUser?.uid || 'doctor',
        name: currentUser.name,
        role: currentUser.role,
      },
      {
        status: params.status,
        causality: params.causality,
        clinicalNotes: params.clinicalNotes,
        convertToVerifiedAllergy: params.convertToVerifiedAllergy,
        allergySeverity: params.allergySeverity,
      }
    );
    if (error) throw new Error(error);

    if (firebaseUser && !isDemoMode && !isDemoPatient) {
      const ok = await confirmAdrWithAllergyInFirestore({
        adr: updatedAdr,
        newAllergy,
      });
      if (!ok) {
        throw new Error('Failed to save ADR clinical review in Firestore.');
      }
    }

    setAdverseDrugReactions((prev) => prev.map((r) => (r.id === updatedAdr.id ? updatedAdr : r)));
    if (newAllergy) {
      setPatientAllergies((prev) => [newAllergy, ...prev]);
    }

    await logAction(
      'ADR_REVIEWED',
      'AllergiesAdr',
      `Reviewed ADR ${updatedAdr.adrReference}: status=${updatedAdr.resolutionStatus}, causality=${updatedAdr.causalityAssessment}${newAllergy ? `, converted to verified allergy ${newAllergy.allergyReference}` : ''}.`,
      currentUser.name,
      {
        targetId: updatedAdr.id,
        metadata: {
          patientId: updatedAdr.patientId,
          status: updatedAdr.resolutionStatus,
          causality: updatedAdr.causalityAssessment,
          linkedAllergyId: newAllergy?.id,
        },
      }
    );

    const pat = patients.find((p) => p.id === updatedAdr.patientId);
    if (pat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        'Adverse Reaction Assessment Complete',
        `Your reported reaction to ${updatedAdr.suspectedMedicine} (${updatedAdr.adrReference}) has been reviewed (${updatedAdr.resolutionStatus}).`
      );
      createNotification({
        recipientUid: pat.portalUid,
        recipientPatientId: pat.id,
        title: safeMsg.title,
        message: safeMsg.message,
        type: 'adr_confirmed',
        category: 'clinical_safety',
        relatedRecordId: updatedAdr.id,
        dedupKey: `adr-rev-${updatedAdr.id}-${updatedAdr.updatedAt}`,
      }).catch(() => {});
    }

    return { adr: updatedAdr, newAllergy };
  };

  const checkPrescriptionAllergiesForPatient = useCallback(
    (patientId: string, medicineNames: string[]): AllergyCheckResult => {
      const targetPat = patients.find((p) => p.id === patientId || p.patientId === patientId);
      const patAllergies = patientAllergies.filter(
        (a) =>
          a.patientId === patientId ||
          (targetPat && (a.patientId === targetPat.id || a.patientCode === targetPat.patientId))
      );
      return checkPrescriptionAllergies(
        medicineNames.map((name) => ({ name })),
        patAllergies
      );
    },
    [patients, patientAllergies]
  );

  // =========================================================================
  // PHASE 46: CHRONIC DISEASE REGISTRY & LONGITUDINAL PATIENT MONITORING
  // =========================================================================

  const buildChronicActor = (): ChronicCareActor => ({
    uid: firebaseUser?.uid || currentUser?.uid || currentUser?.id || 'staff',
    name: currentUser?.name || 'Clinic Staff',
    role: currentUser?.role || 'Receptionist',
    status: currentUser?.status || 'active',
    branchId: currentUser?.branchId,
    branchIds: currentUser?.branchIds,
  });

  const dispatchChronicPatientNotification = (params: {
    patientId: string;
    type:
      | 'chronic_review_scheduled'
      | 'chronic_review_upcoming'
      | 'chronic_review_missed'
      | 'chronic_plan_updated';
    relatedRecordId: string;
    referenceLabel: string;
    scheduledDate?: string;
  }) => {
    const pat = patients.find((p) => p.id === params.patientId || p.patientId === params.patientId);
    if (!pat?.portalUid) return;
    const prefs = patientCommPreferencesList.find(
      (pr) => pr.patientUid === pat.portalUid || pr.patientDocId === pat.id
    );
    const consentWithdrawn = patientConsents.some(
      (c) =>
        (c.patientUid === pat.portalUid || c.patientDocId === pat.id) &&
        c.purpose === 'appointment_followup_reminders' &&
        c.status === 'Withdrawn'
    );
    const reminderChannelAllowed =
      !consentWithdrawn &&
      (prefs
        ? params.type === 'chronic_plan_updated'
          ? prefs.followUpReminders !== false
          : prefs.followUpReminders !== false && prefs.appointmentReminders !== false
        : true);
    if (!reminderChannelAllowed) return;

    const built = buildChronicCareNotification({
      type: params.type,
      recipientUid: pat.portalUid,
      recipientPatientId: pat.id,
      relatedRecordId: params.relatedRecordId,
      referenceLabel: params.referenceLabel,
      scheduledDate: params.scheduledDate,
      createdByUid: firebaseUser?.uid || currentUser?.id,
    });
    createNotification({
      recipientUid: built.recipientUid,
      recipientPatientId: built.recipientPatientId,
      recipientRoles: [],
      title: built.title,
      message: built.message,
      type: built.type,
      category: 'chronic_care',
      relatedRecordId: built.relatedRecordId,
      actionModule: 'chronicDisease',
      dedupKey: built.dedupKey,
      priority: built.priority,
    }).catch(() => {});
  };

  const createChronicCondition: DataContextType['createChronicCondition'] = async (params) => {
    assertOnlineForLiveWrite('register chronic condition');
    const actor = buildChronicActor();
    const patient = patients.find(
      (p) => p.id === params.patientId || p.patientId === params.patientId
    );
    if (!patient) {
      throw new Error('Selected patient could not be found.');
    }
    const year = new Date().getFullYear();
    const ref = formatChronicConditionReference(chronicConditions.length + 1, year);
    let created: ChronicConditionRecord;
    try {
      created = createChronicConditionHelper({
        actor,
        conditionReference: ref,
        patient,
        conditionName: params.conditionName,
        category: params.category,
        diagnosisReference: params.diagnosisReference,
        consultationId: params.consultationId,
        dateRecorded: params.dateRecorded,
        clinicalNotes: params.clinicalNotes,
        reviewDate: params.reviewDate,
        branchId: patient.branchId || activeBranchId,
        confirmImmediately: params.confirmImmediately,
        releaseToPatientPortal: params.releaseToPatientPortal,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Only an authorized Doctor')) {
        await logAccessDenied('chronicDisease', 'confirm_chronic_condition', patient.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await createChronicConditionInFirestore(created);
      if (!ok) {
        throw new Error('Failed to save chronic condition record to Firestore.');
      }
      reportConnectivitySuccess();
    }
    setChronicConditions((prev) => [created, ...prev]);

    await logAction(
      'CREATE_CHRONIC_CONDITION',
      'chronicDisease',
      `Registered chronic condition ${created.conditionReference} (${created.status}) for ${patient.patientId}.`,
      actor.name,
      { targetId: created.id }
    );
    return created;
  };

  const confirmChronicCondition: DataContextType['confirmChronicCondition'] = async (params) => {
    assertOnlineForLiveWrite('confirm chronic condition');
    const actor = buildChronicActor();
    const existing = chronicConditions.find((c) => c.id === params.conditionId);
    if (!existing) throw new Error('Chronic condition record not found.');

    let updated: ChronicConditionRecord;
    try {
      updated = confirmChronicConditionHelper({
        actor,
        record: existing,
        diagnosisReference: params.diagnosisReference,
        clinicalNotes: params.clinicalNotes,
        reviewDate: params.reviewDate,
        nextStatus: params.nextStatus,
        releaseToPatientPortal: params.releaseToPatientPortal,
        reason: params.reason,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'confirm_chronic_condition', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateChronicConditionInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to confirm chronic condition in Firestore.');
      reportConnectivitySuccess();
    }
    setChronicConditions((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    await logAction(
      'CONFIRM_CHRONIC_CONDITION',
      'chronicDisease',
      `Doctor confirmed ${updated.conditionReference} (${updated.status}).`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const updateChronicCondition: DataContextType['updateChronicCondition'] = async (params) => {
    assertOnlineForLiveWrite('update chronic condition');
    const actor = buildChronicActor();
    const existing = chronicConditions.find((c) => c.id === params.conditionId);
    if (!existing) throw new Error('Chronic condition record not found.');

    let updated: ChronicConditionRecord;
    try {
      updated = updateChronicConditionHelper({
        actor,
        record: existing,
        status: params.status,
        diagnosisReference: params.diagnosisReference,
        clinicalNotes: params.clinicalNotes,
        reviewDate: params.reviewDate,
        releaseToPatientPortal: params.releaseToPatientPortal,
        reason: params.reason,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'update_chronic_condition', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateChronicConditionInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to update chronic condition in Firestore.');
      reportConnectivitySuccess();
    }
    setChronicConditions((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    await logAction(
      'UPDATE_CHRONIC_CONDITION',
      'chronicDisease',
      `Updated ${updated.conditionReference} (${updated.status}).`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const closeChronicCondition: DataContextType['closeChronicCondition'] = async (params) => {
    assertOnlineForLiveWrite('close chronic condition');
    const actor = buildChronicActor();
    const existing = chronicConditions.find((c) => c.id === params.conditionId);
    if (!existing) throw new Error('Chronic condition record not found.');

    let updated: ChronicConditionRecord;
    try {
      updated = closeChronicConditionHelper({
        actor,
        record: existing,
        reason: params.reason,
        clinicalNotes: params.clinicalNotes,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'close_chronic_condition', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateChronicConditionInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to close chronic condition in Firestore.');
      reportConnectivitySuccess();
    }
    setChronicConditions((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    await logAction(
      'CLOSE_CHRONIC_CONDITION',
      'chronicDisease',
      `Closed ${updated.conditionReference}: ${params.reason}`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const createMonitoringPlan: DataContextType['createMonitoringPlan'] = async (params) => {
    assertOnlineForLiveWrite('create monitoring plan');
    const actor = buildChronicActor();
    const condition = chronicConditions.find((c) => c.id === params.conditionId);
    if (!condition) throw new Error('Linked chronic condition record not found.');
    const linkedCarePlan = params.linkedCarePlanId
      ? carePlans.find((cp) => cp.id === params.linkedCarePlanId)
      : undefined;

    const ref = formatMonitoringPlanReference(monitoringPlans.length + 1, new Date().getFullYear());
    let created: DoctorMonitoringPlanRecord;
    try {
      created = createMonitoringPlanHelper({
        actor,
        planReference: ref,
        condition,
        objectives: params.objectives,
        selectedMeasurements: params.selectedMeasurements,
        reviewFrequency: params.reviewFrequency,
        plannedFollowUpDate: params.plannedFollowUpDate,
        doctorInstructions: params.doctorInstructions,
        linkedCarePlanId: linkedCarePlan?.id,
        linkedCarePlanNumber: linkedCarePlan?.carePlanNumber,
        approveImmediately: true,
        releaseToPatientPortal: params.releaseToPatientPortal,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'create_monitoring_plan', condition.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await createMonitoringPlanInFirestore(created);
      if (!ok) throw new Error('Failed to save monitoring plan in Firestore.');
      reportConnectivitySuccess();
    }
    setMonitoringPlans((prev) => [created, ...prev]);

    if (created.releaseToPatientPortal) {
      dispatchChronicPatientNotification({
        patientId: created.patientId,
        type: 'chronic_plan_updated',
        relatedRecordId: created.id,
        referenceLabel: created.planReference,
        scheduledDate: created.plannedFollowUpDate,
      });
    }

    await logAction(
      'CREATE_MONITORING_PLAN',
      'chronicDisease',
      `Created doctor monitoring plan ${created.planReference} for ${condition.conditionReference}.`,
      actor.name,
      { targetId: created.id }
    );
    return created;
  };

  const amendMonitoringPlan: DataContextType['amendMonitoringPlan'] = async (params) => {
    assertOnlineForLiveWrite('amend monitoring plan');
    const actor = buildChronicActor();
    const existing = monitoringPlans.find((p) => p.id === params.planId);
    if (!existing) throw new Error('Monitoring plan not found.');
    const linkedCarePlan =
      params.linkedCarePlanId !== undefined
        ? carePlans.find((cp) => cp.id === params.linkedCarePlanId)
        : undefined;

    let updated: DoctorMonitoringPlanRecord;
    try {
      updated = amendMonitoringPlanHelper({
        actor,
        plan: existing,
        objectives: params.objectives,
        selectedMeasurements: params.selectedMeasurements,
        reviewFrequency: params.reviewFrequency,
        plannedFollowUpDate: params.plannedFollowUpDate,
        doctorInstructions: params.doctorInstructions,
        linkedCarePlanId: params.linkedCarePlanId,
        linkedCarePlanNumber: linkedCarePlan?.carePlanNumber,
        releaseToPatientPortal: params.releaseToPatientPortal,
        reason: params.reason,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'amend_monitoring_plan', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateMonitoringPlanInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to update monitoring plan in Firestore.');
      reportConnectivitySuccess();
    }
    setMonitoringPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    if (updated.releaseToPatientPortal) {
      dispatchChronicPatientNotification({
        patientId: updated.patientId,
        type: 'chronic_plan_updated',
        relatedRecordId: updated.id,
        referenceLabel: updated.planReference,
        scheduledDate: updated.plannedFollowUpDate,
      });
    }

    await logAction(
      'AMEND_MONITORING_PLAN',
      'chronicDisease',
      `Amended monitoring plan ${updated.planReference} (v${updated.versionNumber}): ${params.reason}`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const scheduleChronicReview: DataContextType['scheduleChronicReview'] = async (params) => {
    assertOnlineForLiveWrite('schedule chronic review');
    const actor = buildChronicActor();
    const condition = chronicConditions.find((c) => c.id === params.conditionId);
    if (!condition) throw new Error('Linked chronic condition record not found.');

    const patient = patients.find(
      (p) => p.id === condition.patientId || p.patientId === condition.patientCode
    );
    const docSetting = doctors.find(
      (d) =>
        (params.doctorUid && (d.staffId === params.doctorUid || d.id === params.doctorUid)) ||
        d.name.trim().toLowerCase() === params.doctorName.trim().toLowerCase()
    );

    const ref = formatChronicReviewReference(chronicReviews.length + 1, new Date().getFullYear());

    // Pre-validate schedule rule before booking any linked OPD appointment so we never create orphan appointments on duplicate dates
    scheduleChronicReviewHelper({
      actor,
      reviewReference: ref,
      condition,
      monitoringPlanId: params.monitoringPlanId,
      doctorUid: params.doctorUid,
      doctorName: params.doctorName,
      scheduledDate: params.scheduledDate,
      scheduledTime: params.scheduledTime,
      releaseToPatientPortal: params.releaseToPatientPortal,
      existingReviews: chronicReviews,
      notes: params.notes,
    });

    let linkedAppointmentId: string | undefined;
    if (params.bookLinkedAppointment && patient && params.scheduledTime) {
      const booked = await bookAppointment({
        patientId: patient.id,
        patientName: patient.name,
        patientPhone: patient.phone,
        doctorId: docSetting?.id,
        doctorName: docSetting?.name || params.doctorName,
        department: params.department || docSetting?.department || 'General OPD',
        date: params.scheduledDate,
        time: params.scheduledTime,
        type: 'Follow-up',
        symptoms: `Chronic Care Monitoring Review (${condition.conditionReference})`,
        fee: docSetting?.consultationFee || clinicSettings.defaultConsultationFee || 400,
        bookingSource: 'Follow-up',
        branchId: condition.branchId || activeBranchId,
        idempotencyKey: `chr_rev_${condition.id}_${params.scheduledDate.replace(/-/g, '')}`,
      });
      linkedAppointmentId = booked.id;
    }

    const created = scheduleChronicReviewHelper({
      actor,
      reviewReference: ref,
      condition,
      monitoringPlanId: params.monitoringPlanId,
      doctorUid: params.doctorUid,
      doctorName: params.doctorName,
      scheduledDate: params.scheduledDate,
      scheduledTime: params.scheduledTime,
      appointmentId: linkedAppointmentId,
      releaseToPatientPortal: params.releaseToPatientPortal,
      existingReviews: chronicReviews,
      notes: params.notes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await createChronicReviewInFirestore(created);
      if (!ok) throw new Error('Failed to save chronic review schedule to Firestore.');
      reportConnectivitySuccess();
    }
    setChronicReviews((prev) => [created, ...prev]);

    dispatchChronicPatientNotification({
      patientId: created.patientId,
      type: 'chronic_review_scheduled',
      relatedRecordId: created.id,
      referenceLabel: created.reviewReference,
      scheduledDate: created.scheduledDate,
    });

    await logAction(
      'SCHEDULE_CHRONIC_REVIEW',
      'chronicDisease',
      `Scheduled chronic review ${created.reviewReference} for ${condition.conditionReference} on ${created.scheduledDate}.`,
      actor.name,
      { targetId: created.id }
    );
    return created;
  };

  const transitionChronicReview: DataContextType['transitionChronicReview'] = async (params) => {
    assertOnlineForLiveWrite('update chronic review status');
    const actor = buildChronicActor();
    const existing = chronicReviews.find((r) => r.id === params.reviewId);
    if (!existing) throw new Error('Chronic review record not found.');

    let updated: ChronicReviewRecord;
    try {
      updated = transitionChronicReviewHelper({
        actor,
        review: existing,
        nextStatus: params.nextStatus,
        reviewFindings: params.reviewFindings,
        objectiveProgressSummary: params.objectiveProgressSummary,
        planChangesSummary: params.planChangesSummary,
        nextReviewDate: params.nextReviewDate,
        rescheduledDate: params.rescheduledDate,
        rescheduledTime: params.rescheduledTime,
        notes: params.notes,
        existingReviews: chronicReviews,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'transition_chronic_review', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateChronicReviewInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to update chronic review in Firestore.');
      reportConnectivitySuccess();
    }
    setChronicReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    if (updated.status === 'Missed') {
      dispatchChronicPatientNotification({
        patientId: updated.patientId,
        type: 'chronic_review_missed',
        relatedRecordId: updated.id,
        referenceLabel: updated.reviewReference,
        scheduledDate: updated.scheduledDate,
      });
    }

    await logAction(
      'UPDATE_CHRONIC_REVIEW',
      'chronicDisease',
      `Updated review ${updated.reviewReference} to ${updated.status}.`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  const submitPatientSelfMeasurement: DataContextType['submitPatientSelfMeasurement'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('submit home measurement');
    const targetPatient = isPatientSession
      ? myPatientRecord ||
        patients.find((p) => p.id === patientAccount?.linkedPatientDocId)
      : patients.find((p) => p.id === params.patientId || p.patientId === params.patientId);

    if (!targetPatient) {
      throw new Error('Linked patient record not found.');
    }
    const actorUid = isPatientSession
      ? firebaseUser?.uid || patientAccount?.uid || targetPatient.id
      : firebaseUser?.uid || currentUser?.id || 'staff';

    const ref = formatSelfMeasurementReference(
      (isPatientSession ? patientScopedMeasurementsRaw.length : patientSelfMeasurements.length) + 1,
      new Date().getFullYear()
    );

    const created = createPatientSelfMeasurementHelper({
      actorUid,
      measurementReference: ref,
      patient: targetPatient,
      conditionId: params.conditionId,
      measurementType: params.measurementType,
      value: params.value,
      secondaryValue: params.secondaryValue,
      unit: params.unit,
      recordedAt: params.recordedAt,
      patientNotes: params.patientNotes,
    });

    if (firebaseUser && !isDemoMode) {
      const ok = await createSelfMeasurementInFirestore(created);
      if (!ok) throw new Error('Failed to save self-reported measurement to Firestore.');
      reportConnectivitySuccess();
    }

    if (isPatientSession) {
      setPatientScopedMeasurementsRaw((prev) => [created, ...prev]);
    }
    setPatientSelfMeasurements((prev) => [created, ...prev]);

    await logAction(
      'SUBMIT_PATIENT_SELF_MEASUREMENT',
      'chronicDisease',
      `Submitted unverified patient-reported ${created.label} (${created.measurementReference}).`,
      isPatientSession ? targetPatient.name : currentUser?.name || 'Staff',
      { targetId: created.id }
    );
    return created;
  };

  const reviewPatientSelfMeasurement: DataContextType['reviewPatientSelfMeasurement'] = async (
    params
  ) => {
    assertOnlineForLiveWrite('review patient measurement');
    const actor = buildChronicActor();
    const existing = patientSelfMeasurements.find((m) => m.id === params.measurementId);
    if (!existing) throw new Error('Self-reported measurement record not found.');

    let updated: PatientSelfMeasurementRecord;
    try {
      updated = addDoctorNoteToSelfMeasurementHelper({
        actor,
        record: existing,
        doctorNote: params.doctorNote,
      });
    } catch (err) {
      if (String((err as Error)?.message || '').includes('Access denied')) {
        await logAccessDenied('chronicDisease', 'review_self_measurement', existing.id);
      }
      throw err;
    }

    if (firebaseUser && !isDemoMode) {
      const ok = await updateSelfMeasurementInFirestore(updated.id, updated);
      if (!ok) throw new Error('Failed to update self-measurement review in Firestore.');
      reportConnectivitySuccess();
    }
    setPatientSelfMeasurements((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    await logAction(
      'REVIEW_PATIENT_SELF_MEASUREMENT',
      'chronicDisease',
      `Doctor noted patient-reported ${updated.measurementReference}.`,
      actor.name,
      { targetId: updated.id }
    );
    return updated;
  };

  return (
    <DataContext.Provider
      value={{
        patients,
        medicines,
        medicineBatches,
        dispensings,
        stockMovements,
        invoices,
        payments,
        refunds,
        appointments,
        consultations,
        prescriptions,
        suppliers,
        purchases,
        purchaseReceipts,
        purchaseInvoices,
        supplierPayments,
        purchaseReturns,
        supplierLedger,
        expenses,
        expenseApprovals,
        expensePolicy,
        salaryPayments,
        staff,
        staffUsers,
        staffInvitations,
        rolePermissions,
        auditLogs,
        logAction,
        logAccessDenied,
        canPerform,
        addStaffMember,
        updateStaffMember,
        deactivateStaffMember,
        reactivateStaffMember,
        inviteStaffMember,
        revokeStaffInvitation,
        authorizePendingUser,
        updateRolePermissions,
        addPatient,
        updatePatientProfile,
        archivePatient,
        reactivatePatient,
        checkDuplicatePatient,
        addPatientVisit,
        addMedicine,
        adjustMedicineStock,
        dispensePrescription,
        addInvoice,
        cancelInvoice,
        recordInvoicePayment,
        createBillingRefund,
        reviewBillingRefund,
        bookAppointment,
        updateAppointmentStatus,
        rescheduleAppointment,
        addConsultation,
        updateConsultationRecord,
        addExpense,
        updateDraftExpense,
        transitionExpenseStatus,
        updateExpensePolicy,
        addSalaryPayment,
        updateReconciliationVerification,
        addSupplier,
        updateSupplier,
        addPurchaseOrder,
        updatePOStatus,
        receiveGoods,
        addSupplierPayment,
        addPurchaseReturn,
        lowStockMedicines,
        expiringMedicines,
        unreadAlertsCount,
        clinicSettings,
        branches,
        activeBranchId,
        activeBranch,
        setActiveBranchId,
        departments,
        doctors,
        clinicDefaultPreferences,
        userPreferences,
        notifications,
        visibleNotifications,
        unreadNotificationsCount,
        backupHistory,
        updateClinicSettings,
        saveDepartmentsAndDoctors,
        saveBranches,
        stockTransfers,
        transferBranchStock,
        getBranchFinancialReport,
        getBranchOperationalReport,
        getBranchMigrationPreview,
        requestCrossBranchClinicalAccess,
        updateUserPreferences,
        createNotification,
        markNotificationRead,
        markAllNotificationsRead,
        isNotificationRead,
        exportClinicBackup,
        validateRestoreBundle,
        applyValidatedRestore,
        runSafeRecoveryVerification,
        formatDate,
        formatTime,
        formatDateTime,
        formatCurrency,
        getClinicToday,
        isFirebaseLive,
        isDemoMode,
        isOffline,
        isSyncing,
        refreshFromFirestore,
        syncBoundedAnalyticsWindow,
        recordReportExportAudit,
        patientAccounts,
        patientLinkRequests,
        patientCorrectionRequests,
        appointmentSlots,
        myPatientRecord,
        patientScopedAppointments,
        patientScopedConsultations,
        patientScopedInvoices,
        patientScopedPayments,
        patientScopedRefunds,
        patientScopedNotifications,
        patientLoading,
        submitPatientLinkRequest,
        approvePatientLinkRequest,
        rejectPatientLinkRequest,
        updatePatientPortalAccess,
        updateOwnPatientContact,
        submitPatientCorrectionRequest,
        reviewPatientCorrectionRequest,
        bookPatientPortalAppointment,
        requestPatientAppointmentCancellation,
        setConsultationApprovalStatus,
        markPatientNotificationRead,
        markAllPatientNotificationsRead,
        refreshPatientWorkspace,
        dutySchedules,
        attendanceRecords,
        leaveRequests,
        addDutySchedule,
        cancelDutySchedule,
        checkInStaffAttendance,
        checkOutStaffAttendance,
        correctStaffAttendance,
        submitStaffLeaveRequest,
        reviewStaffLeaveRequest,
        followUps,
        followUpRecalls,
        createFollowUpRecommendation,
        scheduleAppointmentFromFollowUp,
        updateFollowUpStatus,
        recordFollowUpRecallAttempt,
        patientScopedFollowUps,
        bookFollowUpFromPatientPortal,
        patientCommPreferencesList,
        myPatientCommPreferences,
        patientConsents,
        patientConsentHistory,
        communicationHistory,
        visibleCommunicationHistory,
        updatePatientCommunicationPreferences,
        recordPatientConsentChange,
        sendPatientAnnouncement,
        correctCommunicationHistoryMetadata,
        patientDocuments,
        patientDocumentEvents,
        patientScopedDocuments,
        documentStorageStatus,
        uploadPatientDocument,
        downloadPatientDocument,
        setPatientDocumentApproval,
        archivePatientDocument,
        restorePatientDocument,
        softDeletePatientDocument,
        recordDocumentViewEvent,
        diagnosticTests,
        diagnosticPackages,
        diagnosticOrders,
        diagnosticSamples,
        diagnosticResults,
        patientScopedLabResults,
        diagnosticQcConfigs,
        diagnosticQcRecords,
        diagnosticCriticalAlerts,
        criticalEscalationPolicy,
        saveDiagnosticTest,
        saveDiagnosticPackage,
        createDiagnosticOrder,
        cancelDiagnosticOrder,
        collectDiagnosticSample,
        updateDiagnosticSampleStatus,
        saveDiagnosticLabResult,
        verifyDiagnosticResult,
        amendDiagnosticResult,
        releaseDiagnosticResultToPatient,
        saveDiagnosticQcConfig,
        recordDiagnosticQc,
        reviewDiagnosticQc,
        flagCriticalDiagnosticResult,
        acknowledgeCriticalResult,
        escalateCriticalResult,
        saveCriticalEscalationPolicy,
        imagingTests,
        imagingOrders,
        imagingAppointments,
        imagingReports,
        patientScopedImagingAppointments,
        patientScopedImagingReports,
        saveImagingTest,
        createImagingOrder,
        cancelImagingOrder,
        scheduleImagingAppointment,
        rescheduleImagingAppointment,
        updateImagingAppointmentStatus,
        advanceImagingWorkflow,
        saveImagingReportDraft,
        verifyImagingReport,
        amendImagingReport,
        attachImagingReportDocument,
        telemedicineSessions,
        telemedicineConsents,
        addTelemedicineConsent,
        addTelemedicineSession,
        updateTelemedicineSession,
        specialists,
        referrals,
        patientScopedReferrals,
        saveSpecialistDirectoryEntry,
        createReferral,
        updateReferralStatus,
        attachReferralDocument,
        linkReferralAppointment,
        recordReferralOutcome,
        carePlans,
        patientScopedCarePlans,
        saveCarePlan,
        updateCarePlanStatus,
        addCarePlanProgress,
        amendCarePlan,
        procedures,
        patientScopedProcedures,
        procedureCatalogue,
        saveProcedureCatalogueItem,
        scheduleClinicalProcedure,
        approveClinicalProcedure,
        updateProcedureChecklist,
        updateProcedureConsent,
        documentProcedure,
        updateProcedureStatus,
        rescheduleClinicalProcedure,
        vaccineCatalogue,
        vaccinationRecords,
        patientScopedVaccinations,
        saveVaccineCatalogueItem,
        approveVaccineCatalogueItem,
        scheduleVaccination,
        recordVaccinationConsent,
        updateVaccinationChecklist,
        administerVaccination,
        recommendNextDose,
        updateVaccinationStatus,
        rescheduleVaccination,
        amendVaccination,
        billVaccinationRecord,
        toggleBatchRecallOrQuarantine,
        feedbackConfig,
        complaintCategories,
        complaintEscalationPolicies,
        patientFeedback,
        patientComplaints,
        patientScopedFeedback,
        patientScopedComplaints,
        saveFeedbackConfig,
        saveComplaintCategory,
        saveComplaintEscalationPolicy,
        submitPatientFeedback,
        enableFeedbackCorrection,
        markFeedbackReviewed,
        submitPatientComplaint,
        assignPatientComplaint,
        addComplaintInternalNote,
        transitionComplaintStatus,
        submitPatientComplaintClarification,
        escalatePatientComplaint,
        reopenPatientComplaint,
        certificateTemplates,
        medicalCertificates,
        patientScopedCertificates,
        saveCertificateTemplate,
        createCertificateDraft,
        updateCertificateDraft,
        approveCertificate,
        issueCertificate,
        replaceIssuedCertificate,
        revokeIssuedCertificate,
        downloadCertificatePdf,
        verifyCertificateReference,
        externalMedicalRecords,
        patientScopedExternalRecords,
        intakeExternalRecord,
        claimExternalRecordReview,
        acceptExternalRecord,
        rejectExternalRecord,
        requestExternalRecordClarification,
        downloadExternalRecordDocument,
        patientAllergies,
        adverseDrugReactions,
        patientScopedAllergies,
        patientScopedAdrs,
        createPatientAllergy,
        verifyPatientAllergy,
        ruleOutPatientAllergy,
        updatePatientAllergyStatus,
        amendPatientAllergy,
        reportAdverseDrugReaction,
        reviewAdverseDrugReaction,
        checkPrescriptionAllergiesForPatient,
        chronicConditions,
        monitoringPlans,
        chronicReviews,
        patientSelfMeasurements,
        patientScopedChronicConditions,
        patientScopedMonitoringPlans,
        patientScopedChronicReviews,
        patientScopedSelfMeasurements,
        createChronicCondition,
        confirmChronicCondition,
        updateChronicCondition,
        closeChronicCondition,
        createMonitoringPlan,
        amendMonitoringPlan,
        scheduleChronicReview,
        transitionChronicReview,
        submitPatientSelfMeasurement,
        reviewPatientSelfMeasurement,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = (): DataContextType => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
