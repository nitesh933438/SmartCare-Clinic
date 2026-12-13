export type StaffRole = 'Admin' | 'Doctor' | 'Receptionist' | 'Pharmacist' | 'Accountant' | string;
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown' | string;
export type VerificationStatus = 'Verified' | 'Unverified' | 'Pending' | 'Recorded' | 'Rejected' | 'Approved' | string;
export type ClinicModuleId = string;
export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'cancel' | 'export' | 'manage' | string;
export type ModulePermissionSet = Record<string, boolean>;
export type RoleModulePermissions = Record<string, ModulePermissionSet>;
export type RolePermissionsMatrix = Record<string, RoleModulePermissions>;
export type NotificationCategory = string;
export type NotificationType = string;
export type AppNotification = any;
export type AppPreferences = any;

export interface ClinicBranch {
  id: string;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  email?: string;
  timezone?: string;
  openingHours?: string;
  closingHours?: string;
  isDefault?: boolean;
  active?: boolean;
  [key: string]: any;
}

export interface Patient {
  id: string;
  patientId: string;
  name: string;
  phone: string;
  age: number;
  gender: string;
  bloodGroup: string;
  registrationDate: string;
  lastVisit?: string;
  allergies?: string[];
  address?: string;
  branchId?: string;
  status?: string;
  emergencyContact?: Record<string, any>;
  [key: string]: any;
}

export interface StaffMember {
  id: string;
  employeeId: string;
  uid?: string;
  name: string;
  role: StaffRole;
  designation?: string;
  department?: string;
  qualification?: string;
  licenseNumber?: string;
  phone?: string;
  email?: string;
  branchId?: string;
  branchIds?: string[];
  employmentStatus?: string;
  status?: string;
  [key: string]: any;
}

export interface Doctor {
  id: string;
  doctorId?: string;
  name: string;
  department: string;
  specialization?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface DoctorSetting {
  id?: string;
  doctorId?: string;
  [key: string]: any;
}

export interface Appointment {
  id: string;
  appointmentNumber?: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  branchId: string;
  department?: string;
  doctorName?: string;
  doctorId?: string;
  date: string;
  time: string;
  status: string;
  type?: string;
  reason?: string;
  tokenNumber?: number;
  assignedRoomNumber?: string;
  calledAt?: string;
  pausedAt?: string;
  rescheduleKey?: string;
  durationMinutes?: number;
  [key: string]: any;
}

export interface Consultation {
  id: string;
  consultationNumber?: string;
  patientId: string;
  patientName: string;
  doctorId?: string;
  doctorName?: string;
  department?: string;
  branchId?: string;
  date?: string;
  diagnosis?: string;
  prescriptions?: any[];
  status?: string;
  [key: string]: any;
}

export interface Prescription {
  id: string;
  rxNumber?: string;
  patientId?: string;
  patientName: string;
  doctorId?: string;
  doctorName?: string;
  date?: string;
  diagnosis?: string;
  items?: any[];
  status?: string;
  [key: string]: any;
}

export type PrescriptionRecord = Prescription;

export interface Medicine {
  id: string;
  name?: string;
  genericName?: string;
  category?: string;
  manufacturer?: string;
  batchNumber?: string;
  expiryDate?: string;
  mrp?: number;
  sellingPrice?: number;
  purchasePrice?: number;
  stock?: number;
  unit?: string;
  reorderLevel?: number;
  branchId?: string;
  [key: string]: any;
}

export interface MedicineBatch {
  id: string;
  medicineId: string;
  medicineName?: string;
  batchNumber?: string;
  expiryDate?: string;
  mrp?: number;
  sellingPrice?: number;
  purchasePrice?: number;
  stock?: number;
  unit?: string;
  branchId?: string;
  [key: string]: any;
}

export interface Invoice {
  id: string;
  invoiceNumber?: string;
  date?: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  consultationFee?: number;
  items?: any[];
  subtotal?: number;
  grandTotal?: number;
  paymentMode?: string;
  paymentStatus?: string;
  branchId?: string;
  [key: string]: any;
}

export interface BillingRefund {
  id: string;
  refundNumber?: string;
  invoiceId?: string;
  patientId?: string;
  patientName?: string;
  amount?: number;
  reason?: string;
  status?: string;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface DiagnosticOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DiagnosticResultRecord {
  id: string;
  resultNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ImagingOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ImagingReportRecord {
  id: string;
  reportNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface DispensingRecord {
  id: string;
  dispenseNumber?: string;
  patientId?: string;
  patientName?: string;
  items?: any[];
  branchId?: string;
  [key: string]: any;
}

export interface PaymentRecord {
  id: string;
  paymentNumber?: string;
  amount?: number;
  date?: string;
  [key: string]: any;
}

export interface FollowUpRecommendation {
  id: string;
  patientId?: string;
  patientCode?: string;
  patientName?: string;
  consultationId?: string;
  doctorId?: string;
  doctorName?: string;
  department?: string;
  recommendedDate?: string;
  reason?: string;
  status?: string;
  doctorApproved?: boolean;
  [key: string]: any;
}

export interface FollowUpRecallAttempt {
  id: string;
  followUpId?: string;
  patientId?: string;
  patientName?: string;
  channel?: string;
  attemptDate?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicWorkflowTask {
  id: string;
  taskCode?: string;
  title?: string;
  branchId?: string;
  status?: string;
  category?: string;
  priority?: string;
  slaPolicyId?: string;
  [key: string]: any;
}

export interface WorkflowSlaPolicy {
  id: string;
  branchId?: string;
  slaHours?: number;
  [key: string]: any;
}

export interface StaffLeaveRequest {
  id: string;
  staffId?: string;
  staffName?: string;
  leaveType?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  status?: string;
  branchId?: string;
  [key: string]: any;
}

export interface ClinicAssetRecord {
  id: string;
  assetCode?: string;
  name?: string;
  category?: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  branchId?: string;
  department?: string;
  purchaseDate?: string;
  purchaseCostPaise?: number;
  status?: string;
  [key: string]: any;
}

export interface ServiceVendorRecord {
  id: string;
  vendorCode?: string;
  name?: string;
  category?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface MaintenanceRequestRecord {
  id: string;
  requestNumber?: string;
  assetId?: string;
  assetCode?: string;
  assetName?: string;
  category?: string;
  priority?: string;
  branchId?: string;
  department?: string;
  location?: string;
  requesterUid?: string;
  requesterName?: string;
  description?: string;
  status?: string;
  [key: string]: any;
}

export interface WorkOrderRecord {
  id: string;
  workOrderCode?: string;
  maintenanceRequestId?: string;
  assetId?: string;
  assetCode?: string;
  assetName?: string;
  branchId?: string;
  department?: string;
  vendorId?: string;
  vendorName?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicalKnowledgeDocument {
  id: string;
  documentCode?: string;
  documentType?: string;
  category?: string;
  titleEn?: string;
  titleHi?: string;
  summaryEn?: string;
  summaryHi?: string;
  contentEn?: string;
  contentHi?: string;
  branchId?: string;
  targetAudience?: string;
  status?: string;
  versionNumber?: number;
  doctorApproved?: boolean;
  reviewDueDate?: string;
  tags?: string[];
  [key: string]: any;
}

export interface ClinicalHandoverRecord {
  id: string;
  handoverReference?: string;
  sourceDepartment?: string;
  destinationDepartment?: string;
  sourceStaffUid?: string;
  receivingStaffUid?: string;
  handoverDate?: string;
  handoverTime?: string;
  status?: string;
  operationalOnly?: boolean;
  branchId?: string;
  [key: string]: any;
}

export interface ClinicalQualityAuditRecord {
  id: string;
  auditCode?: string;
  title?: string;
  auditType?: string;
  branchId?: string;
  department?: string;
  status?: string;
  immutableClosed?: boolean;
  checklistItems?: any[];
  evidenceStorageKeys?: any[];
  findings?: any[];
  auditorUid?: string;
  auditorName?: string;
  [key: string]: any;
}

export interface ClinicalQualityImprovementPlan {
  id: string;
  planCode?: string;
  title?: string;
  branchId?: string;
  department?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface PatientSafetyAlert {
  id: string;
  alertReference?: string;
  title?: string;
  category?: string;
  severity?: string;
  branchId?: string;
  department?: string;
  description?: string;
  version?: number;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyIncidentRecord {
  id: string;
  incidentReference?: string;
  branchId?: string;
  department?: string;
  reportType?: string;
  confidentialReport?: boolean;
  reporterName?: string;
  reporterUid?: string;
  reporterRole?: string;
  description?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientSafetyCapaRecord {
  id: string;
  capaReference?: string;
  incidentId?: string;
  branchId?: string;
  department?: string;
  title?: string;
  description?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface VaccinationRecord {
  id: string;
  vaccinationNumber?: string;
  patientId?: string;
  patientName?: string;
  catalogueItemId?: string;
  vaccineName?: string;
  targetDisease?: string;
  doseNumber?: number;
  totalDosesInSeries?: number;
  scheduledDateTime?: string;
  status?: string;
  branchId?: string;
  [key: string]: any;
}

export interface VaccineCatalogueItem {
  id: string;
  name?: string;
  manufacturer?: string;
  targetDisease?: string;
  totalDosesInSeries?: number;
  storageTemperatureGuidance?: string;
  routeOfAdministration?: string;
  standardSite?: string;
  billingAmountPaise?: number;
  active?: boolean;
  [key: string]: any;
}

export interface AppNotification {
  id: string;
  title?: string;
  message?: string;
  type?: string;
  category?: string;
  timestamp?: string;
  read?: boolean;
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  branchId?: string;
  createdAt?: string;
  dedupKey?: string;
  relatedRecordId?: string;
  [key: string]: any;
}

export interface PatientCommunicationPreferences {
  patientUid?: string;
  smsEnabled?: boolean;
  emailEnabled?: boolean;
  [key: string]: any;
}

export interface PatientConsentRecord {
  id: string;
  patientId?: string;
  consentPurpose?: string;
  granted?: boolean;
  timestamp?: string;
  [key: string]: any;
}

export interface ClinicResource {
  id: string;
  name?: string;
  [key: string]: any;
}

export interface ResourceBooking {
  id: string;
  [key: string]: any;
}

export interface SpecialistDirectoryEntry {
  id: string;
  [key: string]: any;
}

export interface SecurityEventRecord {
  id: string;
  [key: string]: any;
}

export interface SecurityIncidentRecord {
  id: string;
  [key: string]: any;
}

export interface StaffDutySchedule {
  id: string;
  [key: string]: any;
}

export interface StaffAttendanceRecord {
  id: string;
  [key: string]: any;
}

export interface StaffCompetencyRecord {
  id: string;
  [key: string]: any;
}

export interface StaffTrainingAssignmentRecord {
  id: string;
  [key: string]: any;
}

export interface ClinicHolidayClosure {
  id: string;
  [key: string]: any;
}

export interface StaffCredentialRecord {
  id: string;
  [key: string]: any;
}

export interface StaffTrainingRecord {
  id: string;
  [key: string]: any;
}

export interface InternalTrainingCertificateRecord {
  id: string;
  [key: string]: any;
}

export interface WorkforceShiftRecord {
  id: string;
  [key: string]: any;
}

export interface EmergencyCartRecord {
  id: string;
  cartCode: string;
  cartName: string;
  cartType: string;
  branchId: string;
  department: string;
  physicalLocation: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  status: string;
  sealNumber?: string;
  sealedAt?: string;
  sealedByUid?: string;
  sealedByName?: string;
  sealBrokenRequiresInspection?: boolean;
  lastInspectionDate?: string;
  nextInspectionDueDate?: string;
  lastInspectionResult?: string;
  outOfServiceReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyCartTemplateItem {
  id: string;
  cartType: string;
  itemType: string;
  itemName: string;
  itemCode: string;
  medicineId?: string;
  requiredQuantity: number;
  unit: string;
  criticalLevel: string;
  maxExpiryDaysWarning?: number;
  updatedAt?: string;
  [key: string]: any;
}

export interface EmergencyCartInspectionRecord {
  id: string;
  inspectionCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  department: string;
  inspectionType: string;
  inspectorUid: string;
  inspectorName: string;
  inspectionDate: string;
  items: Array<{
    itemId: string;
    itemName: string;
    itemType: string;
    requiredQuantity: number;
    availableQuantity: number;
    batchNumber?: string;
    expiryDate?: string;
    condition: string;
    notes?: string;
  }>;
  status: string;
  approvalStatus: string;
  approverUid?: string;
  approvedByUid?: string;
  approverName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  findingsSummary: string;
  supportingDocReference?: string;
  expiredOrDamagedCount: number;
  shortagesCount: number;
  inspectionResult: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyReplenishmentRequestRecord {
  id: string;
  replenishmentCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  department: string;
  itemType: string;
  itemId: string;
  itemName: string;
  requestedQuantity: number;
  unit: string;
  reason: string;
  status: string;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  fulfilledByUid?: string;
  fulfilledByName?: string;
  fulfilledAt?: string;
  fulfillmentNotes?: string;
  linkedMedicineId?: string;
  linkedPurchaseOrderId?: string;
  linkedEquipmentId?: string;
  linkedMaintenanceRequestId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyCartSealEventRecord {
  id: string;
  eventCode: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  eventType: string;
  sealNumber?: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  reason: string;
  timestamp: string;
  createdAt: string;
  [key: string]: any;
}

// Phase 96 Emergency Response Coordination Types
export type EmergencyEventCategory =
  | 'Code Blue - Cardiac/Respiratory Arrest'
  | 'Code Red - Fire/Smoke Threat'
  | 'Code Black - Security/Violence'
  | 'Code Yellow - Facility/Hazard/Disaster'
  | 'Code Orange - Mass Casualty/External'
  | 'Medical Emergency - Acute Patient'
  | 'Rapid Response - Clinical Deterioration';

export type EmergencyEventSeverity = 'Low' | 'Moderate' | 'Severe' | 'Critical';

export type EmergencyEventStatus =
  | 'Reported'
  | 'Acknowledged'
  | 'Active'
  | 'Stabilized'
  | 'Transferred'
  | 'Closed';

export type EmergencyEscalationLevel =
  | 'Level 1 - Department Internal'
  | 'Level 2 - Branch-wide Team'
  | 'Level 3 - Senior Clinical / External Support';

export type EmergencyTeamRole =
  | 'Team Lead'
  | 'Airway Specialist'
  | 'Compressor / CPR'
  | 'Medication / IV Access'
  | 'Scribe / Recorder'
  | 'Runner / Logistics'
  | 'Support Staff';

export type EmergencyTeamMemberStatus = 'Pending' | 'Acknowledged' | 'On Scene' | 'Stood Down';

export interface EmergencyResponseTeamMember {
  id: string;
  staffId?: string;
  staffUid: string;
  staffName: string;
  staffRole: string;
  assignedRole: EmergencyTeamRole;
  status: EmergencyTeamMemberStatus;
  acknowledgedAt?: string;
  onSceneAt?: string;
  stoodDownAt?: string;
  notes?: string;
}

export type EmergencyTimelineEntryType =
  | 'Reported'
  | 'Acknowledged'
  | 'Team Assigned'
  | 'Clinical Action'
  | 'Cart / Equipment Deployed'
  | 'Escalation'
  | 'Transfer Initiated'
  | 'Stabilization'
  | 'Closure'
  | 'Correction Note';

export interface EmergencyResponseTimelineEntry {
  id: string;
  eventId: string;
  eventCode: string;
  branchId: string;
  entryType: EmergencyTimelineEntryType;
  description: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  metadata?: Record<string, any>;
  isCorrection?: boolean;
  refEntryId?: string;
  createdAt: string;
}

export interface EmergencyResponseEventRecord {
  id: string;
  eventCode: string;
  category: EmergencyEventCategory;
  severity: EmergencyEventSeverity;
  branchId: string;
  department: string;
  location: string;
  eventDateTime: string;
  status: EmergencyEventStatus;
  escalationLevel: EmergencyEscalationLevel;
  coordinatorUid: string;
  coordinatorName: string;
  coordinatorRole: string;
  summary: string;
  isPatientRelated: boolean;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  linkedCrashCartId?: string;
  linkedCrashCartCode?: string;
  linkedEquipmentIds?: string[];
  linkedTransportRequestId?: string;
  responseTeam: EmergencyResponseTeamMember[];
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  stabilizedAt?: string;
  stabilizedByUid?: string;
  transferredAt?: string;
  transferredToLocation?: string;
  transferredByUid?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closureNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface EmergencyReviewRecommendation {
  id: string;
  recommendation: string;
  actionType:
    | 'Policy Revision'
    | 'Staff Training'
    | 'Equipment / Cart Replenishment'
    | 'Workflow Optimization'
    | 'Facility Adjustment';
  assignedOwnerUid: string;
  assignedOwnerName: string;
  dueDate: string;
  status: 'Pending' | 'In Progress' | 'Implemented' | 'Verified';
  verifiedAt?: string;
  notes?: string;
}

export interface EmergencyPostIncidentReviewRecord {
  id: string;
  reviewCode: string;
  eventId: string;
  eventCode: string;
  branchId: string;
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Closed';
  eventSummary: string;
  timelineReviewNotes: string;
  resourceAvailabilityNotes: string;
  communicationCoordinationNotes: string;
  contributingOperationalFactors: string;
  lessonsLearned: string;
  recommendations: EmergencyReviewRecommendation[];
  leadReviewerUid: string;
  leadReviewerName: string;
  submittedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  closureNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}


export interface EmergencyComplianceAuditRecord {
  id: string;
  auditReference: string;
  cartId: string;
  cartCode: string;
  branchId: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  details: string;
  timestamp: string;
  createdAt: string;
  [key: string]: any;
}
