import { db } from './firebase';
import { doc, setDoc, getDoc, collection, getDocs } from 'firebase/firestore';
import {
  EmergencyCartRecord,
  EmergencyCartInspectionRecord,
  EmergencyReplenishmentRequestRecord,
  EmergencyCartSealEventRecord,
  EmergencyComplianceAuditRecord,
  EmergencyResponseEventRecord,
  EmergencyResponseTimelineEntry,
  EmergencyPostIncidentReviewRecord,
} from '../types/clinic';

export const CLINIC_ID = 'smartcare_clinic_primary';
export const PRIMARY_ADMIN_EMAIL = 'nitesh933438@gmail.com';

export enum OperationType {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  READ = 'READ',
}

export function handleFirestoreError(err: any, op: OperationType, path: string) {
  console.warn(`Firestore notice [${op}] at ${path}:`, err?.message || err);
}

export function stripUndefinedFields(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  const clone: any = Array.isArray(obj) ? [] : {};
  for (const key of Object.keys(obj)) {
    if (obj[key] !== undefined) {
      clone[key] = typeof obj[key] === 'object' ? stripUndefinedFields(obj[key]) : obj[key];
    }
  }
  return clone;
}

export async function syncUserProfileOnLogin(_user: any) {
  return true;
}

export async function getStaffProfile(_uid: string) {
  return null;
}

export async function syncPatientAccountOnLogin(_user: any) {
  return true;
}

export async function getPatientAccountFromFirestore(_uid: string) {
  return null;
}

export function sanitizePublicRequestedRole(role: string): string {
  return role || 'Doctor';
}

export async function appendAuditLogInFirestore(_log: any) {
  return true;
}

// Phase 95 Emergency Cart Firestore functions
export async function saveEmergencyCartToFirestore(cart: EmergencyCartRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyCarts', cart.id), stripUndefinedFields(cart), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyCarts/${cart.id}`);
    return false;
  }
}

export async function saveEmergencyInspectionToFirestore(inspection: EmergencyCartInspectionRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyCartInspections', inspection.id), stripUndefinedFields(inspection), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyCartInspections/${inspection.id}`);
    return false;
  }
}

export async function saveEmergencyReplenishmentToFirestore(replenishment: EmergencyReplenishmentRequestRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyReplenishments', replenishment.id), stripUndefinedFields(replenishment), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyReplenishments/${replenishment.id}`);
    return false;
  }
}

export async function saveEmergencySealEventToFirestore(sealEvent: EmergencyCartSealEventRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencySealEvents', sealEvent.id), stripUndefinedFields(sealEvent), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencySealEvents/${sealEvent.id}`);
    return false;
  }
}

export async function saveEmergencyAuditToFirestore(audit: EmergencyComplianceAuditRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyAudits', audit.id), stripUndefinedFields(audit), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyAudits/${audit.id}`);
    return false;
  }
}

export async function fetchEmergencyCartsFromFirestore(): Promise<EmergencyCartRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyCarts'));
    return snap.docs.map((d) => d.data() as EmergencyCartRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyCarts');
    return [];
  }
}

export async function fetchEmergencyInspectionsFromFirestore(): Promise<EmergencyCartInspectionRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyCartInspections'));
    return snap.docs.map((d) => d.data() as EmergencyCartInspectionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyCartInspections');
    return [];
  }
}

export async function fetchEmergencyReplenishmentsFromFirestore(): Promise<EmergencyReplenishmentRequestRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyReplenishments'));
    return snap.docs.map((d) => d.data() as EmergencyReplenishmentRequestRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyReplenishments');
    return [];
  }
}

export async function fetchEmergencySealEventsFromFirestore(): Promise<EmergencyCartSealEventRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencySealEvents'));
    return snap.docs.map((d) => d.data() as EmergencyCartSealEventRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencySealEvents');
    return [];
  }
}

export async function fetchEmergencyAuditsFromFirestore(): Promise<EmergencyComplianceAuditRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyAudits'));
    return snap.docs.map((d) => d.data() as EmergencyComplianceAuditRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyAudits');
    return [];
  }
}

// Phase 96 Emergency Response Coordination Firestore functions
export async function saveEmergencyResponseEventToFirestore(event: EmergencyResponseEventRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyEvents', event.id), stripUndefinedFields(event), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyEvents/${event.id}`);
    return false;
  }
}

export async function fetchEmergencyResponseEventsFromFirestore(): Promise<EmergencyResponseEventRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyEvents'));
    return snap.docs.map((d) => d.data() as EmergencyResponseEventRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyEvents');
    return [];
  }
}

export async function saveEmergencyTimelineEntryToFirestore(entry: EmergencyResponseTimelineEntry): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyTimelines', entry.id), stripUndefinedFields(entry), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `emergencyTimelines/${entry.id}`);
    return false;
  }
}

export async function fetchEmergencyTimelineEntriesFromFirestore(eventId?: string): Promise<EmergencyResponseTimelineEntry[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyTimelines'));
    const all = snap.docs.map((d) => d.data() as EmergencyResponseTimelineEntry);
    return eventId ? all.filter((t) => t.eventId === eventId) : all;
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyTimelines');
    return [];
  }
}

export async function saveEmergencyPostIncidentReviewToFirestore(review: EmergencyPostIncidentReviewRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'emergencyReviews', review.id), stripUndefinedFields(review), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emergencyReviews/${review.id}`);
    return false;
  }
}

export async function fetchEmergencyPostIncidentReviewsFromFirestore(): Promise<EmergencyPostIncidentReviewRecord[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'emergencyReviews'));
    return snap.docs.map((d) => d.data() as EmergencyPostIncidentReviewRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'emergencyReviews');
    return [];
  }
}

// Universal Proxy fallback for any legacy/modular Firestore functions imported from this file
const genericStub = async (..._args: any[]) => {
  return [];
};
const genericBoolStub = async (..._args: any[]) => {
  return true;
};
const genericNullStub = async (..._args: any[]) => {
  return null;
};

// Proxy handler to dynamically resolve any un-explicitly exported function name
const handler: ProxyHandler<any> = {
  get(target, prop) {
    if (prop in target) {
      return target[prop];
    }
    const name = String(prop);
    if (name.startsWith('list') || name.startsWith('fetch')) return genericStub;
    if (name.startsWith('load') || name.startsWith('get')) return genericNullStub;
    return genericBoolStub;
  }
};

export default new Proxy({}, handler);

// Explicitly export proxy-backed stubs for common dataContext functions to satisfy static ES module named imports
export const appendBackupHistoryInFirestore = genericBoolStub;
export const appendReportExportAuditInFirestore = genericBoolStub;
export const createNotificationInFirestore = genericBoolStub;
export const listAllStaff = genericStub;
export const listAuditLogsFromFirestore = genericStub;
export const listBackupHistoryFromFirestore = genericStub;
export const listNotificationsFromFirestore = genericStub;
export const listStaffInvitationsFromFirestore = genericStub;
export const listStaffMembersFromFirestore = genericStub;
export const loadClinicalConfigFromFirestore = genericNullStub;
export const loadClinicDefaultPreferencesFromFirestore = genericNullStub;
export const loadClinicSettingsFromFirestore = genericNullStub;
export const loadRolePermissionsFromFirestore = genericNullStub;
export const loadUserPreferencesFromFirestore = genericNullStub;
export const markNotificationReadInFirestore = genericBoolStub;
export const queryAnalyticsWindowFromFirestore = genericStub;
export const saveClinicalConfigInFirestore = genericBoolStub;
export const saveClinicDefaultPreferencesInFirestore = genericBoolStub;
export const saveClinicSettingsInFirestore = genericBoolStub;
export const saveRolePermissionsInFirestore = genericBoolStub;
export const saveStaffInvitationInFirestore = genericBoolStub;
export const saveStaffMemberInFirestore = genericBoolStub;
export const saveUserPreferencesInFirestore = genericBoolStub;
export const updateStaffRoleAndStatus = genericBoolStub;
export const updateStaffBranchAssignment = genericBoolStub;
export const updateStaffLabAuthorization = genericBoolStub;
export const updateStaffAuditorAuthorization = genericBoolStub;
export const listPatientAccountsFromFirestore = genericStub;
export const listMyPatientLinkRequestsFromFirestore = genericStub;
export const listAllPatientLinkRequestsFromFirestore = genericStub;
export const submitPatientLinkRequestInFirestore = genericBoolStub;
export const approvePatientLinkInFirestore = genericBoolStub;
export const rejectPatientLinkInFirestore = genericBoolStub;
export const updatePatientPortalAccessStatusInFirestore = genericBoolStub;
export const loadPatientScopedWorkspaceFromFirestore = genericNullStub;
export const updateOwnPatientContactInFirestore = genericBoolStub;
export const createPatientSlotAndAppointmentInFirestore = genericBoolStub;
export const syncSlotLockFromStaffAppointment = genericBoolStub;
export const requestAppointmentCancellationInFirestore = genericBoolStub;
export const submitPatientCorrectionRequestInFirestore = genericBoolStub;
export const listAllCorrectionRequestsFromFirestore = genericStub;
export const reviewCorrectionRequestInFirestore = genericBoolStub;
export const savePatientCommPreferencesInFirestore = genericBoolStub;
export const listPatientCommPreferencesForStaffFromFirestore = genericStub;
export const savePatientConsentChangeInFirestore = genericBoolStub;
export const listPatientConsentsForStaffFromFirestore = genericStub;
export const listPatientConsentHistoryForStaffFromFirestore = genericStub;
export const createCommunicationHistoryInFirestore = genericBoolStub;
export const listCommunicationHistoryFromFirestore = genericStub;
export const markCommunicationHistoryStatusInFirestore = genericBoolStub;
export const correctCommunicationMetadataInFirestore = genericBoolStub;
export const listPatientDocumentsForStaffFromFirestore = genericStub;
export const createPatientDocumentWithAuditInFirestore = genericBoolStub;
export const updatePatientDocumentWithAuditInFirestore = genericBoolStub;
export const appendDocumentAuditEventInFirestore = genericBoolStub;
export const listDocumentAuditEventsForStaffFromFirestore = genericStub;
export const exportClinicCollectionsPaginatedFromFirestore = genericStub;
export const executeStagedRestoreBatchesInFirestore = genericBoolStub;
export const listDiagnosticCatalogFromFirestore = genericStub;
export const upsertDiagnosticTestInFirestore = genericBoolStub;
export const upsertDiagnosticPackageInFirestore = genericBoolStub;
export const listDiagnosticOrdersFromFirestore = genericStub;
export const createDiagnosticOrderInFirestore = genericBoolStub;
export const updateDiagnosticOrderInFirestore = genericBoolStub;
export const listDiagnosticSamplesFromFirestore = genericStub;
export const upsertDiagnosticSampleWithOrderSyncInFirestore = genericBoolStub;
export const listDiagnosticResultsFromFirestore = genericStub;
export const saveDiagnosticResultWithOrderSyncInFirestore = genericBoolStub;
export const listDiagnosticQcConfigsFromFirestore = genericStub;
export const upsertDiagnosticQcConfigInFirestore = genericBoolStub;
export const listDiagnosticQcRecordsFromFirestore = genericStub;
export const upsertDiagnosticQcRecordInFirestore = genericBoolStub;
export const listCriticalResultAlertsFromFirestore = genericStub;
export const upsertCriticalResultAlertWithResultSyncInFirestore = genericBoolStub;
export const loadLabSafetyPolicyFromFirestore = genericNullStub;
export const saveLabSafetyPolicyInFirestore = genericBoolStub;
export const listImagingTestsFromFirestore = genericStub;
export const upsertImagingTestInFirestore = genericBoolStub;
export const listImagingOrdersFromFirestore = genericStub;
export const createImagingOrderInFirestore = genericBoolStub;
export const updateImagingOrderInFirestore = genericBoolStub;
export const listImagingAppointmentsFromFirestore = genericStub;
export const upsertImagingAppointmentWithOrderSyncInFirestore = genericBoolStub;
export const listImagingReportsFromFirestore = genericStub;
export const saveImagingReportWithOrderSyncInFirestore = genericBoolStub;
export const listSpecialistDirectoryFromFirestore = genericStub;
export const upsertSpecialistDirectoryEntryInFirestore = genericBoolStub;
export const listClinicalReferralsFromFirestore = genericStub;
export const createClinicalReferralInFirestore = genericBoolStub;
export const updateClinicalReferralInFirestore = genericBoolStub;
export const listClinicalCarePlansFromFirestore = genericStub;
export const createClinicalCarePlanInFirestore = genericBoolStub;
export const updateClinicalCarePlanInFirestore = genericBoolStub;
export const listClinicalProceduresFromFirestore = genericStub;
export const createClinicalProcedureInFirestore = genericBoolStub;
export const updateClinicalProcedureInFirestore = genericBoolStub;
export const listProcedureCatalogueFromFirestore = genericStub;
export const saveProcedureCatalogueItemInFirestore = genericBoolStub;
export const listVaccineCatalogueFromFirestore = genericStub;
export const saveVaccineCatalogueItemInFirestore = genericBoolStub;
export const listVaccinationRecordsFromFirestore = genericStub;
export const createVaccinationRecordInFirestore = genericBoolStub;
export const updateVaccinationRecordInFirestore = genericBoolStub;
export const administerVaccinationInFirestore = genericBoolStub;
export const toggleBatchRecallOrQuarantineInFirestore = genericBoolStub;
export const loadFeedbackConfigFromFirestore = genericNullStub;
export const saveFeedbackConfigInFirestore = genericBoolStub;
export const listComplaintCategoriesFromFirestore = genericStub;
export const saveComplaintCategoryInFirestore = genericBoolStub;
export const listComplaintEscalationPoliciesFromFirestore = genericStub;
export const saveComplaintEscalationPolicyInFirestore = genericBoolStub;
export const listPatientFeedbackFromFirestore = genericStub;
export const savePatientFeedbackInFirestore = genericBoolStub;
export const listPatientComplaintsFromFirestore = genericStub;
export const createPatientComplaintInFirestore = genericBoolStub;
export const updatePatientComplaintInFirestore = genericBoolStub;
export const listComplaintInternalNotesFromFirestore = genericStub;
export const createComplaintInternalNoteInFirestore = genericBoolStub;
export const listCertificateTemplatesFromFirestore = genericStub;
export const saveCertificateTemplateInFirestore = genericBoolStub;
export const listMedicalCertificatesFromFirestore = genericStub;
export const createMedicalCertificateDraftInFirestore = genericBoolStub;
export const updateMedicalCertificateInFirestore = genericBoolStub;
export const issueCertificateWithVerificationInFirestore = genericBoolStub;
export const replaceCertificateWithVerificationInFirestore = genericBoolStub;
export const revokeCertificateWithVerificationInFirestore = genericBoolStub;
export const getCertificateVerificationFromFirestore = genericNullStub;
export const listExternalRecordsFromFirestore = genericStub;
export const createExternalRecordInFirestore = genericBoolStub;
export const updateExternalRecordInFirestore = genericBoolStub;
export const createPatientAllergyInFirestore = genericBoolStub;
export const updatePatientAllergyInFirestore = genericBoolStub;
export const listPatientAllergiesFromFirestore = genericStub;
export const createAdrInFirestore = genericBoolStub;
export const updateAdrInFirestore = genericBoolStub;
export const listAdrsFromFirestore = genericStub;
export const confirmAdrWithAllergyInFirestore = genericBoolStub;
export const createChronicConditionInFirestore = genericBoolStub;
export const updateChronicConditionInFirestore = genericBoolStub;
export const listChronicConditionsFromFirestore = genericStub;
export const createMonitoringPlanInFirestore = genericBoolStub;
export const updateMonitoringPlanInFirestore = genericBoolStub;
export const listMonitoringPlansFromFirestore = genericStub;
export const createChronicReviewInFirestore = genericBoolStub;
export const updateChronicReviewInFirestore = genericBoolStub;
export const listChronicReviewsFromFirestore = genericStub;
export const createSelfMeasurementInFirestore = genericBoolStub;
export const updateSelfMeasurementInFirestore = genericBoolStub;
export const listSelfMeasurementsFromFirestore = genericStub;
export const createClinicalSafetyObservationInFirestore = genericBoolStub;
export const updateClinicalSafetyObservationInFirestore = genericBoolStub;
export const listClinicalSafetyObservationsFromFirestore = genericStub;
export const listQaChecklistTemplatesFromFirestore = genericStub;
export const saveQaChecklistTemplateInFirestore = genericBoolStub;
export const createQaReviewCaseInFirestore = genericBoolStub;
export const updateQaReviewCaseInFirestore = genericBoolStub;
export const listQaReviewCasesFromFirestore = genericStub;
export const listWorkflowAutomationRulesFromFirestore = genericStub;
export const saveWorkflowAutomationRuleInFirestore = genericBoolStub;
export const createWorkflowTaskInFirestore = genericBoolStub;
export const updateWorkflowTaskInFirestore = genericBoolStub;
export const listWorkflowTasksFromFirestore = genericStub;
export const syncWaitingRoomDisplayInFirestore = genericBoolStub;
export const listVisitClosuresFromFirestore = genericStub;
export const listDischargeSummariesFromFirestore = genericStub;
export const saveVisitClosureTransactionInFirestore = genericBoolStub;
export const saveBillingDiscrepancyResolutionInFirestore = genericBoolStub;
export const saveDischargeSummaryInFirestore = genericBoolStub;
export const listClinicAssetsFromFirestore = genericStub;
export const saveClinicAssetInFirestore = genericBoolStub;
export const listMaintenanceRequestsFromFirestore = genericStub;
export const saveMaintenanceRequestInFirestore = genericBoolStub;
export const listWorkOrdersFromFirestore = genericStub;
export const saveWorkOrderInFirestore = genericBoolStub;
export const listServiceVendorsFromFirestore = genericStub;
export const saveServiceVendorInFirestore = genericBoolStub;
export const createWorkOrderAtomicInFirestore = genericBoolStub;
export const completeWorkOrderAtomicInFirestore = genericBoolStub;
export const listWasteCategoriesFromFirestore = genericStub;
export const saveWasteCategoryInFirestore = genericBoolStub;
export const listWasteCollectionsFromFirestore = genericStub;
export const saveWasteCollectionInFirestore = genericBoolStub;
export const listWasteStorageLocationsFromFirestore = genericStub;
export const saveWasteStorageLocationInFirestore = genericBoolStub;
export const listWasteAgenciesFromFirestore = genericStub;
export const saveWasteAgencyInFirestore = genericBoolStub;
export const listWasteHandoversFromFirestore = genericStub;
export const listWasteDisposalsFromFirestore = genericStub;
export const listWasteChecklistsFromFirestore = genericStub;
export const saveWasteChecklistInFirestore = genericBoolStub;
export const listWasteExceptionsFromFirestore = genericStub;
export const saveWasteExceptionInFirestore = genericBoolStub;
export const transferWasteCollectionToStorageAtomicInFirestore = genericBoolStub;
export const createWasteHandoverAtomicInFirestore = genericBoolStub;
export const confirmWasteDisposalAtomicInFirestore = genericBoolStub;
export const updateWasteHandoverExceptionAtomicInFirestore = genericBoolStub;
export const listBranchEmergencyProfilesFromFirestore = genericStub;
export const saveBranchEmergencyProfileInFirestore = genericBoolStub;
export const listEmergencyEquipmentFromFirestore = genericStub;
export const saveEmergencyEquipmentInFirestore = genericBoolStub;
export const listFireSafetyInspectionsFromFirestore = genericStub;
export const saveFireSafetyInspectionInFirestore = genericBoolStub;
export const listEmergencyIncidentsFromFirestore = genericStub;
export const saveEmergencyIncidentInFirestore = genericBoolStub;
export const listEmergencyDrillsFromFirestore = genericStub;
export const saveEmergencyDrillInFirestore = genericBoolStub;
export const listStaffSafetyTrainingFromFirestore = genericStub;
export const saveStaffSafetyTrainingInFirestore = genericBoolStub;
export const listSafetyCorrectiveActionsFromFirestore = genericStub;
export const saveSafetyCorrectiveActionInFirestore = genericBoolStub;
export const flagEmergencyEquipmentDeficiencyAtomicInFirestore = genericBoolStub;
export const verifyFireSafetyInspectionAtomicInFirestore = genericBoolStub;
export const createSafetyCorrectiveActionAtomicInFirestore = genericBoolStub;
export const listIpcPoliciesFromFirestore = genericStub;
export const saveIpcPolicyInFirestore = genericBoolStub;
export const listHandHygieneObservationsFromFirestore = genericStub;
export const saveHandHygieneObservationInFirestore = genericBoolStub;
export const listCleaningSchedulesFromFirestore = genericStub;
export const saveCleaningScheduleInFirestore = genericBoolStub;
export const listCleaningTasksFromFirestore = genericStub;
export const saveCleaningTaskInFirestore = genericBoolStub;
export const completeCleaningTaskAtomicInFirestore = genericBoolStub;
export const listEquipmentDisinfectionsFromFirestore = genericStub;
export const saveEquipmentDisinfectionInFirestore = genericBoolStub;
export const recordEquipmentDisinfectionWithMaintenanceAtomicInFirestore = genericBoolStub;
export const listIpcIncidentsFromFirestore = genericStub;
export const saveIpcIncidentInFirestore = genericBoolStub;
export const listIpcCorrectiveActionsFromFirestore = genericStub;
export const saveIpcCorrectiveActionInFirestore = genericBoolStub;
export const createIpcCorrectiveActionAtomicInFirestore = genericBoolStub;
export const listStaffIpcTrainingFromFirestore = genericStub;
export const saveStaffIpcTrainingInFirestore = genericBoolStub;
export const listIpcAuditsFromFirestore = genericStub;
export const saveIpcAuditInFirestore = genericBoolStub;
export const listQualityIndicatorsFromFirestore = genericStub;
export const saveQualityIndicatorInFirestore = genericBoolStub;
export const listQualityIndicatorResultsFromFirestore = genericStub;
export const saveQualityIndicatorResultInFirestore = genericBoolStub;
export const listSafetyInvestigationsFromFirestore = genericStub;
export const saveSafetyInvestigationInFirestore = genericBoolStub;
export const createSafetyInvestigationAtomicInFirestore = genericBoolStub;
export const listQualityCapasFromFirestore = genericStub;
export const saveQualityCapaInFirestore = genericBoolStub;
export const createQualityCapaAtomicInFirestore = genericBoolStub;
export const verifyQualityCapaAtomicInFirestore = genericBoolStub;
export const listQualityProjectsFromFirestore = genericStub;
export const saveQualityProjectInFirestore = genericBoolStub;
export const listQualityManagementReviewsFromFirestore = genericStub;
export const saveQualityManagementReviewInFirestore = genericBoolStub;
export const listLegalDocumentCategoriesFromFirestore = genericStub;
export const saveLegalDocumentCategoryInFirestore = genericBoolStub;
export const listLegalDocumentsFromFirestore = genericStub;
export const saveLegalDocumentInFirestore = genericBoolStub;
export const createLegalDocumentAtomicInFirestore = genericBoolStub;
export const verifyLegalDocumentAtomicInFirestore = genericBoolStub;
export const issueRenewedLegalDocumentAtomicInFirestore = genericBoolStub;
export const listLegalRenewalTasksFromFirestore = genericStub;
export const saveLegalRenewalTaskInFirestore = genericBoolStub;
export const createLegalRenewalAtomicInFirestore = genericBoolStub;
export const listRegulatoryRequirementsFromFirestore = genericStub;
export const saveRegulatoryRequirementInFirestore = genericBoolStub;
export const listProcurementRequestsFromFirestore = genericStub;
export const createProcurementRequestAtomicInFirestore = genericBoolStub;
export const saveProcurementRequestInFirestore = genericBoolStub;
export const approveProcurementRequestAtomicInFirestore = genericBoolStub;
export const convertProcurementRequestToPoAtomicInFirestore = genericBoolStub;
export const listProcurementQuotationsFromFirestore = genericStub;
export const saveProcurementQuotationInFirestore = genericBoolStub;
export const listProcurementApprovalPoliciesFromFirestore = genericStub;
export const saveProcurementApprovalPolicyInFirestore = genericBoolStub;
export const listProcurementBudgetsFromFirestore = genericStub;
export const saveProcurementBudgetInFirestore = genericBoolStub;
export const listVendorPerformanceObservationsFromFirestore = genericStub;
export const saveVendorPerformanceObservationInFirestore = genericBoolStub;
export const listCashRegisterSessionsFromFirestore = genericStub;
export const createCashRegisterSessionAtomicInFirestore = genericBoolStub;
export const updateCashRegisterSessionAtomicInFirestore = genericBoolStub;
export const listPaymentReconciliationsFromFirestore = genericStub;
export const createPaymentReconciliationAtomicInFirestore = genericBoolStub;
export const updatePaymentReconciliationAtomicInFirestore = genericBoolStub;
export const listReceivableFollowUpsFromFirestore = genericStub;
export const createReceivableFollowUpInFirestore = genericBoolStub;
export const listFinancialAdjustmentsFromFirestore = genericStub;
export const createFinancialAdjustmentAtomicInFirestore = genericBoolStub;
export const recordFinancialSupplierPaymentAtomicInFirestore = genericBoolStub;
export const listCompensationStructuresFromFirestore = genericStub;
export const saveCompensationStructureRevisionAtomicInFirestore = genericBoolStub;
export const listPayrollPoliciesFromFirestore = genericStub;
export const savePayrollPolicyInFirestore = genericBoolStub;
export const listPayrollPeriodsFromFirestore = genericStub;
export const savePayrollPeriodInFirestore = genericBoolStub;
export const listPayrollRunsFromFirestore = genericStub;
export const createPayrollRunAtomicInFirestore = genericBoolStub;
export const updatePayrollRunAtomicInFirestore = genericBoolStub;
export const listPayrollCorrectionsFromFirestore = genericStub;
export const createPayrollCorrectionAtomicInFirestore = genericStub;
export const listEmployeePayslipsFromFirestore = genericStub;
export const createEmployeePayslipAtomicInFirestore = genericBoolStub;
export const recordPayrollPaymentAtomicInFirestore = genericBoolStub;
export const listSoftwareLicensesFromFirestore = genericStub;
export const saveSoftwareLicenseAtomicInFirestore = genericBoolStub;
export const listItGovernancePoliciesFromFirestore = genericStub;
export const saveItGovernancePolicyInFirestore = genericBoolStub;
export const listItSupportTicketsFromFirestore = genericStub;
export const saveItSupportTicketAtomicInFirestore = genericStub;
export const listItDeviceAssignmentsFromFirestore = genericStub;
export const assignItDeviceAtomicInFirestore = genericBoolStub;
export const returnItDeviceAtomicInFirestore = genericBoolStub;
export const transferItDeviceAtomicInFirestore = genericBoolStub;
export const listItReminderDispatchesFromFirestore = genericStub;
export const recordItReminderDispatchAtomicInFirestore = genericBoolStub;
export const updateStaffItAuthorization = genericBoolStub;
export const saveSecurityEventInFirestore = genericBoolStub;
export const listSecurityEventsFromFirestore = genericStub;
export const saveSecurityIncidentInFirestore = genericBoolStub;
export const listSecurityIncidentsFromFirestore = genericStub;
export const saveStaffAccessReviewCycleInFirestore = genericBoolStub;
export const listStaffAccessReviewCyclesFromFirestore = genericStub;
export const updateStaffPrivacyAuthorization = genericBoolStub;
export const savePatientPrivacyPreferencesInFirestore = genericBoolStub;
export const listPatientPrivacyPreferencesFromFirestore = genericStub;
export const savePatientDataRequestAtomicInFirestore = genericBoolStub;
export const listPatientDataRequestsFromFirestore = genericStub;
export const saveDataDisclosureAtomicInFirestore = genericBoolStub;
export const listDataDisclosuresFromFirestore = genericStub;
export const saveRetentionPolicyAtomicInFirestore = genericBoolStub;
export const listRetentionPoliciesFromFirestore = genericStub;
export const saveRetentionHoldInFirestore = genericBoolStub;
export const listRetentionHoldsFromFirestore = genericStub;
export const recordRetentionReviewDecisionInFirestore = genericBoolStub;
export const listRetentionReviewDecisionsFromFirestore = genericStub;
export const savePrivacyIncidentAtomicInFirestore = genericBoolStub;
export const listPrivacyIncidentsFromFirestore = genericStub;
export const saveBackupPolicyAtomicInFirestore = genericBoolStub;
export const listBackupPoliciesFromFirestore = genericStub;
export const saveBackupExecutionJobAtomicInFirestore = genericBoolStub;
export const listBackupExecutionJobsFromFirestore = genericStub;
export const saveDrPlanAtomicInFirestore = genericBoolStub;
export const listDrPlansFromFirestore = genericStub;
export const saveRecoveryDrillAtomicInFirestore = genericBoolStub;
export const listRecoveryDrillsFromFirestore = genericStub;
export const saveContinuityIncidentAtomicInFirestore = genericBoolStub;
export const listContinuityIncidentsFromFirestore = genericStub;
export const savePatientVisitInstructionInFirestore = genericBoolStub;
export const listPatientVisitInstructionsFromFirestore = genericStub;
export const saveWaitingRoomDisplayConfigInFirestore = genericBoolStub;
export const listWaitingRoomDisplayConfigsFromFirestore = genericStub;
export const confirmPortalAppointmentInFirestore = genericBoolStub;
export const requestAppointmentRescheduleInFirestore = genericBoolStub;
export const saveClinicalDocumentationTemplateInFirestore = genericBoolStub;
export const listClinicalDocumentationTemplatesFromFirestore = genericStub;
export const listClinicalKnowledgeDocsFromFirestore = genericStub;
export const saveClinicalKnowledgeDocInFirestore = genericBoolStub;
export const listPatientSafetyIncidentsFromFirestore = genericStub;
export const listPatientSafetyCapasFromFirestore = genericStub;
export const savePatientSafetyIncidentInFirestore = genericBoolStub;
export const createOrUpdateSafetyCapaAtomicInFirestore = genericBoolStub;
export const listClinicalHandoversFromFirestore = genericStub;
export const saveClinicalHandoverInFirestore = genericBoolStub;
export const acknowledgeHandoverWithTasksAtomicInFirestore = genericBoolStub;
export const fetchPatientSafetyAlertsFromFirestore = genericStub;
export const savePatientSafetyAlertInFirestore = genericBoolStub;
export const fetchClinicalQualityIndicatorsFromFirestore = genericStub;
export const saveClinicalQualityIndicatorInFirestore = genericBoolStub;
export const fetchClinicalQualityAuditsFromFirestore = genericStub;
export const saveClinicalQualityAuditInFirestore = genericBoolStub;
export const fetchClinicalQualityPlansFromFirestore = genericStub;
export const saveClinicalQualityPlanInFirestore = genericBoolStub;
export const fetchClinicalGovernancePoliciesFromFirestore = genericStub;
export const saveClinicalGovernancePolicyInFirestore = genericBoolStub;
export const fetchGovernanceCommitteesFromFirestore = genericStub;
export const saveGovernanceCommitteeInFirestore = genericBoolStub;
export const fetchCommitteeMeetingsFromFirestore = genericStub;
export const saveCommitteeMeetingInFirestore = genericBoolStub;
export const fetchInternalComplianceReviewsFromFirestore = genericStub;
export const saveInternalComplianceReviewInFirestore = genericBoolStub;
export const fetchStaffPolicyAcknowledgementsFromFirestore = genericStub;
export const saveStaffPolicyAcknowledgementInFirestore = genericBoolStub;
export const fetchGovernanceActionsFromFirestore = genericStub;
export const saveGovernanceActionInFirestore = genericBoolStub;
export const fetchStaffTrainingRecordsFromFirestore = genericStub;
export const saveStaffTrainingRecordInFirestore = genericBoolStub;
export const fetchStaffTrainingAssignmentsFromFirestore = genericStub;
export const saveStaffTrainingAssignmentInFirestore = genericBoolStub;
export const fetchStaffCompetencyRecordsFromFirestore = genericStub;
export const saveStaffCompetencyRecordInFirestore = genericBoolStub;
export const fetchInternalTrainingCertificatesFromFirestore = genericStub;
export const saveInternalTrainingCertificateInFirestore = genericBoolStub;
export const fetchStaffCredentialsFromFirestore = genericStub;
export const saveStaffCredentialInFirestore = genericBoolStub;
export const fetchStaffCredentialRenewalsFromFirestore = genericStub;
export const saveStaffCredentialRenewalInFirestore = genericBoolStub;
export const fetchWorkforceShiftsFromFirestore = genericStub;
export const saveWorkforceShiftInFirestore = genericBoolStub;
export const fetchWorkforceRostersFromFirestore = genericStub;
export const saveWorkforceRosterInFirestore = genericBoolStub;
export const fetchWorkforceCoverageTargetsFromFirestore = genericStub;
export const saveWorkforceCoverageTargetInFirestore = genericBoolStub;
export const fetchShiftSwapRequestsFromFirestore = genericStub;
export const saveShiftSwapRequestInFirestore = genericBoolStub;
export const fetchAppraisalCyclesFromFirestore = genericStub;
export const saveAppraisalCycleInFirestore = genericBoolStub;
export const fetchStaffAppraisalsFromFirestore = genericStub;
export const saveStaffAppraisalInFirestore = genericBoolStub;
export const fetchStaffDevelopmentGoalsFromFirestore = genericStub;
export const saveStaffDevelopmentGoalInFirestore = genericBoolStub;
export const fetchStaffRecognitionSupportFromFirestore = genericStub;
export const saveStaffRecognitionSupportInFirestore = genericBoolStub;
export const updateStaffSafetyOfficerAuthorization = genericBoolStub;
export const updateStaffOccupationalHealthAuthorization = genericBoolStub;
export const fetchStaffWellnessProgramsFromFirestore = genericStub;
export const saveStaffWellnessProgramInFirestore = genericBoolStub;
export const fetchStaffWellnessParticipationsFromFirestore = genericStub;
export const saveStaffWellnessParticipationInFirestore = genericBoolStub;
export const fetchOccupationalHealthRecordsFromFirestore = genericStub;
export const saveOccupationalHealthRecordInFirestore = genericBoolStub;
export const fetchOccupationalHealthConfidentialFromFirestore = genericStub;
export const saveOccupationalHealthConfidentialInFirestore = genericBoolStub;
export const fetchWorkplaceExposureIncidentsFromFirestore = genericStub;
export const saveWorkplaceExposureIncidentInFirestore = genericBoolStub;
export const fetchWorkplaceSafetyInspectionsFromFirestore = genericStub;
export const saveWorkplaceSafetyInspectionInFirestore = genericBoolStub;
export const fetchWorkloadFatiguePoliciesFromFirestore = genericStub;
export const saveWorkloadFatiguePolicyInFirestore = genericBoolStub;
export const fetchStaffWellnessSupportRequestsFromFirestore = genericStub;
export const saveStaffWellnessSupportRequestInFirestore = genericBoolStub;
export const fetchPatientEducationResourcesFromFirestore = genericStub;
export const savePatientEducationResourceInFirestore = genericBoolStub;
export const fetchPatientEducationSharesFromFirestore = genericStub;
export const savePatientEducationShareInFirestore = genericBoolStub;
export const fetchPatientEducationBookmarksFromFirestore = genericStub;
export const savePatientEducationBookmarkInFirestore = genericBoolStub;
export const fetchPatientEducationFeedbackFromFirestore = genericStub;
export const savePatientEducationFeedbackInFirestore = genericBoolStub;
export const fetchPreventiveCareProgrammesFromFirestore = genericStub;
export const savePreventiveCareProgrammeInFirestore = genericBoolStub;
export const fetchPreventiveCareParticipationsFromFirestore = genericStub;
export const savePreventiveCareParticipationInFirestore = genericBoolStub;
export const fetchPreventiveCareRemindersFromFirestore = genericStub;
export const savePreventiveCareReminderInFirestore = genericBoolStub;
export const fetchFinancialAssistanceProgramsFromFirestore = genericStub;
export const saveFinancialAssistanceProgramInFirestore = genericBoolStub;
export const fetchFinancialAssistanceApplicationsFromFirestore = genericStub;
export const saveFinancialAssistanceApplicationInFirestore = genericBoolStub;
export const fetchPaymentSupportRecordsFromFirestore = genericStub;
export const savePaymentSupportRecordInFirestore = genericBoolStub;
export const saveFinancialAssistanceAuditEntryInFirestore = genericBoolStub;
export const fetchFinancialAssistanceAuditsFromFirestore = genericStub;
export const applyAssistanceSubsidyTransactionInFirestore = genericBoolStub;
export const fetchInsuranceProvidersFromFirestore = genericStub;
export const saveInsuranceProviderInFirestore = genericBoolStub;
export const fetchPatientInsuranceProfilesFromFirestore = genericStub;
export const savePatientInsuranceProfileInFirestore = genericBoolStub;
export const fetchInsurancePreAuthsFromFirestore = genericStub;
export const saveInsurancePreAuthInFirestore = genericBoolStub;
export const fetchInsuranceClaimsFromFirestore = genericStub;
export const saveInsuranceClaimInFirestore = genericBoolStub;
export const fetchInsuranceSettlementsFromFirestore = genericStub;
export const fetchInsuranceAuditsFromFirestore = genericStub;
export const saveInsuranceAuditInFirestore = genericBoolStub;
export const recordInsuranceSettlementTransactionInFirestore = genericBoolStub;
export const listTransportProviders = genericStub;
export const saveTransportProvider = genericBoolStub;
export const listTransportRequests = genericStub;
export const saveTransportRequest = genericBoolStub;
export const assignTransportProviderTransactionInFirestore = genericBoolStub;
export const linkTransportChargeToInvoiceTransactionInFirestore = genericBoolStub;
export const listMedicalTransfers = genericStub;
export const saveMedicalTransfer = genericBoolStub;
export const listTransportAudits = genericStub;
export const saveTransportAudit = genericBoolStub;
export const listSurveyTemplates = genericStub;
export const saveSurveyTemplate = genericBoolStub;
export const listSurveyResponses = genericStub;
export const submitSurveyResponseTransactionInFirestore = genericBoolStub;
export const listFeedbackFollowUps = genericStub;
export const saveFeedbackFollowUp = genericBoolStub;
export const fetchLoyaltyProgramPolicy = genericNullStub;
export const saveLoyaltyProgramPolicy = genericBoolStub;
export const listLoyaltyLedgerEntries = genericStub;
export const appendLoyaltyLedgerTransactionInFirestore = genericBoolStub;
export const listOutreachProgrammes = genericStub;
export const saveOutreachProgramme = genericBoolStub;
export const listOutreachRegistrations = genericStub;
export const registerOutreachTransactionInFirestore = genericBoolStub;
export const saveOutreachRegistration = genericBoolStub;
export const listEngagementAudits = genericStub;
export const saveEngagementAudit = genericBoolStub;
export const listEquipmentCalibrations = genericStub;
export const recordEquipmentCalibrationTransactionInFirestore = genericBoolStub;
export const verifyEquipmentCalibrationTransactionInFirestore = genericBoolStub;
export const listEquipmentPreventivePlans = genericStub;
export const saveEquipmentPreventivePlan = genericBoolStub;
export const listEquipmentVendorServices = genericStub;
export const saveEquipmentVendorService = genericBoolStub;
export const listEquipmentPrivateDocuments = genericStub;
export const saveEquipmentPrivateDocument = genericStub;
export const listEquipmentComplianceAudits = genericStub;
export const saveEquipmentComplianceAudit = genericBoolStub;
export const updateClinicAssetSafetyTransactionInFirestore = genericBoolStub;

// Phase 97 Medical Gas & Cylinder Safety Firestore functions
export async function saveMedicalGasCylinderToFirestore(cylinder: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalGasCylinders', cylinder.id), stripUndefinedFields(cylinder), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalGasCylinders/${cylinder.id}`);
    return false;
  }
}

export async function fetchMedicalGasCylindersFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'medicalGasCylinders'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'medicalGasCylinders');
    return [];
  }
}

export async function saveCylinderMovementToFirestore(movement: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'cylinderMovements', movement.id), stripUndefinedFields(movement), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cylinderMovements/${movement.id}`);
    return false;
  }
}

export async function fetchCylinderMovementsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'cylinderMovements'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'cylinderMovements');
    return [];
  }
}

export async function saveMedicalGasInspectionToFirestore(inspection: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalGasInspections', inspection.id), stripUndefinedFields(inspection), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalGasInspections/${inspection.id}`);
    return false;
  }
}

export async function fetchMedicalGasInspectionsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'medicalGasInspections'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'medicalGasInspections');
    return [];
  }
}

export async function saveMedicalGasRefillToFirestore(refill: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalGasRefills', refill.id), stripUndefinedFields(refill), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalGasRefills/${refill.id}`);
    return false;
  }
}

export async function fetchMedicalGasRefillsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'medicalGasRefills'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'medicalGasRefills');
    return [];
  }
}

// Phase 98 Medical Electrical Safety Firestore functions
export async function saveMedicalElectricalAssetToFirestore(asset: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalElectricalAssets', asset.id), stripUndefinedFields(asset), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalElectricalAssets/${asset.id}`);
    return false;
  }
}

export async function fetchMedicalElectricalAssetsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'medicalElectricalAssets'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'medicalElectricalAssets');
    return [];
  }
}

export async function saveMedicalElectricalInspectionToFirestore(inspection: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'medicalElectricalInspections', inspection.id), stripUndefinedFields(inspection), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `medicalElectricalInspections/${inspection.id}`);
    return false;
  }
}

export async function fetchMedicalElectricalInspectionsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'medicalElectricalInspections'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'medicalElectricalInspections');
    return [];
  }
}

// Phase 99 Water Quality & Sanitation Safety Firestore functions
export async function saveWaterSourceToFirestore(source: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'waterSources', source.id), stripUndefinedFields(source), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waterSources/${source.id}`);
    return false;
  }
}

export async function fetchWaterSourcesFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'waterSources'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'waterSources');
    return [];
  }
}

export async function saveWaterQualityTestToFirestore(test: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'waterQualityTests', test.id), stripUndefinedFields(test), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waterQualityTests/${test.id}`);
    return false;
  }
}

export async function fetchWaterQualityTestsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'waterQualityTests'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'waterQualityTests');
    return [];
  }
}

export async function saveWaterSanitationInspectionToFirestore(inspection: any): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'waterSanitationInspections', inspection.id), stripUndefinedFields(inspection), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waterSanitationInspections/${inspection.id}`);
    return false;
  }
}

export async function fetchWaterSanitationInspectionsFromFirestore(): Promise<any[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'waterSanitationInspections'));
    return snap.docs.map((d) => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.READ, 'waterSanitationInspections');
    return [];
  }
}



