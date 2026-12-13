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

export interface EmergencyCartReplenishmentRequestRecord {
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

// --- Additional Core Clinic Domain Types & Interfaces for Test Suites & Modules ---

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
  phone?: string;
  active?: boolean;
  [key: string]: any;
}

export interface CriticalEscalationPolicy {
  id: string;
  testName?: string;
  criticalLow?: number;
  criticalHigh?: number;
  alertMessage?: string;
  notifyRoles?: string[];
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticTestCatalogItem {
  id: string;
  testCode?: string;
  name?: string;
  category?: string;
  department?: string;
  price?: number;
  fee?: number;
  tatHours?: number;
  sampleType?: string;
  description?: string;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticTestPackage {
  id: string;
  packageCode?: string;
  name?: string;
  tests?: string[];
  packagePrice?: number;
  discountPrice?: number;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticResultRecord {
  id: string;
  testId?: string;
  testName?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  category?: string;
  resultValue?: string;
  referenceRange?: string;
  unit?: string;
  status?: string;
  processingStatus?: string;
  assignedLabStaffUid?: string;
  enteredByUid?: string;
  date?: string;
  [key: string]: any;
}

export interface LegalDocumentCategoryConfig {
  id: string;
  categoryName?: string;
  description?: string;
  active?: boolean;
  [key: string]: any;
}

export interface LegalDocumentRecord {
  id: string;
  documentCode?: string;
  title?: string;
  categoryId?: string;
  categoryName?: string;
  branchId?: string;
  status?: string;
  verified?: boolean;
  expiryDate?: string;
  [key: string]: any;
}

export interface LegalRenewalTaskRecord {
  id: string;
  taskCode?: string;
  documentId?: string;
  title?: string;
  branchId?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface RegulatoryRequirementChecklistRecord {
  id: string;
  requirementCode?: string;
  title?: string;
  branchId?: string;
  status?: string;
  category?: string;
  [key: string]: any;
}

export interface MedicalCertificateRecord {
  id: string;
  certificateNumber?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  branchId?: string;
  issueDate?: string;
  purpose?: string;
  diagnosis?: string;
  recommendation?: string;
  status?: string;
  [key: string]: any;
}

export type DocumentStorageProvider = 'local' | 'r2' | 'firebase' | string;

export interface PatientDocumentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  title?: string;
  category?: string;
  branchId?: string;
  date?: string;
  storageObjectKey?: string;
  fileSize?: number;
  mimeType?: string;
  [key: string]: any;
}

export interface ClinicSettings {
  id?: string;
  clinicName?: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  currencySymbol?: string;
  taxPercent?: number;
  [key: string]: any;
}

export interface PatientFeedbackRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  rating?: number;
  comments?: string;
  date?: string;
  [key: string]: any;
}

export interface PatientPrivacyPreferences {
  id?: string;
  patientId?: string;
  shareRecordsWithFamily?: boolean;
  smsConsent?: boolean;
  emailConsent?: boolean;
  [key: string]: any;
}

export interface VisitClosureRecord {
  id: string;
  visitId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  closedByUid?: string;
  closedByName?: string;
  closureDate?: string;
  notes?: string;
  [key: string]: any;
}

export interface LoyaltyLedgerEntry {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  points?: number;
  type?: string;
  description?: string;
  date?: string;
  [key: string]: any;
}

export interface OutreachRegistrationRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  campaignTitle?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface SurveyResponseRecord {
  id: string;
  surveyId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  score?: number;
  feedback?: string;
  date?: string;
  [key: string]: any;
}

export interface ProcedureCatalogueItem {
  id: string;
  procedureCode?: string;
  name?: string;
  department?: string;
  category?: string;
  fee?: number;
  durationMinutes?: number;
  active?: boolean;
  [key: string]: any;
}

export interface ClinicalProcedureRecord {
  id: string;
  procedureId?: string;
  procedureName?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  branchId?: string;
  date?: string;
  status?: string;
  fee?: number;
  notes?: string;
  [key: string]: any;
}

export type POStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially Received' | 'Received' | 'Cancelled' | string;
export type ProcurementCategory = string;
export type ProcurementPriority = 'Low' | 'Normal' | 'Urgent' | 'Emergency' | string;
export type ProcurementRequestStatus = 'Draft' | 'Submitted' | 'Under Review' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially Received' | 'Completed' | 'Cancelled' | string;
export type VendorObservationType = string;
export type VendorObservationOutcome = string;

export interface ProcurementApprovalHistoryEntry {
  step: string;
  actorUid: string;
  actorName: string;
  action: string;
  timestamp: string;
  remarks?: string;
  [key: string]: any;
}

export interface ProcurementQuotationVersion {
  versionNumber: number;
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  validUntil: string;
  paymentTerms?: string;
  warrantyTerms?: string;
  changeNote?: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
  [key: string]: any;
}

export interface ProcurementQuotationRecord {
  id: string;
  quotationCode: string;
  procurementRequestId: string;
  branchId: string;
  supplierId: string;
  supplierName: string;
  itemSummary: string;
  quantity: number;
  unit: string;
  status: string;
  versionNumber: number;
  versions: ProcurementQuotationVersion[];
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  validUntil: string;
  sourceAttachment?: {
    storageObjectKey: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    sha256Checksum: string;
  };
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface ProcurementRequestItem {
  medicineId?: string;
  itemId?: string;
  itemName: string;
  unit: string;
  requestedQuantity: number;
  receivedQuantity?: number;
  unitEstimatePaise: number;
  notes?: string;
  [key: string]: any;
}

export interface ProcurementRequestRecord {
  id: string;
  requestCode: string;
  branchId: string;
  department: string;
  category: ProcurementCategory;
  title: string;
  justification: string;
  requiredByDate: string;
  priority: ProcurementPriority;
  status: ProcurementRequestStatus;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  items: ProcurementRequestItem[];
  approvalHistory: ProcurementApprovalHistoryEntry[];
  auditHistory: any[];
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  linkedPurchaseOrderId?: string;
  selectedQuotationId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface ProcurementApprovalPolicyConfig {
  id: string;
  policyCode?: string;
  branchId?: string;
  category?: string;
  nonAdminApprovalLimitPaise?: number;
  requireTwoLevelApprovalAbovePaise?: number;
  active?: boolean;
  updatedByUid?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ProcurementBudgetConfig {
  id: string;
  budgetCode?: string;
  branchId?: string;
  department?: string;
  periodLabel?: string;
  periodStart?: string;
  periodEnd?: string;
  allocatedPaise?: number;
  warningThresholdPct?: number;
  active?: boolean;
  createdByUid?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface VendorPerformanceObservationRecord {
  id: string;
  observationCode?: string;
  branchId?: string;
  supplierId?: string;
  supplierName?: string;
  relatedPurchaseOrderId?: string;
  relatedReceiptId?: string;
  relatedReturnId?: string;
  observationType?: any;
  outcome?: any;
  factualNotes?: string;
  deliveredOnTime?: boolean;
  recordedByUid?: string;
  recordedByName?: string;
  recordedAt?: string;
  [key: string]: any;
}

export interface ReorderSuggestionItem {
  medicineId: string;
  medicineName?: string;
  branchId?: string;
  currentUsableStock?: number;
  reorderLevel?: number;
  suggestedReorderQty?: number;
  isInformationalOnly?: boolean;
  [key: string]: any;
}

export interface SupplierPerformanceSummary {
  supplierId: string;
  supplierName?: string;
  totalOrders?: number;
  onTimeDeliveries?: number;
  [key: string]: any;
}

export interface BudgetUtilizationSummary {
  budget?: ProcurementBudgetConfig;
  allocatedPaise?: number;
  committedRequestPaise?: number;
  orderedPoPaise?: number;
  utilizationPct?: number;
  thresholdExceeded?: boolean;
  remainingPaise?: number;
  [key: string]: any;
}

export interface ProcurementDashboardMetrics {
  totalRequests?: number;
  pendingApprovals?: number;
  openPurchaseOrders?: number;
  activeBudgetsCount?: number;
  [key: string]: any;
}

export interface Supplier {
  id: string;
  supplierId?: string;
  name?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  drugLicenseNo?: string;
  creditDays?: number;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface PurchaseOrder {
  id: string;
  orderNumber?: string;
  supplierId?: string;
  supplierName?: string;
  date?: string;
  expectedDeliveryDate?: string;
  items?: any[];
  discount?: number;
  tax?: number;
  totalAmount?: number;
  totalPaise?: number;
  itemsCount?: number;
  paymentStatus?: string;
  status?: any;
  createdBy?: string;
  branchId?: string;
  department?: string;
  procurementRequestId?: string;
  procurementRequestCode?: string;
  quotationId?: string;
  quotationCode?: string;
  receiptRef?: string;
  [key: string]: any;
}

export interface PurchaseReceipt {
  id: string;
  receiptNumber?: string;
  poId?: string;
  supplierId?: string;
  supplierName?: string;
  supplierInvoiceRef?: string;
  receivedDate?: string;
  items?: any[];
  receivedBy?: string;
  [key: string]: any;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber?: string;
  supplierId?: string;
  supplierName?: string;
  poRef?: string;
  receiptRef?: string;
  date?: string;
  items?: any[];
  subtotal?: number;
  discount?: number;
  taxAmount?: number;
  freight?: number;
  grandTotal?: number;
  paidAmount?: number;
  outstandingAmount?: number;
  paymentStatus?: string;
  [key: string]: any;
}

export interface SupplierPayment {
  id: string;
  paymentId?: string;
  supplierId?: string;
  supplierName?: string;
  amount?: number;
  paymentMethod?: string;
  date?: string;
  recordedBy?: string;
  [key: string]: any;
}

export interface PurchaseReturn {
  id: string;
  returnNumber?: string;
  supplierId?: string;
  supplierName?: string;
  purchaseRef?: string;
  medicineName?: string;
  batchNumber?: string;
  returnQty?: number;
  reason?: string;
  date?: string;
  creditAmount?: number;
  status?: string;
  [key: string]: any;
}

export interface Expense {
  id: string;
  expenseId?: string;
  title?: string;
  category?: any;
  amount?: number;
  date?: string;
  paymentMode?: string;
  recordedBy?: string;
  branchId?: string;
  status?: any;
  [key: string]: any;
}

export interface CleaningTaskRecord {
  id?: string;
  taskCode?: string;
  taskNumber?: string;
  branchId?: string;
  department?: string;
  location?: string;
  status?: string;
  dueDate?: string;
  date?: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  assignedStaffRole?: string;
  verified?: boolean;
  areaType?: string;
  areaOrEquipmentName?: string;
  cleaningCategory?: string;
  delayOrMissReason?: string;
  [key: string]: any;
}

export interface ClinicalQaReviewCase {
  id: string;
  caseNumber?: string;
  branchId?: string;
  status?: string;
  title?: string;
  [key: string]: any;
}

export interface ClinicalSafetyObservationRecord {
  id: string;
  observationNumber?: string;
  branchId?: string;
  status?: string;
  description?: string;
  [key: string]: any;
}

export interface EmergencyIncidentRecord {
  id: string;
  incidentNumber?: string;
  branchId?: string;
  status?: string;
  description?: string;
  [key: string]: any;
}

export interface InfectionControlIncidentRecord {
  id?: string;
  incidentCode?: string;
  incidentNumber?: string;
  branchId?: string;
  department?: string;
  roomOrArea?: string;
  category?: string;
  severity?: string;
  title?: string;
  description?: string;
  immediateAction?: string;
  incidentDate?: string;
  incidentTime?: string;
  reportedByName?: string;
  status?: string;
  assignedReviewerUid?: string;
  resolutionNotes?: string;
  ipcExpensePaise?: number;
  restrictedSensitiveSummary?: string;
  [key: string]: any;
}

export interface PatientComplaintRecord {
  id: string;
  complaintNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  description?: string;
  [key: string]: any;
}

export interface WasteComplianceExceptionRecord {
  id: string;
  exceptionNumber?: string;
  branchId?: string;
  status?: string;
  description?: string;
  [key: string]: any;
}

export interface ImagingAppointment {
  id: string;
  appointmentNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  time?: string;
  [key: string]: any;
}

export interface ImagingReportAttachmentRef {
  id?: string;
  storageObjectKey?: string;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256Checksum?: string;
  [key: string]: any;
}

export interface ImagingTestCatalogItem {
  id: string;
  testCode?: string;
  name?: string;
  modality?: string;
  fee?: number;
  active?: boolean;
  [key: string]: any;
}

export interface TransportRequestRecord {
  id: string;
  requestCode?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  status?: string;
  pickupLocation?: string;
  dropLocation?: string;
  date?: string;
  [key: string]: any;
}

export interface VaccinationRecord {
  id: string;
  vaccineName?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  date?: string;
  batchNumber?: string;
  status?: string;
  [key: string]: any;
}

export interface PatientConsentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  consentType?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface PaymentRecord {
  id: string;
  paymentNumber?: string;
  patientId?: string;
  patientName?: string;
  amount?: number;
  paymentMode?: string;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface PatientSafetyAlert {
  id: string;
  alertCode?: string;
  patientId?: string;
  patientName?: string;
  severity?: string;
  description?: string;
  status?: string;
  branchId?: string;
  date?: string;
  [key: string]: any;
}

export interface PatientCommunicationPreferences {
  id?: string;
  patientId?: string;
  smsEnabled?: boolean;
  emailEnabled?: boolean;
  whatsappEnabled?: boolean;
  [key: string]: any;
}

export interface MaintenanceRequestRecord {
  id: string;
  requestCode?: string;
  branchId?: string;
  category?: string;
  description?: string;
  priority?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface WorkOrderRecord {
  id: string;
  workOrderCode?: string;
  branchId?: string;
  status?: string;
  title?: string;
  [key: string]: any;
}

export interface ImagingOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface ImagingReportRecord {
  id: string;
  reportNumber?: string;
  orderId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  findings?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface ClinicResource {
  id: string;
  resourceCode?: string;
  name?: string;
  branchId?: string;
  type?: string;
  active?: boolean;
  [key: string]: any;
}

export interface ResourceBooking {
  id: string;
  bookingCode?: string;
  resourceId?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffDutySchedule {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  date?: string;
  shift?: string;
  [key: string]: any;
}

export interface StaffLeaveRequest {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  [key: string]: any;
}

export interface SpecialistDirectoryEntry {
  id: string;
  name?: string;
  specialization?: string;
  branchId?: string;
  phone?: string;
  email?: string;
  [key: string]: any;
}

export interface SecurityEventRecord {
  id: string;
  eventCode?: string;
  branchId?: string;
  eventType?: string;
  description?: string;
  timestamp?: string;
  [key: string]: any;
}

export interface SecurityIncidentRecord {
  id: string;
  incidentCode?: string;
  branchId?: string;
  severity?: string;
  description?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffCompetencyRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  competencyTitle?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffTrainingAssignmentRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  trainingTitle?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicHolidayClosure {
  id: string;
  branchId?: string;
  date?: string;
  reason?: string;
  [key: string]: any;
}

export interface StaffCredentialRecord {
  id: string;
  staffId?: string;
  staffName?: string;
  credentialName?: string;
  expiryDate?: string;
  status?: string;
  [key: string]: any;
}

export interface StaffTrainingRecord {
  id: string;
  trainingTitle?: string;
  branchId?: string;
  date?: string;
  status?: string;
  [key: string]: any;
}

export interface InternalTrainingCertificateRecord {
  id: string;
  certificateNumber?: string;
  staffId?: string;
  staffName?: string;
  trainingTitle?: string;
  issueDate?: string;
  [key: string]: any;
}

export interface WorkforceShiftRecord {
  id: string;
  shiftName?: string;
  branchId?: string;
  startTime?: string;
  endTime?: string;
  [key: string]: any;
}

export interface VaccineCatalogueItem {
  id: string;
  vaccineCode?: string;
  name?: string;
  manufacturer?: string;
  price?: number;
  active?: boolean;
  [key: string]: any;
}

export interface DiagnosticOrder {
  id: string;
  orderNumber?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  testName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface DispensingRecord {
  id: string;
  dispenseNumber?: string;
  patientId?: string;
  patientName?: string;
  medicineName?: string;
  quantity?: number;
  branchId?: string;
  date?: string;
  [key: string]: any;
}

export interface FollowUpRecommendation {
  id: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  recommendedDate?: string;
  notes?: string;
  [key: string]: any;
}

export interface ClinicWorkflowTask {
  id: string;
  taskNumber?: string;
  branchId?: string;
  title?: string;
  status?: string;
  dueDate?: string;
  [key: string]: any;
}

export interface WorkflowSlaPolicy {
  id: string;
  policyName?: string;
  department?: string;
  targetHours?: number;
  active?: boolean;
  [key: string]: any;
}

export interface SoftwareLicenseRecord {
  id: string;
  licenseName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ClinicAssetRecord {
  id?: string;
  assetCode?: string;
  name?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItSupportTicketRecord {
  id: string;
  ticketNumber?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItDeviceAssignmentRecord {
  id: string;
  deviceCode?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface ItGovernancePolicyConfig {
  id: string;
  policyName?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface ServiceVendorRecord {
  id: string;
  vendorName?: string;
  branchId?: string;
  status?: string;
  [key: string]: any;
}

export interface AuthUser {
  uid: string;
  name?: string;
  email?: string;
  role?: StaffRole;
  branchId?: string;
  [key: string]: any;
}

export interface PayrollPolicyConfig {
  id: string;
  policyName?: string;
  branchId?: string;
  active?: boolean;
  [key: string]: any;
}

export interface SalaryPayment {
  id: string;
  paymentNumber?: string;
  staffId?: string;
  staffName?: string;
  amount?: number;
  date?: string;
  branchId?: string;
  [key: string]: any;
}

export interface TelemedicineConsentRecord {
  id: string;
  patientId?: string;
  patientName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface TelemedicineSessionRecord {
  id: string;
  sessionCode?: string;
  patientId?: string;
  patientName?: string;
  doctorId?: string;
  doctorName?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export type TelemedicineSessionStatus = string;

export type EmergencyUrgencyLevel = string;
export type MobilityRequirement = string;
export type TransferStatus = string;
export type TransportLifecycleStatus = string;
export type TransportPriority = string;
export type TransportProviderCategory = string;
export type TransportPurpose = string;
export type VehicleStatus = string;

export interface MedicalTransferRecord {
  id: string;
  transferCode?: string;
  patientId?: string;
  patientName?: string;
  fromLocation?: string;
  toLocation?: string;
  status?: string;
  date?: string;
  [key: string]: any;
}

export interface TransportProviderRecord {
  id: string;
  providerName?: string;
  phone?: string;
  active?: boolean;
  [key: string]: any;
}

export type PaymentMode = string;
export type VaccinationDoseStatus = string;
export type VaccineAdministrationRoute = string;

export type SuspiciousActivityDetection = any;
export type SecurityIncidentCategory = any;
export type SecurityIncidentSeverity = any;
export type SecurityIncidentStatus = any;
export type StaffAccessReviewStatus = any;

export type ComplaintCategoryConfig = any;
export type ComplaintEscalationPolicy = any;
export type ComplaintPriority = any;
export type ComplaintStatus = any;
export type FeedbackExperienceAspect = any;

export type StaffCredentialRenewalRecord = any;
export type StaffCredentialType = any;
export type StaffCredentialVerificationMethod = any;
export type StaffCredentialVerificationStatus = any;

export type EmploymentStatus = any;

export type AppraisalCategoryEvaluation = any;
export type AppraisalCycleStatus = any;
export type AppraisalEvaluationCategory = any;
export type AppraisalRecordStatus = any;
export type DevelopmentGoalStatus = any;
export type QualitativePerformanceDescriptor = any;
export type StaffAppraisalRecord = any;
export type StaffDevelopmentGoalRecord = any;
export type StaffRecognitionSupportRecord = any;
export type StaffRecognitionSupportType = any;
export type WorkflowTaskPriority = any;

export type ShiftSwapRequestRecord = any;
export type ShiftSwapRequestType = any;
export type WorkforceCoverageDepartment = any;
export type WorkforceRosterVersionRecord = any;
export type WorkforceShiftCategory = any;

export type StaffTrainingCategory = any;
export type StaffTrainingStatus = any;
export type StaffTrainingAssignmentStatus = any;
export type CompetencyResult = any;

export type OccupationalDocumentVerificationStatus = any;
export type OccupationalFitnessStatus = any;
export type OccupationalHealthAssessmentStatus = any;
export type OccupationalHealthAssessmentType = any;
export type OccupationalHealthRecord = any;
export type OccupationalWorkRestrictionType = any;
export type SafetyInspectionAreaType = any;
export type SafetyInspectionChecklistItem = any;
export type SafetyInspectionRiskLevel = any;
export type StaffWellnessProgramRecord = any;
export type StaffWellnessSupportRequestRecord = any;
export type WellnessEnergyBand = any;
export type WellnessProgramCategory = any;
export type WellnessSupportRequestCategory = any;
export type WellnessWorkloadFeel = any;
export type WorkplaceExposureCategory = any;
export type WorkplaceExposureFollowUpStatus = any;
export type WorkplaceExposureIncidentRecord = any;
export type WorkplaceSafetyInspectionRecord = any;

export type SupplierLedgerEntry = any;

export type WorkflowAutomationRuleConfig = any;
export type WorkflowTaskCategory = any;
export type WorkflowTaskLifecycleStatus = any;
export type WorkflowTaskSourceModule = any;

export type LegalRequirementReviewFrequency = any;
export type LegalRequirementTrackingStatus = any;
export type LegalVerificationOutcome = any;
export type MaintenanceRequestCategory = any;
export type MaintenanceRequestPriority = any;
export type MaintenanceRequestStatus = any;
export type ServiceVendorCategory = any;
export type WorkOrderPartItem = any;
export type WorkOrderStatus = any;

export type CertificateTemplateConfig = any;
export type CertificateType = any;
export type CertificateVerificationView = any;
export type MedicalCertificateStatus = any;

export type EducationContentCategory = any;
export type EducationContentStatus = any;
export type EducationContentType = any;
export type PatientEducationResourceRecord = any;
export type PreventiveCareProgrammeRecord = any;
export type PreventiveProgrammeCategory = any;

export type PatientSafetyAlertCategory = any;
export type PatientSafetyAlertReviewDecision = any;
export type PatientSafetyAlertSeverity = any;
export type PatientSafetyAlertSource = any;
export type PatientSafetyCapaRecord = any;
export type PatientSafetyIncidentRecord = any;
export type SafetyCapaPriority = any;
export type SafetyCapaStatus = any;
export type SafetyCapaType = any;
export type SafetyContributingFactorCategory = any;
export type SafetyIncidentCategory = any;
export type SafetyIncidentFiveWhyEntry = any;
export type SafetyIncidentReportType = any;
export type SafetyIncidentStatus = any;

export type AdrReactionType = any;
export type AdrSeverity = any;

export type AllergyCheckResult = any;
export type AllergyWarningAcknowledgement = any;
export type PrescriptionApprovalStatus = any;
export type PrescriptionItem = any;
export type PrescriptionRejectionRecord = any;
export type PrescriptionReviewStatus = any;

export type ProcedureStatus = any;
export type PreProcedureChecklistItem = any;

export type QualityCapaLinkedType = any;
export type QualityIndicatorCategory = any;
export type QualityIndicatorComputedMetricKey = any;
export type QualityIndicatorMeasurementMethod = any;
export type QualityImprovementProjectStatus = any;
export type QualityReportingPeriodType = any;
export type QualityTargetDirection = any;
export type RcaFishboneCategories = any;
export type SafetyInvestigationCase = any;
export type SafetyInvestigationCategory = any;
export type SafetyInvestigationSeverity = any;
export type SafetyInvestigationSourceModule = any;

export type ImagingModality = any;
export type ImagingWorkflowStatus = any;
export type StaffAccessReviewCycleRecord = any;

export type DocumentCategory = any;
export type InsuranceClaimRecord = any;
export type InsuranceClaimStatus = any;
export type InsuranceClaimType = any;
export type InsuranceDependentRelationship = any;
export type InsuranceDirectoryStatus = any;
export type InsurancePolicyType = any;
export type InsurancePreAuthRecord = any;
export type InsurancePreAuthStatus = any;
export type InsuranceProfileVerificationStatus = any;
export type InsuranceProviderDirectoryRecord = any;
export type InsuranceProviderType = any;
export type InsuranceSettlementMode = any;
export type PatientInsuranceProfileRecord = any;

export type ItDeviceCategory = any;
export type ItAssetCondition = any;
export type SoftwareLicenseType = any;
export type ItSupportTicketCategory = any;
export type ItSupportTicketPriority = any;
export type ItSupportTicketStatus = any;

export type DiagnosticParameterConfig = any;
export type DiagnosticSample = any;
export type DiagnosticSampleStatus = any;
export type DiagnosticSampleType = any;
export type LabProcessingStatus = any;
export type CriticalBasis = any;
export type CriticalResultAlert = any;
export type DiagnosticQcConfig = any;
export type DiagnosticQcRecord = any;
export type QcReviewStatus = any;

export type LegalDocumentStatus = any;
export type LegalDocumentVisibilityScope = any;
export type LegalRenewalStatus = any;

export type ExternalMedicalRecord = any;
export type ExternalRecordCategory = any;
export type ExternalRecordFacilityType = any;
export type ExternalRecordConsentMethod = any;
export type ExternalRecordImportStatus = any;
export type ReconciledMedication = any;
export type ReconciledFinding = any;

export type AssistanceApplicationStatus = any;
export type AssistanceCategory = any;
export type AssistanceChecklistItem = any;
export type AssistanceDocumentRef = any;
export type AssistanceProgramStatus = any;
export type FinancialAssistanceApplicationRecord = any;
export type FinancialAssistanceProgramRecord = any;
export type PaymentSupportRecord = any;
export type PaymentSupportStatus = any;
export type PaymentSupportType = any;

export type CashRegisterSession = any;
export type FinancialAdjustmentActionType = any;
export type FinancialAdjustmentTargetType = any;
export type PaymentReconciliationMethod = any;
export type PaymentReconciliationRecord = any;
export type ReceivableFollowUpChannel = any;
export type ReconciliationExceptionType = any;

export type CompensationComponentCategory = any;
export type EmployeePayslipRecord = any;
export type EmploymentCategory = any;
export type PayrollCorrectionType = any;
export type PayrollRunRecord = any;
export type StaffCompensationStructure = any;

export type CleaningAreaType = any;
export type CleaningCategory = any;
export type CleaningFrequency = any;
export type EquipmentDisinfectionMethod = any;
export type HandHygieneObservationCategory = any;
export type HandHygieneObservationRecord = any;
export type HandHygieneOutcome = any;
export type HandHygieneShift = any;
export type InfectionControlAuditRecord = any;
export type InfectionControlPolicyRecord = any;
export type IpcAuditChecklistCategory = any;
export type IpcAuditChecklistItem = any;
export type IpcAuditMode = any;
export type IpcCorrectiveActionRecord = any;
export type IpcCorrectiveActionSourceType = any;
export type IpcIncidentCategory = any;
export type IpcIncidentSeverity = any;
export type IpcPolicyCategory = any;
export type IpcTrainingCategory = any;
export type StaffIpcTrainingRecord = any;

export type EmergencyDrillRecord = any;
export type EmergencyDrillType = any;
export type EmergencyEquipmentRecord = any;
export type EmergencyEquipmentType = any;
export type EmergencyIncidentCategory = any;
export type EmergencyIncidentSeverity = any;
export type FireSafetyChecklistItem = any;
export type FireSafetyInspectionMode = any;
export type FireSafetyInspectionRecord = any;
export type SafetyCorrectiveActionRecord = any;
export type SafetyCorrectiveActionSourceType = any;
export type StaffSafetyTrainingCategory = any;
export type StaffSafetyTrainingRecord = any;

export type BranchEmergencyProfile = any;
export type DisclosureRecipientCategory = any;
export type PatientDataAccessRequest = any;
export type PatientDataRequestStatus = any;
export type PatientDataRequestType = any;
export type PrivacyIncidentCategory = any;
export type PrivacyIncidentRecord = any;
export type PrivacyIncidentSeverity = any;
export type PrivacyIncidentStatus = any;
export type RetentionHoldRecord = any;
export type RetentionHoldType = any;
export type RetentionLegalReviewStatus = any;
export type RetentionRecordCategory = any;
export type RetentionReviewOutcome = any;

export type CrmCampaignStatus = any;
export type CrmEngagementTask = any;
export type CrmEngagementTaskCategory = any;
export type CrmFollowUpOutcome = any;
export type CrmMessageTemplate = any;
export type CrmTemplateCategory = any;
export type PatientRelationshipStatus = any;
export type DatePresetId = any;
export type ConsentChannel = any;
export type ConsentPurpose = any;
export type ConsentStatus = any;
export type DataExportDisclosureRecord = any;
export type DataRetentionPolicyRecord = any;
export type DisclosureApprovalStatus = any;
export type DisclosurePurpose = any;
export type IdentityVerificationStatus = any;

export type ClinicalQualityIndicatorComputedResult = any;
export type ClinicalQualityIndicatorDefinition = any;
export type ImprovementClosureDecision = any;
export type PdsaStage = any;
export type ClinicalSafetyCategory = any;
export type DoctorRiskCategory = any;
export type SafetyFlagLifecycleStatus = any;
export type SafetyLinkedRecordType = any;
export type SafetyObservationSource = any;
export type ClinicalDocumentationTemplate = any;
export type ConsultationDraftBackup = any;
export type DiagnosticOrderPriority = any;
export type ImagingOrderPriority = any;
export type CrmCampaignChannel = any;

export type AuditChecklistResponse = any;
export type AuditFindingSeverity = any;
export type ClinicalQualityAuditChecklistItem = any;
export type ClinicalQualityAuditFinding = any;
export type ClinicalQualityAuditRecord = any;
export type ClinicalQualityAuditType = any;
export type ClinicalQualityImprovementPlan = any;

export type KnowledgeVisibilityScope = any;
export type ClinicalQaChecklistFieldCheck = any;
export type ClinicalQaChecklistItemConfig = any;
export type ClinicalQaChecklistTemplate = any;
export type ClinicalQaFindingCategory = any;
export type ClinicalQaRecordType = any;
export type ClinicalQaResolutionStatus = any;
export type ClinicalQaReviewCategory = any;

export type ClinicalHandoverRecord = any;
export type ClinicalHandoverStatus = any;
export type ClinicalHandoverType = any;
export type HandoverPendingItemRef = any;
export type HandoverSbarContent = any;
export type ClinicalKnowledgeDocument = any;
export type KnowledgeDocumentStatus = any;
export type KnowledgeDocumentType = any;

export type GovernanceCommitteeRecord = any;
export type CommitteeMeetingRecord = any;
export type InternalComplianceReviewRecord = any;
export type InternalComplianceOutcome = any;
export type InternalComplianceApprovalStatus = any;
export type StaffPolicyAcknowledgementRecord = any;
export type GovernanceActionRecord = any;
export type ClinicalHandoverPriority = any;

export type DoctorMonitoringPlanRecord = any;
export type MonitoringMeasurementType = any;
export type ClinicalGovernancePolicyRecord = any;
export type ClinicalGovernancePolicyCategory = any;
export type ClinicalGovernancePolicyStatus = any;

export type ChronicConditionCategory = any;
export type ChronicConditionRecord = any;
export type ChronicConditionStatus = any;
export type ChronicReviewRecord = any;
export type ChronicReviewStatus = any;

export type BiDomainId = any;
export type BiQueryScope = any;
export type BiTrendInterval = any;
export type ClinicalCarePlanRecord = any;
export type CarePlanStatus = any;
export type CarePlanObjectiveStatus = any;

// Phase 97: Medical Gas, Oxygen Supply & Cylinder Safety Management Types
export type MedicalGasType = 'Oxygen (O2)' | 'Nitrous Oxide (N2O)' | 'Medical Air' | 'Carbon Dioxide (CO2)' | 'Nitrogen' | string;
export type CylinderStatus = 'Available' | 'In Use' | 'Empty' | 'Reserved' | 'Quarantined' | 'Maintenance Required' | 'Retired' | string;
export type CylinderOwnership = 'Owned' | 'Rented' | 'Consignment' | string;
export type CylinderCapacity = 'D-Size (Small)' | 'E-Size (Medium)' | 'F-Size (Large)' | 'G-Size' | 'H-Size (Jumbo)' | 'Manifold Bank' | string;

export interface MedicalGasCylinderRecord {
  id: string;
  cylinderCode: string;
  gasType: MedicalGasType;
  supplierId: string;
  supplierName: string;
  capacity: CylinderCapacity;
  serialNumber: string;
  batchNumber?: string;
  ownership: CylinderOwnership;
  branchId: string;
  storageLocation: string;
  acquisitionDate: string;
  lastInspectionDate?: string;
  nextInspectionDate?: string;
  status: CylinderStatus;
  hydrostaticTestDueDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface CylinderMovementRecord {
  id: string;
  movementCode: string;
  cylinderId: string;
  cylinderCode: string;
  branchId: string;
  movementType: 'Receipt' | 'Transfer' | 'Issue' | 'Return' | 'Quarantine' | 'Refill Dispatch' | 'Refill Return' | 'Retirement' | string;
  fromLocation?: string;
  toLocation?: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  notes: string;
  createdAt: string;
  [key: string]: any;
}

export interface MedicalGasInspectionRecord {
  id: string;
  inspectionCode: string;
  cylinderId: string;
  cylinderCode: string;
  branchId: string;
  storageLocation: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
  generalObservations: string;
  safetyEscalationRequired: boolean;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface MedicalGasRefillRequestRecord {
  id: string;
  refillCode: string;
  branchId: string;
  cylinderIds: string[];
  supplierId: string;
  supplierName: string;
  status: 'Pending Approval' | 'Approved' | 'Dispatched to Supplier' | 'Received & Verified' | 'Rejected' | 'Cancelled' | string;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  receivedByUid?: string;
  receivedByName?: string;
  receivedAt?: string;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

// Phase 98: Medical Electrical Safety, Device Testing & Electrical Compliance Types
export type ElectricalSafetyClassification =
  | 'Class I (Protective Earthing)'
  | 'Class II (Double Insulated)'
  | 'Class III (SELV)'
  | 'Applied Part Type BF'
  | 'Applied Part Type CF'
  | string;

export type ElectricalInspectionStatus = 'Pending' | 'Passed' | 'Failed' | 'Safety Review Required' | 'Out of Service' | string;

export interface MedicalElectricalSafetyRecord {
  id: string;
  assetCode: string;
  equipmentName: string;
  category: string;
  manufacturer: string;
  model: string;
  serialNumber: string;
  branchId: string;
  department: string;
  safetyClassification: ElectricalSafetyClassification;
  operationalStatus: 'Operational' | 'Safety Review Required' | 'Out of Service' | string;
  lastInspectionDate?: string;
  nextInspectionDate: string;
  responsibleInspectorUid?: string;
  responsibleInspectorName?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface MedicalElectricalInspectionRecord {
  id: string;
  inspectionCode: string;
  assetId: string;
  assetCode: string;
  branchId: string;
  department: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  testInstrumentId: string;
  testInstrumentCode: string;
  testInstrumentCalibrationValid: boolean;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; measurementValue?: string; observations?: string }>;
  earthContinuityOhms?: number;
  insulationResistanceMohms?: number;
  earthLeakageMa?: number;
  generalObservations: string;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  linkedWorkOrderId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

// Phase 99: Water Quality, Water Supply & Sanitation Safety Management Types
export type WaterSourceCategory =
  | 'Municipal Supply'
  | 'Borewell / Groundwater'
  | 'Storage Tank'
  | 'Drinking Water Dispenser'
  | 'Filtration & Treatment System'
  | string;

export type WaterSourceStatus = 'Operational' | 'Restricted / Boiling Advisory' | 'Out of Service' | string;
export type WaterTestStatus = 'Pending' | 'Submitted' | 'Verified' | 'Requires Review' | 'Failed' | string;

export interface WaterSourceRecord {
  id: string;
  sourceCode: string;
  sourceName: string;
  category: WaterSourceCategory;
  branchId: string;
  location: string;
  department: string;
  installationDate: string;
  providerOrSupplier?: string;
  operationalStatus: WaterSourceStatus;
  lastInspectionDate?: string;
  nextInspectionDate: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface WaterQualityTestRecord {
  id: string;
  testCode: string;
  sourceId: string;
  sourceName: string;
  branchId: string;
  collectionDate: string;
  sampleNumber: string;
  collectorName: string;
  testingLaboratory: string;
  labReportRef: string;
  parameters: Array<{ parameter: string; unit: string; measuredValue: string; standardLimit: string; outcome: 'Pass' | 'Fail' }>;
  status: WaterTestStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface WaterSanitationInspectionRecord {
  id: string;
  inspectionCode: string;
  sourceId: string;
  sourceName: string;
  branchId: string;
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  inspectionDate: string;
  outcome: 'Pass' | 'Fail' | 'Requires Review';
  checklist: Array<{ item: string; status: 'Pass' | 'Fail' | 'N/A'; observations?: string }>;
  generalObservations: string;
  status: 'Pending Review' | 'Approved' | 'Rejected';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}



