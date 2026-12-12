export type StaffRole = 'Admin' | 'Doctor' | 'Receptionist' | 'Pharmacist' | 'Accountant';
export type UserRole = StaffRole | 'Chief Doctor' | 'Consultant Doctor' | 'Receptionist / Billing';
export type AccountStatus = 'active' | 'pending' | 'suspended' | 'rejected';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  role: StaffRole;
  status: AccountStatus;
  department: string;
  clinicId: string;
  branchId?: string;
  branchIds?: string[];
  labAuthorized?: boolean;
  clinicalAuditorAuthorized?: boolean;
  itAuthorized?: boolean;
  privacyAuthorized?: boolean;
  recoveryAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  occupationalHealthAuthorized?: boolean;
  auditScopeBranchIds?: string[];
  createdAt: string;
  lastLogin?: string;
  phone?: string;
}

export interface AuthUser {
  id: string;
  uid?: string;
  staffId?: string;
  name: string;
  email: string;
  role: StaffRole;
  status: AccountStatus;
  avatarUrl?: string;
  department: string;
  clinicId: string;
  branchId?: string;
  branchIds?: string[];
  labAuthorized?: boolean;
  clinicalAuditorAuthorized?: boolean;
  itAuthorized?: boolean;
  privacyAuthorized?: boolean;
  recoveryAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  occupationalHealthAuthorized?: boolean;
  auditScopeBranchIds?: string[];
}

export type Gender = 'Male' | 'Female' | 'Other';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';

export type PatientRecordStatus = 'Active' | 'Archived';

export interface Patient {
  id: string;
  patientId: string; // e.g. SC-2026-1042
  name: string;
  phone: string;
  age: number;
  gender: Gender;
  bloodGroup: BloodGroup;
  registrationDate: string;
  lastVisit: string;
  allergies: string[];
  address: string;
  emergencyContact: {
    name: string;
    relationship: string;
    phone: string;
  };
  chronicConditions?: string[];
  branchId?: string;
  portalUid?: string;
  status?: PatientRecordStatus;
  archivedAt?: string;
  archivedBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type AppointmentStatus =
  | 'Scheduled'
  | 'Checked In'
  | 'Waiting'
  | 'Paused'
  | 'Called'
  | 'In Consultation'
  | 'Completed'
  | 'No Show'
  | 'Cancelled';
export type AppointmentType = 'General Checkup' | 'Follow-up' | 'Emergency' | 'Vaccination' | 'Consultation';

export type PortalBookingConfirmationStatus =
  | 'Pending Clinic Confirmation'
  | 'Confirmed'
  | 'Declined';

export interface PortalRescheduleRequest {
  requestedDate: string;
  requestedTime: string;
  reason: string;
  status: 'Pending Clinic Approval' | 'Approved' | 'Declined';
  requestedAt: string;
  reviewedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNotes?: string;
}

export interface QueueCorrectionAuditEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus: AppointmentStatus;
  nextStatus: AppointmentStatus;
  reason: string;
  isManualAdjustment: boolean;
  previousRoomNumber?: string;
  nextRoomNumber?: string;
}

export interface Appointment {
  id: string;
  tokenNumber: number;
  patientId: string;
  patientName: string;
  patientPhone: string;
  doctorId?: string;
  doctorName: string;
  department: string;
  date: string;
  time: string;
  type: AppointmentType;
  status: AppointmentStatus;
  symptoms: string;
  fee: number;
  bookingSource?: 'Reception' | 'Walk-in' | 'Follow-up' | 'Patient Portal';
  patientUid?: string;
  cancellationRequested?: boolean;
  cancellationReason?: string;
  cancellationRequestedAt?: string;
  idempotencyKey?: string;
  durationMinutes?: number;
  createdAt?: string;
  rescheduledAt?: string;
  rescheduleReason?: string;
  rescheduleKey?: string;
  followUpId?: string;
  branchId?: string;
  // Phase 54 Reception & Waiting Room Management
  checkedInAt?: string;
  checkedInByUid?: string;
  checkedInByName?: string;
  arrivalStatus?: 'On Time' | 'Early' | 'Late';
  isWalkIn?: boolean;
  calledAt?: string;
  calledByUid?: string;
  calledByName?: string;
  assignedRoomId?: string;
  assignedRoomNumber?: string;
  queueAdjustmentReason?: string;
  queueAdjustedAt?: string;
  queueAdjustedByName?: string;
  noShowRecordedAt?: string;
  noShowRecordedByName?: string;
  // Phase 75 Digital Front Desk & Patient Journey Extensions
  confirmationStatus?: PortalBookingConfirmationStatus;
  confirmedAt?: string;
  confirmedByUid?: string;
  confirmedByName?: string;
  identityConfirmed?: boolean;
  identityConfirmedAt?: string;
  identityConfirmedByName?: string;
  pausedAt?: string;
  pausedByUid?: string;
  pausedByName?: string;
  pauseReason?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  rescheduleRequest?: PortalRescheduleRequest;
  queueAuditTrail?: QueueCorrectionAuditEntry[];
}

export type PrescriptionApprovalStatus = 'Draft' | 'Approved';
export type RxDispensingStatus = 'Pending' | 'Partially Dispensed' | 'Fully Dispensed';

export interface PrescriptionItem {
  medicineId?: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity?: number;
  instructions: string;
}

export interface ClinicalRevisionSnapshot {
  revisionNumber: number;
  editedAt: string;
  editedByUid: string;
  editedByName: string;
  editedByRole: StaffRole;
  editReason: string;
  previousDiagnosis: string;
  previousChiefComplaints: string;
  previousClinicalNotes: string;
  previousVitals: PatientVisit['vitals'];
  previousPrescriptions: PrescriptionItem[];
  previousPrescriptionStatus?: PrescriptionApprovalStatus;
  previousApprovedByName?: string;
  previousApprovedAt?: string;
  previousExaminationNotes?: string;
  previousTreatmentPlan?: string;
  previousRxReviewStatus?: PrescriptionReviewStatus;
  previousRxRejectionReason?: string;
}

export type PrescriptionReviewStatus = 'Pending Review' | 'Approved' | 'Rejected';

export interface PrescriptionRejectionRecord {
  rejected: boolean;
  reason: string;
  rejectedAt: string;
  rejectedByUid: string;
  rejectedByName: string;
  revisionNumber: number;
}

export interface PatientVisit {
  id: string;
  appointmentId?: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  doctorId?: string;
  date: string;
  vitals: {
    bloodPressure: string;
    pulse: number;
    temperature: number;
    weight: number;
    spo2: number;
    heightCm?: number;
  };
  chiefComplaints: string;
  examinationNotes?: string;
  diagnosis: string;
  treatmentPlan?: string;
  clinicalNotes: string;
  followUpDays: number;
  prescriptionStatus?: PrescriptionApprovalStatus;
  rxReviewStatus?: PrescriptionReviewStatus;
  rxRejection?: PrescriptionRejectionRecord;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdAt?: string;
  createdByUid?: string;
  createdByName?: string;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
  startedAt?: string;
  completedAt?: string;
  documentationStatus?: 'Draft' | 'Completed';
  identityConfirmed?: boolean;
  identityConfirmedAt?: string;
  identityConfirmedByName?: string;
  templateId?: string;
  templateName?: string;
  templateVersion?: number;
  structuredSections?: Record<string, string>;
  revisionNumber?: number;
  revisionHistory?: ClinicalRevisionSnapshot[];
  idempotencyKey?: string;
  dispensedQtyByItem?: Record<string, number>;
  dispensingStatus?: RxDispensingStatus;
  lastDispensedAt?: string;
  lastDispensedByUid?: string;
  lastDispensedByName?: string;
  branchId?: string;
  allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
  allergyCheckSnapshot?: AllergyCheckResult;
}

export type Consultation = PatientVisit & {
  prescriptions: PrescriptionItem[];
};

export interface PrescriptionRecord {
  id: string;
  rxNumber: string;
  visitId?: string;
  consultationId?: string;
  patientId: string;
  patientName: string;
  doctorId?: string;
  doctorName: string;
  date: string;
  diagnosis: string;
  items: PrescriptionItem[];
  instructions?: string;
  followUpDays?: number;
  prescriptionStatus?: PrescriptionApprovalStatus;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  revisionNumber?: number;
  dispensedQtyByItem?: Record<string, number>;
  dispensingStatus?: RxDispensingStatus;
  lastDispensedAt?: string;
  lastDispensedByUid?: string;
  lastDispensedByName?: string;
  allergyWarningAcknowledgement?: AllergyWarningAcknowledgement;
  allergyCheckSnapshot?: AllergyCheckResult;
}

export type MedicineCategory =
  | 'Antibiotics'
  | 'Analgesics & Pain'
  | 'Cardiovascular'
  | 'Diabetes'
  | 'Antacids & GI'
  | 'Respiratory & Allergy'
  | 'Vitamins & Minerals'
  | 'Dermatology'
  | 'Pediatric Drops'
  | 'Vaccines';

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  category: MedicineCategory;
  manufacturer: string;
  batchNumber: string;
  expiryDate: string; // YYYY-MM-DD
  mrp: number; // INR
  sellingPrice: number; // INR
  purchasePrice: number; // INR
  stock: number;
  unit: 'Tablet' | 'Capsule' | 'Syrup (100ml)' | 'Injection' | 'Ointment' | 'Strip (10 tabs)' | 'Drops';
  reorderLevel: number;
  rackLocation: string;
  prescriptionRequired: boolean;
  taxPercent?: number;
}

export interface MedicineBatch {
  id: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  mrp: number;
  sellingPrice: number;
  purchasePrice: number;
  stock: number;
  unit: string;
  rackLocation: string;
  receivedDate: string;
  branchId?: string;
  recalled?: boolean;
  quarantined?: boolean;
  recallReason?: string;
}

export type BillingType =
  | 'medicine_only'
  | 'consultation_only'
  | 'both'
  | 'procedure_service'
  | 'diagnostic_only'
  | 'imaging_only'
  | 'consultation_plus_imaging'
  | 'vaccination_service'
  | 'other_income';
export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Pending';
export type PaymentStatus = 'Paid' | 'Pending' | 'Partial' | 'Cancelled';
export type ServiceIncomeCategory = 'Procedures' | 'Diagnostic/Service Charges' | 'Other Clinic Income';
export type VerificationStatus = 'Recorded' | 'Verified' | 'Disputed';

export interface BatchDeductionAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
}

export interface InvoiceItem {
  medicineId: string;
  medicineName: string;
  batch: string;
  batchId?: string;
  expiryDate?: string;
  batchAllocations?: BatchDeductionAllocation[];
  prescriptionItemIndex?: number;
  prescribedQty?: number;
  quantity: number;
  unitPrice: number;
  taxPercent?: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // e.g. INV-2026-0891
  date: string; // YYYY-MM-DD
  time: string;
  type: BillingType;
  patientId: string;
  patientName: string;
  patientPhone: string;
  doctorName?: string;
  consultationFee: number;
  serviceCategory?: ServiceIncomeCategory;
  serviceDescription?: string;
  serviceFee?: number;
  items: InvoiceItem[];
  subtotal: number;
  discountAmount?: number;
  taxAmount?: number;
  grandTotal: number;
  paidAmount?: number;
  refundedAmount?: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  status?: 'Active' | 'Cancelled';
  notes?: string;
  billedBy: string;
  prescriptionId?: string;
  consultationId?: string;
  dispensingId?: string;
  diagnosticOrderId?: string;
  imagingOrderId?: string;
  vaccinationRecordId?: string;
  idempotencyKey?: string;
  returnedQtyByItem?: Record<string, number>;
  branchId?: string;
  // Phase 90 Financial Assistance & Subsidy
  financialAssistanceApplicationId?: string;
  financialAssistanceProgramId?: string;
  subsidyAmountPaise?: number;
  subsidyEligibleAmountPaise?: number;
  subsidyBreakdownNote?: string;
  subsidyAppliedAt?: string;
  subsidyAppliedByUid?: string;
  originalGrandTotalPaise?: number;
  netPatientPayablePaise?: number;
  hasActivePaymentSupport?: boolean;
  paymentSupportId?: string;
}

export interface PaymentRecord {
  id: string;
  paymentId: string;
  invoiceId: string;
  invoiceNumber?: string;
  patientId: string;
  patientName: string;
  amount: number;
  paymentMode: Exclude<PaymentMode, 'Pending'>;
  paymentStatus: PaymentStatus;
  status?: 'Success' | 'Failed' | 'Reversed';
  transactionRef?: string;
  timestamp: string;
  date?: string;
  collectedBy: string;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  bankStatementRef?: string;
  notes?: string;
  idempotencyKey?: string;
  branchId?: string;
  cashSessionId?: string;
  reconciliationId?: string;
}

export type MedicineReturnCondition =
  | 'Unopened / Resaleable'
  | 'Opened / Used'
  | 'Expired'
  | 'Damaged';

export interface MedicineReturnItem {
  invoiceItemIndex: number;
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  expiryDate?: string;
  quantity: number;
  condition: MedicineReturnCondition;
  restockEligible: boolean;
  unitRefundAmount: number;
  totalRefundAmount: number;
}

export interface BillingRefund {
  id: string;
  refundNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  amount: number;
  refundMode: Exclude<PaymentMode, 'Pending'>;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  date: string;
  createdBy: string;
  approvedBy?: string;
  verificationStatus?: VerificationStatus;
  notes?: string;
  dispensingId?: string;
  returnItems?: MedicineReturnItem[];
  idempotencyKey?: string;
  restockProcessed?: boolean;
  branchId?: string;
}

export interface DispensingItemRecord {
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity?: number;
  dispensedQty?: number;
  unitPrice: number;
  taxPercent?: number;
  lineTotal?: number;
  prescriptionItemIndex?: number;
  prescribedQty?: number;
  batchAllocations?: BatchDeductionAllocation[];
}

export interface DispensingRecord {
  id: string;
  dispensingNumber?: string;
  dispenseNumber?: string;
  dispenseMode: 'prescription' | 'direct_otc' | 'direct_rx_override' | 'combined_billing';
  patientId: string;
  patientCode?: string;
  patientName: string;
  prescriptionId?: string;
  rxNumber?: string;
  consultationId?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  billingStatus: 'Unbilled' | 'Billed' | 'Reversed';
  status: 'Dispensed' | 'Partially Returned' | 'Reversed';
  items: DispensingItemRecord[];
  medicineId?: string;
  batchNumber?: string;
  quantity?: number;
  overrideReason?: string;
  dispensedByUid?: string;
  dispensedByName?: string;
  dispensedAt?: string;
  date?: string;
  rxDispensingStatusAfter?: RxDispensingStatus;
  idempotencyKey?: string;
  notes?: string;
  createdAt?: string;
  branchId?: string;
}

export type StockMovementType =
  | 'INWARD_INITIAL'
  | 'INWARD_GRN'
  | 'DISPENSE_RX'
  | 'DISPENSE_DIRECT'
  | 'MANUAL_ADJUSTMENT'
  | 'CANCELLATION_RESTOCK'
  | 'CANCELLATION_QUARANTINE'
  | 'RETURN_RESTOCK'
  | 'RETURN_QUARANTINE'
  | 'PURCHASE_RETURN'
  | 'BRANCH_TRANSFER_OUT'
  | 'BRANCH_TRANSFER_IN'
  | 'Vaccination';

export interface StockMovementRecord {
  id: string;
  medicineId: string;
  medicineName: string;
  batchId?: string;
  batchNumber: string;
  expiryDate?: string;
  movementType?: StockMovementType;
  type?: StockMovementType;
  delta?: number;
  quantityDelta?: number;
  quarantinedQty?: number;
  previousStock?: number;
  newStock?: number;
  referenceType: string;
  referenceId: string;
  reason: string;
  actorUid?: string;
  performedByUid?: string;
  actorName?: string;
  performedByName?: string;
  performedByRole?: StaffRole | string;
  createdAt: string;
  branchId?: string;
  targetBranchId?: string;
  transferId?: string;
}

export interface BranchStockTransfer {
  id: string;
  transferNumber: string;
  sourceBranchId: string;
  sourceBranchName?: string;
  destinationBranchId: string;
  destinationBranchName?: string;
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  status: 'Completed' | 'Pending' | 'Cancelled';
  initiatedByUid: string;
  initiatedByName: string;
  reason?: string;
  createdAt: string;
  completedAt?: string;
}

export interface Supplier {
  id: string;
  supplierId: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  drugLicenseNo: string;
  creditDays: number;
  openingBalance: number;
  balanceDue: number;
  notes?: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 85 — STAFF CREDENTIAL, LICENSE & PROFESSIONAL REGISTRATION MANAGEMENT
// ============================================================================

export type StaffCredentialType =
  | 'Educational Qualification'
  | 'Professional Degree'
  | 'Professional Registration'
  | 'Practice License'
  | 'Professional Certification'
  | 'Specialized Training Credential'
  | 'Other Professional Document';

export type StaffCredentialVerificationStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Verification'
  | 'Verified'
  | 'Rejected'
  | 'Expired'
  | 'Suspended'
  | 'Archived';

export type StaffCredentialVerificationMethod =
  | 'Direct Primary Source Verification'
  | 'State Council Registry Check'
  | 'Document Review & Notarization'
  | 'Authority Portal Lookup'
  | 'Self-Attestation (Unverified)';

export interface StaffCredentialHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: StaffCredentialVerificationStatus;
  newStatus: StaffCredentialVerificationStatus;
  notes?: string;
  rejectionReason?: string;
  suspensionReason?: string;
}

export type StaffCredentialRenewalStatus =
  | 'Pending Submission'
  | 'Submitted for Review'
  | 'Approved'
  | 'Rejected';

export interface StaffCredentialRenewalRecord {
  id: string;
  renewalCode: string; // RNW-2026-XXXX
  credentialId: string;
  credentialCode: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  currentExpiryDate?: string;
  requestedExpiryDate?: string;
  renewalAuthority: string;
  renewalApplicationRef?: string;
  submissionDate?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  status: StaffCredentialRenewalStatus;
  reviewNotes?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffCredentialRecord {
  id: string;
  credentialCode: string; // CRD-2026-XXXX
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  credentialType: StaffCredentialType;
  title: string;
  issuingAuthority: string;
  registrationOrCertificateNumber: string;
  stateOrJurisdiction?: string;
  issueDate: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD
  isPermanent?: boolean; // True if non-expiring degree/qualification
  verificationStatus: StaffCredentialVerificationStatus;
  verificationMethod?: StaffCredentialVerificationMethod;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  rejectionReason?: string;
  suspensionReason?: string;
  supportingDocumentRef?: string; // Document ID / storage identifier
  supportingDocumentFileName?: string;
  isConfidentialAttachment: boolean;
  history: StaffCredentialHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffCredentialDashboardSummary {
  totalCredentials: number;
  verifiedCount: number;
  pendingVerificationCount: number;
  upcomingRenewalsCount: number; // Expiring within 60 days
  expiredCount: number;
  suspendedCount: number;
  rejectedCount: number;
  departmentBreakdown: Record<string, { total: number; verified: number; pending: number; expired: number }>;
  branchBreakdown: Record<string, { total: number; verified: number; pending: number; expired: number }>;
  upcomingExpiringCredentials: StaffCredentialRecord[];
  pendingVerificationQueue: StaffCredentialRecord[];
}


// ==========================================
// PHASE 60 — CLINIC MAINTENANCE & WORK ORDERS
// ==========================================

export type MaintenanceRequestCategory =
  | 'Medical Equipment'
  | 'Facility'
  | 'Electrical'
  | 'Plumbing'
  | 'HVAC'
  | 'IT & Telecom'
  | 'Safety & Security'
  | 'General';

export type MaintenanceRequestPriority = 'Low' | 'Medium' | 'High' | 'Emergency';

export type MaintenanceRequestStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Assigned'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';

export interface MaintenanceStatusHistoryItem {
  status: MaintenanceRequestStatus;
  changedByUid: string;
  changedByName: string;
  changedAt: string;
  note?: string;
}

export interface MaintenanceRequestRecord {
  id: string; // e.g. mr_123456
  requestCode: string; // e.g. MR-2026-0001
  category: MaintenanceRequestCategory;
  description: string;
  priority: MaintenanceRequestPriority;
  branchId: string;
  department: string;
  location: string;
  assetId?: string;
  assetName?: string;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  status: MaintenanceRequestStatus;
  statusHistory: MaintenanceStatusHistoryItem[];
  attachmentUrls?: string[];
  attachmentStorageKeys?: string[];
  attachmentNames?: string[];
  rejectionReason?: string;
  cancellationReason?: string;
  workOrderId?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkOrderStatus =
  | 'Draft'
  | 'Assigned'
  | 'In Progress'
  | 'Awaiting Parts'
  | 'Completed'
  | 'Cancelled';

export interface WorkOrderStatusHistoryItem {
  status: WorkOrderStatus;
  changedByUid: string;
  changedByName: string;
  changedAt: string;
  note?: string;
}

export interface WorkOrderPartItem {
  partName: string;
  quantity: number;
  unitCostPaise: number;
  totalCostPaise: number;
}

export interface WorkOrderRecord {
  id: string; // e.g. wo_123456
  workOrderCode: string; // e.g. WO-2026-0001
  requestId: string;
  requestCode?: string;
  branchId: string;
  assetId?: string;
  assetName?: string;
  assignedTechnicianUid?: string;
  assignedTechnicianName?: string;
  vendorId?: string;
  vendorName?: string;
  description: string;
  findings?: string;
  completionNotes?: string;
  plannedStartDate?: string; // YYYY-MM-DD
  expectedCompletionDate: string; // YYYY-MM-DD
  actualCompletionDate?: string; // YYYY-MM-DD
  partsUsed: WorkOrderPartItem[];
  partsCostPaise: number;
  serviceCostPaise: number;
  estimatedCostPaise: number;
  actualCostPaise: number;
  status: WorkOrderStatus;
  statusHistory: WorkOrderStatusHistoryItem[];
  underWarranty?: boolean;
  warrantyCoverageNotes?: string;
  quotationNumber?: string;
  invoiceNumber?: string;
  serviceVisitDate?: string;
  authorizedDuplicateReason?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type ServiceVendorCategory =
  | 'Biomedical Equipment'
  | 'HVAC & Refrigeration'
  | 'Electrical & Power'
  | 'Plumbing & Sanitation'
  | 'IT & Networking'
  | 'General Facility';

export type ServiceVendorStatus = 'Active' | 'Inactive';

export interface ServiceVendorRecord {
  id: string; // e.g. vendor_123456
  vendorCode: string; // e.g. VND-001
  name: string;
  serviceCategory: ServiceVendorCategory;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  branchId: string; // primary branch or 'all'
  branchIds?: string[];
  status: ServiceVendorStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceDashboardMetrics {
  openRequestsCount: number;
  pendingApprovalsCount: number;
  activeWorkOrdersCount: number;
  overdueWorkOrdersCount: number;
  completedWorkOrdersCount: number;
  totalMaintenanceCostPaise: number;
  categoryBreakdown: Record<string, number>;
  vendorActivitySummary: Array<{
    vendorId: string;
    vendorName: string;
    activeWorkOrders: number;
    completedWorkOrders: number;
    totalCostPaise: number;
  }>;
  assetHistorySummary: Array<{
    assetId: string;
    assetName: string;
    totalRequests: number;
    totalCostPaise: number;
    lastServicedAt?: string;
  }>;
}

// ==========================================
// Phase 89: Patient Education, Health Awareness & Preventive Care Management
// ==========================================

export type EducationContentType =
  | 'Article'
  | 'Preventive Guide'
  | 'Wellness Information'
  | 'FAQ'
  | 'Patient-Friendly Instruction';

export type EducationContentCategory =
  | 'Preventive Health'
  | 'Nutrition & Lifestyle'
  | 'Hygiene & Infection Prevention'
  | 'Appointment & Procedure Preparation'
  | 'Chronic Care Awareness'
  | 'Vaccination Awareness'
  | 'Mental Wellbeing & Sleep'
  | 'Medicine Safety Education'
  | 'Maternal & Child Wellness'
  | 'Emergency & First-Aid Awareness';

export type EducationContentStatus =
  | 'Draft'
  | 'Under Review'
  | 'Approved'
  | 'Published'
  | 'Archived';

export type EducationReviewDueState = 'Current' | 'Due Soon' | 'Overdue';

export type EducationAuditAction =
  | 'Created Draft'
  | 'Edited Draft'
  | 'Submitted for Review'
  | 'Reviewer Assigned'
  | 'Doctor Approved'
  | 'Revision Requested'
  | 'Published'
  | 'Archived'
  | 'Withdrawn'
  | 'Started New Version';

export interface PatientEducationAuditEntry {
  id: string;
  timestamp: string;
  action: EducationAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  versionNumber: number;
  details: string;
  reason?: string;
}

export interface PatientEducationVersionSnapshot {
  versionNumber: number;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  category: EducationContentCategory;
  contentType: EducationContentType;
  topics: string[];
  status: EducationContentStatus;
  effectiveDate: string;
  reviewDueDate: string;
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  savedByRole: StaffRole;
  changeNote: string;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
}

export interface PatientEducationResourceRecord {
  id: string;
  resourceCode: string; // e.g. EDU-2026-0001
  contentType: EducationContentType;
  category: EducationContentCategory;
  topics: string[];
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  ageGroupGuidance?: string; // Display guidance only (never automated clinical eligibility)
  branchId: string; // 'all' or specific branchId
  status: EducationContentStatus;
  versionNumber: number;
  versions: PatientEducationVersionSnapshot[];
  effectiveDate: string; // YYYY-MM-DD
  reviewDueDate: string; // YYYY-MM-DD
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  doctorApproved: boolean;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
  reviewNotes?: string; // Internal only — never exposed in Patient Portal
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
  archivedByUid?: string;
  archivedByName?: string;
  archivedAt?: string;
  archiveReason?: string;
  aiContentReviewedNotice: string;
  nonClinicalDisclaimer: string;
  lockVersion: number;
  auditHistory: PatientEducationAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type PatientEducationShareContext =
  | 'PatientProfile'
  | 'Consultation'
  | 'FollowUp'
  | 'PreventiveProgramme';

export type PatientEducationShareStatus = 'Active' | 'Acknowledged' | 'Revoked';

export interface PatientEducationShareHistoryEntry {
  id: string;
  timestamp: string;
  action: 'Shared' | 'Acknowledged' | 'Revoked';
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  details: string;
  reason?: string;
}

export interface PatientEducationShareRecord {
  id: string;
  shareCode: string; // e.g. EDS-2026-0001
  resourceId: string;
  resourceCode: string;
  resourceCategory: EducationContentCategory;
  resourceTitleEn: string;
  resourceTitleHi: string;
  resourceVersion: number;
  patientId: string;
  patientCode?: string;
  patientUid?: string;
  patientName?: string;
  branchId: string;
  sharedFromContext: PatientEducationShareContext;
  consultationId?: string;
  followUpId?: string;
  programmeId?: string;
  patientSafeNote?: string;
  sharedByUid: string;
  sharedByName: string;
  sharedByRole: StaffRole;
  sharedAt: string;
  status: PatientEducationShareStatus;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  revokedAt?: string;
  revokedByUid?: string;
  revokedByName?: string;
  revokeReason?: string;
  consentChecked: boolean;
  nonDiagnosticNotice: string;
  history: PatientEducationShareHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PatientEducationBookmarkRecord {
  id: string; // edubmk_<uid>_<resourceId>
  patientUid: string;
  patientId: string;
  patientCode?: string;
  resourceId: string;
  resourceCode: string;
  bookmarked: boolean;
  viewCount: number;
  lastViewedAt: string;
  updatedAt: string;
}

export interface PatientEducationFeedbackRecord {
  id: string; // edufb_<uid>_<resourceId>
  patientUid: string;
  patientId: string;
  patientCode?: string;
  resourceId: string;
  resourceCode: string;
  branchId: string;
  helpful: boolean;
  languageUnderstandable: boolean;
  accessible: boolean;
  acknowledged: boolean;
  suggestions?: string;
  preferredLanguage?: 'en' | 'hi';
  submittedAt: string;
  updatedAt: string;
}

export type PreventiveProgrammeCategory =
  | 'General Preventive Awareness'
  | 'Vaccination Awareness'
  | 'Health Screening Awareness'
  | 'Lifestyle & Nutrition'
  | 'Seasonal Wellness'
  | 'Hygiene & Sanitation'
  | 'Medicine Safety Awareness';

export type PreventiveProgrammeStatus =
  | 'Draft'
  | 'Approved'
  | 'Active'
  | 'Completed'
  | 'Archived';

export interface PreventiveCareProgrammeAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  details: string;
  reason?: string;
}

export interface PreventiveCareProgrammeRecord {
  id: string;
  programCode: string; // e.g. PRV-2026-0001
  titleEn: string;
  titleHi: string;
  category: PreventiveProgrammeCategory;
  descriptionEn: string;
  descriptionHi: string;
  eligibilitySummary: string; // Human-approved general guidance only
  ageGroupGuidance?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  branchId: string; // 'all' or specific branchId
  status: PreventiveProgrammeStatus;
  linkedResourceIds: string[];
  linkedFollowUpGuidance?: string;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
  voluntaryNotice: string;
  noAutoClinicalScheduleNotice: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  lockVersion: number;
  auditHistory: PreventiveCareProgrammeAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type PreventiveParticipationStatus = 'Participating' | 'Withdrawn';

export interface PreventiveCareParticipationRecord {
  id: string; // pcp_<programmeId>_<patientUid>
  programmeId: string;
  programCode: string;
  patientUid: string;
  patientId: string;
  patientCode?: string;
  branchId: string;
  status: PreventiveParticipationStatus;
  optedInAt: string;
  withdrawnAt?: string;
  withdrawReason?: string;
  doctorClinicalEligibilityConfirmed?: boolean;
  doctorEligibilityNote?: string;
  doctorEligibilityUpdatedByUid?: string;
  updatedAt: string;
}

export type PreventiveReminderDeliveryStatus =
  | 'In-App Created'
  | 'Read by Recipient'
  | 'Suppressed (No Consent)'
  | 'Suppressed (Preference Disabled)'
  | 'Cancelled / Opted Out';

export interface PreventiveCareReminderRecord {
  id: string;
  reminderCode: string; // e.g. PRM-2026-0001
  dedupKey: string;
  patientUid: string;
  patientId: string;
  patientCode?: string;
  branchId: string;
  programmeId?: string;
  programCode?: string;
  resourceId?: string;
  resourceCode?: string;
  followUpId?: string;
  title: string;
  message: string;
  channel: 'In-App Portal' | 'Manual Clinic Notice';
  consentPurpose: ConsentPurpose;
  consentStatusAtSend: ConsentStatus | 'Not Recorded' | 'Essential (Consent Not Required)';
  preferenceAllowed: boolean;
  deliveryStatus: PreventiveReminderDeliveryStatus;
  educationalNotice: string;
  approvedByDoctorUid: string;
  approvedByDoctorName: string;
  notificationId?: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  scheduledDate: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface PatientEducationPortalResourceView {
  id: string;
  resourceCode: string;
  contentType: EducationContentType;
  category: EducationContentCategory;
  topics: string[];
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  contentEn: string;
  contentHi: string;
  ageGroupGuidance?: string;
  branchId: string;
  versionNumber: number;
  effectiveDate: string;
  reviewDueDate: string;
  approvedByDoctorName?: string;
  publishedAt?: string;
  nonClinicalDisclaimer: string;
}

export interface PatientEducationAnalyticsSummary {
  totalResources: number;
  publishedResources: number;
  underReviewResources: number;
  draftResources: number;
  archivedResources: number;
  overdueReviewCount: number;
  dueSoonReviewCount: number;
  totalViewsCount: number;
  totalBookmarksCount: number;
  totalSharesCount: number;
  activeSharesCount: number;
  acknowledgedSharesCount: number;
  revokedSharesCount: number;
  totalFeedbackCount: number;
  helpfulRatePercent: number | null;
  understandableRatePercent: number | null;
  accessibleRatePercent: number | null;
  activeProgrammesCount: number;
  totalParticipatingCount: number;
  totalRemindersCreatedCount: number;
  suppressedRemindersCount: number;
  categoryBreakdown: Array<{
    category: EducationContentCategory;
    publishedCount: number;
    sharesCount: number;
    bookmarksCount: number;
  }>;
  topResources: Array<{
    resourceId: string;
    resourceCode: string;
    titleEn: string;
    category: EducationContentCategory;
    viewCount: number;
    bookmarkCount: number;
    shareCount: number;
  }>;
}


export interface PurchaseItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  estimatedPrice: number;
  receivedQuantity: number;
}

export type POStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Partially Received' | 'Received' | 'Cancelled';

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  date: string;
  expectedDeliveryDate: string;
  items: PurchaseItem[];
  discount: number;
  tax: number;
  totalAmount: number;
  itemsCount: number;
  paymentStatus: 'Paid' | 'Credit' | 'Partial';
  status: POStatus;
  createdBy: string;
  receiptRef?: string;
  branchId?: string;
  department?: string;
  procurementRequestId?: string;
  procurementRequestCode?: string;
  quotationId?: string;
  quotationCode?: string;
  notes?: string;
  subtotalPaise?: number;
  taxPaise?: number;
  discountPaise?: number;
  totalPaise?: number;
  idempotencyKey?: string;
}

export interface ReceiptItem {
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  receivedQty: number;
  freeQty: number;
  purchaseRate: number;
  mrp: number;
  sellingPrice: number;
  taxPercent: number;
}

export interface PurchaseReceipt {
  id: string;
  receiptNumber: string;
  poId: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceRef: string;
  receivedDate: string;
  items: ReceiptItem[];
  receivedBy: string;
}

export interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  poRef?: string;
  receiptRef?: string;
  date: string;
  items: any[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  freight: number;
  grandTotal: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: 'Paid' | 'Partial' | 'Unpaid';
}

export interface SupplierPayment {
  id: string;
  paymentId: string;
  supplierId: string;
  supplierName: string;
  invoiceId?: string;
  amount: number;
  paymentMethod: 'Cash' | 'Bank Transfer' | 'UPI' | 'Cheque' | 'Other';
  paymentRef?: string;
  date: string;
  recordedBy: string;
  notes?: string;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  branchId?: string;
  purchaseInvoiceNumber?: string;
  reconciliationRef?: string;
  idempotencyKey?: string;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  supplierId: string;
  supplierName: string;
  purchaseRef: string;
  medicineName: string;
  batchNumber: string;
  returnQty: number;
  reason: string;
  date: string;
  creditAmount: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  debitNoteRef?: string;
}

export interface SupplierLedgerEntry {
  id: string;
  supplierId: string;
  date: string;
  type: 'Opening Balance' | 'Purchase Invoice' | 'Payment Made' | 'Purchase Return' | 'Adjustment';
  referenceNumber: string;
  debit: number;
  credit: number;
  balance: number;
  notes: string;
}

export type ExpenseCategory =
  | 'Rent'
  | 'Electricity'
  | 'Water'
  | 'Internet'
  | 'Staff Salary'
  | 'Medical Supplies'
  | 'Office Supplies'
  | 'Maintenance'
  | 'Equipment'
  | 'Transportation'
  | 'Marketing'
  | 'Other Expenses'
  | 'Clinic Rent'
  | 'Electricity & Water'
  | 'Medical Consumables'
  | 'Staff Advance'
  | 'Equipment Maintenance'
  | 'Sanitization'
  | 'Other';

export type ExpenseStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected' | 'Cancelled';

export interface Expense {
  id: string;
  expenseId?: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paymentMode: 'Bank Transfer' | 'Cash' | 'UPI' | 'Card' | 'Cheque';
  vendorPayee?: string;
  recordedBy: string;
  createdByUid?: string;
  receiptNumber?: string;
  description?: string;
  attachmentRef?: string;
  status?: ExpenseStatus;
  approvedBy?: string;
  approvedAt?: string;
  approvalReason?: string;
  rejectionReason?: string;
  verificationStatus?: VerificationStatus;
  verifiedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  branchId?: string;
}

export interface ExpenseApproval {
  id: string;
  approvalId: string;
  expenseId: string;
  expenseCode: string;
  expenseTitle: string;
  amount: number;
  action: 'Created Draft' | 'Submitted' | 'Edited Draft' | 'Approved' | 'Rejected' | 'Cancelled';
  previousStatus: ExpenseStatus | 'New';
  newStatus: ExpenseStatus;
  actorName: string;
  actorRole: string;
  reason?: string;
  timestamp: string;
}

export interface ExpenseApprovalPolicy {
  autoApproveLimit: number;
  accountantLimit: number;
  allowReceptionistSubmit: boolean;
  allowPharmacistSubmit: boolean;
  allowDoctorSubmit: boolean;
}

export interface SalaryPayment {
  id: string;
  paymentId: string;
  staffId: string;
  staffName: string;
  staffRole: string;
  salaryPeriod: string;
  grossAmount: number;
  deductions: number;
  netAmount: number;
  paymentDate: string;
  paymentMethod: 'Bank Transfer' | 'UPI' | 'Cash' | 'Cheque';
  paymentRef: string;
  paymentStatus: 'Paid' | 'Pending' | 'On Hold';
  recordedBy: string;
  notes?: string;
  verificationStatus?: VerificationStatus;
  createdAt: string;
  branchId?: string;
  payrollRunId?: string;
  payrollRunCode?: string;
  payslipId?: string;
  amountPaise?: number;
  idempotencyKey?: string;
}

export type AuditResult = 'Success' | 'Failure' | 'Denied';

export interface AuditLog {
  id: string;
  timestamp: string;
  actorUid?: string;
  staffId?: string;
  userName: string;
  userRole: StaffRole | UserRole | 'Patient';
  action: string;
  module: string;
  targetId?: string;
  result?: AuditResult;
  reason?: string;
  metadata?: Record<string, string | number | boolean>;
  details: string;
  ipAddress: string;
}

export type EmploymentStatus = 'Active' | 'Inactive' | 'Pending';

export interface StaffMember {
  id: string;
  employeeId: string;
  uid?: string;
  branchId?: string;
  branchIds?: string[];
  name: string;
  fullName?: string;
  role: StaffRole;
  designation: string;
  department: string;
  departmentIds?: string[];
  qualification?: string;
  licenseNumber?: string;
  phone: string;
  email: string;
  photoURL?: string;
  shift: 'Morning (8 AM - 2 PM)' | 'Evening (2 PM - 8 PM)' | 'Full Day';
  status: 'On Duty' | 'Off Duty' | 'On Leave' | 'Inactive';
  employmentStatus: EmploymentStatus;
  joiningDate: string;
  labAuthorized?: boolean;
  clinicalAuditorAuthorized?: boolean;
  itAuthorized?: boolean;
  privacyAuthorized?: boolean;
  recoveryAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
  occupationalHealthAuthorized?: boolean;
  auditScopeBranchIds?: string[];
  employmentCategory?: EmploymentCategory;
  employmentSubStatus?: 'Confirmed' | 'Probation' | 'Notice Period' | 'Separated';
  workScheduleType?: string;
  reportingManagerUid?: string;
  reportingManagerName?: string;
  createdAt: string;
  updatedAt: string;
}

export type EmploymentCategory =
  | 'Full-Time'
  | 'Part-Time'
  | 'Visiting Consultant'
  | 'Contract'
  | 'Trainee / Intern';

export type InvitationStatus =
  | 'Invited (Awaiting Sign-Up)'
  | 'Pending Approval'
  | 'Activated'
  | 'Revoked';

export interface StaffInvitation {
  id: string;
  inviteCode: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  intendedRole: StaffRole;
  status: InvitationStatus;
  invitedByUid: string;
  invitedByName: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export type ClinicModuleId =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
  | 'laboratory'
  | 'radiology'
  | 'telemedicine'
  | 'referrals'
  | 'pharmacy'
  | 'medicineInventory'
  | 'salesBilling'
  | 'purchases'
  | 'suppliers'
  | 'expenses'
  | 'reports'
  | 'staffRoles'
  | 'auditLogs'
  | 'settings'
  | 'carePlans'
  | 'procedures'
  | 'vaccinations'
  | 'serviceQuality'
  | 'medicalCertificates'
  | 'externalRecords'
  | 'allergiesAdr'
  | 'chronicDisease'
  | 'clinicalSafety'
  | 'clinicalQa'
  | 'tasks'
  | 'maintenance'
  | 'biomedicalWaste'
  | 'emergencySafety'
  | 'infectionControl'
  | 'qualityManagement'
  | 'legalDocuments'
  | 'procurement'
  | 'financialOperations'
  | 'hrPayroll'
  | 'itInfrastructure'
  | 'securityOperations'
  | 'dataPrivacy'
  | 'businessIntelligence'
  | 'businessContinuity'
  | 'crmEngagement'
  | 'clinicalKnowledgeBase'
  | 'patientSafetyIncidents'
  | 'clinicalHandovers'
  | 'patientSafetyAlerts'
  | 'clinicalQualityIndicators'
  | 'clinicalGovernance'
  | 'staffTraining'
  | 'staffCredentials'
  | 'staffScheduling'
  | 'staffPerformance'
  | 'staffWellness'
  | 'patientEducation'
  | 'financialAssistance'
  | 'insuranceClaims'
  | 'patientTransport';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'cancel'
  | 'export'
  | 'manage';

export type ModulePermissionSet = Record<PermissionAction, boolean>;
export type RoleModulePermissions = Record<ClinicModuleId, ModulePermissionSet>;
export type RolePermissionsMatrix = Record<StaffRole, RoleModulePermissions>;

export type ClinicDateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY';
export type ClinicTimeFormat = '12h' | '24h';
export type CurrencyDisplayMode = 'symbol' | 'code';
export type NumberFormatLocale = 'en-IN' | 'en-US';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED';

export interface ClinicSettings {
  id?: string;
  clinicName: string;
  tagline: string;
  logoUrl?: string;
  phone: string;
  supportPhone?: string;
  emergencyPhone?: string;
  email: string;
  website?: string;
  address: string;
  registrationNumber?: string;
  gstin: string;
  drugLicense: string;
  openingHours: string;
  closingHours: string;
  weeklyHolidays: string[];
  timezone: string;
  currency: CurrencyCode;
  invoicePrefix: string;
  prescriptionHeader: string;
  prescriptionFooter: string;
  defaultSlotDurationMinutes: number;
  defaultConsultationFee: number;
  rxRequiredDirectSalePolicy?: 'require_approved_rx' | 'allow_pharmacist_override';
  allowMedicineReturnRestock?: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ClinicBranch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  timezone: string;
  openingHours: string;
  closingHours: string;
  active: boolean;
  isDefault?: boolean;
  updatedAt: string;
}

export interface DepartmentSetting {
  id: string;
  branchId?: string;
  branchIds?: string[];
  name: string;
  code: string;
  headDoctor?: string;
  roomRange?: string;
  operatingHours?: string;
  description?: string;
  active: boolean;
  updatedAt: string;
}

export interface DoctorSetting {
  id: string;
  staffId?: string;
  branchId?: string;
  branchIds?: string[];
  departmentIds?: string[];
  name: string;
  qualification: string;
  registrationNumber: string;
  specialization: string;
  department: string;
  consultationFee: number;
  workingDays: string[];
  workingHours: string;
  breakTime?: string;
  slotDurationMinutes: number;
  maxDailyCapacity: number;
  roomNumber?: string;
  active: boolean;
  updatedAt: string;
}

export type Doctor = DoctorSetting;

export interface NotificationPreferences {
  appointments: boolean;
  inventory: boolean;
  finance: boolean;
  approvals: boolean;
  adminAlerts: boolean;
  laboratory?: boolean;
  radiology?: boolean;
  clinicalQa?: boolean;
  tasks?: boolean;
  desktopBadge: boolean;
}

export interface AppPreferences {
  uid?: string;
  defaultLanguage: 'en' | 'hi';
  defaultTheme: 'light' | 'dark';
  dateFormat: ClinicDateFormat;
  timeFormat: ClinicTimeFormat;
  currencyDisplay: CurrencyDisplayMode;
  numberFormat: NumberFormatLocale;
  defaultDashboard: ClinicModuleId;
  tablePageSize: 10 | 15 | 25 | 50;
  notificationPreferences: NotificationPreferences;
  updatedAt?: string;
}

export type NotificationType =
  | 'new_appointment'
  | 'appointment_cancelled'
  | 'upcoming_appointment'
  | 'patient_checked_in'
  | 'patient_waiting'
  | 'patient_walk_in'
  | 'queue_token_called'
  | 'queue_token_paused'
  | 'queue_token_resumed'
  | 'room_assigned'
  | 'patient_no_show'
  | 'follow_up_reminder'
  | 'low_stock'
  | 'medicine_expiry'
  | 'pending_supplier_payment'
  | 'outstanding_invoice'
  | 'pending_expense_approval'
  | 'pending_staff_approval'
  | 'admin_alert'
  | 'patient_link_approved'
  | 'patient_prescription_ready'
  | 'patient_invoice_issued'
  | 'patient_payment_updated'
  | 'patient_announcement'
  | 'diagnostic_order_created'
  | 'sample_collection_pending'
  | 'lab_processing_completed'
  | 'lab_result_awaiting_verification'
  | 'lab_report_released'
  | 'sample_recollection_required'
  | 'lab_qc_failure'
  | 'lab_sample_mismatch'
  | 'lab_critical_result'
  | 'lab_critical_ack_pending'
  | 'lab_critical_escalated'
  | 'lab_result_amended'
  | 'imaging_order_created'
  | 'imaging_appointment_scheduled'
  | 'imaging_appointment_rescheduled'
  | 'imaging_appointment_cancelled'
  | 'imaging_procedure_updated'
  | 'imaging_report_verified'
  | 'imaging_report_released'
  | 'imaging_report_amended'
  | 'telemedicine_session_scheduled'
  | 'telemedicine_session_waiting'
  | 'telemedicine_session_joined'
  | 'telemedicine_session_completed'
  | 'telemedicine_consent_granted'
  | 'referral_created'
  | 'referral_approved'
  | 'referral_accepted'
  | 'referral_declined'
  | 'referral_appointment_scheduled'
  | 'referral_outcome_recorded'
  | 'referral_follow_up_due'
  | 'care_plan_created'
  | 'care_plan_approved'
  | 'care_plan_updated'
  | 'care_plan_review_due'
  | 'care_plan_progress_added'
  | 'procedure_scheduled'
  | 'procedure_approved'
  | 'procedure_checklist_completed'
  | 'procedure_documented'
  | 'procedure_cancelled'
  | 'vaccination_scheduled'
  | 'vaccination_administered'
  | 'vaccination_cancelled'
  | 'vaccination_next_dose_recommended'
  | 'feedback_submitted'
  | 'complaint_submitted'
  | 'complaint_assigned'
  | 'complaint_status_updated'
  | 'complaint_clarification_requested'
  | 'complaint_clarification_submitted'
  | 'complaint_resolved'
  | 'complaint_reopened'
  | 'policy_review_request'
  | 'policy_published'
  | 'policy_acknowledgement_request'
  | 'committee_action_assigned'
  | 'governance_action_overdue'
  | 'training_assigned'
  | 'training_session_upcoming'
  | 'training_overdue_warning'
  | 'competency_assessment_scheduled'
  | 'competency_reassessment_due'
  | 'training_certificate_renewal_due'
  | 'grievance_acknowledged'
  | 'grievance_resolution_proposed'
  | 'grievance_overdue_reminder'
  | 'grievance_recovery_task'
  | 'grievance_closed'
  | 'certificate_pending_approval'
  | 'certificate_approved'
  | 'certificate_issued'
  | 'certificate_revoked'
  | 'certificate_replaced'
  | 'external_record_uploaded'
  | 'external_record_under_review'
  | 'external_record_accepted'
  | 'external_record_rejected'
  | 'external_record_clarification_requested'
  | 'allergy_verification_pending'
  | 'allergy_verified'
  | 'adr_reported'
  | 'adr_confirmed'
  | 'chronic_review_scheduled'
  | 'chronic_review_upcoming'
  | 'chronic_review_missed'
  | 'chronic_plan_updated'
  | 'safety_observation_reported'
  | 'safety_review_assigned'
  | 'safety_review_overdue'
  | 'safety_doctor_assessed'
  | 'safety_escalation_triggered'
  | 'safety_instruction_released'
  | 'safety_case_reopened'
  | 'qa_review_assigned'
  | 'qa_clarification_requested'
  | 'qa_correction_requested'
  | 'qa_review_completed'
  | 'qa_review_overdue'
  | 'task_assigned'
  | 'task_reassigned'
  | 'task_due_reminder'
  | 'task_overdue_escalated'
  | 'task_clarification_requested'
  | 'task_completed'
  | 'visit_closed'
  | 'discharge_summary_approved'
  | 'billing_reconciliation_pending'
  | 'maintenance_request_created'
  | 'maintenance_request_approved'
  | 'maintenance_request_rejected'
  | 'work_order_assigned'
  | 'work_order_completed'
  | 'asset_safety_restored'
  | 'waste_collection_recorded'
  | 'waste_storage_overdue'
  | 'waste_handover_created'
  | 'waste_disposal_confirmed'
  | 'waste_exception_reported'
  | 'waste_corrective_action_assigned'
  | 'emergency_inspection_scheduled'
  | 'emergency_inspection_overdue'
  | 'emergency_inspection_failed'
  | 'emergency_inspection_verified'
  | 'emergency_incident_reported'
  | 'emergency_incident_escalated'
  | 'emergency_incident_resolved'
  | 'emergency_drill_scheduled'
  | 'emergency_drill_completed'
  | 'safety_corrective_action_assigned'
  | 'safety_corrective_action_verified'
  | 'ipc_policy_published'
  | 'ipc_hand_hygiene_noncompliant'
  | 'ipc_cleaning_task_overdue'
  | 'ipc_cleaning_task_missed'
  | 'ipc_equipment_disinfection_defect'
  | 'ipc_incident_reported'
  | 'ipc_incident_escalated'
  | 'ipc_incident_resolved'
  | 'ipc_audit_scheduled'
  | 'ipc_audit_findings'
  | 'ipc_corrective_action_assigned'
  | 'ipc_corrective_action_verified'
  | 'ipc_training_refresher_due'
  | 'quality_indicator_threshold_missed'
  | 'quality_investigation_assigned'
  | 'quality_investigation_rca_reviewed'
  | 'quality_investigation_closed'
  | 'quality_capa_assigned'
  | 'quality_capa_completed'
  | 'quality_capa_verified'
  | 'quality_capa_overdue'
  | 'quality_capa_escalated'
  | 'quality_project_milestone_due'
  | 'quality_review_finalized'
  | 'legal_doc_verification_pending'
  | 'legal_doc_verified'
  | 'legal_doc_rejected'
  | 'legal_doc_needs_correction'
  | 'legal_doc_expiring_soon'
  | 'legal_doc_expired'
  | 'legal_renewal_task_assigned'
  | 'legal_renewal_overdue'
  | 'legal_renewal_completed'
  | 'legal_requirement_review_due'
  | 'procurement_request_submitted'
  | 'procurement_request_approved'
  | 'procurement_request_rejected'
  | 'procurement_amendment_requested'
  | 'procurement_po_created'
  | 'procurement_partial_delivery'
  | 'procurement_completed'
  | 'procurement_quotation_added'
  | 'procurement_budget_threshold'
  | 'procurement_vendor_issue_logged'
  | 'cash_session_opened'
  | 'cash_session_handover'
  | 'cash_session_closed'
  | 'cash_variance_flagged'
  | 'cash_variance_reviewed'
  | 'reconciliation_exception_flagged'
  | 'reconciliation_finalized'
  | 'financial_adjustment_recorded'
  | 'hr_compensation_updated'
  | 'payroll_period_created'
  | 'payroll_submitted_review'
  | 'payroll_approved'
  | 'payroll_paid'
  | 'payroll_correction_logged'
  | 'payslip_generated'
  | 'hr_attendance_exception'
  | 'it_asset_registered'
  | 'it_warranty_expiring'
  | 'it_warranty_expired'
  | 'it_license_renewal_due'
  | 'it_license_expired'
  | 'it_support_submitted'
  | 'it_support_assigned'
  | 'it_support_status_updated'
  | 'it_device_assigned'
  | 'it_device_returned'
  | 'it_device_transferred'
  | 'security_event_flagged'
  | 'suspicious_activity_detected'
  | 'security_incident_created'
  | 'security_incident_assigned'
  | 'security_incident_status_updated'
  | 'staff_access_review_initiated'
  | 'staff_access_review_completed'
  | 'privacy_consent_updated'
  | 'privacy_consent_withdrawn'
  | 'privacy_data_request_submitted'
  | 'privacy_data_request_updated'
  | 'privacy_disclosure_requested'
  | 'privacy_disclosure_approved'
  | 'privacy_retention_review_due'
  | 'privacy_incident_reported'
  | 'privacy_incident_updated'
  | 'backup_job_completed'
  | 'backup_job_failed'
  | 'backup_verification_failed'
  | 'backup_retention_review_due'
  | 'dr_plan_review_due'
  | 'recovery_drill_completed'
  | 'continuity_incident_reported'
  | 'continuity_incident_updated'
  | 'kb_submitted_for_review'
  | 'kb_reviewer_assigned'
  | 'kb_approved'
  | 'kb_rejected'
  | 'kb_published'
  | 'kb_review_due'
  | 'psi_incident_reported'
  | 'psi_investigator_assigned'
  | 'psi_investigation_due'
  | 'psi_rca_recorded'
  | 'psi_capa_assigned'
  | 'psi_capa_due_soon'
  | 'psi_capa_overdue'
  | 'psi_capa_verification_requested'
  | 'psi_capa_verified'
  | 'psi_incident_resolved'
  | 'handover_assigned'
  | 'handover_ack_requested'
  | 'handover_clarification_requested'
  | 'handover_overdue'
  | 'handover_reassigned'
  | 'handover_completed'
  | 'psa_verification_requested'
  | 'psa_alert_verified'
  | 'psa_review_due'
  | 'psa_review_overdue'
  | 'psa_reviewer_assigned'
  | 'cqi_target_missed'
  | 'cqi_audit_assigned'
  | 'cqi_audit_review_requested'
  | 'cqi_audit_approved'
  | 'cqi_improvement_plan_assigned'
  | 'cqi_improvement_due_soon'
  | 'cqi_improvement_overdue'
  | 'cqi_improvement_closed'
  | 'credential_submitted'
  | 'credential_verified'
  | 'credential_rejected'
  | 'credential_suspended'
  | 'credential_expiring_soon'
  | 'credential_expired'
  | 'credential_renewal_submitted'
  | 'shift_assigned'
  | 'roster_published'
  | 'schedule_changed'
  | 'shift_swap_requested'
  | 'shift_swap_decided'
  | 'upcoming_shift_reminder'
  | 'unfilled_shift_alert'
  | 'appraisal_cycle_opened'
  | 'appraisal_assigned'
  | 'appraisal_self_assessment_submitted'
  | 'appraisal_review_completed'
  | 'appraisal_revision_requested'
  | 'appraisal_approved_closed'
  | 'performance_goal_due'
  | 'wellness_program_published'
  | 'oh_assessment_assigned'
  | 'oh_restriction_review_due'
  | 'oh_followup_reminder'
  | 'exposure_incident_escalated'
  | 'safety_inspection_assigned'
  | 'safety_corrective_action_due'
  | 'wellness_support_assigned'
  | 'education_submitted_review'
  | 'education_approved'
  | 'education_published'
  | 'education_archived'
  | 'education_review_due'
  | 'education_resource_shared'
  | 'preventive_care_reminder'
  | 'assistance_application_submitted'
  | 'assistance_application_assigned'
  | 'assistance_info_requested'
  | 'assistance_info_submitted'
  | 'assistance_first_approved'
  | 'assistance_approved'
  | 'assistance_partially_approved'
  | 'assistance_rejected'
  | 'assistance_subsidy_applied'
  | 'payment_support_requested'
  | 'payment_support_approved'
  | 'payment_support_rejected'
  | 'payment_support_installment_due'
  | 'payment_support_completed'
  | 'insurance_profile_submitted'
  | 'insurance_profile_verified'
  | 'insurance_profile_rejected'
  | 'insurance_profile_expiring'
  | 'preauth_submitted'
  | 'preauth_query_raised'
  | 'preauth_query_responded'
  | 'preauth_approved'
  | 'preauth_rejected'
  | 'claim_submitted'
  | 'claim_query_raised'
  | 'claim_query_responded'
  | 'claim_approved'
  | 'claim_rejected'
  | 'claim_settled'
  | 'claim_appealed';

export type NotificationCategory =
  | 'appointments'
  | 'inventory'
  | 'finance'
  | 'approvals'
  | 'admin'
  | 'patient_portal'
  | 'laboratory'
  | 'radiology'
  | 'telemedicine'
  | 'referrals'
  | 'care_plans'
  | 'procedures'
  | 'vaccinations'
  | 'service_quality'
  | 'medical_certificates'
  | 'external_records'
  | 'clinical_safety'
  | 'chronic_care'
  | 'clinical_qa'
  | 'tasks'
  | 'maintenance'
  | 'biomedical_waste'
  | 'emergency_safety'
  | 'infection_control'
  | 'quality_management'
  | 'legal_documents'
  | 'procurement'
  | 'it_infrastructure'
  | 'security'
  | 'data_privacy'
  | 'business_continuity'
  | 'knowledge_base'
  | 'patient_safety_incidents'
  | 'clinical_handovers'
  | 'patient_safety_alerts'
  | 'clinical_quality_indicators'
  | 'clinical_governance'
  | 'staff_training'
  | 'staff_credentials'
  | 'staff_scheduling'
  | 'staff_performance'
  | 'staff_wellness'
  | 'patient_education'
  | 'financial_assistance'
  | 'insurance_claims';

export interface AppNotification {
  id: string;
  recipientUid?: string;
  recipientPatientId?: string;
  recipientRoles: StaffRole[];
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  relatedRecordId?: string;
  actionModule?: ClinicModuleId;
  createdAt: string;
  createdByUid?: string;
  readByUids: string[];
  priority?: 'normal' | 'high';
  dedupKey?: string;
  isEssentialSecurity?: boolean;
}

export type BackupFileFormat = 'JSON' | 'CSV';
export type BackupStatus =
  | 'Completed'
  | 'Failed'
  | 'Restore Validated'
  | 'Restore Rejected'
  | 'Restore Applied'
  | 'Recovery Verified';
export type BackupVerificationStatus =
  | 'Verified Checksum'
  | 'Schema Validated'
  | 'Validation Failed';

export type BackupCategory =
  | 'patients'
  | 'visits'
  | 'appointments'
  | 'queueRecords'
  | 'consultations'
  | 'prescriptions'
  | 'medicines'
  | 'medicineBatches'
  | 'stockMovements'
  | 'dispensings'
  | 'invoices'
  | 'payments'
  | 'refunds'
  | 'suppliers'
  | 'purchases'
  | 'purchaseReceipts'
  | 'purchaseInvoices'
  | 'supplierPayments'
  | 'purchaseReturns'
  | 'expenses'
  | 'expenseApprovals'
  | 'salaryPayments'
  | 'staff'
  | 'dutySchedules'
  | 'staffAttendance'
  | 'staffLeaves'
  | 'followUps'
  | 'followUpRecalls'
  | 'notifications'
  | 'patientCommunicationPreferences'
  | 'patientConsents'
  | 'patientConsentHistory'
  | 'communicationHistory'
  | 'patientDocuments'
  | 'patientDocumentEvents'
  | 'auditLogs'
  | 'settings';

export interface BackupRecord {
  id: string;
  backupId: string;
  exportDate: string;
  categories: BackupCategory[];
  format: BackupFileFormat;
  initiatedByName: string;
  initiatedByUid: string;
  status: BackupStatus;
  fileReference: string;
  verificationStatus: BackupVerificationStatus;
  checksumSha256: string;
  totalRecords: number;
  schemaVersion?: string;
  encryptionStatus?: string;
  knownOmissions?: string[];
  warnings?: string[];
  notes?: string;
}

export type DatePresetId =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'custom';

export type BiReportId =
  | 'patient_registration'
  | 'patient_visit'
  | 'appointment'
  | 'consultation'
  | 'prescription'
  | 'medicine_sales'
  | 'medicine_stock'
  | 'expiry'
  | 'purchase'
  | 'supplier'
  | 'invoice'
  | 'payment'
  | 'refund'
  | 'expense'
  | 'cash_flow'
  | 'financial_summary';

export interface ReportExportAuditRecord {
  id: string;
  reportId: BiReportId;
  reportTitle: string;
  format: 'CSV' | 'PDF_PRINT';
  dateRangeLabel: string;
  rowCount: number;
  exportedByUid: string;
  exportedByName: string;
  exportedByRole: StaffRole;
  exportedAt: string;
}

// --- Phase 13: Patient Portal Types ---

export type PortalAccountType = 'staff' | 'patient';

export type PatientPortalStatus =
  | 'unlinked'
  | 'pending_verification'
  | 'active'
  | 'suspended'
  | 'rejected';

export interface PatientAccount {
  uid: string;
  email: string;
  name: string;
  status: PatientPortalStatus;
  linkedPatientDocId?: string;
  linkedPatientId?: string;
  claimedPatientCode?: string;
  claimedPhone?: string;
  claimedDobOrAge?: string;
  linkRequestedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  lastLogin?: string;
}

export interface PatientLinkRequest {
  id: string;
  patientUid: string;
  patientEmail: string;
  patientName: string;
  claimedPatientCode?: string;
  claimedName: string;
  claimedPhone: string;
  claimedDobOrAge?: string;
  notes?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  resolvedPatientDocId?: string;
  resolvedPatientId?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNotes?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface PatientLinkLock {
  patientDocId: string;
  patientId: string;
  portalUid: string;
  status: 'active' | 'unlinked' | 'suspended';
  linkedAt: string;
}

export type CorrectionField =
  | 'name'
  | 'age'
  | 'gender'
  | 'bloodGroup'
  | 'allergies'
  | 'chronicConditions'
  | 'clinicalSummary';

export interface PatientCorrectionRequest {
  id: string;
  patientUid: string;
  patientDocId: string;
  patientId: string;
  patientName: string;
  fieldName: CorrectionField;
  currentValue?: string;
  requestedValue: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedByName?: string;
  reviewNotes?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AppointmentSlotRecord {
  id: string;
  doctorId?: string;
  doctorName: string;
  date: string;
  time: string;
  status: 'Booked' | 'Cancelled';
  bookedByUid?: string;
  updatedAt: string;
  appointmentId?: string;
}

export type PatientPortalNavTab =
  | 'dashboard'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
  | 'lab_reports'
  | 'radiology'
  | 'procedures'
  | 'care_plans'
  | 'vaccinations'
  | 'referrals'
  | 'documents'
  | 'certificates'
  | 'billing'
  | 'feedback_complaints'
  | 'external_records'
  | 'allergies_adr'
  | 'chronic_care'
  | 'safety_notices'
  | 'privacy_rights'
  | 'health_education'
  | 'financial_assistance'
  | 'insurance'
  | 'transport'
  | 'profile'
  | 'notifications';

export interface QueueCounterRecord {
  id: string;
  doctorId?: string;
  doctorName: string;
  date: string;
  nextSequence: number;
  lastAppointmentId?: string;
  updatedAt?: string;
}

export interface DoctorDayScheduleInterval {
  appointmentId: string;
  startMinutes: number;
  endMinutes: number;
  time: string;
  status: 'Booked' | 'Cancelled';
}

export interface DoctorDayScheduleRecord {
  id: string;
  doctorId?: string;
  doctorName: string;
  date: string;
  bookedIntervals: DoctorDayScheduleInterval[];
  lastAppointmentId?: string;
  updatedAt: string;
}

export type ShiftType =
  | 'Morning'
  | 'Evening'
  | 'Night'
  | 'Full Day'
  | 'Custom'
  | 'Morning (8 AM - 2 PM)'
  | 'Evening (2 PM - 8 PM)'
  | 'Night Shift';

export interface StaffDutySchedule {
  id: string;
  staffId: string;
  staffName: string;
  staffRole?: StaffRole;
  role?: StaffRole;
  date: string; // YYYY-MM-DD
  shift?: ShiftType;
  shiftType?: ShiftType;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  breakTime?: string;
  breakStartTime?: string;
  breakEndTime?: string;
  roomOrStation?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  notes?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type AttendanceStatus = 'Present' | 'Late' | 'Half Day' | 'Absent' | 'On Leave';

export interface AttendanceCorrection {
  correctedBy: string;
  correctedByName: string;
  correctedAt: string;
  reason: string;
  previousCheckIn?: string;
  previousCheckOut?: string;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  staffRole?: StaffRole;
  role?: StaffRole;
  date: string; // YYYY-MM-DD
  checkInTime?: string; // HH:mm
  checkOutTime?: string; // HH:mm
  status: AttendanceStatus;
  shift?: ShiftType;
  isLate?: boolean;
  lateMinutes?: number;
  isEarlyDeparture?: boolean;
  earlyDepartureMinutes?: number;
  manualCorrection?: AttendanceCorrection;
  corrections?: AttendanceCorrection[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type LeaveType = 'Casual' | 'Sick' | 'Earned' | 'Emergency' | 'Unpaid' | 'Maternity/Paternity';
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export interface StaffLeaveRequest {
  id: string;
  staffId: string;
  staffName: string;
  staffRole?: StaffRole;
  role?: StaffRole;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount?: number;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export type FollowUpStatus = 'Pending' | 'Scheduled' | 'Completed' | 'Cancelled' | 'Overdue';

export interface FollowUpRecommendation {
  id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone?: string;
  consultationId: string;
  appointmentId?: string;
  doctorId?: string;
  doctorName: string;
  department: string;
  recommendedDate: string; // YYYY-MM-DD (strictly doctor-entered)
  reason: string; // strictly doctor-entered
  status: FollowUpStatus;
  doctorApproved: boolean;
  scheduledAppointmentId?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
  idempotencyKey?: string;
}

export type RecallMethod = 'Phone' | 'In-Person' | 'Portal Notice' | 'Other';

export type RecallOutcome =
  | 'Reached - Confirmed'
  | 'Reached - Reschedule Requested'
  | 'No Answer'
  | 'Callback Requested'
  | 'Declined Follow-up'
  | 'Contact Number Issue';

export interface FollowUpRecallAttempt {
  id: string;
  followUpId: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  doctorName: string;
  department: string;
  attemptDate: string; // YYYY-MM-DD
  attemptTimestamp: string; // ISO
  method: RecallMethod;
  outcome: RecallOutcome;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  internalNotes?: string;
  createdAt: string;
  idempotencyKey?: string;
}

// --- Phase 29: Patient Communication, Consent & Notification Preferences ---

export type PatientNotificationCategoryKey =
  | 'appointmentReminders'
  | 'followUpReminders'
  | 'prescriptionReady'
  | 'billingAndPayment'
  | 'generalAnnouncements';

export interface PatientCommunicationPreferences {
  patientUid: string;
  patientDocId?: string;
  patientCode?: string;
  appointmentReminders: boolean;
  followUpReminders: boolean;
  prescriptionReady: boolean;
  billingAndPayment: boolean;
  generalAnnouncements: boolean;
  accountSecurity: true;
  updatedAt: string;
  updatedByUid: string;
  updatedByRole: 'Patient' | StaffRole;
}

export type ConsentPurpose =
  | 'appointment_followup_reminders'
  | 'prescription_billing_notices'
  | 'general_clinic_announcements'
  | 'recall_outreach_calls'
  | 'patient_portal_access'
  | 'telemedicine_participation'
  | 'external_record_sharing'
  | 'medical_document_sharing';

export type ConsentChannel = 'In-App Portal' | 'Phone Outreach' | 'In-Person Desk';

export type ConsentStatus = 'Granted' | 'Withdrawn';

export type PrivacyPreferenceUpdateSource =
  | 'Patient Portal'
  | 'Reception Desk'
  | 'Clinic Admin'
  | 'Doctor Consultation'
  | 'Phone Verification';

export interface PatientConsentRecord {
  id: string;
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientName: string;
  purpose: ConsentPurpose;
  channel: ConsentChannel;
  status: ConsentStatus;
  grantedAt?: string;
  withdrawnAt?: string;
  updatedAt: string;
  responsibleUid: string;
  responsibleName: string;
  responsibleActorType: 'Patient' | 'Staff';
  responsibleRole?: StaffRole;
  notes?: string;
  version?: number;
  source?: PrivacyPreferenceUpdateSource;
  effectiveDate?: string;
  withdrawalReason?: string;
  doesNotBlockEmergencyCare?: boolean;
  legalRetentionUnaffected?: boolean;
}

export interface PatientConsentHistoryEntry {
  id: string;
  consentId: string;
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientName: string;
  purpose: ConsentPurpose;
  channel: ConsentChannel;
  action: ConsentStatus;
  previousStatus: 'Not Recorded' | ConsentStatus;
  newStatus: ConsentStatus;
  timestamp: string;
  responsibleUid: string;
  responsibleName: string;
  responsibleActorType: 'Patient' | 'Staff';
  responsibleRole?: StaffRole;
  notes?: string;
  version?: number;
  source?: PrivacyPreferenceUpdateSource;
  effectiveDate?: string;
  withdrawalReason?: string;
}

export type CommunicationHistoryCategory =
  | 'appointment_reminder'
  | 'follow_up_reminder'
  | 'prescription_ready'
  | 'billing_payment'
  | 'general_announcement'
  | 'account_security';

export type CommunicationDeliveryStatus =
  | 'In-App Created'
  | 'Read by Recipient'
  | 'Suppressed (No Consent)'
  | 'Suppressed (Preference Disabled)'
  | 'Pending Provider Integration';

export interface CommunicationMetadataCorrection {
  correctedAt: string;
  correctedByUid: string;
  correctedByName: string;
  correctedByRole: StaffRole;
  field: 'deliveryStatus' | 'notes';
  previousValue: string;
  newValue: string;
  reason: string;
}

export interface CommunicationHistoryRecord {
  id: string;
  category: CommunicationHistoryCategory;
  intendedRecipientType: 'Patient' | 'Opted-In Broadcast';
  intendedRecipientUid?: string;
  intendedRecipientPatientId?: string;
  intendedRecipientCode?: string;
  intendedRecipientLabel: string;
  channel: 'In-App Portal';
  notificationId?: string;
  title: string;
  preview: string;
  timestamp: string;
  deliveryStatus: CommunicationDeliveryStatus;
  responsibleUid: string;
  responsibleName: string;
  responsibleRole: StaffRole | 'System';
  consentStatusAtTime: ConsentStatus | 'Not Recorded' | 'Essential (Consent Not Required)';
  consentPurpose?: ConsentPurpose;
  notes?: string;
  metadataCorrections?: CommunicationMetadataCorrection[];
  updatedAt?: string;
  dedupKey?: string;
}

// --- Phase 30: Patient Document Management, Attachments & Secure File Access ---

export type DocumentCategory =
  | 'Laboratory Report'
  | 'Diagnostic Report'
  | 'Referral Document'
  | 'Previous Prescription'
  | 'Medical History Document'
  | 'Consent Form'
  | 'Medical Certificate'
  | 'Other Authorized Clinical Document'
  | 'Insurance Policy Document'
  | 'Insurance Member Card'
  | 'Pre-Authorization Document'
  | 'Insurance Claim Form'
  | 'Supporting Invoice / Clinical Report'
  | 'Insurer Query Document'
  | 'Insurance Settlement Confirmation';

export type DocumentAccessClassification =
  | 'Clinical Staff Only'
  | 'Doctor & Admin Only'
  | 'Reception Administrative'
  | 'Patient Portal Approved';

export type DocumentRecordStatus = 'Active' | 'Archived' | 'Deleted';

export type DocumentStorageProvider = 'cloudflare_r2_presigned' | 'demo_memory_only';

export interface PatientDocumentRecord {
  id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  consultationId?: string;
  category: DocumentCategory;
  originalFilename: string;
  sanitizedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedAt: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: StaffRole | 'Patient';
  storageProvider: DocumentStorageProvider;
  storageObjectKey: string;
  sha256Checksum: string;
  accessClassification: DocumentAccessClassification;
  status: DocumentRecordStatus;
  patientApproved: boolean;
  patientApprovedAt?: string;
  patientApprovedByUid?: string;
  patientApprovedByName?: string;
  archivedAt?: string;
  archivedByUid?: string;
  archivedByName?: string;
  archiveReason?: string;
  deletedAt?: string;
  deletedByUid?: string;
  deletedByName?: string;
  deletionReason?: string;
  notes?: string;
  idempotencyKey?: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export type DocumentAuditAction =
  | 'upload_success'
  | 'upload_failed'
  | 'metadata_viewed'
  | 'download_authorized'
  | 'download_denied'
  | 'patient_approved'
  | 'patient_approval_revoked'
  | 'archived'
  | 'restored'
  | 'soft_deleted'
  | 'integrity_mismatch';

export interface PatientDocumentAuditEvent {
  id: string;
  documentId: string;
  patientId: string;
  patientCode?: string;
  patientName?: string;
  action: DocumentAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  timestamp: string;
  outcome: 'Success' | 'Failure' | 'Denied';
  storageObjectKey?: string;
  sha256Verified?: boolean;
  details: string;
}

export interface DocumentStorageRuntimeStatus {
  mode: 'live_r2_presigned' | 'live_unconfigured' | 'demo_memory';
  configured: boolean;
  providerLabel: string;
  endpointConfigured: boolean;
  integrityMechanism: string;
  encryptionAtRestClaim: string;
  notes: string;
}

// --- Phase 34: Laboratory & Diagnostic Test Management ---

export type DiagnosticSampleType =
  | 'Blood'
  | 'Urine'
  | 'Swab'
  | 'Stool'
  | 'Sputum'
  | 'Imaging / Non-Specimen'
  | 'Other';

export type DiagnosticOrderPriority = 'Routine' | 'Urgent' | 'STAT';

export type DiagnosticOrderStatus =
  | 'Ordered'
  | 'Sample Pending'
  | 'Sample Collected'
  | 'In Lab'
  | 'Completed'
  | 'Verified'
  | 'Cancelled';

export type DiagnosticSampleStatus =
  | 'Pending Collection'
  | 'Collected'
  | 'Rejected'
  | 'Recollection Required';

export type LabProcessingStatus = 'Received' | 'Processing' | 'Completed' | 'Rejected';

export type LabVerificationStatus = 'Unverified' | 'Verified' | 'Amended';

export type LabAbnormalFlag = 'Normal' | 'Low' | 'High' | 'Unspecified';

export interface DiagnosticParameterConfig {
  parameterId: string;
  name: string;
  unit?: string;
  referenceRangeConfigured: boolean;
  refMin?: number;
  refMax?: number;
  refText?: string;
  criticalRuleConfigured?: boolean;
  criticalMin?: number;
  criticalMax?: number;
  criticalRuleDescription?: string;
  configuredByUid?: string;
  configuredByName?: string;
  configuredAt?: string;
}

export interface DiagnosticTestCatalogItem {
  id: string;
  testCode: string;
  name: string;
  category: string;
  description: string;
  sampleType: DiagnosticSampleType;
  preparationInstructions: string;
  turnaroundHours: number;
  price: number;
  taxPercent: number;
  active: boolean;
  branchIds: string[];
  parameters: DiagnosticParameterConfig[];
  createdAt: string;
  updatedAt: string;
  updatedByName?: string;
}

export interface DiagnosticTestPackage {
  id: string;
  packageCode: string;
  name: string;
  description: string;
  testIds: string[];
  packagePrice: number;
  taxPercent: number;
  active: boolean;
  branchIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DiagnosticOrderedTestLine {
  testId: string;
  testCode: string;
  testName: string;
  category: string;
  sampleType: DiagnosticSampleType;
  packageId?: string;
  packageName?: string;
  unitPrice: number;
  taxPercent: number;
}

export interface DiagnosticOrder {
  id: string;
  orderNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone?: string;
  consultationId: string;
  doctorId?: string;
  doctorName: string;
  orderingBranchId: string;
  performingBranchId: string;
  crossBranchAuthorized?: boolean;
  crossBranchAuthorizedByUid?: string;
  crossBranchAuthorizedByName?: string;
  tests: DiagnosticOrderedTestLine[];
  packageIds?: string[];
  clinicalReason: string;
  priority: DiagnosticOrderPriority;
  status: DiagnosticOrderStatus;
  billingStatus: 'Unbilled' | 'Billed' | 'Refunded' | 'Cancelled';
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

// --- Phase 38: Clinical Referral & Specialist Coordination Management ---

export type ReferralPriority = 'Routine' | 'Urgent' | 'Emergency';

export type ReferralStatus =
  | 'Draft'
  | 'Approved'
  | 'Sent'
  | 'Accepted'
  | 'Appointment Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Declined'
  | 'Cancelled';

export interface SpecialistDirectoryEntry {
  id: string;
  name: string;
  department: string;
  designation: string;
  qualification?: string;
  branchId: string;
  branchIds?: string[];
  workingDays: string[];
  workingHours: string;
  slotDurationMinutes: number;
  active: boolean;
  acceptingReferrals: boolean;
  contactPhone?: string;
  contactEmail?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralDocumentAttachment {
  documentId: string;
  title: string;
  category: string;
  mimeType: string;
  fileSizeBytes: number;
  patientApproved: boolean;
  attachedAt: string;
  attachedByName: string;
}

export interface ReferralWorkflowEvent {
  timestamp: string;
  status: ReferralStatus;
  actorUid: string;
  actorName: string;
  actorRole: string;
  reason?: string;
  notes?: string;
}

export interface ReferralOutcomeRecord {
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  specialistResponse: string;
  assessmentSummary: string;
  recommendations: string;
  followUpPlan: string;
  completionNotes?: string;
}

export interface ClinicalReferralRecord {
  id: string;
  referralNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone: string;
  consultationId: string;
  referringDoctorId: string;
  referringDoctorName: string;
  referringBranchId: string;
  destinationType: 'Internal Specialist' | 'External Specialist' | 'Department' | 'External Facility';
  destinationSpecialistId?: string;
  destinationSpecialistName?: string;
  destinationDepartment: string;
  destinationBranchId?: string;
  destinationFacilityName?: string;
  referralDate: string;
  priority: ReferralPriority;
  clinicalReason: string;
  requestedService: string;
  followUpInstructions?: string;
  status: ReferralStatus;
  workflowHistory: ReferralWorkflowEvent[];
  attachments: ReferralDocumentAttachment[];
  appointmentId?: string;
  appointmentNumber?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  outcome?: ReferralOutcomeRecord;
  cancellationReason?: string;
  declineReason?: string;
  releasedToPatient: boolean;
  releasedAt?: string;
  releasedByUid?: string;
  releasedByName?: string;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

// --- Phase 39: Clinical Care Plans & Treatment Plan Management ---

export type CarePlanStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Active'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';

export type CarePlanObjectiveStatus = 'Pending' | 'In Progress' | 'Achieved' | 'Deferred';

export interface CarePlanObjective {
  id: string;
  title: string;
  description: string;
  targetDate?: string;
  status: CarePlanObjectiveStatus;
}

export interface CarePlanProgressRecord {
  id: string;
  carePlanId: string;
  goalProgressSummary: string;
  completionStatus: 'In Progress' | 'Satisfactory' | 'Needs Attention' | 'Goal Achieved';
  reviewNotes: string;
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  doctorApproved: boolean;
  doctorApprovedAt?: string;
  doctorApprovedByUid?: string;
  doctorApprovedByName?: string;
}

export interface CarePlanVersionRecord {
  versionNumber: number;
  modifiedAt: string;
  modifiedByUid: string;
  modifiedByName: string;
  modifiedByRole: StaffRole;
  changeReason: string;
  snapshotSummary: string;
}

export interface ClinicalCarePlanRecord {
  id: string;
  carePlanNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone: string;
  consultationId: string;
  doctorId: string;
  doctorName: string;
  branchId: string;
  branchName?: string;
  department: string;
  creationDate: string;
  plannedReviewDate: string;
  status: CarePlanStatus;
  objectives: CarePlanObjective[];
  careInstructions: string;
  lifestyleGuidance: string;
  plannedProcedures?: string[];
  reviewMilestones?: string[];
  linkedPrescriptionIds?: string[];
  linkedAppointmentIds?: string[];
  progressUpdates: CarePlanProgressRecord[];
  versionHistory: CarePlanVersionRecord[];
  cancellationReason?: string;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}


export interface SampleTrackingEvent {
  timestamp: string;
  status: DiagnosticSampleStatus;
  actorUid: string;
  actorName: string;
  notes?: string;
}

export interface DiagnosticSample {
  id: string;
  sampleId: string;
  barcodeValue: string;
  orderId: string;
  orderNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  branchId: string;
  sampleType: DiagnosticSampleType;
  collectionStatus: DiagnosticSampleStatus;
  collectedAt?: string;
  collectedByUid?: string;
  collectedByName?: string;
  expiresAt?: string;
  sampleWindowHours?: number;
  recollectionOfSampleId?: string;
  rejectionReason?: string;
  trackingHistory: SampleTrackingEvent[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabProcessingHistoryEvent {
  timestamp: string;
  status: LabProcessingStatus;
  actorUid: string;
  actorName: string;
  notes?: string;
}

export interface DiagnosticResultEntry {
  testId: string;
  testCode: string;
  testName: string;
  parameterId: string;
  parameterName: string;
  value: string;
  numericValue?: number;
  unit?: string;
  referenceRangeConfigured: boolean;
  configuredRefMin?: number;
  configuredRefMax?: number;
  configuredRefText?: string;
  abnormalFlag: LabAbnormalFlag;
}

export interface DiagnosticResultRevision {
  revisionNumber: number;
  revisedAt: string;
  revisedByUid: string;
  revisedByName: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewedAt?: string;
  reason: string;
  previousEntries: DiagnosticResultEntry[];
  previousReportSummaryNotes?: string;
  previousVerificationStatus: LabVerificationStatus;
  previousVerifiedByUid?: string;
  previousVerifiedByName?: string;
  previousVerifiedAt?: string;
}

export type CriticalBasis =
  | 'Configured Clinical Rule'
  | 'Authorized Professional Assessment';

export type CriticalAlertStatus =
  | 'Pending Acknowledgement'
  | 'Acknowledged'
  | 'Escalated';

export interface DiagnosticResultRecord {
  id: string;
  reportNumber: string;
  orderId: string;
  orderNumber: string;
  sampleId: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  consultationId: string;
  doctorId?: string;
  doctorName: string;
  orderingBranchId: string;
  performingBranchId: string;
  crossBranchAuthorized?: boolean;
  crossBranchAuthorizedByName?: string;
  processingStatus: LabProcessingStatus;
  assignedLabStaffUid?: string;
  assignedLabStaffName?: string;
  enteredByUid?: string;
  enteredByName?: string;
  enteredAt?: string;
  entries: DiagnosticResultEntry[];
  internalLabNotes?: string;
  reportSummaryNotes?: string;
  processingHistory: LabProcessingHistoryEvent[];
  verificationStatus: LabVerificationStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  originalVerifiedByName?: string;
  originalVerifiedAt?: string;
  isAmended?: boolean;
  amendedByUid?: string;
  amendedByName?: string;
  amendedAt?: string;
  lastAmendmentReason?: string;
  isCritical?: boolean;
  criticalBasis?: CriticalBasis;
  criticalFlaggedByUid?: string;
  criticalFlaggedByName?: string;
  criticalFlaggedAt?: string;
  criticalAlertId?: string;
  criticalAckStatus?: CriticalAlertStatus;
  criticalAcknowledgedByName?: string;
  criticalAcknowledgedAt?: string;
  criticalEscalatedAt?: string;
  releasedToPatient: boolean;
  releasedAt?: string;
  releasedByUid?: string;
  releasedByName?: string;
  reportSha256?: string;
  archivedDocumentId?: string;
  revisionNumber: number;
  revisionHistory: DiagnosticResultRevision[];
  createdAt: string;
  updatedAt: string;
}

// --- Phase 35: Laboratory Quality Control, Critical Results & Diagnostic Safety ---

export type QcReviewStatus =
  | 'Pending Review'
  | 'Passed'
  | 'Failed'
  | 'Corrective Action Required'
  | 'Cleared';

export interface DiagnosticQcAuditEntry {
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: QcReviewStatus;
  newStatus?: QcReviewStatus;
  notes?: string;
}

export interface DiagnosticQcConfig {
  id: string;
  controlTestName: string;
  diagnosticTestId: string;
  diagnosticTestCode: string;
  diagnosticTestName: string;
  unit?: string;
  qcLimitsConfigured: boolean;
  minLimit?: number;
  maxLimit?: number;
  expectedText?: string;
  procedureNotes?: string;
  active: boolean;
  branchIds: string[];
  configuredByUid: string;
  configuredByName: string;
  configuredByRole: StaffRole;
  configuredAt: string;
  updatedAt: string;
}

export interface DiagnosticQcRecord {
  id: string;
  qcNumber: string;
  qcConfigId: string;
  controlTestName: string;
  diagnosticTestId: string;
  diagnosticTestCode: string;
  diagnosticTestName: string;
  branchId: string;
  qcResult: string;
  numericValue?: number;
  unit?: string;
  timestamp: string;
  recordedByUid: string;
  recordedByName: string;
  reviewStatus: QcReviewStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  failureReason?: string;
  correctiveAction?: string;
  blocksTestProcessing?: boolean;
  qcHistory: DiagnosticQcAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CriticalEscalationPolicy {
  enabled: boolean;
  escalationWindowMinutes: number;
  escalationSupervisorUid: string;
  escalationSupervisorName: string;
  escalationSupervisorRole: 'Doctor' | 'Admin';
  branchId?: string;
  configuredByUid: string;
  configuredByName: string;
  configuredAt: string;
  updatedAt: string;
}

export interface CriticalAlertHistoryEvent {
  timestamp: string;
  event: 'Created' | 'Notified' | 'Acknowledged' | 'Escalated' | 'Resolved';
  actorUid: string;
  actorName: string;
  actorRole?: StaffRole;
  notes?: string;
}

export interface CriticalResultAlert {
  id: string;
  alertNumber: string;
  resultId: string;
  reportNumber: string;
  orderId: string;
  orderNumber: string;
  sampleId: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  orderingBranchId: string;
  performingBranchId: string;
  doctorId?: string;
  doctorName: string;
  criticalBasis: CriticalBasis;
  configuredRuleSummary?: string;
  clinicalJustification: string;
  flaggedByUid: string;
  flaggedByName: string;
  flaggedByRole: StaffRole;
  flaggedAt: string;
  status: CriticalAlertStatus;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgedAt?: string;
  acknowledgementNotes?: string;
  escalationDueAt?: string;
  escalatedAt?: string;
  escalatedToUid?: string;
  escalatedToName?: string;
  escalationReason?: string;
  alertHistory: CriticalAlertHistoryEvent[];
  createdAt: string;
  updatedAt: string;
}

// --- Phase 36: Radiology & Imaging Management ---

export type ImagingModality = 'X-Ray' | 'Ultrasound' | 'CT' | 'MRI' | 'Other';

export type ImagingOrderPriority = 'Routine' | 'Urgent' | 'STAT';

export type ImagingWorkflowStatus =
  | 'Ordered'
  | 'Scheduled'
  | 'Patient Checked In'
  | 'Procedure In Progress'
  | 'Images Acquired'
  | 'Reporting Pending'
  | 'Report Drafted'
  | 'Report Verified'
  | 'Released to Patient'
  | 'Cancelled';

export type ImagingAppointmentStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'Checked In'
  | 'Completed'
  | 'Rescheduled'
  | 'Cancelled';

export type ImagingReportVerificationStatus = 'Draft' | 'Verified';

export interface ImagingTestCatalogItem {
  id: string;
  testCode: string;
  name: string;
  modality: ImagingModality;
  customCategory?: string;
  bodyRegion: string;
  preparationInstructions: string;
  turnaroundHours: number;
  price: number;
  taxPercent: number;
  branchIds: string[];
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  updatedByName?: string;
}

export interface ImagingOrderedStudyLine {
  testId: string;
  testCode: string;
  testName: string;
  modality: ImagingModality;
  customCategory?: string;
  bodyRegion: string;
  preparationInstructions: string;
  turnaroundHours: number;
  unitPrice: number;
  taxPercent: number;
}

export interface ImagingWorkflowEvent {
  timestamp: string;
  status: ImagingWorkflowStatus;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  notes?: string;
}

export interface ImagingOrder {
  id: string;
  orderNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone?: string;
  consultationId: string;
  doctorId?: string;
  doctorName: string;
  orderingBranchId: string;
  performingBranchId: string;
  assignedFacility?: string;
  crossBranchAuthorized?: boolean;
  crossBranchAuthorizedByUid?: string;
  crossBranchAuthorizedByName?: string;
  studies: ImagingOrderedStudyLine[];
  clinicalIndication: string;
  priority: ImagingOrderPriority;
  status: ImagingWorkflowStatus;
  workflowHistory: ImagingWorkflowEvent[];
  appointmentId?: string;
  reportId?: string;
  billingStatus: 'Unbilled' | 'Billed' | 'Refunded' | 'Cancelled';
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

export interface ImagingAppointment {
  id: string;
  appointmentNumber: string;
  orderId: string;
  orderNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone?: string;
  modality: ImagingModality;
  studySummary: string;
  branchId: string;
  assignedFacility?: string;
  roomOrUnit?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  durationMinutes: number;
  preparationInstructions: string;
  status: ImagingAppointmentStatus;
  confirmedAt?: string;
  confirmedByUid?: string;
  confirmedByName?: string;
  checkedInAt?: string;
  checkedInByUid?: string;
  checkedInByName?: string;
  rescheduledFromDate?: string;
  rescheduledFromTime?: string;
  rescheduleReason?: string;
  rescheduledAt?: string;
  rescheduledByUid?: string;
  rescheduledByName?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  notes?: string;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

export interface ImagingReportRevision {
  revisionNumber: number;
  amendedAt: string;
  amendedByUid: string;
  amendedByName: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewedAt?: string;
  reason: string;
  previousFindings: string;
  previousImpression: string;
  previousVerificationStatus: ImagingReportVerificationStatus;
  previousVerifiedByUid?: string;
  previousVerifiedByName?: string;
  previousVerifiedAt?: string;
}

export interface ImagingReportAttachmentRef {
  documentId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  storageProvider: DocumentStorageProvider;
  uploadedAt: string;
  uploadedByName: string;
  patientApproved: boolean;
}

export interface ImagingReportRecord {
  id: string;
  reportNumber: string;
  orderId: string;
  orderNumber: string;
  appointmentId?: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  consultationId: string;
  doctorId?: string;
  doctorName: string;
  modality: ImagingModality;
  studySummary: string;
  bodyRegion: string;
  orderingBranchId: string;
  performingBranchId: string;
  assignedFacility?: string;
  findings: string;
  impression: string;
  internalTechnologistNotes?: string;
  verificationStatus: ImagingReportVerificationStatus;
  authoredByUid: string;
  authoredByName: string;
  authoredByRole: StaffRole;
  authoredAt: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  originalVerifiedByName?: string;
  originalVerifiedAt?: string;
  isAmended?: boolean;
  amendedByUid?: string;
  amendedByName?: string;
  amendedAt?: string;
  lastAmendmentReason?: string;
  releasedToPatient: boolean;
  releasedAt?: string;
  releasedByUid?: string;
  releasedByName?: string;
  attachments?: ImagingReportAttachmentRef[];
  revisionNumber: number;
  revisionHistory: ImagingReportRevision[];
  createdAt: string;
  updatedAt: string;
}

export type TelemedicineSessionStatus =
  | 'Scheduled'
  | 'Waiting for Doctor'
  | 'Doctor Joined'
  | 'Patient Joined'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'No-Show';

export interface TelemedicineConsentRecord {
  id: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  purpose: string;
  status: 'Granted' | 'Withdrawn';
  grantedAt?: string;
  withdrawnAt?: string;
  limitationsAcknowledged: boolean;
  recordingConsentGranted: false;
  responsibleUid: string;
  responsibleName: string;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TelemedicineWorkflowEvent {
  timestamp: string;
  status: TelemedicineSessionStatus;
  actorUid: string;
  actorName: string;
  actorRole: string;
  notes?: string;
}

export interface TelemedicineSessionRecord {
  id: string;
  sessionNumber: string;
  appointmentId?: string;
  appointmentNumber?: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  branchId: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  status: TelemedicineSessionStatus;
  consentId: string;
  videoProviderNotice: string;
  participants: {
    patientJoinedAt?: string;
    doctorJoinedAt?: string;
    completedAt?: string;
  };
  consultationId?: string;
  billingStatus: 'Unbilled' | 'Billed' | 'Cancelled' | 'Refunded';
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;
  workflowHistory: TelemedicineWorkflowEvent[];
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

// --- Phase 40: Clinical Procedure & Minor Surgery Management ---

export type ProcedureStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Approved'
  | 'Checklist Pending'
  | 'Ready for Procedure'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Rescheduled';

export interface ProcedureCatalogueItem {
  id: string;
  name: string;
  description: string;
  category: string;
  active: boolean;
  estimatedDurationMinutes: number;
  preparationInstructions: string;
  consentTemplateId?: string;
  billingAmountPaise: number;
}

export interface PreProcedureChecklistItem {
  id: string;
  title: string;
  completed: boolean;
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  requiredDoctorReview: boolean;
}

export interface ProcedureDocumentationRecord {
  performedAt: string;
  performedByUid: string;
  performedByName: string;
  assistantPersonnelNames?: string[];
  clinicalNotes: string;
  outcome: string;
  complications?: string;
  postProcedureInstructions: string;
  followUpRecommendations?: string;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
}

export interface ClinicalProcedureRecord {
  id: string;
  procedureNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone: string;
  consultationId?: string;
  doctorId: string;
  doctorName: string;
  branchId: string;
  branchName?: string;
  department: string;
  catalogueItemId: string;
  procedureName: string;
  category: string;
  scheduledDateTime: string;
  estimatedDurationMinutes: number;
  status: ProcedureStatus;
  consentRequired: boolean;
  consentObtained: boolean;
  consentObtainedAt?: string;
  consentId?: string;
  checklist: PreProcedureChecklistItem[];
  documentation?: ProcedureDocumentationRecord;
  billingAmountPaise: number;
  billingStatus: 'Unbilled' | 'Billed' | 'Cancelled' | 'Refunded';
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;
  cancellationReason?: string;
  reschedulingHistory?: Array<{
    rescheduledAt: string;
    previousDateTime: string;
    newDateTime: string;
    reason: string;
    rescheduledBy: string;
  }>;
  versionHistory: Array<{
    versionNumber: number;
    modifiedAt: string;
    modifiedByUid: string;
    modifiedByName: string;
    modifiedByRole: StaffRole;
    changeReason: string;
    snapshotSummary: string;
  }>;
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Phase 41: Vaccination & Immunization Management
// ---------------------------------------------------------------------------

export type VaccineAdministrationRoute =
  | 'Intramuscular'
  | 'Subcutaneous'
  | 'Oral'
  | 'Intradermal'
  | 'Nasal';

export interface VaccineCatalogueItem {
  id: string;
  name: string;
  description: string;
  manufacturer: string;
  targetDisease: string;
  totalDosesInSeries: number;
  recommendedIntervalDays?: number;
  minAgeDays?: number;
  maxAgeDays?: number;
  eligibilityNotes?: string;
  storageTemperatureGuidance?: string;
  routeOfAdministration: VaccineAdministrationRoute;
  standardSite: string;
  active: boolean;
  reviewedByDoctorUid?: string;
  reviewedByDoctorName?: string;
  reviewedAt?: string;
  doctorApproved?: boolean;
  linkedMedicineId?: string;
  vaccineChargePaise?: number;
  administrationChargePaise?: number;
  billingAmountPaise: number;
  createdAt: string;
  updatedAt: string;
}

export interface VaccinationConsentHistoryEntry {
  action: 'Granted' | 'Withdrawn';
  timestamp: string;
  acknowledgedBy: string;
  relationship: 'Self' | 'Parent' | 'Guardian';
  recordedByUid: string;
  recordedByName: string;
  notes?: string;
}

export type VaccinationDoseStatus =
  | 'Scheduled'
  | 'Confirmed'
  | 'Administered'
  | 'Missed'
  | 'Cancelled';

export interface PreVaccinationChecklistItem {
  id: string;
  label: string;
  verified: boolean;
  notes?: string;
}

export interface VaccinationRecord {
  id: string;
  vaccinationNumber: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientPhone: string;
  patientBirthDate?: string;
  catalogueItemId: string;
  vaccineName: string;
  targetDisease: string;
  doseNumber: number;
  totalDosesInSeries: number;
  scheduledDateTime: string;
  status: VaccinationDoseStatus;
  doctorId?: string;
  doctorName?: string;
  linkedAppointmentId?: string;

  // Batch & Inventory Linkage
  medicineId?: string;
  batchId?: string;
  batchNumber?: string;
  batchExpiryDate?: string;
  manufacturer?: string;
  branchId: string;

  // Administration Details
  administeredAt?: string;
  administeredByUid?: string;
  administeredByName?: string;
  administeredByRole?: StaffRole;
  administrationSite?: string;
  route?: VaccineAdministrationRoute;
  doseVolumeMl?: string;

  // Doctor Authorization
  authorizedByDoctorUid?: string;
  authorizedByDoctorName?: string;
  authorizedAt?: string;

  // Consent
  consentRequired: boolean;
  consentObtained: boolean;
  consentObtainedAt?: string;
  consentId?: string;
  consentNotes?: string;
  consentAcknowledgedBy?: string;
  consentRelationship?: 'Self' | 'Parent' | 'Guardian';
  consentWithdrawn?: boolean;
  consentWithdrawnAt?: string;
  consentHistory?: VaccinationConsentHistoryEntry[];

  // Checklist & Safety Screening
  safetyChecklist: PreVaccinationChecklistItem[];
  screeningObservations?: string;
  clinicalNotes?: string;

  // Next-Dose Recommendation (Doctor-approved)
  nextDoseRecommended?: boolean;
  nextDoseNumber?: number;
  nextDoseRecommendedDate?: string;
  nextDoseDoctorNotes?: string;

  // Billing Linkage
  vaccineChargePaise?: number;
  administrationChargePaise?: number;
  billingAmountPaise: number;
  billingStatus: 'Unbilled' | 'Billed' | 'Waived' | 'Cancelled' | 'Refunded';
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;

  // Audit & Amendments
  cancellationReason?: string;
  amendmentHistory?: Array<{
    amendedAt: string;
    amendedByUid: string;
    amendedByName: string;
    amendedByRole: StaffRole;
    reason: string;
    previousStatus: VaccinationDoseStatus;
  }>;
  idempotencyKey?: string;
  releasedToPatient: boolean;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Phase 42: Patient Feedback, Complaints & Service Quality Management
// ---------------------------------------------------------------------------

export type FeedbackExperienceAspect =
  | 'appointment_experience'
  | 'waiting_time'
  | 'reception_service'
  | 'doctor_consultation_experience'
  | 'pharmacy_service'
  | 'laboratory_radiology_experience'
  | 'overall_experience';

export type FeedbackSubmissionType =
  | 'post_visit'
  | 'service_specific'
  | 'grievance_resolution';

export type FeedbackSubmissionStatus =
  | 'Submitted'
  | 'Reviewed'
  | 'Correction Enabled'
  | 'Archived';

export interface FeedbackConfig {
  id: 'default';
  ratingScaleMin: number;
  ratingScaleMax: number;
  allowOptionalComments: boolean;
  allowAnonymousFeedback?: boolean;
  maxCommentLength: number;
  throttleWindowMinutes: number;
  maxSubmissionsPerWindow: number;
  retentionPolicyDays: number;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface FeedbackConsentSnapshot {
  communicationChannel?: string;
  feedbackFollowUpConsent?: boolean;
  recordedAt?: string;
}

export interface PatientFeedbackRecord {
  id: string;
  feedbackNumber: string;
  patientId: string;
  patientUid: string;
  patientCode?: string;
  branchId: string;
  department?: string;
  relatedServiceArea?: string;
  feedbackType?: FeedbackSubmissionType;
  anonymous?: boolean;
  feedbackRequestId?: string;
  linkedComplaintId?: string;
  appointmentId?: string;
  invoiceId?: string;
  ratingScaleMax: number;
  overallRating: number;
  aspectRatings: Partial<Record<FeedbackExperienceAspect, number>>;
  comments?: string;
  consentSnapshot?: FeedbackConsentSnapshot;
  submissionDate: string; // YYYY-MM-DD
  status: FeedbackSubmissionStatus;
  correctionEnabled?: boolean;
  correctionEnabledByUid?: string;
  correctionEnabledByName?: string;
  correctionEnabledReason?: string;
  correctionEnabledAt?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type ComplaintStatus =
  | 'Submitted'
  | 'Acknowledged'
  | 'Under Review'
  | 'Additional Information Required'
  | 'Assigned'
  | 'In Progress'
  | 'Waiting for Patient'
  | 'Resolution Proposed'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type ComplaintRelatedServiceType =
  | 'Appointment'
  | 'Reception'
  | 'Consultation'
  | 'Pharmacy'
  | 'Billing'
  | 'Laboratory'
  | 'Radiology'
  | 'General';

export type GrievanceSubmissionChannel =
  | 'Patient Portal'
  | 'Front Desk / Walk-In'
  | 'Phone Desk'
  | 'Staff Assisted';

export type GrievanceSensitivityLevel =
  | 'Standard'
  | 'Clinical'
  | 'Privacy'
  | 'Staff-Related';

export interface GrievanceOriginalSubmissionSnapshot {
  description: string;
  categoryId: string;
  categoryName: string;
  relatedServiceType?: ComplaintRelatedServiceType;
  department?: string;
  submissionChannel: GrievanceSubmissionChannel;
  confidential: boolean;
  sensitivityLevel: GrievanceSensitivityLevel;
  capturedAt: string;
}

export interface GrievanceResolutionVersion {
  version: number;
  status: 'Proposed' | 'Finalized' | 'Amended';
  summary: string;
  correctiveActionsSummary?: string;
  authoredByUid: string;
  authoredByName: string;
  authoredByRole: StaffRole;
  createdAt: string;
}

export interface ComplaintCategoryConfig {
  id: string;
  name: string;
  description: string;
  defaultPriority: ComplaintPriority;
  active: boolean;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface ComplaintEscalationPolicy {
  id: string;
  priority: ComplaintPriority;
  slaResponseHours: number;
  slaResolutionHours: number;
  autoEscalateToRole: StaffRole;
  active: boolean;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface ComplaintInternalNote {
  id: string;
  createdAt: string;
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  note: string;
}

export interface ComplaintInternalNoteRecord extends ComplaintInternalNote {
  complaintId: string;
  branchId: string;
}

export interface ComplaintPatientVisibleResponse {
  id: string;
  createdAt: string;
  authorType: 'Staff' | 'Patient';
  authorDisplayName: string;
  message: string;
  kind:
    | 'response'
    | 'clarification_request'
    | 'clarification_reply'
    | 'resolution'
    | 'reopen_reason';
}

export interface ComplaintHistoryEntry {
  id: string;
  timestamp: string;
  previousStatus?: ComplaintStatus;
  newStatus: ComplaintStatus;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  action: string;
  summary: string;
  assignedToUid?: string;
  assignedToName?: string;
  escalated?: boolean;
}

export interface PatientComplaintRecord {
  id: string;
  complaintNumber: string;
  patientId: string;
  patientUid: string;
  patientCode?: string;
  branchId: string;
  department?: string;
  categoryId: string;
  categoryName: string;
  description: string;
  relatedServiceType?: ComplaintRelatedServiceType;
  relatedAppointmentId?: string;
  relatedReferenceId?: string;
  submissionDate: string; // YYYY-MM-DD
  submissionChannel?: GrievanceSubmissionChannel;
  submittedByRole?: StaffRole | 'Patient';
  submittedByUid?: string;
  submittedByName?: string;
  confidential?: boolean;
  sensitivityLevel?: GrievanceSensitivityLevel;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  acknowledgementDueAt?: string;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  slaDueAt?: string;
  assignedToUid?: string;
  assignedToName?: string;
  assignedToRole?: StaffRole;
  assignedAt?: string;
  escalated?: boolean;
  escalatedAt?: string;
  escalatedReason?: string;
  escalatedByUid?: string;
  proposedResolutionSummary?: string;
  proposedAt?: string;
  proposedByUid?: string;
  proposedByName?: string;
  resolutionSummary?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  closedAt?: string;
  currentResolutionVersion?: number;
  resolutionVersions?: GrievanceResolutionVersion[];
  correctiveActionNotes?: string;
  linkedCapaRef?: string;
  linkedRecoveryTaskId?: string;
  postResolutionFeedbackId?: string;
  postResolutionSatisfactionRating?: number;
  reminderLastSentAt?: string;
  originalSubmissionSnapshot?: GrievanceOriginalSubmissionSnapshot;
  reopenCount: number;
  retentionUntil?: string;
  internalNotes: ComplaintInternalNote[];
  patientResponses: ComplaintPatientVisibleResponse[];
  statusHistory: ComplaintHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type PatientComplaintPortalView = Omit<
  PatientComplaintRecord,
  | 'internalNotes'
  | 'assignedToUid'
  | 'escalatedByUid'
  | 'resolvedByUid'
  | 'proposedByUid'
  | 'acknowledgedByUid'
  | 'submittedByUid'
  | 'linkedRecoveryTaskId'
  | 'linkedCapaRef'
  | 'correctiveActionNotes'
  | 'reminderLastSentAt'
  | 'idempotencyKey'
>;

// --- Phase 43: Medical Certificates & Clinical Document Issuance Management ---

export type CertificateType =
  | 'Medical Certificate'
  | 'Sick Leave Certificate'
  | 'Fitness Certificate'
  | 'Consultation Certificate'
  | 'Treatment Attendance Certificate'
  | 'Other Clinical Document';

export type MedicalCertificateStatus =
  | 'Draft'
  | 'Pending Doctor Approval'
  | 'Approved'
  | 'Issued'
  | 'Revoked';

export type CertificateValidityStatus = 'Valid' | 'Expired' | 'Revoked' | 'Superseded';

export interface CertificateTemplateConfig {
  id: string;
  certificateType: CertificateType;
  title: string;
  description: string;
  defaultValidityRequired: boolean;
  requiresLeaveDates: boolean;
  requiresConsultation: boolean;
  guidanceNotes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface MedicalCertificateHistoryEntry {
  id: string;
  timestamp: string;
  action:
    | 'Draft Created'
    | 'Draft Updated'
    | 'Submitted for Doctor Approval'
    | 'Doctor Approved'
    | 'Issued'
    | 'Replacement Issued'
    | 'Superseded'
    | 'Revoked';
  previousStatus?: MedicalCertificateStatus;
  newStatus: MedicalCertificateStatus;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  summary: string;
  reason?: string;
}

export interface MedicalCertificateRecord {
  id: string;
  certificateReference: string;
  verificationCode: string;
  versionNumber: number;
  supersedesCertificateId?: string;
  supersedesReference?: string;
  supersededByCertificateId?: string;
  supersededByReference?: string;
  replacementReason?: string;
  templateId?: string;
  certificateType: CertificateType;
  customDocumentTitle?: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  consultationId: string;
  visitDate: string;
  branchId: string;
  branchName: string;
  clinicName: string;
  doctorUid: string;
  doctorName: string;
  doctorQualification?: string;
  doctorRegistrationNumber?: string;
  status: MedicalCertificateStatus;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  leaveFromDate?: string;
  leaveToDate?: string;
  clinicalStatements: string;
  restrictionsOrNotes?: string;
  patientPortalSummary?: string;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByRole?: StaffRole;
  issuedAt?: string;
  issuedByUid?: string;
  issuedByName?: string;
  issuedByRole?: StaffRole;
  revokedAt?: string;
  revokedByUid?: string;
  revokedByName?: string;
  revocationReason?: string;
  documentId?: string;
  storageObjectKey?: string;
  storageProvider?: DocumentStorageProvider;
  pdfSha256?: string;
  pdfFileSizeBytes?: number;
  visualSignOffLabel: string;
  history: MedicalCertificateHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface CertificateVerificationRecord {
  id: string;
  certificateReference: string;
  verificationCodeHash: string;
  validityStatus: 'Valid' | 'Revoked' | 'Superseded';
  revoked: boolean;
  revokedAt?: string;
  supersededByReference?: string;
  certificateType: CertificateType;
  clinicName: string;
  branchId: string;
  branchName: string;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  issuedByUid: string;
  updatedAt: string;
}

export interface CertificateVerificationView {
  certificateReference: string;
  certificateType: CertificateType;
  validityStatus: CertificateValidityStatus;
  clinicName: string;
  branchName: string;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  revokedAt?: string;
  supersededByReference?: string;
  checkedAt: string;
}

// --- Phase 44: Medical History Import, External Records & Patient Record Reconciliation ---

export type ExternalRecordCategory =
  | 'Discharge Summary'
  | 'Hospital IPD/OPD Record'
  | 'External Lab Report'
  | 'External Radiology/Imaging'
  | 'Prescription / Medication History'
  | 'Immunization Record'
  | 'Surgical / Operative Note'
  | 'Other';

export type ExternalRecordFacilityType =
  | 'Hospital'
  | 'Diagnostic Centre / Lab'
  | 'Specialty Clinic'
  | 'Primary Care Centre'
  | 'Patient Provided'
  | 'Other';

export type ExternalRecordConsentMethod =
  | 'In-Person Physical Form'
  | 'Patient Portal Direct Upload'
  | 'Verbal Consent at Reception'
  | 'Legal Representative Authorization'
  | 'Institutional Transfer Referral';

export type ExternalRecordImportStatus =
  | 'Received'
  | 'Pending Review'
  | 'Under Doctor Review'
  | 'Accepted'
  | 'Rejected'
  | 'Superseded';

export interface ExternalRecordHistoryEntry {
  id: string;
  action:
    | 'Intake'
    | 'Status Change'
    | 'Claim Review'
    | 'Doctor Acceptance'
    | 'Doctor Rejection'
    | 'Clarification Requested'
    | 'Superseded'
    | 'Portal Upload';
  fromStatus?: ExternalRecordImportStatus;
  toStatus: ExternalRecordImportStatus;
  performedAt: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole | 'Patient';
  notes?: string;
  reconciliationSummarySnippet?: string;
}

export interface ReconciledMedication {
  medicineName: string;
  dosage?: string;
  frequency?: string;
  status: 'Continue' | 'Discontinue' | 'Modify' | 'Noted Only';
  clinicalNotes?: string;
}

export interface ReconciledFinding {
  category: 'Diagnosis' | 'Allergy' | 'Lab Finding' | 'Imaging Finding' | 'Surgical History' | 'Other';
  description: string;
  significance: 'Critical' | 'Relevant' | 'Historical' | 'Incidental';
  addedToPatientSummary?: boolean;
}

export interface ExternalRecordReconciliationReview {
  reviewedAt: string;
  reviewedByDoctorUid: string;
  reviewedByDoctorName: string;
  summary: string;
  clinicalInterpretation: string;
  reconciledDiagnoses: string[];
  reconciledMedications: ReconciledMedication[];
  findings: ReconciledFinding[];
  actionTaken: 'Accepted into Timeline' | 'Rejected' | 'Clarification Requested' | 'Not Relevant to Care';
  releaseToPatientPortal: boolean;
  releasedAt?: string;
  releasedByDoctorUid?: string;
}

export interface ExternalMedicalRecord {
  id: string;
  recordReference: string; // e.g. EXT-2026-0001
  patientId: string;       // Firestore patient document ID
  patientCode: string;     // e.g. PAT-001
  patientName: string;
  patientDob?: string;
  patientGender?: string;
  branchId: string;
  branchName: string;

  // Intake metadata
  category: ExternalRecordCategory;
  sourceOrganization: string;
  facilityType: ExternalRecordFacilityType;
  documentDate: string;    // Date on external record (YYYY-MM-DD)
  uploadDate: string;      // ISO string
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: StaffRole | 'Patient';
  intakeMethod: 'Staff Registration' | 'Patient Portal Upload' | 'Referral Import';
  consentMethod: ExternalRecordConsentMethod;
  intakeNotes?: string;

  // Secure storage reference
  documentId?: string;
  fileName: string;
  fileMimeType: string;    // application/pdf, image/png, image/jpeg, image/webp
  fileSizeBytes: number;   // Max 15MB
  storageObjectKey: string;
  storageProvider: DocumentStorageProvider;
  fileSha256: string;
  fileBase64Preview?: string; // Optional for in-memory or demo preview

  // Review & Workflow
  status: ExternalRecordImportStatus;
  assignedDoctorUid?: string;
  assignedDoctorName?: string;
  reviewClaimedAt?: string;

  // Physician Reconciliation
  reconciliation?: ExternalRecordReconciliationReview;
  rejectionReason?: string;
  clarificationRequest?: string;
  supersededByRecordId?: string;

  // Timeline & presentation
  timelineBadgeLabel?: string; // e.g. "[EXTERNAL RECORD — Verified by Dr. Robert Chen]"

  history: ExternalRecordHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

// ==========================================
// Phase 45: Patient Allergies & ADR Management
// ==========================================

export type AllergyCategory =
  | 'Medication'
  | 'Food'
  | 'Environmental'
  | 'Biological / Vaccine'
  | 'Other';

export type AllergySeverity = 'Unknown' | 'Mild' | 'Moderate' | 'Severe';

export type AllergyVerificationStatus =
  | 'Patient Reported'
  | 'Pending Doctor Review'
  | 'Doctor Verified'
  | 'Unconfirmed'
  | 'Ruled Out'
  | 'Resolved or Inactive';

export type AllergyInfoSource =
  | 'Patient Reported'
  | 'Clinical Observation'
  | 'Previous Medical Records'
  | 'External Transfer'
  | 'Other';

export interface AllergyHistoryEntry {
  id: string;
  action:
    | 'Created'
    | 'Status Changed'
    | 'Doctor Verified'
    | 'Ruled Out'
    | 'Clinical Assessment Added'
    | 'Amended'
    | 'Inactivated';
  previousStatus?: AllergyVerificationStatus;
  newStatus: AllergyVerificationStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole | 'Patient';
  performedAt: string;
  reason: string;
  previousSeverity?: AllergySeverity;
  newSeverity?: AllergySeverity;
  clinicalNotes?: string;
}

export interface PatientAllergyRecord {
  id: string;
  allergyReference: string; // e.g. ALG-2026-0001
  patientId: string;        // Permanent patient ID
  patientCode: string;      // e.g. PAT-001
  patientName: string;
  substance: string;        // Substance / Medicine Name (e.g. Amoxicillin, Penicillin, Peanuts)
  activeIngredients?: string[]; // Generic active ingredients
  category: AllergyCategory;
  reportedReaction: string; // e.g. Anaphylaxis, Urticaria, Facial swelling, Rash
  severity: AllergySeverity;
  dateFirstReported?: string; // YYYY-MM-DD
  source: AllergyInfoSource;
  status: AllergyVerificationStatus;
  verifiedByDoctorUid?: string;
  verifiedByDoctorName?: string;
  verifiedAt?: string;
  clinicalAssessment?: string;
  ruledOutReason?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole | 'Patient';
  clinicalNotes?: string;
  branchId?: string;
  history: AllergyHistoryEntry[];
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

export type AdrSeverity = 'Mild' | 'Moderate' | 'Severe' | 'Life-Threatening';

export type AdrResolutionStatus =
  | 'Reported'
  | 'Under Review'
  | 'Confirmed'
  | 'Not Confirmed'
  | 'Closed';

export type AdrReactionType =
  | 'Type A (Dose-dependent / Predictable)'
  | 'Type B (Idiosyncratic / Allergic)'
  | 'Type C (Chronic / Long-term)'
  | 'Type D (Delayed)'
  | 'Unknown';

export type AdrReportingSource =
  | 'Patient'
  | 'Doctor'
  | 'Pharmacist'
  | 'Nurse / Staff'
  | 'External Provider';

export interface AdrHistoryEntry {
  id: string;
  action: 'Reported' | 'Under Review' | 'Confirmed' | 'Rejected' | 'Closed' | 'Clinical Assessment Added';
  previousStatus?: AdrResolutionStatus;
  newStatus: AdrResolutionStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole | 'Patient';
  performedAt: string;
  reason: string;
  clinicalNotes?: string;
}

export interface AdverseDrugReactionRecord {
  id: string;
  adrReference: string; // e.g. ADR-2026-0001
  patientId: string;
  patientCode: string;
  patientName: string;
  suspectedMedicine: string;
  suspectedBatchNumber?: string;
  prescriptionId?: string;
  prescriptionReference?: string;
  dispensingId?: string;
  dispensingReference?: string;
  reactionDescription: string;
  reactionType?: AdrReactionType;
  severity: AdrSeverity;
  reportedOnsetDate: string; // YYYY-MM-DD
  resolutionStatus: AdrResolutionStatus;
  reportingSource: AdrReportingSource;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole | 'Patient';
  responsibleDoctorUid?: string;
  responsibleDoctorName?: string;
  reviewedAt?: string;
  causalityAssessment?: 'Certain' | 'Probable' | 'Possible' | 'Unlikely' | 'Unclassifiable';
  clinicalNotes?: string;
  convertedToVerifiedAllergy?: boolean;
  linkedAllergyId?: string;
  branchId?: string;
  history: AdrHistoryEntry[];
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

export interface PrescriptionAllergyWarning {
  medicineName: string;
  matchedSubstance: string;
  matchedIngredient?: string;
  matchType: 'Exact Substance' | 'Ingredient / Class Match';
  allergyRecordId: string;
  allergyReference: string;
  verificationStatus: AllergyVerificationStatus;
  severity: AllergySeverity;
  reportedReaction: string;
  isDoctorVerified: boolean;
  warningLevel: 'CRITICAL_DOCTOR_VERIFIED' | 'WARNING_PATIENT_REPORTED' | 'CAUTION_UNCONFIRMED';
}

export interface AllergyCheckResult {
  hasWarnings: boolean;
  hasCriticalWarnings: boolean;
  warnings: PrescriptionAllergyWarning[];
  ingredientMappingLimitationsNotice: string;
}

export interface AllergyWarningAcknowledgement {
  acknowledgedByDoctorUid: string;
  acknowledgedByDoctorName: string;
  acknowledgedAt: string;
  clinicalJustification: string;
  benefitRiskAssessment: string;
  proceededDespiteWarning: boolean;
  warningsAcknowledged: PrescriptionAllergyWarning[];
}

// ============================================================================
// PHASE 46: CHRONIC DISEASE REGISTRY & LONGITUDINAL PATIENT MONITORING
// ============================================================================

export type ChronicConditionCategory =
  | 'Diabetes'
  | 'Hypertension'
  | 'Asthma & Respiratory'
  | 'Thyroid Disorder'
  | 'Cardiovascular'
  | 'Other Chronic Condition';

export type ChronicConditionStatus =
  | 'Pending Doctor Confirmation'
  | 'Confirmed'
  | 'Active Monitoring'
  | 'Controlled'
  | 'Inactive / Closed';

export interface ChronicConditionHistoryEntry {
  id: string;
  action: 'Created' | 'Confirmed' | 'Updated' | 'Closed';
  previousStatus?: ChronicConditionStatus;
  newStatus: ChronicConditionStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  performedAt: string;
  reason: string;
  clinicalNotes?: string;
}

export interface ChronicConditionRecord {
  id: string;
  conditionReference: string; // CHR-YYYY-NNNN
  patientId: string;
  patientCode: string;
  patientName: string;
  conditionName: string;
  category: ChronicConditionCategory;
  diagnosisReference?: string; // e.g., ICD/clinical diagnosis reference string
  consultationId?: string;
  dateRecorded: string; // YYYY-MM-DD
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  verifiedByDoctorUid?: string;
  verifiedByDoctorName?: string;
  verifiedAt?: string;
  status: ChronicConditionStatus;
  branchId?: string;
  clinicalNotes?: string; // Internal clinical notes, excluded from Patient Portal
  reviewDate?: string; // YYYY-MM-DD
  releaseToPatientPortal: boolean;
  closedAt?: string;
  closedReason?: string;
  history: ChronicConditionHistoryEntry[];
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

export type MonitoringMeasurementType =
  | 'blood_pressure_systolic'
  | 'blood_pressure_diastolic'
  | 'blood_glucose'
  | 'weight'
  | 'bmi'
  | 'pulse'
  | 'temperature'
  | 'spo2'
  | 'lab_hba1c'
  | 'lab_tsh'
  | 'lab_glucose'
  | 'peak_flow'
  | 'custom';

export type MeasurementProvenance =
  | 'Doctor Verified'
  | 'Staff Recorded'
  | 'Laboratory Generated'
  | 'Patient Reported';

export type SelfMeasurementReviewStatus =
  | 'Unverified Patient Report'
  | 'Reviewed by Doctor (Patient Reported)';

export interface PatientSelfMeasurementRecord {
  id: string;
  measurementReference: string; // MSR-YYYY-NNNN
  patientId: string;
  patientCode: string;
  patientName: string;
  conditionId?: string;
  measurementType: MonitoringMeasurementType;
  label: string;
  value: number;
  secondaryValue?: number; // e.g. diastolic when paired BP is logged
  unit: string;
  recordedAt: string; // ISO datetime or YYYY-MM-DDTHH:mm
  recordedDate: string; // YYYY-MM-DD
  provenance: 'Patient Reported';
  reviewStatus: SelfMeasurementReviewStatus;
  patientNotes?: string;
  doctorNote?: string;
  reviewedByDoctorUid?: string;
  reviewedByDoctorName?: string;
  reviewedAt?: string;
  branchId?: string;
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
}

export interface LongitudinalObservationPoint {
  id: string;
  sourceCollection: 'consultations' | 'diagnosticResults' | 'patientSelfMeasurements';
  sourceRecordId: string;
  patientId: string;
  conditionId?: string;
  measurementType: MonitoringMeasurementType;
  label: string;
  value: number;
  secondaryValue?: number;
  unit: string;
  recordedDate: string; // YYYY-MM-DD
  recordedAt: string; // ISO
  provenance: MeasurementProvenance;
  isClinicallyVerified: boolean;
  branchId?: string;
  sourceSummary: string;
  notes?: string;
}

export interface ChronicTrendPoint {
  date: string; // YYYY-MM-DD
  label: string;
  value: number | null;
  secondaryValue?: number | null;
  unit: string;
  provenance?: MeasurementProvenance;
  isClinicallyVerified?: boolean;
  sourceSummary?: string;
}

export interface ChronicTrendSeries {
  measurementType: MonitoringMeasurementType;
  title: string;
  unit: string;
  secondaryLabel?: string;
  points: ChronicTrendPoint[];
  validPointCount: number;
  hasInsufficientData: boolean;
  latestValue: number | null;
  latestSecondaryValue?: number | null;
  latestDate?: string;
  minValue: number | null;
  maxValue: number | null;
  disclaimer: string;
}

export type MonitoringPlanStatus = 'Draft' | 'Doctor Approved' | 'Amended' | 'Closed';

export interface MonitoringPlanVersionEntry {
  versionNumber: number;
  editedAt: string;
  editedByUid: string;
  editedByName: string;
  editedByRole: StaffRole;
  reason: string;
  previousObjectives: string;
  previousFrequency: string;
  previousInstructions: string;
  previousMeasurements: MonitoringMeasurementType[];
}

export interface DoctorMonitoringPlanRecord {
  id: string;
  planReference: string; // MON-YYYY-NNNN
  conditionId: string;
  conditionName: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  doctorUid: string;
  doctorName: string;
  branchId?: string;
  objectives: string;
  selectedMeasurements: MonitoringMeasurementType[];
  reviewFrequency: string; // e.g., Every 4 weeks, Quarterly
  plannedFollowUpDate?: string; // YYYY-MM-DD
  doctorInstructions: string;
  linkedCarePlanId?: string;
  linkedCarePlanNumber?: string;
  status: MonitoringPlanStatus;
  releaseToPatientPortal: boolean;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  versionNumber: number;
  versionHistory: MonitoringPlanVersionEntry[];
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

export type ChronicReviewStatus =
  | 'Scheduled'
  | 'Completed'
  | 'Missed'
  | 'Rescheduled'
  | 'Cancelled';

export interface ChronicReviewHistoryEntry {
  id: string;
  action: 'Scheduled' | 'Completed' | 'Missed' | 'Rescheduled' | 'Cancelled';
  previousStatus?: ChronicReviewStatus;
  newStatus: ChronicReviewStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  performedAt: string;
  notes?: string;
}

export interface ChronicReviewRecord {
  id: string;
  reviewReference: string; // REV-YYYY-NNNN
  conditionId: string;
  conditionName: string;
  monitoringPlanId?: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  branchId?: string;
  doctorUid?: string;
  doctorName: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime?: string;
  appointmentId?: string;
  followUpId?: string;
  status: ChronicReviewStatus;
  reviewFindings?: string; // Doctor-recorded clinical findings
  objectiveProgressSummary?: string; // Objective progress summary
  planChangesSummary?: string; // Monitoring plan adjustment summary
  nextReviewDate?: string; // YYYY-MM-DD
  releaseToPatientPortal: boolean;
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  history: ChronicReviewHistoryEntry[];
  createdAt: string;
  createdByUid: string;
  updatedAt: string;
  updatedByUid?: string;
}

// --- Phase 47: Clinical Risk Assessment & Patient Safety Monitoring ---

export type ClinicalSafetyCategory =
  | 'Allergy Safety Concern'
  | 'Medication Safety Concern'
  | 'Abnormal Observation Requiring Review'
  | 'Follow-Up Concern'
  | 'Clinical Documentation Concern'
  | 'Other Clinical Safety Concern';

export type SafetyObservationSource =
  | 'Clinical Examination'
  | 'Consultation Review'
  | 'Prescription / Pharmacy Check'
  | 'Vitals Observation'
  | 'Laboratory Report'
  | 'Radiology Report'
  | 'Allergy / ADR Record'
  | 'Chronic Care Monitoring'
  | 'Follow-Up / Patient Contact'
  | 'Care Plan Review';

export type DoctorRiskCategory = 'Low' | 'Moderate' | 'High' | 'Urgent Review';

export type SafetyFlagLifecycleStatus =
  | 'Reported'
  | 'Pending Review'
  | 'Under Clinical Review'
  | 'Action Required'
  | 'Monitoring'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export type SafetyLinkedRecordType =
  | 'consultation'
  | 'prescription'
  | 'laboratory'
  | 'radiology'
  | 'vitals'
  | 'allergy'
  | 'adr'
  | 'chronic_condition'
  | 'care_plan'
  | 'appointment'
  | 'follow_up';

export interface SafetyStatusHistoryEntry {
  id: string;
  action:
    | 'Observation Reported'
    | 'Assigned to Doctor'
    | 'Doctor Risk Assessment'
    | 'Status Transition'
    | 'Escalated'
    | 'Acknowledged'
    | 'Resolved'
    | 'Closed'
    | 'Reopened'
    | 'Patient Instructions Released';
  previousStatus?: SafetyFlagLifecycleStatus;
  newStatus: SafetyFlagLifecycleStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  performedAt: string;
  reason?: string;
  notes?: string;
}

export interface DoctorRiskAssessmentEntry {
  id: string;
  riskCategory: DoctorRiskCategory;
  clinicalAssessment: string;
  assessmentReason: string;
  requiredReviewAction: string;
  urgentClinicalGuidanceNotice?: string;
  reviewDate: string; // YYYY-MM-DD
  nextReviewDate?: string; // YYYY-MM-DD
  assessedByDoctorUid: string;
  assessedByDoctorName: string;
  assessedAt: string;
}

export interface SafetyEscalationEntry {
  id: string;
  escalatedAt: string;
  escalatedByUid: string;
  escalatedByName: string;
  escalatedByRole: StaffRole;
  targetDoctorUid: string;
  targetDoctorName: string;
  reason: string;
  overdueDetected: boolean;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgementNotes?: string;
  actionTaken?: string;
}

export interface ClinicalSafetyObservationRecord {
  id: string;
  safetyReference: string; // SAF-YYYY-NNNN
  patientId: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  category: ClinicalSafetyCategory;
  customCategoryLabel?: string;
  description: string;
  sourceOfInformation: SafetyObservationSource;
  linkedRecordType?: SafetyLinkedRecordType;
  linkedRecordId?: string;
  linkedRecordReference?: string;
  status: SafetyFlagLifecycleStatus;
  concernOnly: boolean; // true until an active Doctor records a verified assessment
  doctorConfirmed: boolean;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole;
  reportedAt: string;
  assignedDoctorUid?: string;
  assignedDoctorName?: string;
  assignedAt?: string;
  dueReviewAt?: string; // YYYY-MM-DD
  doctorAssessment?: DoctorRiskAssessmentEntry;
  assessmentHistory: DoctorRiskAssessmentEntry[];
  escalationHistory: SafetyEscalationEntry[];
  escalated: boolean;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  resolutionSummary?: string;
  actionTakenSummary?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  closedAt?: string;
  reopenCount: number;
  lastReopenReason?: string;
  patientInstructionsApproved: boolean;
  releasedToPatient: boolean;
  patientInstructionsText?: string;
  patientInstructionsReleasedAt?: string;
  patientInstructionsReleasedByUid?: string;
  patientInstructionsReleasedByName?: string;
  statusHistory: SafetyStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
}

export interface PatientPortalSafetyNotice {
  id: string;
  safetyReference: string;
  patientId: string;
  patientCode: string;
  branchId: string;
  doctorName: string;
  patientInstructionsText: string;
  releasedAt: string;
  nextReviewDate?: string;
  status: 'Active Guidance' | 'Completed';
}

// --- Phase 48: Clinical Quality Assurance & Medical Record Audit Management ---

export type ClinicalQaRecordType =
  | 'consultation'
  | 'diagnosis'
  | 'prescription'
  | 'procedure'
  | 'lab_report'
  | 'radiology_report'
  | 'care_plan'
  | 'vaccination'
  | 'medical_certificate';

export type ClinicalQaReviewCategory =
  | 'Documentation Completeness'
  | 'Prescription & Medication Audit'
  | 'Approval & Verification Traceability'
  | 'Cross-Record Reference Consistency'
  | 'Consent & Procedure Documentation'
  | 'Custom Audit Check';

export type ClinicalQaLifecycleStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Review'
  | 'Clarification Required'
  | 'Correction Required'
  | 'Resolved'
  | 'Closed';

export type ClinicalQaFindingCategory =
  | 'Missing Documentation'
  | 'Incomplete Required Fields'
  | 'Missing Approval / Authorization'
  | 'Inconsistent Record References'
  | 'Clinic-Defined Documentation Finding';

export type ClinicalQaChecklistFieldCheck =
  | 'chief_complaints'
  | 'vitals_recorded'
  | 'diagnosis_documented'
  | 'clinical_notes'
  | 'prescription_approved'
  | 'prescription_items'
  | 'allergy_warning_acknowledged'
  | 'dispensing_linked'
  | 'consent_recorded'
  | 'pre_procedure_checklist'
  | 'outcome_documented'
  | 'doctor_verified'
  | 'ordered_branch_linked'
  | 'findings_documented'
  | 'impression_documented'
  | 'care_objectives'
  | 'planned_review_date'
  | 'batch_recorded'
  | 'route_site_recorded'
  | 'certificate_approved'
  | 'clinical_statement'
  | 'patient_linkage'
  | 'custom_manual';

export interface ClinicalQaChecklistItemConfig {
  id: string;
  label: string;
  description: string;
  fieldKey: ClinicalQaChecklistFieldCheck;
  required: boolean;
  active: boolean;
}

export interface ClinicalQaChecklistTemplate {
  id: string;
  recordType: ClinicalQaRecordType;
  title: string;
  description: string;
  active: boolean;
  requireDoctorSignOffOnCorrection: boolean;
  items: ClinicalQaChecklistItemConfig[];
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface ClinicalQaFindingEntry {
  id: string;
  category: ClinicalQaFindingCategory;
  customCategoryLabel?: string;
  issueType: 'Documentation Issue';
  checklistItemId?: string;
  fieldLabel?: string;
  description: string;
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  status: 'Open' | 'Clarified' | 'Corrected' | 'Verified Closed';
}

export interface ClinicalQaClarificationEntry {
  id: string;
  respondedByUid: string;
  respondedByName: string;
  respondedByRole: StaffRole;
  respondedAt: string;
  responseText: string;
}

export interface ClinicalQaCorrectionReference {
  id: string;
  recordType: ClinicalQaRecordType;
  recordId: string;
  recordReference: string;
  correctionReason: string;
  amendmentSummary: string;
  revisionNumber?: number;
  previousSnapshotSummary: string;
  correctedByUid: string;
  correctedByName: string;
  correctedByRole: StaffRole;
  correctedAt: string;
  doctorApprovalRequired: boolean;
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAt?: string;
}

export interface ClinicalQaHistoryEntry {
  id: string;
  action:
    | 'Review Case Created'
    | 'Reviewer Assigned'
    | 'Status Updated'
    | 'Finding Recorded'
    | 'Clarification Requested'
    | 'Clarification Submitted'
    | 'Correction Requested'
    | 'Versioned Correction Recorded'
    | 'Doctor Approval Recorded'
    | 'Case Resolved'
    | 'Case Closed';
  previousStatus?: ClinicalQaLifecycleStatus;
  newStatus: ClinicalQaLifecycleStatus;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  performedAt: string;
  reason?: string;
  notes?: string;
}

export type ClinicalQaResolutionStatus =
  | 'No Documentation Issue'
  | 'Documentation Clarified'
  | 'Versioned Correction Verified'
  | 'Administrative Exception Noted';

export interface ClinicalQaReviewCase {
  id: string;
  caseReference: string; // QA-YYYY-NNNN
  recordType: ClinicalQaRecordType;
  recordId: string;
  recordReference: string;
  issueKey: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  reviewCategory: ClinicalQaReviewCategory;
  checklistTemplateId?: string;
  status: ClinicalQaLifecycleStatus;
  findingsOnly: true;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: StaffRole;
  assignedAt?: string;
  dueDate?: string; // YYYY-MM-DD
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  updatedAt: string;
  updatedByUid?: string;
  findings: ClinicalQaFindingEntry[];
  clarifications: ClinicalQaClarificationEntry[];
  correctionReferences: ClinicalQaCorrectionReference[];
  resolutionStatus?: ClinicalQaResolutionStatus;
  resolutionNotes?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  history: ClinicalQaHistoryEntry[];
}

export interface PrescriptionAuditCheckResult {
  prescriptionId: string;
  rxNumber: string;
  patientId: string;
  branchId: string;
  doctorAuthorized: boolean;
  patientLinked: boolean;
  hasMedicationDocumentation: boolean;
  allergyCheckDocumented: boolean;
  allergyAcknowledgementRecorded: boolean;
  dispensingLinked: boolean;
  dispensingStatus?: RxDispensingStatus;
  documentationIssues: Array<{
    fieldKey: ClinicalQaChecklistFieldCheck;
    label: string;
    category: ClinicalQaFindingCategory;
    detail: string;
  }>;
  passesDocumentationAudit: boolean;
}

export interface ClinicalQaDashboardSummary {
  totalCases: number;
  pendingCount: number;
  assignedOrInReviewCount: number;
  clarificationOrCorrectionCount: number;
  overdueCount: number;
  resolvedCount: number;
  closedCount: number;
  byRecordType: Array<{
    recordType: ClinicalQaRecordType;
    label: string;
    openCount: number;
    resolvedOrClosedCount: number;
  }>;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    openCount: number;
    overdueCount: number;
    resolvedOrClosedCount: number;
  }>;
}

// ============================================================================
// PHASE 49: CLINICAL WORKFLOW AUTOMATION & TASK MANAGEMENT
// ============================================================================

export type WorkflowTaskCategory =
  | 'Patient Follow-Up'
  | 'Appointment Preparation'
  | 'Clinical Documentation Review'
  | 'Lab & Radiology Follow-Up'
  | 'Pharmacy Operational Task'
  | 'Inventory & Expiry Review'
  | 'Administrative Task'
  | 'QA Correction Task'
  | 'Other Clinic-Defined Task';

export type WorkflowTaskLifecycleStatus =
  | 'Open'
  | 'Assigned'
  | 'In Progress'
  | 'Waiting'
  | 'Completed'
  | 'Cancelled'
  | 'Reopened';

export type WorkflowTaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type WorkflowAutomationTriggerType =
  | 'appointment_completed_followup'
  | 'qa_correction_required'
  | 'review_date_approaching'
  | 'inventory_expiry_approaching'
  | 'missing_admin_documentation';

export type WorkflowTaskSourceModule =
  | 'appointments'
  | 'followUps'
  | 'carePlans'
  | 'clinicalSafety'
  | 'clinicalQa'
  | 'laboratory'
  | 'radiology'
  | 'pharmacy'
  | 'medicineInventory'
  | 'patients'
  | 'staffPerformance'
  | 'staffWellness'
  | 'patientEducation'
  | 'manual';

export interface WorkflowTaskProgressNote {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  note: string;
  isClarificationRequest?: boolean;
  createdAt: string;
}

export type TaskEscalationRecordStatus = 'Open' | 'Acknowledged' | 'Resolved' | 'Dismissed';

export interface WorkflowTaskEscalationEntry {
  id: string;
  level: number;
  reason: string;
  timestamp: string;
  previousLevel: number;
  newLevel: number;
  responsibleActorUid: string;
  responsibleActorName: string;
  status: TaskEscalationRecordStatus;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolutionReason?: string;
  // Backwards compatibility fields
  escalatedAt?: string;
  escalatedByUid?: string;
  escalatedByName?: string;
  escalatedByRole?: StaffRole;
  escalatedToUid?: string;
  escalatedToName?: string;
  previousAssigneeUid?: string;
  overdueDays?: number;
}

export type SlaStatusType =
  | 'On Track'
  | 'Due Soon'
  | 'Breached'
  | 'Completed Within SLA'
  | 'Completed Late'
  | 'Not Applicable';

export interface WorkflowSlaPolicy {
  id: string;
  category: WorkflowTaskCategory;
  priority: WorkflowTaskPriority;
  targetResponseTimeMinutes: number;
  targetCompletionTimeMinutes: number;
  branchScopeIds?: string[];
  enabled: boolean;
  escalationThresholdMinutes: number;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export type WorkflowTaskHistoryAction =
  | 'Task Created'
  | 'Automated Task Created'
  | 'Task Assigned'
  | 'Task Reassigned'
  | 'Priority Updated'
  | 'Due Date Updated'
  | 'Status Updated'
  | 'Progress Note Added'
  | 'Clarification Requested'
  | 'Task Escalated'
  | 'Escalation Acknowledged'
  | 'Escalation Resolved'
  | 'Task Completed'
  | 'Task Cancelled'
  | 'Task Reopened';

export interface WorkflowTaskHistoryEntry {
  id: string;
  action: WorkflowTaskHistoryAction;
  previousStatus?: WorkflowTaskLifecycleStatus;
  newStatus: WorkflowTaskLifecycleStatus;
  previousAssigneeUid?: string;
  newAssigneeUid?: string;
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  performedAt: string;
  reason?: string;
  notes?: string;
}

export interface ClinicWorkflowTask {
  id: string;
  taskReference: string; // TSK-YYYY-NNNN
  title: string;
  description: string;
  category: WorkflowTaskCategory;
  customCategoryLabel?: string;
  branchId: string;
  departmentId?: string;
  departmentName: string;
  priority: WorkflowTaskPriority;
  status: WorkflowTaskLifecycleStatus;
  assignedToUid?: string;
  assignedToName?: string;
  assignedToRole?: StaffRole;
  assignedByUid?: string;
  assignedByName?: string;
  assignedAt?: string;
  previousAssigneeUids: string[];
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  dueDate: string; // YYYY-MM-DD (evaluated in branch timezone)
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  completionNotes?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  cancellationReason?: string;
  reopenCount: number;
  lastReopenReason?: string;
  escalated: boolean;
  escalationLevel: number;
  lastEscalatedAt?: string;
  escalations: WorkflowTaskEscalationEntry[];
  progressNotes: WorkflowTaskProgressNote[];
  history: WorkflowTaskHistoryEntry[];
  relatedPatientId?: string;
  relatedPatientCode?: string;
  sourceModule?: WorkflowTaskSourceModule;
  sourceRecordId?: string;
  sourceRecordReference?: string;
  automationTriggerType?: WorkflowAutomationTriggerType;
  automationRuleId?: string;
  idempotencyKey?: string;
  // Phase 50 SLA & Tracking fields
  slaPolicyId?: string;
  slaStartAt?: string;
  firstResponseAt?: string;
  responseDurationMinutes?: number;
  resolutionDurationMinutes?: number;
  slaStatus?: SlaStatusType;
  overdueDurationMinutes?: number;
  clinicalActionBoundaryNotice: true;
}

export interface WorkflowAutomationRuleConfig {
  id: string;
  triggerType: WorkflowAutomationTriggerType;
  name: string;
  description: string;
  enabled: boolean;
  defaultPriority: WorkflowTaskPriority;
  dueDaysOffset: number;
  leadDaysBeforeDue: number;
  escalationIntervalHours: number;
  targetDepartmentName: string;
  targetAssigneeRole: StaffRole;
  supervisorRole: 'Admin' | 'Doctor';
  branchScopeIds?: string[];
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface WorkflowTaskDashboardSummary {
  totalTasks: number;
  myOpenTasks: number;
  openCount: number;
  assignedCount: number;
  inProgressCount: number;
  waitingCount: number;
  overdueCount: number;
  escalatedCount: number;
  completedCount: number;
  cancelledCount: number;
  onTrackCount: number;
  dueSoonCount: number;
  breachedCount: number;
  openEscalationsCount: number;
  averageResponseTimeMinutes: number | null;
  averageCompletionTimeMinutes: number | null;
  slaCompliancePercentage: number | null;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    openCount: number;
    overdueCount: number;
    completedCount: number;
  }>;
  byCategory: Array<{
    category: WorkflowTaskCategory;
    openCount: number;
    completedCount: number;
  }>;
}

export type ClinicResourceType =
  | 'Consultation Room'
  | 'Procedure Room'
  | 'Diagnostic Room'
  | 'Laboratory Room'
  | 'Radiology Room'
  | 'Shared Equipment';

export type ClinicResourceStatus = 'Available' | 'Occupied' | 'Maintenance' | 'Inactive';

export interface ClinicResource {
  id: string;
  name: string;
  type: ClinicResourceType;
  branchId: string;
  departmentId?: string;
  departmentName?: string;
  status: ClinicResourceStatus;
  operationalHours: string;
  capacity?: number;
  maintenanceStatus: 'Operational' | 'Under Maintenance' | 'Scheduled Maintenance';
  active: boolean;
  updatedAt: string;
}

export interface ResourceBooking {
  id: string;
  resourceId: string;
  resourceName: string;
  branchId: string;
  sourceModule: 'appointment' | 'procedure' | 'radiology' | 'laboratory' | 'manual';
  sourceRecordId: string;
  sourceRecordReference?: string;
  startDateTime: string;
  endDateTime: string;
  status: 'Booked' | 'Cancelled' | 'Rescheduled' | 'Completed';
  bookedByUid: string;
  bookedByName: string;
  createdAt: string;
  idempotencyKey?: string;
}

export interface ResourceMaintenanceRecord {
  id: string;
  resourceId: string;
  resourceName: string;
  branchId: string;
  reason: string;
  startDateTime: string;
  endDateTime: string;
  responsibleStaffUid: string;
  responsibleStaffName: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
  resolutionNotes?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// PHASE 53 — CLINIC OPERATING HOURS, HOLIDAYS & SCHEDULING CALENDAR
// ---------------------------------------------------------------------------

export type ClinicDayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export interface DailyOperatingInterval {
  start: string; // HH:mm or hh:mm AM/PM
  end: string;   // HH:mm or hh:mm AM/PM
}

export interface WeekdayOperatingHours {
  dayOfWeek: ClinicDayOfWeek;
  isOpen: boolean;
  intervals: DailyOperatingInterval[];
}

export interface TemporaryOperatingHoursOverride {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  reason: string;
  intervals: DailyOperatingInterval[];
  isClosed?: boolean;
}

export interface BranchOperatingHoursConfig {
  id: string;
  branchId: string;
  timezone: string;
  weeklyHours: WeekdayOperatingHours[];
  temporaryOverrides?: TemporaryOperatingHoursOverride[];
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  active: boolean;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export type ClinicClosureType =
  | 'Public Holiday'
  | 'Clinic Holiday'
  | 'Emergency Closure'
  | 'Half-Day Closure'
  | 'Special Opening Day';

export interface ClinicHolidayClosure {
  id: string;
  name: string;
  closureType: ClinicClosureType;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  isHalfDay?: boolean;
  halfDayInterval?: DailyOperatingInterval;
  branchScopeIds: string[]; // empty array = applies to all branches
  reason: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  active: boolean;
}

export interface CalendarOperationalSummary {
  openDaysCount: number;
  closedDaysCount: number;
  upcomingHolidaysCount: number;
  availableCapacityCount: number;
  fullyBookedDaysCount: number;
  scheduleConflictsCount: number;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    openDays: number;
    closedDays: number;
    upcomingHolidays: number;
  }>;
}

// ==========================================
// PHASE 54 — Patient Check-in, Reception & Waiting Room Management
// ==========================================

export type PatientArrivalStatus = 'On Time' | 'Early' | 'Late';

export interface CheckInValidationResult {
  valid: boolean;
  reason?: string;
  isDuplicate?: boolean;
  arrivalStatus?: PatientArrivalStatus;
  minutesDifference?: number;
}

export interface WaitingRoomDisplayToken {
  tokenNumber: number;
  status: AppointmentStatus;
  department: string;
  roomNumber?: string;
  calledAt?: string;
  displayStatus: 'Serving Now' | 'Called' | 'Waiting' | 'Paused' | 'In Consultation';
  maskedLabel?: string;
}

export interface ReceptionDashboardMetrics {
  expectedCount: number;
  arrivedCount: number;
  waitingCount: number;
  pausedCount?: number;
  calledCount: number;
  inConsultationCount: number;
  walkInCount: number;
  noShowCount: number;
  completedCount: number;
  averageWaitMinutes: number;
}

export interface RoomAssignmentValidationResult {
  valid: boolean;
  reason?: string;
}

// ============================================================================
// PHASE 55 — PATIENT DISCHARGE, VISIT CLOSURE & POST-CONSULTATION WORKFLOW
// ============================================================================

export type VisitClosureStatus = 'Open' | 'Pending Review' | 'Closed';

export type DischargeSummaryStatus = 'Draft' | 'Approved';

export type BillingReconciliationStatus =
  | 'Settled'
  | 'Balance Due'
  | 'Refund Pending'
  | 'Discrepancy Flagged'
  | 'Discrepancy Resolved'
  | 'No Charges Recorded';

export interface VisitClosureDocumentationCheck {
  complete: boolean;
  hasChiefComplaints: boolean;
  hasDiagnosis: boolean;
  hasClinicalNotes: boolean;
  hasDoctorIdentity: boolean;
  missingFields: string[];
}

export interface VisitPrescriptionStatusSummary {
  prescriptionStatus: PrescriptionApprovalStatus | 'No Rx';
  prescriptionCount: number;
  dispensingStatus: RxDispensingStatus | 'Not Required';
  pendingMedicineItems: string[];
  dispensedMedicineItems: string[];
}

export interface VisitInvestigationItemStatus {
  kind: 'Laboratory' | 'Radiology';
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  verificationStatus: 'Verified' | 'Pending Verification — Not Final' | 'Cancelled';
  releasedToPatient: boolean;
  summaryText: string;
}

export interface VisitInvestigationStatusSummary {
  labOrdersCount: number;
  verifiedLabCount: number;
  pendingLabCount: number;
  radiologyOrdersCount: number;
  verifiedRadiologyCount: number;
  pendingRadiologyCount: number;
  allCompletedAndVerified: boolean;
  items: VisitInvestigationItemStatus[];
}

export interface VisitBillingReconciliationSummary {
  consultationPaise: number;
  medicinePaise: number;
  laboratoryPaise: number;
  radiologyPaise: number;
  procedurePaise: number;
  grossBilledPaise: number;
  paymentsReceivedPaise: number;
  approvedRefundsPaise: number;
  pendingRefundsPaise: number;
  netCollectedPaise: number;
  outstandingBalancePaise: number;
  linkedInvoiceIds: string[];
  linkedInvoiceNumbers: string[];
  duplicateInvoiceWarnings: string[];
  reconciliationStatus: BillingReconciliationStatus;
  hasDiscrepancy: boolean;
  discrepancyNotes?: string;
  discrepancyFlaggedAt?: string;
  discrepancyFlaggedByUid?: string;
  discrepancyFlaggedByName?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedByRole?: StaffRole;
  resolvedAtUtc?: string;
  resolutionNotes?: string;
}

export interface VisitFollowUpSummary {
  hasFollowUpRecommendation: boolean;
  followUpIds: string[];
  recommendedDate?: string;
  department?: string;
  statusSummary: 'Not Recommended' | 'Pending Scheduling' | 'Scheduled' | 'Completed' | 'Cancelled';
  doctorApproved: boolean;
}

export interface VisitClosureAuditEntry {
  id: string;
  action:
    | 'Closure Readiness Checked'
    | 'Visit Closed'
    | 'Billing Discrepancy Flagged'
    | 'Billing Discrepancy Resolved';
  timestampUtc: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  notes?: string;
}

export interface VisitClosureRecord {
  id: string;
  closureReference: string;
  consultationId: string;
  appointmentId?: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  doctorId?: string;
  doctorName: string;
  branchId: string;
  visitDate: string;
  status: VisitClosureStatus;
  documentationCheck: VisitClosureDocumentationCheck;
  prescriptionSummary: VisitPrescriptionStatusSummary;
  investigationSummary: VisitInvestigationStatusSummary;
  billingSummary: VisitBillingReconciliationSummary;
  followUpSummary: VisitFollowUpSummary;
  dischargeSummaryId?: string;
  dischargeSummaryStatus?: DischargeSummaryStatus | 'Not Created';
  pendingNonCriticalItems: string[];
  pendingNonCriticalJustification?: string;
  closedAtUtc?: string;
  closedByUid?: string;
  closedByName?: string;
  closedByRole?: StaffRole;
  idempotencyKey?: string;
  auditTrail: VisitClosureAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DischargeSummaryApprovedRxSnapshot {
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface DischargeSummaryInvestigationItem {
  kind: 'Laboratory' | 'Radiology';
  orderNumber: string;
  studyOrTestNames: string;
  verificationLabel: 'Verified Result' | 'Pending Verification — Not Final';
  verifiedSummary?: string;
  verifiedByName?: string;
  verifiedAt?: string;
}

export interface DischargeSummaryRevisionEntry {
  versionNumber: number;
  editedAtUtc: string;
  editedByUid: string;
  editedByName: string;
  editedByRole: StaffRole;
  amendmentReason: string;
  previousStatus: DischargeSummaryStatus;
  previousApprovedDiagnosis: string;
  previousTreatmentSummary: string;
  previousFollowUpInstructions: string;
  previousPatientFacingNotes: string;
}

export interface DischargeSummaryRecord {
  id: string;
  summaryReference: string;
  consultationId: string;
  visitClosureId?: string;
  appointmentId?: string;
  patientId: string;
  patientCode?: string;
  patientName: string;
  branchId: string;
  visitDate: string;
  doctorId?: string;
  doctorName: string;
  status: DischargeSummaryStatus;
  approvedDiagnosis: string;
  treatmentSummary: string;
  approvedPrescriptions: DischargeSummaryApprovedRxSnapshot[];
  investigationSummaries: DischargeSummaryInvestigationItem[];
  followUpInstructions: string;
  recommendedFollowUpDate?: string;
  followUpDepartment?: string;
  patientFacingNotes: string;
  versionNumber: number;
  isAmended?: boolean;
  revisionHistory: DischargeSummaryRevisionEntry[];
  approvedByDoctorUid?: string;
  approvedByDoctorName?: string;
  approvedAtUtc?: string;
  lastAmendedByDoctorUid?: string;
  lastAmendedByDoctorName?: string;
  lastAmendedAtUtc?: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
}

export interface VisitClosureDashboardMetrics {
  branchScopeLabel: string;
  date: string;
  visitsAwaitingClosure: number | null;
  visitsClosedToday: number | null;
  missingDocumentationCount: number | null;
  pendingInvestigationsCount: number | null;
  outstandingBillingItemsCount: number | null;
  followUpsScheduledCount: number | null;
  dischargeSummariesAwaitingApprovalCount: number | null;
  unavailableSources: string[];
}

export interface PatientPortalVisitSummaryView {
  consultationId: string;
  visitDate: string;
  doctorName: string;
  branchId: string;
  diagnosis: string;
  treatmentSummary: string;
  chiefComplaints: string;
  approvedPrescriptions: DischargeSummaryApprovedRxSnapshot[];
  dispensingStatus: RxDispensingStatus | 'Not Required';
  verifiedLabReports: DiagnosticResultRecord[];
  verifiedImagingReports: ImagingReportRecord[];
  pendingInvestigationsNotice: string[];
  followUpInstructions?: string;
  recommendedFollowUpDate?: string;
  dischargeSummary?: DischargeSummaryRecord;
  visitClosed: boolean;
  closedAtUtc?: string;
  grossBilledPaise: number;
  netPaidPaise: number;
  outstandingBalancePaise: number;
}


// ============================================================================
// PHASE 56 — PATIENT REGISTRATION VERIFICATION & IDENTITY MANAGEMENT
// ============================================================================

export type PatientVerificationStatus =
  | 'Not Verified'
  | 'Verification Pending'
  | 'Verified'
  | 'Verification Failed'
  | 'Verification Expired';

export type PatientVerificationMethod =
  | 'Government ID Document'
  | 'Physical Clinic Verification'
  | 'Existing Medical Record Cross-Check'
  | 'Staff Endorsement'
  | 'Portal Initial Registration';

export interface PatientVerificationHistoryEntry {
  id: string;
  previousStatus: PatientVerificationStatus;
  newStatus: PatientVerificationStatus;
  method?: PatientVerificationMethod;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  timestampUtc: string;
  notes?: string;
}

export interface PatientGuardianRecord {
  id: string;
  patientId: string;
  guardianName: string;
  relationship: 'Parent' | 'Legal Guardian' | 'Spouse' | 'Power of Attorney' | 'Other';
  phone: string;
  email?: string;
  address?: string;
  isMinorOrDependent: boolean;
  relationshipVerificationStatus: 'Pending Verification' | 'Verified' | 'Rejected';
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAtUtc?: string;
  idDocumentType?: string;
  idDocumentNumberLast4?: string;
  createdAt: string;
  updatedAt: string;
}

export type DuplicateMatchReason =
  | 'Exact Normalized Phone Match'
  | 'Exact Patient ID Match'
  | 'Fuzzy Name and Phone Match';

export interface PossibleDuplicateRecord {
  id: string;
  primaryPatientId: string;
  primaryPatientCode: string;
  primaryPatientName: string;
  matchingPatientId: string;
  matchingPatientCode: string;
  matchingPatientName: string;
  matchReason: DuplicateMatchReason;
  similarityScore: number;
  reviewStatus: 'Pending Review' | 'Confirmed Duplicate' | 'Distinct Patients';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAtUtc?: string;
  reviewNotes?: string;
  branchId: string;
  createdAt: string;
}

export type PatientProfileCorrectionStatus = 'Pending Review' | 'Approved' | 'Rejected';

export interface PatientProfileCorrectionRequest {
  id: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  fieldName: string;
  previousValueSummary: string;
  proposedValueSummary: string;
  correctionReason: string;
  status: PatientProfileCorrectionStatus;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: StaffRole;
  requestedAtUtc: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedByRole?: StaffRole;
  reviewedAtUtc?: string;
  reviewNotes?: string;
  branchId: string;
}

export interface PatientIdentityManagementMetrics {
  branchScopeLabel: string;
  date: string;
  totalRegisteredPatients: number | null;
  verifiedProfilesCount: number | null;
  profilesPendingVerificationCount: number | null;
  duplicateReviewCasesCount: number | null;
  pendingCorrectionRequestsCount: number | null;
  minorsWithGuardiansCount: number | null;
  unavailableSources: string[];
}

// ============================================================================
// PHASE 58 — CLINIC STAFF COMMUNICATION & INTERNAL COORDINATION
// ============================================================================

export type StaffMessageScope = 'Direct' | 'Branch' | 'Department';

export interface StaffMessageRecord {
  id: string;
  scope: StaffMessageScope;
  senderUid: string;
  senderName: string;
  senderRole: StaffRole;
  recipientUid?: string; // for Direct
  recipientName?: string;
  branchId?: string; // for Branch / Department
  department?: string; // for Department
  messageText: string;
  readByUids: string[];
  isEdited?: boolean;
  editHistory?: Array<{ editedAtUtc: string; previousText: string }>;
  isDeleted?: boolean;
  deletedAtUtc?: string;
  deletedByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export type AnnouncementPriority = 'Normal' | 'High' | 'Urgent';
export type AnnouncementTargetType = 'Branch' | 'Department' | 'Role' | 'All Clinic';

export interface StaffAnnouncementRecord {
  id: string;
  title: string;
  content: string;
  targetType: AnnouncementTargetType;
  targetValue?: string; // branchId, department name, or role name
  priority: AnnouncementPriority;
  effectiveDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  branchId: string;
  acknowledgedByUids: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskDiscussionCommentRecord {
  id: string;
  taskId: string;
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  commentText: string;
  createdAt: string;
}

export interface StaffHandoverRecord {
  id: string;
  outgoingStaffUid: string;
  outgoingStaffName: string;
  outgoingStaffRole: StaffRole;
  incomingStaffUid?: string;
  incomingTeamLabel?: string;
  branchId: string;
  department: string;
  handoverTimestamp: string;
  pendingOperationalItems: string[];
  linkedTaskIds: string[];
  acknowledged: boolean;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgedAtUtc?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 59 — CLINIC ASSET & EQUIPMENT LIFECYCLE MANAGEMENT
// ============================================================================

export type ClinicAssetCategory =
  | 'Diagnostic Equipment'
  | 'Imaging Device'
  | 'Laboratory Analyzer'
  | 'IT & Computing'
  | 'Surgical & Procedural'
  | 'General Facility'
  | 'Emergency & Resuscitation';

export type ClinicAssetOperationalStatus =
  | 'Active'
  | 'Under Maintenance'
  | 'Under Repair'
  | 'Out of Service'
  | 'Retired'
  | 'Disposed';

export interface ClinicAssetRecord {
  id: string;
  assetCode: string;
  name: string;
  category: ClinicAssetCategory;
  manufacturer: string;
  model: string;
  serialNumber?: string;
  branchId: string;
  department: string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCostPaise: number;
  supplierName?: string;
  warrantyStartDate: string;
  warrantyEndDate: string;
  warrantyProvider?: string;
  serviceContact?: string;
  operationalStatus: ClinicAssetOperationalStatus;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  requiresCalibration: boolean;
  lastCalibrationDate?: string;
  nextCalibrationDueDate?: string;
  calibrationResult?: 'Passed' | 'Failed' | 'Pending';
  calibrationVerifierName?: string;
  isItAsset?: boolean;
  itDeviceCategory?: ItDeviceCategory;
  installationLocation?: string;
  assetCondition?: ItAssetCondition;
  activeAssignmentId?: string;
  warrantyAcknowledgedByUid?: string;
  warrantyAcknowledgedByName?: string;
  warrantyAcknowledgedAt?: string;
  warrantyAcknowledgeNotes?: string;
  warrantyRenewalHistory?: ItWarrantyRenewalHistoryEntry[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AssetMaintenanceFrequency = 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly';

export interface ClinicAssetMaintenanceSchedule {
  id: string;
  assetId: string;
  assetName: string;
  branchId: string;
  frequency: AssetMaintenanceFrequency;
  lastServiceDate?: string;
  nextServiceDueDate: string;
  responsibleStaffUid: string;
  responsibleStaffName: string;
  checklistItems: string[];
  status: 'Scheduled' | 'Completed' | 'Overdue';
  serviceNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AssetRepairPriority = 'Routine' | 'Urgent' | 'Emergency';
export type AssetRepairStatus = 'Reported' | 'In Diagnosis' | 'Parts Ordered' | 'Under Repair' | 'Completed' | 'Cancelled';

export interface ClinicAssetRepairRecord {
  id: string;
  repairNumber: string;
  assetId: string;
  assetName: string;
  branchId: string;
  reportedIssue: string;
  priority: AssetRepairPriority;
  assignedTechnicianName?: string;
  status: AssetRepairStatus;
  repairCostPaise?: number;
  partsUsed?: string[];
  repairCompletionNotes?: string;
  completedAtUtc?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 61 — BIOMEDICAL WASTE MANAGEMENT & DISPOSAL TRACKING
// ============================================================================

export type WasteCategoryType =
  | 'General Non-Hazardous Waste'
  | 'Biomedical Infectious Waste'
  | 'Sharps Waste'
  | 'Contaminated Recyclable Waste'
  | 'Pharmaceutical Waste'
  | 'Other Configured Clinic Waste';

export type WasteQuantityUnit = 'kg' | 'g' | 'liters' | 'containers' | 'bags' | 'boxes';

export type WasteCollectionStatus =
  | 'Recorded'
  | 'Verified'
  | 'In Temporary Storage'
  | 'Pending Handover'
  | 'Handed Over'
  | 'Disposal Confirmed'
  | 'Exception';

export type WasteHandoverStatus =
  | 'Pending Handover'
  | 'Handed Over'
  | 'Disposal Confirmed'
  | 'Exception';

export type WasteDisposalStatus = 'Disposal Confirmed' | 'Exception';

export type WasteExceptionType =
  | 'Missing Document'
  | 'Segregation Mistake'
  | 'Delayed Collection'
  | 'Overdue Temporary Storage'
  | 'Quantity Discrepancy'
  | 'Safety Hazard'
  | 'Other Exception';

export type WasteExceptionSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type WasteExceptionStatus =
  | 'Open'
  | 'Corrective Action Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed';

export interface WasteCategoryConfig {
  id: string;
  categoryCode: string; // e.g. WCAT-001
  name: string;
  categoryType: WasteCategoryType;
  description: string;
  segregationInstructions: string;
  containerLabel?: string; // Editable clinic-defined label; never hardcoded regulatory claims
  defaultUnit: WasteQuantityUnit;
  maxStorageHours: number; // Configurable internal alert threshold in hours
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface WasteCustodyHistoryEntry {
  id: string;
  stage: string;
  status: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  note?: string;
  referenceId?: string;
}

export interface WasteCollectionRecord {
  id: string;
  collectionCode: string; // WCOL-YYYY-NNNN
  branchId: string;
  department: string;
  room: string;
  collectionDate: string; // YYYY-MM-DD
  collectionTime: string; // HH:mm
  categoryId: string;
  categoryName: string;
  categoryType: WasteCategoryType;
  quantity: number;
  unit: WasteQuantityUnit;
  responsibleStaffUid: string;
  responsibleStaffName: string;
  responsibleStaffRole: StaffRole;
  remarks?: string;
  status: WasteCollectionStatus;
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  storageLocationId?: string;
  storageLocationName?: string;
  storageEnteredAt?: string;
  storageEnteredByUid?: string;
  storageEnteredByName?: string;
  handoverId?: string;
  handoverCode?: string;
  disposalId?: string;
  disposalCode?: string;
  idempotencyKey?: string;
  custodyHistory: WasteCustodyHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
}

export interface WasteStorageCategoryStock {
  categoryId: string;
  categoryName: string;
  quantity: number;
  unit: WasteQuantityUnit;
  oldestEntryAt?: string;
  lastUpdatedAt: string;
}

export interface WasteStorageMovementEntry {
  id: string;
  movementType: 'Entry' | 'Handover Dispatch' | 'Authorized Adjustment';
  collectionId?: string;
  handoverId?: string;
  categoryId: string;
  categoryName: string;
  deltaQuantity: number;
  resultingQuantity: number;
  unit: WasteQuantityUnit;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  note: string;
}

export interface WasteStorageLocation {
  id: string;
  locationCode: string; // WLOC-001
  name: string;
  branchId: string;
  department: string;
  roomOrArea: string;
  maxHoldingHours: number;
  capacityDescription?: string;
  active: boolean;
  categoryStock: Record<string, WasteStorageCategoryStock>;
  stockHistory: WasteStorageMovementEntry[];
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface WasteAgencyVendor {
  id: string;
  agencyCode: string; // WAG-001
  name: string;
  authorizationReference: string; // Clinic-recorded external reference number
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  branchIds: string[];
  acceptedCategoryIds: string[];
  serviceFeePaisePerPickup: number; // Integer paise, zero patient PII
  active: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface WasteHandoverRecord {
  id: string;
  handoverCode: string; // WHO-YYYY-NNNN
  branchId: string;
  agencyId: string;
  agencyName: string;
  storageLocationId?: string;
  storageLocationName?: string;
  collectionIds: string[];
  categoryId: string;
  categoryName: string;
  quantity: number;
  unit: WasteQuantityUnit;
  handoverDate: string; // YYYY-MM-DD
  handoverTime: string; // HH:mm
  receivingPersonName: string;
  manifestReferenceNumber: string;
  documentStorageKeys: string[]; // Private document storage keys only
  serviceChargePaise: number; // Integer paise
  status: WasteHandoverStatus;
  approvedByUid: string;
  approvedByName: string;
  approvedByRole: StaffRole;
  approvedAt: string;
  disposalRecordId?: string;
  disposalCode?: string;
  remarks?: string;
  idempotencyKey?: string;
  chainOfCustody: WasteCustodyHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface WasteDisposalRecord {
  id: string;
  disposalCode: string; // WDSP-YYYY-NNNN
  branchId: string;
  handoverId: string;
  handoverCode: string;
  collectionIds: string[];
  agencyId: string;
  agencyName: string;
  categoryId: string;
  categoryName: string;
  quantity: number;
  unit: WasteQuantityUnit;
  disposalDate: string; // YYYY-MM-DD
  disposalMethodReference: string;
  certificateOrManifestRef: string;
  documentStorageKeys: string[]; // Required reliable documentation via private storage keys
  disposalFeePaise: number; // Integer paise
  status: WasteDisposalStatus;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedByRole: StaffRole;
  verifiedAt: string;
  remarks?: string;
  idempotencyKey?: string;
  auditHistory: WasteCustodyHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface WasteChecklistItemConfig {
  id: string;
  label: string;
  required: boolean;
  checked: boolean;
  notes?: string;
}

export interface WasteComplianceChecklistRecord {
  id: string;
  checklistCode: string; // WCHK-YYYY-NNNN
  title: string;
  branchId: string;
  department: string;
  inspectionDate: string; // YYYY-MM-DD
  items: WasteChecklistItemConfig[];
  status: 'Active Template' | 'Completed Snapshot';
  immutableSnapshot: boolean;
  internalOperationalOnlyNotice: true; // Does NOT claim legal compliance or certification
  completedByUid?: string;
  completedByName?: string;
  completedByRole?: StaffRole;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WasteComplianceExceptionRecord {
  id: string;
  exceptionCode: string; // WEX-YYYY-NNNN
  branchId: string;
  department: string;
  exceptionType: WasteExceptionType;
  severity: WasteExceptionSeverity;
  description: string;
  linkedCollectionId?: string;
  linkedHandoverId?: string;
  linkedStorageLocationId?: string;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole;
  reportedAt: string;
  status: WasteExceptionStatus;
  assignedToUid?: string;
  assignedToName?: string;
  assignedToRole?: StaffRole;
  correctiveActionPlan?: string;
  targetResolutionDate?: string; // YYYY-MM-DD
  resolutionNotes?: string;
  resolutionEvidenceKeys?: string[];
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedAt?: string;
  history: WasteCustodyHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WasteDashboardMetrics {
  branchScope: string;
  totalCollectionsCount: number;
  wasteByCategory: Array<{
    categoryId: string;
    categoryName: string;
    categoryType: WasteCategoryType;
    totalQuantity: number;
    unit: WasteQuantityUnit;
    collectionsCount: number;
  }>;
  departmentSummary: Array<{
    department: string;
    totalQuantity: number;
    collectionsCount: number;
    pendingHandoverCount: number;
  }>;
  pendingHandoversCount: number;
  handedOverAwaitingDisposalCount: number;
  temporaryStorageSummary: Array<{
    locationId: string;
    locationName: string;
    branchId: string;
    totalStoredQuantity: number;
    categoryBreakdownCount: number;
    overdueCollectionsCount: number;
    maxHoldingHours: number;
  }>;
  overdueStorageAlertsCount: number;
  disposalConfirmationsCount: number;
  openExceptionsCount: number;
  openCorrectiveActionsCount: number;
  totalWasteServiceCostPaise: number;
  monthlyTrends: Array<{
    month: string; // YYYY-MM
    totalQuantity: number;
    collectionsCount: number;
    confirmedDisposalsCount: number;
  }>;
}

// ============================================================================
// PHASE 62 — CLINIC FIRE SAFETY, EMERGENCY PREPAREDNESS & INCIDENT MANAGEMENT
// ============================================================================

export type EmergencyEquipmentType =
  | 'Fire Extinguisher'
  | 'Fire Alarm Panel'
  | 'Smoke / Heat Detector'
  | 'Emergency Lighting'
  | 'First-Aid Kit'
  | 'Fire Blanket / Hydrant'
  | 'Exit Signage'
  | 'Other Safety Equipment';

export type EmergencyEquipmentStatus =
  | 'Operational'
  | 'Inspection Due'
  | 'Overdue'
  | 'Deficiency Reported'
  | 'Maintenance Requested'
  | 'Out of Service';

export type EmergencyEquipmentMaintenanceStatus =
  | 'Normal'
  | 'Maintenance Required'
  | 'Under Maintenance'
  | 'Pending Verification'
  | 'Decommissioned';

export type FireSafetyInspectionStatus =
  | 'Scheduled'
  | 'In Progress'
  | 'Completed'
  | 'Failed'
  | 'Cancelled';

export type FireSafetyInspectionMode = 'Scheduled' | 'Ad-Hoc';

export type EmergencyIncidentCategory =
  | 'Fire / Smoke'
  | 'Evacuation'
  | 'Critical Equipment Failure'
  | 'Power / Utility Failure'
  | 'Medical Gas / Oxygen Alert'
  | 'Facility Hazard'
  | 'Other Clinic Emergency';

export type EmergencyIncidentSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type EmergencyIncidentStatus =
  | 'Reported'
  | 'Under Review'
  | 'Response Active'
  | 'Resolved'
  | 'Closed';

export type EmergencyDrillType =
  | 'Fire Evacuation'
  | 'Smoke & Extinguisher Response'
  | 'Power Failure Contingency'
  | 'Emergency Triage & Exit'
  | 'Other Safety Drill';

export type EmergencyDrillStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';

export type StaffSafetyTrainingCategory =
  | 'Fire Safety & Extinguisher Use'
  | 'Evacuation & Assembly Procedures'
  | 'Emergency Equipment Familiarization'
  | 'Power / Oxygen Contingency'
  | 'General Emergency Preparedness';

export type SafetyCorrectiveActionSourceType = 'Inspection' | 'Incident' | 'Drill' | 'Equipment';

export type SafetyCorrectiveActionStatus = 'Pending' | 'In Progress' | 'Completed' | 'Verified';

export interface EmergencyAuditHistoryEntry {
  id: string;
  stage: string;
  status: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  referenceId?: string;
  note?: string;
}

export interface EmergencyPreparednessContact {
  id: string;
  roleTitle: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  escalationLevel: 1 | 2 | 3;
  availabilityNote?: string;
  isPrimary: boolean;
}

export interface EmergencyResponseProcedure {
  id: string;
  title: string;
  category: EmergencyIncidentCategory | 'General Evacuation';
  steps: string[];
  active: boolean;
  lastUpdatedAt: string;
}

export interface EmergencyAssemblyPoint {
  id: string;
  name: string;
  locationDescription: string;
  capacityEstimate?: number;
  signageVerified: boolean;
}

export interface EmergencyEvacuationRoute {
  id: string;
  zoneOrDepartment: string;
  exitName: string;
  routeDescription: string;
  assemblyPointId?: string;
  unobstructed: boolean;
}

export interface EmergencyExitPoint {
  id: string;
  label: string;
  floorOrWing: string;
  locationDescription: string;
  emergencyLightingPresent: boolean;
  accessibleRoute: boolean;
}

export interface BranchEmergencyProfile {
  id: string;
  profileCode: string; // EPP-YYYY-NNNN
  branchId: string;
  branchName: string;
  emergencyContacts: EmergencyPreparednessContact[];
  escalationNotes?: string;
  procedures: EmergencyResponseProcedure[];
  assemblyPoints: EmergencyAssemblyPoint[];
  evacuationRoutes: EmergencyEvacuationRoute[];
  emergencyExits: EmergencyExitPoint[];
  informationalOnlyNotice: true; // Informational guidance only; does NOT auto-call emergency services or trigger alarms
  internalComplianceDisclaimer: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyEquipmentInspectionLogEntry {
  id: string;
  inspectionId?: string;
  inspectionCode?: string;
  inspectionDate: string; // YYYY-MM-DD
  result: 'Passed' | 'Failed' | 'Observation';
  inspectorUid: string;
  inspectorName: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  notes?: string;
}

export interface EmergencyEquipmentRecord {
  id: string;
  equipmentCode: string; // FSEQ-YYYY-NNNN
  branchId: string;
  department: string;
  location: string;
  name: string;
  equipmentType: EmergencyEquipmentType;
  serialNumber?: string;
  capacityOrSpec?: string;
  linkedAssetId?: string;
  linkedAssetCode?: string;
  maintenanceStatus: EmergencyEquipmentMaintenanceStatus;
  status: EmergencyEquipmentStatus;
  lastInspectionDate?: string; // YYYY-MM-DD
  nextInspectionDate: string; // YYYY-MM-DD
  inspectionIntervalDays: number;
  activeMaintenanceRequestId?: string;
  activeMaintenanceRequestCode?: string;
  verifiedSafeAfterMaintenance: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  inspectionHistory: EmergencyEquipmentInspectionLogEntry[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FireSafetyChecklistItem {
  id: string;
  label: string;
  required: boolean;
  result: 'Pending' | 'Pass' | 'Fail' | 'N/A';
  observation?: string;
}

export interface FireSafetyInspectionRecord {
  id: string;
  inspectionCode: string; // FSIN-YYYY-NNNN
  branchId: string;
  department: string;
  title: string;
  inspectionMode: FireSafetyInspectionMode;
  scheduledDate: string; // YYYY-MM-DD
  completedDate?: string; // YYYY-MM-DD
  status: FireSafetyInspectionStatus;
  checklistItems: FireSafetyChecklistItem[];
  observations?: string;
  deficienciesSummary?: string;
  equipmentIdsInspected: string[];
  responsibleStaffUid: string;
  responsibleStaffName: string;
  responsibleStaffRole: StaffRole;
  conductedByUid?: string;
  conductedByName?: string;
  conductedAt?: string;
  verifiedPassed: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  linkedMaintenanceRequestIds: string[];
  linkedCorrectiveActionIds: string[];
  cancellationReason?: string;
  immutableSnapshot: boolean;
  internalOperationalOnlyNotice: true; // Does NOT claim official fire-safety certification or legal compliance
  history: EmergencyAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyIncidentResponseAction {
  id: string;
  actionTaken: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  notes?: string;
}

export interface EmergencyIncidentRecord {
  id: string;
  incidentCode: string; // EINC-YYYY-NNNN
  branchId: string;
  department: string;
  roomOrLocation: string;
  category: EmergencyIncidentCategory;
  incidentDate: string; // YYYY-MM-DD
  incidentTime: string; // HH:mm
  occurredAtIso: string;
  severity: EmergencyIncidentSeverity;
  title: string;
  description: string;
  immediateResponse: string;
  peopleInvolvedOperationalSummary?: string;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole;
  reportedAt: string;
  status: EmergencyIncidentStatus;
  assignedResponderUid?: string;
  assignedResponderName?: string;
  assignedResponderRole?: StaffRole;
  assignedAt?: string;
  escalationLevel: 1 | 2 | 3;
  escalationContactNotifiedName?: string;
  escalatedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgedAt?: string;
  responseActions: EmergencyIncidentResponseAction[];
  resolutionNotes?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedByRole?: StaffRole;
  closedAt?: string;
  linkedEquipmentId?: string;
  linkedMaintenanceRequestId?: string;
  linkedCorrectiveActionIds: string[];
  attachmentStorageKeys?: string[];
  safetyCostPaise?: number;
  informationalNoAutoDispatchNotice: true; // Manual escalation log only; does NOT auto-dial emergency services
  history: EmergencyAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyDrillRecord {
  id: string;
  drillCode: string; // EDRL-YYYY-NNNN
  branchId: string;
  department: string;
  drillType: EmergencyDrillType;
  scenarioTitle: string;
  scenarioDescription: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  completedAt?: string;
  status: EmergencyDrillStatus;
  leadCoordinatorUid: string;
  leadCoordinatorName: string;
  participatingStaffUids: string[];
  participatingStaffNames: string[];
  assemblyPointUsed?: string;
  evacuationDurationMinutes?: number;
  observations?: string;
  findingsSummary?: string;
  improvementNotes?: string;
  previousDrillId?: string;
  previousDrillCode?: string;
  comparisonNotes?: string;
  linkedCorrectiveActionIds: string[];
  internalTrainingOnlyNotice: true; // Internal operational drill only; does NOT claim official certification
  history: EmergencyAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffSafetyTrainingRecord {
  id: string;
  trainingCode: string; // ESTRN-YYYY-NNNN
  branchId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  topicTitle: string;
  trainingCategory: StaffSafetyTrainingCategory;
  sessionDate: string; // YYYY-MM-DD
  trainerName: string;
  deliveryMode: 'In-Person Briefing' | 'Practical Drill' | 'SOP Walkthrough';
  completed: boolean;
  acknowledgedByStaff: boolean;
  acknowledgedAt?: string;
  notes?: string;
  linkedDrillId?: string;
  safetyExpensePaise?: number;
  internalTrainingOnlyNotice: true; // Does NOT claim official certification
  recordedByUid: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyCorrectiveActionRecord {
  id: string;
  actionCode: string; // SCAP-YYYY-NNNN
  branchId: string;
  department: string;
  sourceType: SafetyCorrectiveActionSourceType;
  sourceId: string;
  sourceCode: string;
  title: string;
  description: string;
  priority: EmergencyIncidentSeverity;
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: StaffRole;
  targetDate: string; // YYYY-MM-DD
  status: SafetyCorrectiveActionStatus;
  progressNotes?: string;
  completionSummary?: string;
  evidenceStorageKeys?: string[];
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  verificationNotes?: string;
  immutableClosed: boolean;
  history: EmergencyAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencySafetyDashboardMetrics {
  branchScope: string;
  upcomingInspectionsCount: number;
  overdueInspectionsCount: number;
  completedInspectionsCount: number;
  failedInspectionsCount: number;
  equipmentTotalCount: number;
  equipmentAttentionCount: number;
  equipmentOverdueCount: number;
  openIncidentsCount: number;
  criticalOrHighOpenIncidentsCount: number;
  totalIncidentsCount: number;
  pendingCorrectiveActionsCount: number;
  overdueCorrectiveActionsCount: number;
  verifiedCorrectiveActionsCount: number;
  scheduledDrillsCount: number;
  completedDrillsCount: number;
  drillParticipationCount: number;
  totalTrainingRecordsCount: number;
  acknowledgedTrainingCount: number;
  trainingAcknowledgementRatePct: number;
  averageIncidentAckMinutes: number | null;
  averageIncidentResolutionMinutes: number | null;
  incidentsByCategory: Array<{ category: EmergencyIncidentCategory; count: number }>;
  incidentsBySeverity: Array<{ severity: EmergencyIncidentSeverity; count: number }>;
  totalSafetyExpensePaise: number;
}

// ============================================================================
// PHASE 63 — CLINIC INFECTION PREVENTION & CONTROL MANAGEMENT
// ============================================================================

export type IpcPolicyCategory =
  | 'Hand Hygiene'
  | 'Environmental Cleaning'
  | 'Equipment Disinfection'
  | 'Protective Equipment'
  | 'General Infection Control';

export type IpcPolicyStatus = 'Draft' | 'Pending Approval' | 'Published' | 'Inactive';

export type HandHygieneOutcome = 'Compliant' | 'Non-Compliant' | 'Not Observed';

export type HandHygieneObservationCategory =
  | 'Before Patient Contact'
  | 'Before Clean / Aseptic Procedure'
  | 'After Body Fluid Exposure Risk'
  | 'After Patient Contact'
  | 'After Touching Surroundings'
  | 'PPE / Gloving Protocol'
  | 'Other IPC Observation';

export type HandHygieneShift = 'Morning' | 'Afternoon' | 'Evening' | 'Night';

export type CleaningAreaType =
  | 'Consultation Room'
  | 'Procedure Area'
  | 'Waiting Area'
  | 'Pharmacy Area'
  | 'Laboratory Area'
  | 'Shared Equipment'
  | 'Washroom / Utility'
  | 'General Facility';

export type CleaningFrequency = 'Daily' | 'Weekly' | 'Monthly' | 'Custom';

export type CleaningCategory =
  | 'Routine Surface Cleaning'
  | 'Terminal Disinfection'
  | 'Spill Containment'
  | 'Pharmacy Counter & Cold-Chain Cleaning'
  | 'Laboratory Bench Disinfection'
  | 'High-Touch Point Sanitization';

export type CleaningTaskStatus = 'Due' | 'Completed' | 'Delayed' | 'Missed' | 'Incomplete';

export type EquipmentDisinfectionMethod =
  | 'Alcohol Wipe / Spray'
  | 'Chemical Disinfectant Soak'
  | 'Autoclave Cycle (Internal Log)'
  | 'UV-C Surface Sanitization'
  | 'Manufacturer-Recommended Wipe'
  | 'Other Internal Method';

export type IpcIncidentCategory =
  | 'Needle-Stick / Sharps Exposure'
  | 'Splash / Mucous Membrane Exposure'
  | 'Contaminated Equipment Breach'
  | 'Spill / Biohazard Exposure'
  | 'Sterilization / Disinfection Breach'
  | 'Environmental Hygiene Breach'
  | 'Other Infection Control Incident';

export type IpcIncidentSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type IpcIncidentStatus =
  | 'Reported'
  | 'Under Review'
  | 'Action Required'
  | 'Resolved'
  | 'Closed';

export type IpcCorrectiveActionSourceType =
  | 'Audit'
  | 'Hand Hygiene'
  | 'Cleaning Task'
  | 'Equipment Disinfection'
  | 'Incident';

export type IpcCorrectiveActionStatus = 'Pending' | 'In Progress' | 'Completed' | 'Verified';

export type IpcTrainingCategory =
  | 'Hand Hygiene & Five Moments'
  | 'PPE Donning & Doffing'
  | 'Environmental Cleaning & Disinfection'
  | 'Spill & Exposure Response'
  | 'Instrument & Equipment Reprocessing'
  | 'General Infection Prevention';

export type IpcAuditChecklistCategory =
  | 'Hand Hygiene'
  | 'Environmental Cleaning'
  | 'Equipment Disinfection'
  | 'Waste Segregation'
  | 'PPE & Supply Readiness';

export type IpcAuditMode = 'Scheduled' | 'Ad-Hoc';
export type IpcAuditStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'Verified' | 'Cancelled';

export interface IpcAuditHistoryEntry {
  id: string;
  stage: string;
  status: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  referenceId?: string;
  note?: string;
}

export interface IpcPolicyVersionSnapshot {
  versionNumber: number;
  title: string;
  category: IpcPolicyCategory;
  instructions: string;
  effectiveDate: string; // YYYY-MM-DD
  reviewDate: string; // YYYY-MM-DD
  status: IpcPolicyStatus;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  changeSummary: string;
}

export interface InfectionControlPolicyRecord {
  id: string;
  policyCode: string; // ICP-YYYY-NNNN
  branchId: string;
  title: string;
  category: IpcPolicyCategory;
  instructions: string;
  effectiveDate: string; // YYYY-MM-DD
  reviewDate: string; // YYYY-MM-DD
  status: IpcPolicyStatus;
  active: boolean;
  versionNumber: number;
  versionHistory: IpcPolicyVersionSnapshot[];
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  publishedAt?: string;
  regulatoryNonCertificationNotice: true; // Policy configuration alone does NOT claim regulatory certification
  internalComplianceDisclaimer: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface HandHygieneObservationRecord {
  id: string;
  observationCode: string; // HHOBS-YYYY-NNNN
  branchId: string;
  department: string;
  areaOrLocation: string;
  observationDate: string; // YYYY-MM-DD
  observationTime: string; // HH:mm
  shift: HandHygieneShift;
  observationCategory: HandHygieneObservationCategory;
  responsibleStaffUid?: string;
  responsibleStaffName?: string;
  responsibleStaffRole?: StaffRole;
  outcome: HandHygieneOutcome;
  observationNotes?: string;
  correctiveGuidance?: string;
  guidanceRecordedByUid?: string;
  guidanceRecordedByName?: string;
  guidanceRecordedAt?: string;
  observedByUid: string;
  observedByName: string;
  observedByRole: StaffRole;
  zeroPatientPiiNotice: true;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CleaningScheduleRecord {
  id: string;
  scheduleCode: string; // CLSCH-YYYY-NNNN
  branchId: string;
  department: string;
  areaType: CleaningAreaType;
  areaOrEquipmentName: string;
  cleaningCategory: CleaningCategory;
  frequency: CleaningFrequency;
  customIntervalDays?: number;
  assignedStaffUid: string;
  assignedStaffName: string;
  assignedStaffRole: StaffRole;
  lastCompletedDate?: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  instructions: string;
  active: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CleaningTaskRecord {
  id: string;
  taskCode: string; // CLTSK-YYYY-NNNN
  scheduleId?: string;
  scheduleCode?: string;
  branchId: string;
  department: string;
  areaType: CleaningAreaType;
  areaOrEquipmentName: string;
  cleaningCategory: CleaningCategory;
  dueDate: string; // YYYY-MM-DD
  status: CleaningTaskStatus;
  assignedStaffUid: string;
  assignedStaffName: string;
  assignedStaffRole: StaffRole;
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  completionNotes?: string;
  delayOrMissReason?: string;
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  verificationNotes?: string;
  immutableVerifiedSnapshot: boolean;
  history: IpcAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EquipmentDisinfectionRecord {
  id: string;
  disinfectionCode: string; // EQDIS-YYYY-NNNN
  branchId: string;
  department: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  assetCategory: ClinicAssetCategory;
  disinfectionMethod: EquipmentDisinfectionMethod;
  activityDate: string; // YYYY-MM-DD
  activityTime: string; // HH:mm
  performedByUid: string;
  performedByName: string;
  performedByRole: StaffRole;
  conditionObserved: 'Normal' | 'Defect / Contamination Concern';
  defectNotes?: string;
  linkedMaintenanceRequestId?: string;
  linkedMaintenanceRequestCode?: string;
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  automaticallyCertifiedSafe: false; // System does NOT automatically certify equipment sterile or clinically safe
  sterilityClaimDisclaimer: string;
  disinfectionSupplyCostPaise?: number;
  history: IpcAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfectionControlIncidentRecord {
  id: string;
  incidentCode: string; // ICINC-YYYY-NNNN
  branchId: string;
  department: string;
  roomOrArea: string;
  category: IpcIncidentCategory;
  severity: IpcIncidentSeverity;
  incidentDate: string; // YYYY-MM-DD
  incidentTime: string; // HH:mm
  occurredAtIso: string;
  title: string;
  description: string;
  immediateAction: string;
  restrictedSensitiveSummary?: string; // Role-restricted (Admin / Doctor only)
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole;
  reportedAt: string;
  status: IpcIncidentStatus;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: StaffRole;
  followUpNotes?: string;
  resolutionNotes?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedByRole?: StaffRole;
  closedAt?: string;
  linkedEquipmentAssetId?: string;
  linkedMaintenanceRequestId?: string;
  linkedCorrectiveActionIds: string[];
  ipcExpensePaise?: number;
  noAiDiagnosisNotice: true; // Manual operational record only; does NOT provide AI clinical diagnosis or infection risk scoring
  zeroPatientPiiNotice: true;
  history: IpcAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IpcCorrectiveActionRecord {
  id: string;
  actionCode: string; // ICAP-YYYY-NNNN
  branchId: string;
  department: string;
  sourceType: IpcCorrectiveActionSourceType;
  sourceId: string;
  sourceCode: string;
  title: string;
  description: string;
  priority: IpcIncidentSeverity;
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: StaffRole;
  targetDate: string; // YYYY-MM-DD
  status: IpcCorrectiveActionStatus;
  progressNotes?: string;
  completionSummary?: string;
  evidenceStorageKeys?: string[];
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  verificationNotes?: string;
  immutableClosed: boolean;
  actionExpensePaise?: number;
  history: IpcAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffIpcTrainingRecord {
  id: string;
  trainingCode: string; // ICTRN-YYYY-NNNN
  branchId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  topicTitle: string;
  trainingCategory: IpcTrainingCategory;
  sessionDate: string; // YYYY-MM-DD
  refresherCycleDays: number;
  nextRefresherDueDate: string; // YYYY-MM-DD
  trainerName: string;
  deliveryMode: 'In-Person Session' | 'Practical Competency Check' | 'Policy Walkthrough';
  completed: boolean;
  acknowledgedByStaff: boolean;
  acknowledgedAt?: string;
  notes?: string;
  trainingExpensePaise?: number;
  nonCertifyingInternalRecordNotice: true; // Internal staff training tracking only; does NOT claim external regulatory accreditation
  recordedByUid: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IpcAuditChecklistItem {
  id: string;
  category: IpcAuditChecklistCategory;
  label: string;
  required: boolean;
  result: 'Pending' | 'Pass' | 'Fail' | 'N/A';
  observation?: string;
}

export interface InfectionControlAuditRecord {
  id: string;
  auditCode: string; // ICAUD-YYYY-NNNN
  branchId: string;
  department: string;
  title: string;
  auditMode: IpcAuditMode;
  scheduledDate: string; // YYYY-MM-DD
  completedDate?: string; // YYYY-MM-DD
  status: IpcAuditStatus;
  checklistItems: IpcAuditChecklistItem[];
  observations?: string;
  findingsSummary?: string;
  evidenceStorageKeys?: string[];
  auditorUid: string;
  auditorName: string;
  auditorRole: StaffRole;
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationNotes?: string;
  linkedCorrectiveActionIds: string[];
  auditExpensePaise?: number;
  immutableSnapshot: boolean;
  nonCertifyingScoreNotice: true; // Internal operational audit score only; does NOT label clinic legally compliant or certified
  internalComplianceDisclaimer: string;
  history: IpcAuditHistoryEntry[];
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InfectionControlDashboardMetrics {
  branchScope: string;
  cleaningDueCount: number;
  cleaningCompletedCount: number;
  cleaningMissedOrDelayedCount: number;
  cleaningOverdueCount: number;
  cleaningVerifiedCount: number;
  handHygieneTotalCount: number;
  handHygieneCompliantCount: number;
  handHygieneNonCompliantCount: number;
  handHygieneNotObservedCount: number;
  handHygieneComplianceRatePct: number;
  equipmentDisinfectionTotalCount: number;
  equipmentDisinfectionVerifiedCount: number;
  equipmentDisinfectionDefectCount: number;
  openIncidentsCount: number;
  criticalOrHighOpenIncidentsCount: number;
  totalIncidentsCount: number;
  pendingCorrectiveActionsCount: number;
  overdueCorrectiveActionsCount: number;
  verifiedCorrectiveActionsCount: number;
  totalTrainingRecordsCount: number;
  completedTrainingCount: number;
  acknowledgedTrainingCount: number;
  overdueRefresherTrainingCount: number;
  auditsScheduledCount: number;
  auditsCompletedOrVerifiedCount: number;
  auditsFailedItemsCount: number;
  branchTrends: Array<{
    branchId: string;
    branchName: string;
    handHygieneRatePct: number;
    cleaningCompletionRatePct: number;
    auditPassRatePct: number;
    openIncidentsCount: number;
  }>;
  totalIpcExpensePaise: number;
}

// ===========================================================================
// Phase 64 – Clinic Quality Management & Patient Safety Incident Investigation
// ===========================================================================

export type QualityIndicatorCategory =
  | 'Operational Flow'
  | 'Documentation Quality'
  | 'Hygiene & Environmental'
  | 'Facility & Equipment'
  | 'Patient Experience'
  | 'Safety Governance';

export type QualityIndicatorMeasurementMethod = 'Computed' | 'Manual';

export type QualityIndicatorComputedMetricKey =
  | 'appointment_wait_minutes'
  | 'consultation_completion_pct'
  | 'qa_documentation_completeness_pct'
  | 'cleaning_completion_pct'
  | 'maintenance_completion_pct'
  | 'complaint_resolution_hours';

export type QualityIndicatorValueSource = 'Measured' | 'Manual';
export type QualityReportingPeriodType = 'Monthly' | 'Quarterly';
export type QualityTargetDirection = 'at_most' | 'at_least';

export interface QualityAuditHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  details: string;
}

export interface QualityIndicatorConfig {
  id: string;
  indicatorCode: string; // QIND-YYYY-NNNN
  branchId: string; // 'ALL' or specific clinic branchId
  name: string;
  description: string;
  category: QualityIndicatorCategory;
  measurementMethod: QualityIndicatorMeasurementMethod;
  computedMetricKey?: QualityIndicatorComputedMetricKey;
  unit: string; // e.g. 'min', '%', 'hrs', 'score'
  targetValue: number;
  targetDirection: QualityTargetDirection;
  reportingPeriodType: QualityReportingPeriodType;
  active: boolean;
  nonAccreditationDisclaimer: true; // Internal operational target only; does NOT claim regulatory accreditation
  configuredByUid: string;
  configuredByName: string;
  configuredByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
}

export interface QualityIndicatorResultSnapshot {
  id: string;
  indicatorId: string;
  indicatorCode: string;
  indicatorName: string;
  branchId: string;
  reportingPeriod: string; // YYYY-MM or YYYY-Q1..Q4
  valueSource: QualityIndicatorValueSource; // Clearly distinguishes 'Measured' vs 'Manual'
  measuredValue: number;
  unit: string;
  targetValue: number;
  targetDirection: QualityTargetDirection;
  targetMet: boolean;
  sampleSize: number;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  immutableSnapshot: true;
  createdAt: string;
}

export type SafetyInvestigationSourceModule =
  | 'clinicalSafety'
  | 'emergencySafety'
  | 'infectionControl'
  | 'biomedicalWaste'
  | 'serviceQuality'
  | 'standalone';

export type SafetyInvestigationSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type SafetyInvestigationStatus =
  | 'Open'
  | 'Under Investigation'
  | 'RCA Completed'
  | 'CAPA In Progress'
  | 'Under Management Review'
  | 'Closed';

export type SafetyInvestigationCategory =
  | 'Medication & Dispensing Process'
  | 'Documentation & Handoff Process'
  | 'Infection Prevention & Cleaning Breach'
  | 'Equipment & Facility Safety'
  | 'Emergency & Fire Response'
  | 'Patient Access & Waiting Flow'
  | 'Other Safety Process Review';

export interface RcaFiveWhysEntry {
  level: 1 | 2 | 3 | 4 | 5;
  question: string;
  answer: string;
}

export interface RcaFishboneCategories {
  people: string[];
  process: string[];
  equipment: string[];
  environment: string[];
  materials: string[];
  management: string[];
}

export interface RcaAnalysisVersion {
  versionNumber: number;
  methodology: 'Five Whys' | 'Fishbone' | 'Combined';
  fiveWhys: RcaFiveWhysEntry[];
  fishbone: RcaFishboneCategories;
  contributingFactors: string[];
  findingsSummary: string;
  conclusions: string;
  evidenceStorageKeys?: string[];
  authoredByUid: string;
  authoredByName: string;
  authoredByRole: StaffRole;
  authoredAt: string;
  noAutoLiabilityDetermination: true; // Human-authored analysis; never determines clinical fault or legal liability
}

export interface InvestigationReviewerDecision {
  id: string;
  rcaVersionNumber: number;
  decision: 'Approved' | 'Revision Requested';
  comments: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedByRole: StaffRole;
  reviewedAt: string;
}

export interface SafetyInvestigationCase {
  id: string;
  investigationCode: string; // QINV-YYYY-NNNN
  branchId: string;
  sourceModule: SafetyInvestigationSourceModule;
  sourceRecordId?: string;
  sourceReferenceCode?: string;
  category: SafetyInvestigationCategory;
  severity: SafetyInvestigationSeverity;
  title: string;
  summary: string; // Operational non-PII summary visible to authorized investigation staff
  restrictedClinicalInvestigationNotes?: string; // Restricted strictly to Admin and Doctor reviewers
  ownerUid: string;
  ownerName: string;
  ownerRole: StaffRole;
  status: SafetyInvestigationStatus;
  incidentDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closureSummary?: string;
  rcaVersions: RcaAnalysisVersion[];
  currentRcaVersionNumber: number;
  reviewerDecisions: InvestigationReviewerDecision[];
  linkedCapaIds: string[];
  linkedProjectIds?: string[];
  qualityExpensePaise?: number;
  noAutoLiabilityNotice: true;
  zeroPatientPiiInSummaryNotice: true;
  history: QualityAuditHistoryEntry[];
  idempotencyKey?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type QualityCapaLinkedType = 'Investigation' | 'ManagementReview' | 'QualityProject';
export type QualityCapaStatus = 'Pending' | 'In Progress' | 'Completed' | 'Verified' | 'Rejected';

export interface QualityCapaRecord {
  id: string;
  capaCode: string; // QCAP-YYYY-NNNN
  branchId: string;
  linkedType: QualityCapaLinkedType;
  linkedId: string;
  linkedCode: string;
  department: string;
  title: string;
  description: string;
  completionCriteria: string;
  priority: SafetyInvestigationSeverity;
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: StaffRole;
  targetDate: string; // YYYY-MM-DD
  status: QualityCapaStatus;
  progressNotes?: string;
  completionSummary?: string;
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  verifiedByUid?: string; // Independent verification: MUST NOT equal assignedToUid or completedByUid
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  verificationNotes?: string;
  rejectionReason?: string;
  escalated: boolean;
  escalatedAt?: string;
  escalatedReason?: string;
  evidenceStorageKeys?: string[];
  capaExpensePaise?: number;
  immutableClosed: boolean;
  history: QualityAuditHistoryEntry[];
  idempotencyKey?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type QualityImprovementProjectStatus =
  | 'Planned'
  | 'Active'
  | 'Completed'
  | 'On Hold'
  | 'Closed';

export interface QipMilestone {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  status: 'Pending' | 'In Progress' | 'Completed';
  completedAt?: string;
  notes?: string;
}

export interface QipReviewEntry {
  id: string;
  reviewDate: string; // YYYY-MM-DD
  progressPct: number;
  measuredOutcomeValue?: number;
  outcomeSummary: string;
  evidenceStorageKeys?: string[];
  reviewedByUid: string;
  reviewedByName: string;
  reviewedByRole: StaffRole;
  recordedAt: string;
}

export interface QipVersionSnapshot {
  versionNumber: number;
  title: string;
  objective: string;
  baselineValue: number;
  targetValue: number;
  targetDate: string;
  status: QualityImprovementProjectStatus;
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  changeNote: string;
}

export interface QualityImprovementProject {
  id: string;
  projectCode: string; // QPRJ-YYYY-NNNN
  branchId: string;
  title: string;
  objective: string;
  linkedIndicatorId?: string;
  linkedIndicatorCode?: string;
  linkedComplaintIds?: string[]; // Links to Phase 42 complaint IDs without duplicating complaint data
  linkedFeedbackCount?: number;
  baselineValue: number;
  currentValue?: number;
  targetValue: number;
  unit: string;
  ownerUid: string;
  ownerName: string;
  ownerRole: StaffRole;
  startDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  nextReviewDate: string; // YYYY-MM-DD
  status: QualityImprovementProjectStatus;
  milestones: QipMilestone[];
  evidenceStorageKeys?: string[];
  projectExpensePaise?: number;
  reviewHistory: QipReviewEntry[];
  projectVersions: QipVersionSnapshot[];
  versionNumber: number;
  nonAccreditationNotice: true;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type QualityManagementReviewStatus = 'Draft' | 'Finalized';

export interface QualityManagementReviewVersionSnapshot {
  versionNumber: number;
  reviewDate: string;
  majorFindings: string;
  decisions: string;
  indicatorsReviewedCodes: string[];
  linkedInvestigationCodes: string[];
  assignedCapaIds: string[];
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  changeNote: string;
}

export interface QualityManagementReviewRecord {
  id: string;
  reviewCode: string; // QMREV-YYYY-NNNN
  branchId: string;
  reviewDate: string; // YYYY-MM-DD
  title: string;
  participantStaffUids: string[];
  participantNames: string[];
  indicatorsReviewedCodes: string[];
  linkedInvestigationCodes: string[];
  majorFindings: string; // Must contain zero patient PII and zero confidential clinical notes
  decisions: string;
  assignedCapaIds: string[];
  status: QualityManagementReviewStatus;
  versionNumber: number;
  versions: QualityManagementReviewVersionSnapshot[];
  confidentialDetailsOmittedNotice: true;
  createdByUid: string;
  createdByName: string;
  finalizedByUid?: string;
  finalizedByName?: string;
  finalizedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintTrendAggregate {
  branchScope: string;
  totalComplaintsCount: number;
  openComplaintsCount: number;
  resolvedComplaintsCount: number;
  slaBreachedCount: number;
  avgResolutionHours: number;
  totalFeedbackCount: number;
  averageFeedbackRating: number;
  categoryBreakdown: Array<{
    categoryName: string;
    totalCount: number;
    openCount: number;
    resolvedCount: number;
  }>;
  zeroPatientPiiNotice: true;
}

export interface QualityDashboardMetrics {
  branchScope: string;
  totalActiveIndicatorsCount: number;
  latestIndicatorsMeetingTargetCount: number;
  latestIndicatorsMissingTargetCount: number;
  openInvestigationsCount: number;
  overdueInvestigationsCount: number;
  criticalOrHighOpenInvestigationsCount: number;
  pendingCapasCount: number;
  inProgressCapasCount: number;
  overdueCapasCount: number;
  completedAwaitingVerificationCapasCount: number;
  verifiedCapasCount: number;
  activeProjectsCount: number;
  completedProjectsCount: number;
  finalizedManagementReviewsCount: number;
  complaintTrends: ComplaintTrendAggregate;
  totalQualityExpensePaise: number;
  branchTrends: Array<{
    branchId: string;
    branchName: string;
    indicatorsMeetingTargetPct: number;
    openInvestigationsCount: number;
    overdueCapasCount: number;
    verifiedCapasCount: number;
    activeQipsCount: number;
    openComplaintsCount: number;
  }>;
}

// ==========================================
// Phase 65: Clinic Legal Documents, Licenses, Permits & Regulatory Renewal Tracking
// ==========================================

export type LegalDocumentVisibilityScope =
  | 'All Staff'
  | 'Admin & Clinical'
  | 'Pharmacy & Admin'
  | 'Finance & Insurance'
  | 'Administrative & Front Desk'
  | 'Admin Only';

export type LegalDocumentStatus =
  | 'Draft'
  | 'Pending Verification'
  | 'Active'
  | 'Expiring Soon'
  | 'Expired'
  | 'Suspended'
  | 'Revoked'
  | 'Archived';

export type LegalVerificationOutcome =
  | 'Verified'
  | 'Rejected'
  | 'Needs Correction';

export type LegalStorageModeUsed =
  | 'r2_presigned_private'
  | 'demo_memory_only';

export type LegalRenewalStatus =
  | 'Pending'
  | 'In Progress'
  | 'Submitted Externally'
  | 'Completed'
  | 'Overdue'
  | 'Cancelled';

export type LegalRequirementReviewFrequency =
  | 'Monthly'
  | 'Quarterly'
  | 'Semi-Annual'
  | 'Annual'
  | 'As Configured';

export type LegalRequirementTrackingStatus =
  | 'Not Started'
  | 'Pending Document'
  | 'Linked Document Active'
  | 'Needs Review'
  | 'Not Applicable';

export interface LegalDocumentCategoryConfig {
  id: string;
  categoryCode: string; // e.g. LGCAT-0001
  name: string;
  description: string;
  defaultVisibilityScope: LegalDocumentVisibilityScope;
  requiresExpiryDefault: boolean;
  defaultReminderIntervalsDays: number[]; // e.g. [90, 60, 30, 7]
  clinicApplicable: boolean;
  applicableBranches: 'ALL' | string[];
  active: boolean;
  configurationNote?: string;
  nonComplianceClaimNotice: true;
  createdByUid: string;
  createdByName: string;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LegalDocumentVerificationEntry {
  id: string;
  outcome: LegalVerificationOutcome;
  verifiedByUid: string;
  verifiedByName: string;
  verifiedByRole: StaffRole;
  verifiedAt: string;
  remarks: string;
  documentVersionNumber: number;
}

export interface LegalDocumentVersionSnapshot {
  versionNumber: number;
  title: string;
  referenceNumber: string;
  issuingAuthority: string;
  issueDate: string;
  hasExpiry: boolean;
  expiryDate?: string;
  status: LegalDocumentStatus;
  verified: boolean;
  storageObjectKey?: string;
  sanitizedFilename?: string;
  sha256Checksum?: string;
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  changeNote: string;
}

export interface LegalDocumentAccessAuditEntry {
  id: string;
  action:
    | 'Created'
    | 'FileUploaded'
    | 'FileDownloaded'
    | 'FileVerifiedIntegrity'
    | 'VerificationRecorded'
    | 'StatusUpdated'
    | 'MetadataUpdated'
    | 'RenewedVersionIssued'
    | 'AccessDenied';
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  remarks: string;
}

export interface LegalDocumentRecord {
  id: string;
  documentCode: string; // LDOC-YYYY-NNNN
  branchId: string;
  department: string;
  categoryId: string;
  categoryName: string;
  title: string;
  issuingAuthority: string;
  referenceNumber: string;
  issueDate: string; // YYYY-MM-DD
  hasExpiry: boolean;
  expiryDate?: string; // YYYY-MM-DD
  reminderIntervalsDays: number[]; // e.g. [90, 60, 30, 7]
  responsibleStaffUid: string;
  responsibleStaffName: string;
  responsibleStaffRole: StaffRole;
  visibilityScope: LegalDocumentVisibilityScope;
  status: LegalDocumentStatus;
  uploadedFileAttached: boolean;
  verified: boolean;
  latestVerificationOutcome?: LegalVerificationOutcome;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verifiedAt?: string;
  verificationNotes?: string;
  storageObjectKey?: string;
  sanitizedFilename?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256Checksum?: string;
  storageModeUsed?: LegalStorageModeUsed;
  versionNumber: number;
  previousDocumentId?: string;
  previousDocumentCode?: string;
  renewedByDocumentId?: string;
  renewedByDocumentCode?: string;
  linkedAssetId?: string;
  linkedAssetCode?: string;
  linkedVendorId?: string;
  linkedVendorCode?: string;
  linkedWasteAgreementRef?: string;
  linkedFireSafetyInspectionId?: string;
  linkedExpenseId?: string;
  remindersSentDays?: number[];
  notes?: string;
  versions: LegalDocumentVersionSnapshot[];
  verificationHistory: LegalDocumentVerificationEntry[];
  auditHistory: LegalDocumentAccessAuditEntry[];
  idempotencyKey?: string;
  nonLegalComplianceNotice: true;
  noAutoGovernmentSubmission: true;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface LegalRenewalHistoryEntry {
  id: string;
  status: LegalRenewalStatus;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: StaffRole;
  timestamp: string;
  remarks: string;
}

export interface LegalRenewalTaskRecord {
  id: string;
  renewalCode: string; // LREN-YYYY-NNNN
  documentId: string;
  documentCode: string;
  documentTitle: string;
  branchId: string;
  categoryId: string;
  categoryName: string;
  currentExpiryDate?: string;
  reminderDaysBefore: number;
  triggerWindowDays: number[];
  dueDate: string; // YYYY-MM-DD
  assignedToUid: string;
  assignedToName: string;
  assignedToRole: StaffRole;
  status: LegalRenewalStatus;
  submissionDate?: string;
  externalSubmissionRef?: string;
  renewalExpensePaise?: number;
  linkedExpenseId?: string;
  outcomeSummary?: string;
  renewedDocumentId?: string;
  renewedDocumentCode?: string;
  noAutoGovSubmissionNotice: true;
  history: LegalRenewalHistoryEntry[];
  idempotencyKey?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegulatoryRequirementChecklistRecord {
  id: string;
  requirementCode: string; // LREQ-YYYY-NNNN
  branchId: string;
  categoryId: string;
  categoryName: string;
  requiredDocumentType: string;
  applicable: boolean;
  reviewFrequency: LegalRequirementReviewFrequency;
  ownerUid: string;
  ownerName: string;
  ownerRole: StaffRole;
  internalStatus: LegalRequirementTrackingStatus;
  linkedDocumentIds: string[];
  externalReviewReference?: string;
  externalReviewNotes?: string;
  lastReviewedAt?: string;
  lastReviewedByUid?: string;
  lastReviewedByName?: string;
  nonComplianceClaimDisclaimer: true;
  auditHistory: Array<{
    id: string;
    actorUid: string;
    actorName: string;
    actorRole: StaffRole;
    timestamp: string;
    summary: string;
  }>;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface LegalDocumentDashboardMetrics {
  branchScope: string;
  totalDocumentsCount: number;
  activeVerifiedCount: number;
  pendingVerificationCount: number;
  uploadedUnverifiedCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  rejectedOrNeedsCorrectionCount: number;
  suspendedOrRevokedCount: number;
  overdueRenewalsCount: number;
  openRenewalsCount: number;
  completedRenewalsCount: number;
  totalRequirementsCount: number;
  applicableRequirementsCount: number;
  requirementsLinkedActiveCount: number;
  requirementsPendingCount: number;
  totalRenewalExpensePaise: number;
  categoryBreakdown: Array<{
    categoryId: string;
    categoryName: string;
    total: number;
    activeVerified: number;
    expiringSoon: number;
    expired: number;
    pendingVerification: number;
  }>;
  branchSummary: Array<{
    branchId: string;
    branchName: string;
    activeVerified: number;
    expiringSoon: number;
    expired: number;
    pendingVerification: number;
    overdueRenewals: number;
    requirementsProgressPct: number;
  }>;
  renewalTrends: Array<{
    month: string; // YYYY-MM
    completedCount: number;
    overdueCount: number;
    expensePaise: number;
  }>;
}

// ==========================================
// Phase 66: Clinic Procurement, Purchase Planning & Vendor Performance Management
// ==========================================

export type ProcurementCategory =
  | 'Medicines'
  | 'Medical Supplies'
  | 'Medical Equipment'
  | 'General Clinic Consumables';

export type ProcurementPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type ProcurementRequestStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Ordered'
  | 'Partially Received'
  | 'Completed'
  | 'Cancelled';

export type ProcurementApprovalActionType =
  | 'Created'
  | 'Updated'
  | 'Submitted'
  | 'Moved to Review'
  | 'Approved'
  | 'Rejected'
  | 'Amendment Requested'
  | 'PO Converted'
  | 'Partially Received'
  | 'Completed'
  | 'Cancelled';

export interface ProcurementApprovalHistoryEntry {
  id: string;
  timestamp: string;
  action: ProcurementApprovalActionType;
  previousStatus?: ProcurementRequestStatus;
  newStatus: ProcurementRequestStatus;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  reason?: string;
  remarks?: string;
  quotationId?: string;
  poId?: string;
  poNumber?: string;
}

export interface ProcurementAuditHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  summary: string;
}

export interface ProcurementRequestItem {
  id: string;
  medicineId?: string;
  assetId?: string;
  itemName: string;
  category: ProcurementCategory;
  unit: string;
  requestedQuantity: number;
  orderedQuantity?: number;
  receivedQuantity?: number;
  unitEstimatePaise: number;
  lineEstimatePaise: number;
  specifications?: string;
  notes?: string;
}

export interface ProcurementRequestRecord {
  id: string;
  requestCode: string; // PRQ-YYYY-NNNN
  branchId: string;
  department: string;
  category: ProcurementCategory;
  title: string;
  justification: string;
  requiredByDate: string; // YYYY-MM-DD
  priority: ProcurementPriority;
  status: ProcurementRequestStatus;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  items: ProcurementRequestItem[];
  estimatedTotalPaise: number;
  selectedQuotationId?: string;
  selectedSupplierId?: string;
  selectedSupplierName?: string;
  linkedPurchaseOrderId?: string;
  linkedPurchaseOrderNumber?: string;
  linkedAssetId?: string;
  linkedAssetCode?: string;
  linkedMaintenanceRequestId?: string;
  linkedWorkOrderId?: string;
  budgetId?: string;
  rejectionReason?: string;
  amendmentRequestedNotes?: string;
  cancellationReason?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByRole?: StaffRole;
  approvedAt?: string;
  approvalHistory: ProcurementApprovalHistoryEntry[];
  auditHistory: ProcurementAuditHistoryEntry[];
  noAutoOrderNotice: true;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementQuotationVersion {
  versionNumber: number;
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  warrantyTerms?: string;
  paymentTerms?: string;
  otherTerms?: string;
  validUntil: string;
  notes?: string;
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  changeNote: string;
}

export interface ProcurementQuotationRecord {
  id: string;
  quotationCode: string; // PQT-YYYY-NNNN
  branchId: string;
  procurementRequestId: string;
  procurementRequestCode: string;
  supplierId: string;
  supplierName: string;
  itemSummary: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  shippingPaise: number;
  totalPricePaise: number;
  estimatedDeliveryDays: number;
  quotedDeliveryDate?: string;
  validUntil: string; // YYYY-MM-DD
  warrantyTerms?: string;
  paymentTerms?: string;
  otherTerms?: string;
  notes?: string;
  status: 'Active' | 'Selected' | 'Superseded' | 'Expired' | 'Withdrawn';
  sourceDocumentStorageKey?: string;
  sourceDocumentFilename?: string;
  sourceDocumentMimeType?: string;
  sourceDocumentSizeBytes?: number;
  sourceDocumentSha256?: string;
  versionNumber: number;
  versions: ProcurementQuotationVersion[];
  noFabricatedTermsNotice: true;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementApprovalPolicyConfig {
  id: string;
  branchId: string | 'ALL';
  requireSeparationOfDuties: boolean;
  standardApprovalLimitPaise: number;
  allowAccountantApproval: boolean;
  requireQuotationAbovePaise: number;
  active: boolean;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export interface ProcurementBudgetConfig {
  id: string;
  budgetCode: string; // PBUD-YYYY-NNNN
  branchId: string;
  department: string;
  periodLabel: string; // e.g. 2026-Q4 or 2026-12
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  allocatedPaise: number;
  warningThresholdPct: number;
  active: boolean;
  notes?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type VendorObservationType =
  | 'Delivery Timing'
  | 'Quantity Accuracy'
  | 'Quality / Packaging'
  | 'Documentation'
  | 'Pricing Adherence';

export type VendorObservationOutcome = 'Positive' | 'Neutral' | 'Issue Logged';

export interface VendorPerformanceObservationRecord {
  id: string;
  observationCode: string; // VPO-YYYY-NNNN
  branchId: string;
  supplierId: string;
  supplierName: string;
  relatedPurchaseOrderId?: string;
  relatedPurchaseOrderNumber?: string;
  relatedReceiptId?: string;
  relatedReceiptNumber?: string;
  relatedReturnId?: string;
  observationType: VendorObservationType;
  outcome: VendorObservationOutcome;
  deliveredOnTime?: boolean;
  delayDays?: number;
  acceptedQty?: number;
  rejectedOrDamagedQty?: number;
  factualNotes: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  recordedAt: string;
}

export interface ReorderSuggestionItem {
  medicineId: string;
  medicineName: string;
  genericName: string;
  category: MedicineCategory;
  branchId: string;
  unit: string;
  currentUsableStock: number;
  excludedExpiredStock: number;
  excludedRecalledStock: number;
  excludedQuarantinedStock: number;
  expiringSoonUsableStock: number;
  soonestUsableExpiryDate?: string;
  soonestUsableBatchNumber?: string;
  reorderLevel: number;
  pendingOpenPoQty: number;
  pendingProcurementRequestQty: number;
  effectiveProjectedStock: number;
  suggestedReorderQty: number;
  lastPurchasePricePaise: number;
  estimatedReorderCostPaise: number;
  isInformationalOnly: true;
}

export interface SupplierPerformanceSummary {
  supplierId: string;
  supplierName: string;
  status: 'Active' | 'Inactive';
  totalPurchaseOrders: number;
  openPurchaseOrders: number;
  completedPurchaseOrders: number;
  partialDeliveryOrders: number;
  totalReceipts: number;
  onTimeDeliveries: number;
  lateDeliveries: number;
  onTimeRatePct: number | null;
  totalOrderedQty: number;
  totalReceivedQty: number;
  totalReturnedQty: number;
  returnRatePct: number | null;
  totalPoSpendPaise: number;
  totalInvoicedPaise: number;
  totalPaidPaise: number;
  outstandingBalancePaise: number;
  activeQuotationsCount: number;
  documentedIssuesCount: number;
  factualObservationsCount: number;
}

export interface BudgetUtilizationSummary {
  budgetConfigured: boolean;
  budgetId?: string;
  budgetCode?: string;
  branchId: string;
  department: string;
  periodLabel?: string;
  allocatedPaise: number;
  committedRequestPaise: number;
  orderedPoPaise: number;
  actualExpensePaise: number;
  remainingPaise: number;
  utilizationPct: number | null;
  thresholdExceeded: boolean;
}

export interface ProcurementDashboardMetrics {
  branchScope: string;
  totalRequestsCount: number;
  draftRequestsCount: number;
  pendingApprovalCount: number;
  approvedAwaitingOrderCount: number;
  orderedOrPartialCount: number;
  completedRequestsCount: number;
  rejectedOrCancelledCount: number;
  totalRequestedEstimatedPaise: number;
  openPoCommittedPaise: number;
  receivedGrnValuePaise: number;
  procurementLinkedExpensePaise: number;
  reorderAlertCount: number;
  lowStockWithZeroPendingPoCount: number;
  activeQuotationsCount: number;
  budgetConfigured: boolean;
  budgetsCount: number;
  budgetSummaries: BudgetUtilizationSummary[];
  vendorIssueCount: number;
  partialDeliveryPoCount: number;
  branchSummary: Array<{
    branchId: string;
    branchName: string;
    pendingRequests: number;
    approvedAwaitingPo: number;
    openPoCount: number;
    estimatedSpendPaise: number;
  }>;
}

// ============================================================================
// Phase 67: Clinic Financial Accounting, Cash Management & Daily Reconciliation
// ============================================================================

export type CashRegisterSessionStatus = 'Open' | 'Pending Review' | 'Closed';
export type CashVarianceType = 'Matched' | 'Surplus' | 'Shortage';
export type CashVarianceReviewStatus =
  | 'Not Required'
  | 'Pending Review'
  | 'Reviewed - Approved'
  | 'Reviewed - Flagged';

export interface CashSessionHandoverEntry {
  id: string;
  fromCashierUid: string;
  fromCashierName: string;
  toCashierUid: string;
  toCashierName: string;
  handedOverAt: string;
  expectedCashAtHandoverPaise: number;
  countedCashAtHandoverPaise: number;
  varianceAtHandoverPaise: number;
  notes?: string;
}

export interface CashSessionDepositEntry {
  id: string;
  amountPaise: number;
  depositRef: string;
  bankAccountLabel: string;
  depositedAt: string;
  recordedByUid: string;
  recordedByName: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface CashRegisterSession {
  id: string;
  sessionCode: string; // e.g. CSH-2026-0001
  branchId: string;
  registerName: string;
  sessionDate: string; // YYYY-MM-DD
  status: CashRegisterSessionStatus;
  immutableClosed: boolean;
  openedByUid: string;
  openedByName: string;
  openedByRole: StaffRole;
  openedAt: string;
  activeCashierUid: string;
  activeCashierName: string;
  authorizedCashierUids: string[];
  openingBalancePaise: number;
  cashReceiptsPaise: number;
  cashRefundsPaise: number;
  authorizedCashExpensesPaise: number;
  bankDepositsPaise: number;
  expectedClosingPaise: number;
  countedClosingPaise?: number;
  variancePaise?: number;
  varianceType?: CashVarianceType;
  varianceThresholdPaise: number;
  isSignificantVariance?: boolean;
  varianceExplanation?: string;
  varianceReviewStatus: CashVarianceReviewStatus;
  varianceReviewedByUid?: string;
  varianceReviewedByName?: string;
  varianceReviewedAt?: string;
  varianceReviewNotes?: string;
  closedByUid?: string;
  closedByName?: string;
  closedAt?: string;
  handovers: CashSessionHandoverEntry[];
  deposits: CashSessionDepositEntry[];
  neverSilentlyAdjustedNotice: true;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentReconciliationMethod =
  | 'Cash'
  | 'UPI'
  | 'Card'
  | 'Bank Transfer'
  | 'Other';

export type PaymentReconciliationStatus =
  | 'Draft'
  | 'In Review'
  | 'Exceptions Flagged'
  | 'Finalized';

export type ReconciliationExceptionType =
  | 'Unmatched'
  | 'Duplicate'
  | 'Missing'
  | 'Disputed'
  | 'Amount Mismatch';

export interface ReconciliationExceptionEntry {
  id: string;
  exceptionType: ReconciliationExceptionType;
  paymentId?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  expectedPaise: number;
  observedPaise: number;
  referenceText?: string;
  notes: string;
  resolutionStatus: 'Open' | 'Resolved' | 'Escalated';
  resolutionNotes?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  flaggedByUid: string;
  flaggedByName: string;
  flaggedAt: string;
}

export interface PaymentReconciliationRecord {
  id: string;
  reconciliationCode: string; // REC-2026-0001
  branchId: string;
  reconciliationDate: string; // YYYY-MM-DD
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  paymentMethod: PaymentReconciliationMethod;
  status: PaymentReconciliationStatus;
  immutableFinalized: boolean;
  manualEntryOnlyNotice: true;
  systemRecordedCount: number;
  systemGrossPaise: number;
  systemRefundsPaise: number;
  systemNetPaise: number;
  enteredSettlementPaise: number;
  discrepancyPaise: number;
  settlementReference?: string;
  reconciliationNotes: string;
  flaggedPaymentIds: string[];
  exceptions: ReconciliationExceptionEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  finalizedByUid?: string;
  finalizedByName?: string;
  finalizedAt?: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export type ReceivableFollowUpChannel = 'Phone Call' | 'SMS' | 'In-Person Counter' | 'Written Notice';

export interface ReceivableFollowUpRecord {
  id: string;
  followUpCode: string; // RFU-2026-0001
  branchId: string;
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  outstandingAtFollowUpPaise: number;
  channel: ReceivableFollowUpChannel;
  outcome: string;
  promisedPayDate?: string;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  recordedAt: string;
  idempotencyKey?: string;
}

export type FinancialAdjustmentTargetType =
  | 'Invoice'
  | 'Payment'
  | 'Refund'
  | 'Expense'
  | 'SupplierPayment'
  | 'CashSessionVariance';

export type FinancialAdjustmentActionType =
  | 'Reversal Entry'
  | 'Correction Entry'
  | 'Write-Off Authorization'
  | 'Variance Clearance Note'
  | 'Settlement Adjustment';

export interface FinancialAdjustmentRecord {
  id: string;
  adjustmentCode: string; // ADJ-2026-0001
  branchId: string;
  targetType: FinancialAdjustmentTargetType;
  targetId: string;
  targetReference: string;
  actionType: FinancialAdjustmentActionType;
  amountDeltaPaise: number;
  reason: string;
  supportingReference?: string;
  preservesOriginalRecordNotice: true;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: StaffRole;
  approvedByUid: string;
  approvedByName: string;
  approvedByRole: StaffRole;
  createdAt: string;
  idempotencyKey?: string;
}

export interface ReceivableInvoiceSummary {
  invoiceId: string;
  invoiceNumber: string;
  branchId: string;
  patientId: string;
  maskedPatientLabel: string;
  date: string;
  paymentStatus: PaymentStatus;
  grandTotalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  followUpCount: number;
  lastFollowUpAt?: string;
}

export interface SupplierPayableSummary {
  supplierId: string;
  supplierName: string;
  branchId: string;
  totalPurchasesPaise: number;
  totalInvoicedPaise: number;
  approvedReturnsCreditPaise: number;
  totalPaidPaise: number;
  procurementExpensesPaise: number;
  outstandingPayablePaise: number;
  openInvoicesCount: number;
  unverifiedPaymentsCount: number;
}

export interface MonthlyFinancialTrendPoint {
  monthKey: string; // YYYY-MM
  grossCollectionsPaise: number;
  approvedRefundsPaise: number;
  netCollectionsPaise: number;
  approvedExpensesPaise: number;
  netCashVariancePaise: number;
}

export interface FinancialOperationsReportSummary {
  branchScope: string;
  startDate?: string;
  endDate?: string;
  collectionsByMethodPaise: Record<PaymentReconciliationMethod, number>;
  grossCollectionsPaise: number;
  approvedRefundsPaise: number;
  totalDiscountsPaise: number;
  netCollectionsPaise: number;
  dailyCashSurplusPaise: number;
  dailyCashShortagePaise: number;
  netCashVariancePaise: number;
  openCashSessionsCount: number;
  pendingVarianceReviewCount: number;
  outstandingReceivablesPaise: number;
  openReceivableInvoicesCount: number;
  supplierPayablesPaise: number;
  supplierPaymentsMadePaise: number;
  approvedPurchaseReturnsPaise: number;
  approvedExpensesPaise: number;
  paidPayrollPaise: number;
  procurementPoCommittedPaise: number;
  monthlyTrends: MonthlyFinancialTrendPoint[];
  isProfitStatement: false;
}

// ============================================================================
// Phase 68: Clinic HR, Payroll & Staff Compensation Management
// ============================================================================

export type CompensationComponentCategory =
  | 'Basic'
  | 'Allowance'
  | 'Incentive'
  | 'Bonus'
  | 'Deduction'
  | 'Other Authorized';

export interface CompensationComponentItem {
  id: string;
  label: string;
  category: CompensationComponentCategory;
  amountPaise: number;
  notes?: string;
}

export interface StaffCompensationStructure {
  id: string;
  structureCode: string; // e.g. CMP-2026-0001
  staffId: string;
  employeeId: string;
  staffName: string;
  branchId: string;
  department: string;
  employmentCategory: EmploymentCategory;
  effectiveFrom: string; // YYYY-MM-DD
  versionNumber: number;
  status: 'Active' | 'Superseded';
  components: CompensationComponentItem[];
  basicPaise: number;
  allowancesPaise: number;
  incentivesPaise: number;
  bonusesPaise: number;
  otherEarningsPaise: number;
  grossMonthlyPaise: number;
  authorizedDeductionsPaise: number;
  netMonthlyEstimatePaise: number;
  revisionReason: string;
  supersedesStructureId?: string;
  supersededAt?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  noStatutoryTaxClaimNotice: true;
  idempotencyKey?: string;
}

export interface PayrollPolicyConfig {
  id: string;
  branchId: string;
  standardWorkingDaysPerMonth: number;
  halfDayWeight: number; // e.g. 0.5
  paidLeaveTypes: LeaveType[];
  unpaidLeaveTypes: LeaveType[];
  deductUnverifiedAttendance: false;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export type PayrollPeriodStatus = 'Open' | 'Processing' | 'Closed';

export interface PayrollPeriodRecord {
  id: string;
  periodCode: string; // PRD-2026-12
  branchId: string;
  periodLabel: string;
  salaryPeriod: string; // YYYY-MM
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  policyId: string;
  standardWorkingDays: number;
  status: PayrollPeriodStatus;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export interface PayrollAttendanceSummary {
  totalCalendarDays: number;
  standardWorkingDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  missingAttendanceDays: number;
  conflictingAttendanceDays: number;
  unverifiedAttendanceDays: number;
  payableDays: number;
  exceptionFlags: string[];
  originalAttendanceModified: false;
}

export type PayrollRunStatus = 'Draft' | 'Under Review' | 'Approved' | 'Paid' | 'Cancelled';

export interface PayrollApprovalHistoryEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  action:
    | 'Created'
    | 'Recalculated'
    | 'Submitted for Review'
    | 'Approved'
    | 'Returned for Revision'
    | 'Correction Added'
    | 'Payment Recorded'
    | 'Cancelled';
  remarks: string;
  previousStatus?: PayrollRunStatus;
  nextStatus: PayrollRunStatus;
}

export interface PayrollLineBreakdownItem {
  label: string;
  category: CompensationComponentCategory;
  amountPaise: number;
}

export interface PayrollRunRecord {
  id: string;
  payrollRunCode: string; // PAYRUN-2026-0001
  periodId: string;
  periodCode: string;
  salaryPeriod: string;
  branchId: string;
  staffId: string;
  staffUid?: string;
  employeeId: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  designation: string;
  employmentCategory: EmploymentCategory;
  compensationStructureId: string;
  compensationVersion: number;
  attendanceSummary: PayrollAttendanceSummary;
  earningsBreakdown: PayrollLineBreakdownItem[];
  deductionsBreakdown: PayrollLineBreakdownItem[];
  baseEarningsPaise: number;
  proRatedEarningsPaise: number;
  bonusAndIncentivePaise: number;
  grossEarningsPaise: number;
  authorizedDeductionsPaise: number;
  unpaidLeaveDeductionPaise: number;
  manualAdjustmentDeltaPaise: number;
  totalDeductionsPaise: number;
  netPayablePaise: number;
  paidAmountPaise: number;
  remainingPayablePaise: number;
  status: PayrollRunStatus;
  immutableApproved: boolean;
  preparedByUid: string;
  preparedByName: string;
  submittedByUid?: string;
  submittedByName?: string;
  submittedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalRemarks?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  approvalHistory: PayrollApprovalHistoryEntry[];
  payslipId?: string;
  linkedSalaryPaymentIds: string[];
  noStatutoryTaxClaimNotice: true;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type PayrollCorrectionType =
  | 'Adjustment Credit'
  | 'Adjustment Deduction'
  | 'Attendance Re-sync Note'
  | 'Reversal';

export interface PayrollCorrectionRecord {
  id: string;
  correctionCode: string; // PRC-2026-0001
  payrollRunId: string;
  payrollRunCode: string;
  periodId: string;
  branchId: string;
  staffId: string;
  employeeId: string;
  staffName: string;
  correctionType: PayrollCorrectionType;
  deltaPaise: number;
  reason: string;
  preservesApprovedSnapshotNotice: true;
  requestedByUid: string;
  requestedByName: string;
  approvedByUid: string;
  approvedByName: string;
  createdAt: string;
  idempotencyKey?: string;
}

export interface EmployeePayslipRecord {
  id: string;
  payslipCode: string; // PSL-2026-0001
  payrollRunId: string;
  payrollRunCode: string;
  periodId: string;
  salaryPeriod: string;
  branchId: string;
  staffId: string;
  employeeUid: string;
  employeeId: string;
  staffName: string;
  department: string;
  designation: string;
  earningsBreakdown: PayrollLineBreakdownItem[];
  deductionsBreakdown: PayrollLineBreakdownItem[];
  grossEarningsPaise: number;
  totalDeductionsPaise: number;
  netPayablePaise: number;
  paidAmountPaise: number;
  paymentStatus: 'Unpaid' | 'Partially Paid' | 'Paid';
  storageObjectKey: string;
  storageProvider: DocumentStorageProvider;
  sha256Checksum: string;
  digitalSignatureClaimed: false;
  generatedByUid: string;
  generatedByName: string;
  generatedAt: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export interface HrDepartmentPayrollSummary {
  department: string;
  staffCount: number;
  grossEarningsPaise: number;
  netPayablePaise: number;
  paidAmountPaise: number;
}

export interface HrPayrollDashboardSummary {
  branchScope: string;
  activeStaffCount: number;
  payrollPeriodsCount: number;
  pendingApprovalCount: number;
  pendingApprovalPaise: number;
  approvedUnpaidCount: number;
  approvedUnpaidPaise: number;
  paidPayrollCount: number;
  paidPayrollPaise: number;
  attendanceExceptionCount: number;
  leaveSummary: {
    pendingCount: number;
    approvedPaidCount: number;
    approvedUnpaidCount: number;
  };
  departmentExpenditure: HrDepartmentPayrollSummary[];
  compensationRevisionsCount: number;
}

// ============================================================================
// Phase 69: Clinic IT Infrastructure, Devices & Software License Management
// ============================================================================

export type ItDeviceCategory =
  | 'Desktop / Laptop'
  | 'Printer / Scanner'
  | 'Network Equipment'
  | 'Power Backup / UPS'
  | 'CCTV & Access Control'
  | 'Tablet & Mobile'
  | 'Other IT Equipment';

export type ItAssetCondition = 'Excellent' | 'Good' | 'Fair' | 'Needs Attention' | 'Damaged';

export interface ItWarrantyRenewalHistoryEntry {
  id: string;
  previousWarrantyEndDate: string;
  newWarrantyEndDate: string;
  providerName: string;
  costPaise: number;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
}

export type SoftwareLicenseType =
  | 'Subscription'
  | 'Perpetual'
  | 'Device-Locked'
  | 'Concurrent Seat'
  | 'Cloud SaaS'
  | 'Antivirus / Security'
  | 'OS / Productivity';

export type SoftwareLicenseRenewalStatus =
  | 'Active'
  | 'Expiring Soon'
  | 'Expired'
  | 'Renewed'
  | 'Cancelled';

export type SoftwareLicenseVerificationStatus =
  | 'Pending Admin Verification'
  | 'Verified'
  | 'Needs Review';

export interface SoftwareLicenseRenewalHistoryEntry {
  id: string;
  previousExpiryDate: string;
  newExpiryDate: string;
  previousPermittedSeats: number;
  newPermittedSeats: number;
  renewalCostPaise: number;
  vendorReferenceNumber?: string;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: string;
}

export interface ItRenewalAcknowledgementEntry {
  id: string;
  acknowledgedByUid: string;
  acknowledgedByName: string;
  acknowledgedAt: string;
  statusAtAck: string;
  notes: string;
}

export interface SoftwareLicenseRecord {
  id: string;
  licenseCode: string; // LIC-2026-0001
  softwareName: string;
  vendorName: string;
  licenseType: SoftwareLicenseType;
  maskedLicenseKey: string; // Always masked (e.g. ****-****-****-9A2F) or '[RESTRICTED]' for non-IT roles
  keyFingerprintSha256?: string; // SHA-256 fingerprint for admin verification without plaintext storage
  vaultStorageReference?: string; // Optional non-secret vault pointer (e.g. "IT Locker B / Portal Ref")
  permittedSeats: number;
  usedSeats?: number;
  assignedAssetIds: string[];
  assignedAssetCodes: string[];
  assignedDepartments: string[];
  branchId: string;
  startDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  renewalStatus: SoftwareLicenseRenewalStatus;
  verificationStatus: SoftwareLicenseVerificationStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  renewalCostPaise: number;
  renewalHistory: SoftwareLicenseRenewalHistoryEntry[];
  acknowledgementHistory: ItRenewalAcknowledgementEntry[];
  notes?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export interface ItGovernancePolicyConfig {
  id: string; // policy_branch-main
  branchId: string;
  reminderIntervalsDays: number[]; // e.g. [60, 30, 14, 7]
  defaultTicketSlaHours: number;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export type ItSupportTicketCategory =
  | 'Hardware & Workstation'
  | 'Printer & Peripheral'
  | 'Network & Wi-Fi'
  | 'Power & UPS'
  | 'CCTV & Access Control'
  | 'Software & License'
  | 'Clinic Terminal Access'
  | 'Other IT Issue';

export type ItSupportTicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type ItSupportTicketStatus =
  | 'Open'
  | 'Assigned'
  | 'In Progress'
  | 'Waiting'
  | 'Resolved'
  | 'Closed';

export interface ItSupportStatusHistoryEntry {
  id: string;
  status: ItSupportTicketStatus;
  changedByUid: string;
  changedByName: string;
  changedByRole: StaffRole;
  changedAt: string;
  note?: string;
}

export interface ItSupportWorkNote {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  createdAt: string;
  note: string;
}

export interface ItSupportTicketRecord {
  id: string;
  ticketCode: string; // ITS-2026-0001
  category: ItSupportTicketCategory;
  priority: ItSupportTicketPriority;
  subject: string;
  description: string;
  branchId: string;
  department: string;
  linkedAssetId?: string;
  linkedAssetCode?: string;
  linkedAssetName?: string;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  assignedToUid?: string;
  assignedToName?: string;
  status: ItSupportTicketStatus;
  slaDueAt: string;
  statusHistory: ItSupportStatusHistoryEntry[];
  internalWorkNotes: ItSupportWorkNote[];
  resolutionDetails?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedAt?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type ItDeviceAssignmentStatus = 'Active' | 'Returned' | 'Transferred';

export interface ItDeviceTransferHistoryEntry {
  id: string;
  fromStaffUid?: string;
  fromStaffName: string;
  toStaffUid?: string;
  toStaffName: string;
  fromBranchId: string;
  toBranchId: string;
  fromDepartment: string;
  toDepartment: string;
  reason: string;
  transferredByUid: string;
  transferredByName: string;
  transferredAt: string;
}

export interface ItDeviceAssignmentRecord {
  id: string;
  assignmentCode: string; // ASN-2026-0001
  assetId: string;
  assetCode: string;
  assetName: string;
  itDeviceCategory?: ItDeviceCategory;
  branchId: string;
  department: string;
  assignedToStaffId: string;
  assignedToUid?: string;
  assignedToName: string;
  assignedDate: string; // YYYY-MM-DD
  expectedReturnDate?: string; // YYYY-MM-DD
  conditionAtIssue: ItAssetCondition;
  assignmentNotes?: string;
  status: ItDeviceAssignmentStatus;
  returnedDate?: string;
  conditionAtReturn?: ItAssetCondition;
  returnNotes?: string;
  returnReceivedByUid?: string;
  returnReceivedByName?: string;
  previousAssignmentId?: string;
  transferredToAssignmentId?: string;
  transferHistory: ItDeviceTransferHistoryEntry[];
  assignedByUid: string;
  assignedByName: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export interface ItReminderDispatchLog {
  id: string;
  dedupKey: string;
  targetType: 'Warranty' | 'License';
  targetId: string;
  targetCode: string;
  branchId: string;
  thresholdDays: number;
  expiryDate: string;
  dispatchedByUid: string;
  dispatchedAt: string;
}

export interface ItInfrastructureDashboardSummary {
  branchScope: string;
  totalItAssets: number;
  assignedDevicesCount: number;
  availableDevicesCount: number;
  maintenanceOrOutOfServiceCount: number;
  byBranch: Array<{ branchId: string; count: number }>;
  byCategory: Array<{ category: string; count: number }>;
  openTicketsCount: number;
  overdueTicketsCount: number;
  byTicketStatus: Record<ItSupportTicketStatus, number>;
  upcomingWarrantyExpiriesCount: number;
  expiredWarrantyCount: number;
  upcomingLicenseRenewalsCount: number;
  expiredLicensesReviewCount: number;
  totalSoftwareLicenses?: number;
  openSupportTickets?: number;
  activeDeviceAssignments?: number;
}

// ==========================================
// Phase 70 — Security Operations & Incidents
// ==========================================

export type SecurityEventType =
  | 'auth_login_success'
  | 'auth_login_failed'
  | 'account_activated'
  | 'account_suspended'
  | 'account_deactivated'
  | 'role_permission_changed'
  | 'branch_access_changed'
  | 'unauthorized_access_attempt'
  | 'sensitive_setting_changed'
  | 'repeated_failed_auth'
  | 'session_terminated'
  | 'security_account_action'
  | 'suspicious_activity_flagged'
  | 'incident_status_changed';

export type SecurityEventSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export type SecurityEventOutcome = 'Success' | 'Denied' | 'Failed' | 'Flagged';

export interface SecurityEventRecord {
  id: string; // sec_evt_...
  eventCode: string; // SEC-2026-0001
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  actorUid: string;
  actorName: string;
  actorRole?: StaffRole;
  targetUid?: string;
  targetName?: string;
  branchId?: string;
  timestamp: string; // ISO-8601
  safeDescription: string;
  outcome: SecurityEventOutcome;
  sourceModule: string; // 'auth', 'staff', 'billing', 'adminSettings', etc.
  correlationId?: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export type SuspiciousActivityRuleType =
  | 'failed_logins'
  | 'permission_denials'
  | 'role_branch_changes'
  | 'sensitive_settings'
  | 'rapid_actions';

export interface SuspiciousActivityRule {
  id: string;
  name: string;
  ruleType: SuspiciousActivityRuleType;
  threshold: number;
  windowMinutes: number;
  severity: SecurityEventSeverity;
  enabled: boolean;
  description: string;
}

export type SuspiciousDetectionStatus =
  | 'Detected'
  | 'Reviewed'
  | 'Escalated_To_Incident'
  | 'Dismissed_False_Positive';

export interface SuspiciousActivityDetection {
  id: string; // det_...
  detectionCode: string; // DET-2026-0001
  ruleId: string;
  ruleName: string;
  severity: SecurityEventSeverity;
  targetActorUid?: string;
  targetActorName?: string;
  branchId?: string;
  triggeredAt: string;
  eventCount: number;
  reason: string;
  relatedEventIds: string[];
  status: SuspiciousDetectionStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  escalatedIncidentId?: string;
}

export type SecurityIncidentCategory =
  | 'Unauthorized Access Attempt'
  | 'Credential / Authentication Abuse'
  | 'Privilege Escalation'
  | 'Data Privacy / PII Concern'
  | 'Malware / System Tampering'
  | 'Policy Violation'
  | 'Other Incident';

export type SecurityIncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type SecurityIncidentStatus =
  | 'Open'
  | 'Investigating'
  | 'Contained'
  | 'Resolved'
  | 'Closed';

export interface SecurityIncidentStatusEntry {
  id: string;
  status: SecurityIncidentStatus;
  changedByUid: string;
  changedByName: string;
  changedAt: string;
  note?: string;
}

export interface SecurityIncidentNote {
  id: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
  note: string;
}

export interface SecurityIncidentRecord {
  id: string; // inc_...
  incidentCode: string; // INC-2026-0001
  title: string;
  category: SecurityIncidentCategory;
  severity: SecurityIncidentSeverity;
  status: SecurityIncidentStatus;
  branchId?: string;
  description: string;
  containmentSummary?: string;
  assignedOwnerUid: string;
  assignedOwnerName: string;
  reportedByUid: string;
  reportedByName: string;
  linkedEventIds: string[];
  linkedDetectionId?: string;
  statusHistory: SecurityIncidentStatusEntry[];
  investigationNotes: SecurityIncidentNote[];
  correctiveActions: string[];
  resolvedAt?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type StaffAccessReviewStatus =
  | 'Confirmed'
  | 'Change Required'
  | 'Suspended / Pending Admin Action';

export interface StaffAccessReviewItem {
  staffId: string;
  staffUid: string;
  staffName: string;
  email: string;
  designation: string;
  role: StaffRole;
  branchId: string;
  branchIds: string[];
  capabilities: {
    itAuthorized?: boolean;
    labAuthorized?: boolean;
    clinicalAuditorAuthorized?: boolean;
    privacyAuthorized?: boolean;
  };
  currentAccountStatus: string;
  reviewDecision: StaffAccessReviewStatus;
  reviewNotes?: string;
  actionRequiredDetails?: string;
  reviewedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
}

export type StaffAccessReviewCycleStatus = 'Draft' | 'In Progress' | 'Completed';

export interface StaffAccessReviewCycleRecord {
  id: string; // rev_cycle_...
  cycleCode: string; // ACC-REV-2026-Q1
  title: string;
  period: string; // '2026-Q1'
  branchId: string; // branch ID or 'all'
  initiatedByUid: string;
  initiatedByName: string;
  status: StaffAccessReviewCycleStatus;
  totalStaffCount: number;
  reviewedCount: number;
  confirmedCount: number;
  changesRequiredCount: number;
  actionPendingCount: number;
  items: StaffAccessReviewItem[];
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityOperationsDashboardSummary {
  branchScope: string;
  totalEventsCount: number;
  eventsBySeverity: Record<SecurityEventSeverity, number>;
  recentFailedOrDeniedCount: number;
  openIncidentsCount: number;
  incidentsByStatus: Record<SecurityIncidentStatus, number>;
  activeSuspiciousDetectionsCount: number;
  pendingAccessReviewsCount: number;
  recentPermissionChangesCount: number;
}

// --- Phase 71: Clinic Data Privacy, Patient Consent & Data Protection Management ---

export interface PatientPrivacyPreferenceVersion {
  version: number;
  effectiveDate: string;
  recordedAt: string;
  actorUid: string;
  actorName: string;
  actorType: 'Patient' | 'Staff';
  actorRole?: StaffRole;
  source: PrivacyPreferenceUpdateSource;
  reason?: string;
  communicationChannels: {
    inAppPortal: boolean;
    smsUpdates: boolean;
    emailUpdates: boolean;
    phoneOutreach: boolean;
  };
  portalFeatures: {
    digitalLabReports: boolean;
    telemedicineEnabled: boolean;
    patientFeedbackEnabled: boolean;
    appointmentHistoryExport: boolean;
  };
  externalProviderSharing: boolean;
}

export interface PatientPrivacyPreferences {
  id: string;
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  branchId: string;
  currentVersion: number;
  effectiveDate: string;
  source: PrivacyPreferenceUpdateSource;
  reason?: string;
  communicationChannels: {
    inAppPortal: boolean;
    smsUpdates: boolean;
    emailUpdates: boolean;
    phoneOutreach: boolean;
  };
  portalFeatures: {
    digitalLabReports: boolean;
    telemedicineEnabled: boolean;
    patientFeedbackEnabled: boolean;
    appointmentHistoryExport: boolean;
  };
  externalProviderSharing: boolean;
  accountSecurityAlertsLocked: true;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  updatedByRole: 'Patient' | StaffRole;
  history: PatientPrivacyPreferenceVersion[];
}

export type PatientDataRequestType =
  | 'record_copy'
  | 'demographic_correction'
  | 'data_categories_review'
  | 'clinical_correction_clarification'
  | 'restriction_or_deletion';

export type PatientDataRequestStatus =
  | 'Submitted'
  | 'Identity Verification Pending'
  | 'Under Review'
  | 'Approved'
  | 'Partially Approved'
  | 'Rejected'
  | 'Fulfilled'
  | 'Closed';

export type IdentityVerificationStatus =
  | 'Pending Verification'
  | 'Verified In-Person'
  | 'Verified Portal Session'
  | 'Verification Failed';

export interface DataRequestDecisionHistoryEntry {
  id: string;
  timestamp: string;
  previousStatus: 'New' | PatientDataRequestStatus;
  newStatus: PatientDataRequestStatus;
  actorUid: string;
  actorName: string;
  actorRole: 'Patient' | StaffRole;
  note: string;
  identityVerificationStatus?: IdentityVerificationStatus;
}

export interface PatientDataAccessRequest {
  id: string;
  requestCode: string; // DAR-2026-0001
  patientUid: string;
  patientDocId: string;
  patientCode?: string;
  patientLabel: string;
  branchId: string;
  requestType: PatientDataRequestType;
  requestedCategories: string[];
  description: string;
  status: PatientDataRequestStatus;
  identityVerificationStatus: IdentityVerificationStatus;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  submittedAt: string;
  targetDeadlineDate: string;
  reviewNotes?: string;
  decisionReason?: string;
  requiresDoctorClinicalAmendment?: boolean;
  doctorAmendmentRefId?: string;
  fulfillmentReference?: string;
  fulfilledAt?: string;
  fulfilledByUid?: string;
  fulfilledByName?: string;
  decisionHistory: DataRequestDecisionHistoryEntry[];
  updatedAt: string;
}

export type DisclosurePurpose =
  | 'Patient Access Request'
  | 'External Specialist Referral'
  | 'Insurance / TPA Claim (With Consent)'
  | 'Diagnostic / Lab Continuity'
  | 'Legal / Regulatory Subpoena'
  | 'Emergency Continuity of Care';

export type DisclosureRecipientCategory =
  | 'Patient'
  | 'Authorized Representative'
  | 'External Clinic / Hospital'
  | 'Diagnostic Laboratory'
  | 'Insurer / TPA'
  | 'Public Health / Legal Authority';

export type DisclosureApprovalStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Disclosed'
  | 'Cancelled';

export interface DisclosureAuditEntry {
  id: string;
  timestamp: string;
  status: DisclosureApprovalStatus;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  note: string;
}

export interface DataExportDisclosureRecord {
  id: string;
  disclosureCode: string; // DSC-2026-0001
  patientDocId: string;
  patientCode?: string;
  patientUid?: string;
  branchId: string;
  dataCategoriesShared: string[];
  disclosurePurpose: DisclosurePurpose;
  authorizedRequesterName: string;
  authorizedRequesterUid?: string;
  recipientCategory: DisclosureRecipientCategory;
  recipientLabel: string;
  consentOrLegalBasisRef: string;
  linkedDataRequestId?: string;
  privateFileKey?: string;
  approvalStatus: DisclosureApprovalStatus;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  disclosedAt?: string;
  responsibleStaffUid: string;
  responsibleStaffName: string;
  notes?: string;
  history: DisclosureAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type RetentionRecordCategory =
  | 'Consultations & Clinical Notes'
  | 'Prescriptions & Pharmacy'
  | 'Lab & Diagnostic Reports'
  | 'Billing & Financial Invoices'
  | 'Patient Consent & Privacy Logs'
  | 'External Medical Records'
  | 'Security & Audit Logs';

export type RetentionLegalReviewStatus =
  | 'Pending Qualified Legal Review'
  | 'Reviewed - Clinic Legal Counsel'
  | 'Needs Review';

export interface RetentionPolicyVersionEntry {
  version: number;
  retentionPeriodDays: number;
  legalReviewStatus: RetentionLegalReviewStatus;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  changeReason: string;
}

export interface DataRetentionPolicyRecord {
  id: string;
  policyCode: string; // RET-POL-001
  policyName: string;
  recordCategory: RetentionRecordCategory;
  branchId: string; // 'all' or branch ID
  retentionPeriodDays: number;
  legalReviewStatus: RetentionLegalReviewStatus;
  effectiveDate: string;
  nextReviewDate: string;
  noAutoDeletionNotice: true;
  notes?: string;
  currentVersion: number;
  versionHistory: RetentionPolicyVersionEntry[];
  createdAt: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export type RetentionHoldType = 'Legal Hold' | 'Clinical Hold' | 'Audit Hold';
export type RetentionHoldStatus = 'Active' | 'Released';

export interface RetentionHoldRecord {
  id: string;
  holdCode: string; // HLD-2026-0001
  branchId: string;
  recordCategory: RetentionRecordCategory;
  targetRecordId: string;
  patientDocId?: string;
  patientCode?: string;
  holdType: RetentionHoldType;
  status: RetentionHoldStatus;
  reason: string;
  placedByUid: string;
  placedByName: string;
  placedAt: string;
  releasedByUid?: string;
  releasedByName?: string;
  releasedAt?: string;
  releaseReason?: string;
  updatedAt: string;
}

export type RetentionReviewOutcome =
  | 'Retain Active'
  | 'Archive (Non-Destructive)'
  | 'Hold Applied'
  | 'Deferred Pending Legal Counsel';

export interface RetentionReviewDecisionRecord {
  id: string;
  reviewCode: string; // RRV-2026-0001
  policyId: string;
  policyName: string;
  recordCategory: RetentionRecordCategory;
  targetRecordId: string;
  patientDocId?: string;
  branchId: string;
  outcome: RetentionReviewOutcome;
  rationale: string;
  reviewedByUid: string;
  reviewedByName: string;
  reviewedAt: string;
  blockedByHoldId?: string;
}

export type PrivacyIncidentCategory =
  | 'Suspected Unauthorized Disclosure'
  | 'Accidental Exposure'
  | 'Wrong Recipient or Branch'
  | 'Lost or Improperly Handled Document'
  | 'Unauthorized Patient Record Access'
  | 'Privacy Account Compromise';

export type PrivacyIncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type PrivacyIncidentStatus =
  | 'Reported'
  | 'Triaged'
  | 'Containment Active'
  | 'Investigating'
  | 'Resolved'
  | 'Closed';

export interface PrivacyIncidentHistoryEntry {
  id: string;
  status: PrivacyIncidentStatus;
  changedByUid: string;
  changedByName: string;
  changedAt: string;
  note?: string;
}

export interface PrivacyIncidentNote {
  id: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
  note: string;
}

export interface PrivacyIncidentRecord {
  id: string;
  incidentCode: string; // PRV-INC-2026-0001
  title: string;
  category: PrivacyIncidentCategory;
  severity: PrivacyIncidentSeverity;
  status: PrivacyIncidentStatus;
  branchId: string;
  safeSummary: string;
  affectedRecordRefs: string[];
  discoveryTimestamp: string;
  reportingTimestamp: string;
  reportedByUid: string;
  reportedByName: string;
  assignedPrivacyReviewerUid?: string;
  assignedPrivacyReviewerName?: string;
  linkedSecurityIncidentId?: string;
  containmentActions: string[];
  investigationNotes: PrivacyIncidentNote[];
  correctiveActions: string[];
  noAutoRegulatoryNotificationNotice: true;
  closureSummary?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  statusHistory: PrivacyIncidentHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DataPrivacyDashboardSummary {
  branchScope: string;
  consentsRequiringReviewCount: number;
  activeGrantedConsentsCount: number;
  withdrawnConsentsCount: number;
  pendingDataRequestsCount: number;
  overdueDataRequestsCount: number;
  pendingDisclosureApprovalsCount: number;
  totalDisclosuresCount: number;
  retentionPoliciesPendingLegalReviewCount: number;
  activeRetentionHoldsCount: number;
  retentionReviewsDueCount: number;
  openPrivacyIncidentsCount: number;
  highOrCriticalPrivacyIncidentsCount: number;
}

// ============================================================================
// Phase 72: Clinic Business Intelligence, Advanced Analytics & Decision Support
// ============================================================================

export type BiDomainId =
  | 'executive'
  | 'financial'
  | 'pharmacy'
  | 'operations'
  | 'hrWorkforce'
  | 'quality'
  | 'branchComparison'
  | 'reportBuilder';

export type BiTrendInterval = 'daily' | 'weekly' | 'monthly';

export interface BiActorContext {
  uid?: string;
  id?: string;
  name?: string;
  role?: StaffRole | 'Patient';
  branchId?: string;
  branchIds?: string[];
  status?: AccountStatus;
  employmentStatus?: EmploymentStatus;
  isPatientSession?: boolean;
}

export interface BiDateRangeResult {
  startDate: string;
  endDate: string;
  daysCount: number;
  clampedToMaxRange: boolean;
  label: string;
}

export interface BiQueryScope {
  startDate: string;
  endDate: string;
  interval: BiTrendInterval;
  branchScope: string; // 'ALL' (resolved to authorized branches) or specific branchId
  todayStr?: string;
}

export interface BiDataset {
  branches: ClinicBranch[];
  patients: Patient[];
  appointments: Appointment[];
  consultations: Consultation[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  expenses: Expense[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  purchaseReceipts: PurchaseReceipt[];
  purchaseInvoices: PurchaseInvoice[];
  supplierPayments: SupplierPayment[];
  medicines: Medicine[];
  medicineBatches: MedicineBatch[];
  dispensingRecords: DispensingRecord[];
  cashRegisterSessions?: CashRegisterSession[];
  financialAdjustments?: FinancialAdjustmentRecord[];
  staff?: StaffMember[];
  attendanceRecords?: StaffAttendanceRecord[];
  leaveRequests?: StaffLeaveRequest[];
  dutySchedules?: StaffDutySchedule[];
  payrollRuns?: PayrollRunRecord[];
  salaryPayments?: SalaryPayment[];
  workflowTasks?: ClinicWorkflowTask[];
  followUps?: FollowUpRecommendation[];
  diagnosticOrders?: DiagnosticOrder[];
  diagnosticResults?: DiagnosticResultRecord[];
  diagnosticQcRecords?: DiagnosticQcRecord[];
  imagingOrders?: ImagingOrder[];
  imagingReports?: ImagingReportRecord[];
  patientFeedback?: PatientFeedbackRecord[];
  patientComplaints?: PatientComplaintRecord[];
  qualityIndicators?: QualityIndicatorConfig[];
  qualityIndicatorResults?: QualityIndicatorResultSnapshot[];
  clinicalSafetyObservations?: ClinicalSafetyObservationRecord[];
  safetyInvestigations?: SafetyInvestigationCase[];
  emergencyIncidents?: EmergencyIncidentRecord[];
  ipcIncidents?: InfectionControlIncidentRecord[];
  ipcHandHygieneObservations?: HandHygieneObservationRecord[];
  ipcAudits?: InfectionControlAuditRecord[];
  maintenanceRequests?: MaintenanceRequestRecord[];
  workOrders?: WorkOrderRecord[];
  wasteCollections?: WasteCollectionRecord[];
  wasteExceptions?: WasteComplianceExceptionRecord[];
  clinicResources?: ClinicResource[];
  resourceBookings?: ResourceBooking[];
  visitClosures?: VisitClosureRecord[];
}

export interface ExecutiveBiSummary {
  scope: {
    startDate: string;
    endDate: string;
    clampedToMaxRange: boolean;
    authorizedBranchIds: string[];
    selectedBranchIds: string[];
  };
  readOnlyConsolidatedNotice: true;
  noAiClinicalDecisionNotice: true;
  zeroPatientPiiNotice: true;
  financialAccessRestricted: boolean;
  // Clinical & Appointment aggregates
  visitsAndConsultationsCount: number;
  uniquePatientsSeenCount: number;
  appointmentBookingsCount: number;
  appointmentCompletedCount: number;
  appointmentCancellationsCount: number;
  appointmentNoShowsCount: number;
  newPatientRegistrationsCount: number;
  // Pharmacy & Lab/Radiology volumes
  pharmacySalesPaise: number | null;
  pharmacyUnitsDispensed: number;
  labOrdersCount: number;
  labResultsVerifiedCount: number;
  radiologyOrdersCount: number;
  radiologyReportsVerifiedCount: number;
  // Financial & Accounting aggregates (null when actor lacks financial view)
  consultationBilledPaise: number | null;
  serviceBilledPaise: number | null;
  totalBilledPaise: number | null;
  grossCollectedPaise: number | null;
  approvedRefundsPaise: number | null;
  netCollectedPaise: number | null;
  patientReceivablesPaise: number | null;
  supplierPayablesPaise: number | null;
  approvedOpexPaise: number | null;
  pendingOpexPaise: number | null;
  cashSessionsCount: number | null;
  cashNetVariancePaise: number | null;
  flaggedCashVarianceCount: number | null;
  notProfitStatementNotice: true;
  // Staff, Quality & Operations aggregates
  activeStaffCount: number;
  attendanceLogsCount: number;
  pendingLeaveRequestsCount: number;
  feedbackSubmissionsCount: number;
  averageFeedbackRating: number | null;
  qualityTargetsMetPct: number | null;
  openOperationalTasksCount: number;
  unresolvedIncidentsCount: number;
  incompleteSignals: string[];
}

export interface FinancialBiTrendPoint {
  bucketKey: string;
  label: string;
  billedPaise: number;
  grossCollectedPaise: number;
  approvedRefundsPaise: number;
  netCollectedPaise: number;
  approvedOpexPaise: number;
  cashVariancePaise: number;
}

export interface FinancialBranchBreakdownRow {
  branchId: string;
  branchName: string;
  billedPaise: number;
  grossCollectedPaise: number;
  approvedRefundsPaise: number;
  netCollectedPaise: number;
  patientReceivablesPaise: number;
  approvedOpexPaise: number;
  cashVariancePaise: number;
}

export interface FinancialPerformanceBiAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    interval: BiTrendInterval;
    selectedBranchIds: string[];
  };
  isProfitStatement: false;
  accountingBasisDisclaimer: string;
  payrollCostIncluded: boolean;
  grossBilledPaise: number;
  grossCollectedPaise: number;
  approvedRefundsPaise: number;
  netCollectedPaise: number;
  patientReceivablesPaise: number;
  supplierPayablesPaise: number;
  supplierPaymentsPaise: number;
  approvedOpexPaise: number;
  pendingOpexPaise: number;
  paidPayrollPaise: number | null;
  trends: FinancialBiTrendPoint[];
  branchBreakdown: FinancialBranchBreakdownRow[];
  serviceCategoryBreakdown: Array<{
    category: string;
    collectedPaise: number;
    percent: number;
  }>;
  paymentMethodDistribution: Array<{
    mode: string;
    collectedPaise: number;
    percent: number;
  }>;
  expenseCategoryBreakdown: Array<{
    category: string;
    amountPaise: number;
    percent: number;
  }>;
  cashReconciliationSummary: {
    sessionsCount: number;
    openSessionsCount: number;
    closedSessionsCount: number;
    surplusPaise: number;
    shortagePaise: number;
    netVariancePaise: number;
    flaggedVarianceCount: number;
  };
  refundsAndAdjustmentsSummary: {
    approvedRefundsCount: number;
    approvedRefundsPaise: number;
    pendingRefundsCount: number;
    adjustmentsCount: number;
    adjustmentsNetDeltaPaise: number;
  };
  incompleteSignals: string[];
}

export interface PharmacySkuMovementItem {
  medicineId: string;
  medicineName: string;
  category: string;
  soldUnits: number;
  soldValuePaise: number;
  currentStockUnits: number;
  reorderLevel: number;
  stockValuationCostPaise: number;
}

export interface PharmacyBranchInventorySummary {
  branchId: string;
  branchName: string;
  activeSkusCount: number;
  totalUnitsOnHand: number;
  stockValuationCostPaise: number;
  stockValuationMrpPaise: number;
  lowStockCount: number;
  expiring30DaysCount: number;
  expiring90DaysCount: number;
  expiredBatchesCount: number;
  quarantinedOrRecalledCount: number;
  salesValuePaise: number;
  soldUnitsCount: number;
}

export interface PharmacyInventoryBiAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    interval: BiTrendInterval;
    selectedBranchIds: string[];
  };
  readOnlyNotice: true;
  clinicalSubstitutionGenerated: false;
  totalSoldUnits: number;
  totalSalesValuePaise: number;
  totalPurchasedUnits: number;
  totalPurchasedCostPaise: number;
  totalStockUnitsOnHand: number;
  stockValuationCostPaise: number;
  stockValuationMrpPaise: number;
  lowStockSkusCount: number;
  expiring30DaysBatchesCount: number;
  expiring90DaysBatchesCount: number;
  expiredBatchesCount: number;
  quarantinedOrRecalledBatchesCount: number;
  salesTrend: Array<{
    bucketKey: string;
    label: string;
    salesValuePaise: number;
    soldUnits: number;
  }>;
  fastMovingSkus: PharmacySkuMovementItem[];
  slowMovingSkus: PharmacySkuMovementItem[];
  supplierProcurementSummary: Array<{
    supplierId: string;
    supplierName: string;
    purchaseOrdersCount: number;
    orderedCostPaise: number;
    receivedUnits: number;
    paidPaise: number;
  }>;
  branchComparisons: PharmacyBranchInventorySummary[];
  incompleteSignals: string[];
}

export interface ClinicalOpsBiAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    selectedBranchIds: string[];
  };
  zeroPatientPiiNotice: true;
  noClinicalDecisionNotice: true;
  totalAppointmentsCount: number;
  completedAppointmentsCount: number;
  scheduledOrCheckedInCount: number;
  cancelledAppointmentsCount: number;
  noShowAppointmentsCount: number;
  utilizationRatePct: number;
  cancellationRatePct: number;
  noShowRatePct: number;
  waitTimeAvailable: boolean;
  waitTimeSampleCount: number;
  averageWaitMinutes: number | null;
  medianWaitMinutes: number | null;
  waitTimeUnavailableReason?: string;
  consultationsCount: number;
  queueBreakdown: {
    scheduledCount: number;
    checkedInWaitingCount: number;
    inConsultationCount: number;
    completedCount: number;
  };
  doctorWorkload: Array<{
    doctorName: string;
    appointmentsCount: number;
    consultationsCount: number;
    completedAppointmentsCount: number;
  }>;
  departmentWorkload: Array<{
    department: string;
    appointmentsCount: number;
    completedCount: number;
    cancelledOrNoShowCount: number;
  }>;
  resourceUtilization: {
    tracked: boolean;
    totalResources: number;
    activeBookingsCount: number;
    completedBookingsCount: number;
    unavailableReason?: string;
  };
  followUpSummary: {
    totalRecommended: number;
    scheduledCount: number;
    completedCount: number;
    overdueCount: number;
    completionRatePct: number;
  };
  journeyAnalytics?: PatientJourneyAnalytics;
  incompleteSignals: string[];
}

export interface HrWorkforceBiAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    selectedBranchIds: string[];
  };
  payrollCostAuthorized: boolean;
  compensationPrivacyNotice: string;
  totalActiveStaff: number;
  attendanceSummary: {
    totalRecords: number;
    presentCount: number;
    lateCount: number;
    halfDayCount: number;
    absentCount: number;
    onLeaveCount: number;
    presentOrLateRatePct: number;
  };
  attendanceTrend: Array<{
    date: string;
    presentCount: number;
    lateCount: number;
    absentOrLeaveCount: number;
  }>;
  leaveSummary: {
    totalRequests: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    byType: Array<{ leaveType: string; count: number }>;
  };
  dutyWorkloadByDepartment: Array<{
    department: string;
    staffCount: number;
    scheduledShiftsCount: number;
  }>;
  overtimeTracked: boolean;
  overtimeTotalMinutes: number | null;
  overtimeUnavailableNotice: string;
  pendingHrActions: {
    pendingLeaveApprovals: number;
    draftPayrollRuns: number;
    underReviewPayrollRuns: number;
  };
  totalPaidPayrollPaise: number | null;
  payrollByBranch: Array<{
    branchId: string;
    branchName: string;
    runsCount: number;
    netPayablePaise: number;
    paidPaise: number;
  }>;
  payrollByDepartment: Array<{
    department: string;
    runsCount: number;
    netPayablePaise: number;
    paidPaise: number;
  }>;
  incompleteSignals: string[];
}

export interface QualityExperienceBiAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    selectedBranchIds: string[];
  };
  zeroPatientPiiNotice: true;
  feedback: {
    totalCount: number;
    averageOverallRating: number | null;
    ratingScaleMax: number;
  };
  complaints: {
    totalCount: number;
    openCount: number;
    resolvedOrClosedCount: number;
    escalatedCount: number;
    highOrUrgentCount: number;
  };
  qualityIndicators: {
    activeIndicatorsCount: number;
    snapshotsInRangeCount: number;
    targetsMetCount: number;
    targetsMissedCount: number;
    targetMetPct: number | null;
  };
  safetyAndIncidents: {
    clinicalSafetyOpenCount: number;
    clinicalSafetyTotalCount: number;
    safetyInvestigationsOpenCount: number;
    safetyInvestigationsTotalCount: number;
    emergencyIncidentsOpenCount: number;
    emergencyIncidentsTotalCount: number;
  };
  infectionControl: {
    ipcIncidentsOpenCount: number;
    ipcIncidentsTotalCount: number;
    handHygieneObservationsCount: number;
    handHygieneCompliancePct: number | null;
    ipcAuditsCount: number;
  };
  maintenanceAndWaste: {
    openMaintenanceRequestsCount: number;
    openWorkOrdersCount: number;
    wasteCollectionsCount: number;
    openWasteExceptionsCount: number;
  };
  diagnosticQuality: {
    qcRecordsCount: number;
    qcPassedCount: number;
    qcFailedOrBlockedCount: number;
  };
  incompleteSignals: string[];
}

export interface BranchComparisonRow {
  branchId: string;
  branchName: string;
  branchCode: string;
  active: boolean;
  // Financial (null when unauthorized)
  billedPaise: number | null;
  netCollectedPaise: number | null;
  approvedOpexPaise: number | null;
  patientReceivablesPaise: number | null;
  // Operations
  appointmentsCount: number;
  completedAppointmentsCount: number;
  consultationsCount: number;
  // Pharmacy (null when unauthorized)
  pharmacySalesPaise: number | null;
  dispensedUnitsCount: number | null;
  stockValuationCostPaise: number | null;
  // Workforce & Quality
  activeStaffCount: number;
  unresolvedIncidentsCount: number;
  openTasksCount: number;
  averageFeedbackRating: number | null;
}

export interface PaginatedBiRows<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
}

export interface ControlledBiReportSpec {
  domain: Exclude<BiDomainId, 'reportBuilder'>;
  startDate: string;
  endDate: string;
  interval?: BiTrendInterval;
  branchScope: string;
  selectedColumns?: string[];
  page?: number;
  pageSize?: number;
}

export interface ControlledBiReportResult {
  domain: Exclude<BiDomainId, 'reportBuilder'>;
  title: string;
  subtitle: string;
  generatedAtIso: string;
  filterMetadata: {
    startDate: string;
    endDate: string;
    interval: BiTrendInterval;
    branchScopeLabel: string;
    authorizedBranchIds: string[];
    clampedToMaxRange: boolean;
    truncatedExportRows: boolean;
  };
  headers: string[];
  allRows: string[][];
  paginated: PaginatedBiRows<string[]>;
  summaryNotes: string[];
  zeroPatientPiiVerified: true;
  accessDenied: boolean;
  deniedReason?: string;
}

// --- Phase 73: Clinic Business Continuity, Disaster Recovery & Backup Automation Management ---

export type BackupPolicyFrequency = 'Daily' | 'Weekly' | 'Monthly' | 'On-Demand Only';
export type BackupSchedulingMode = 'Manual / Application-Triggered Only';

export interface BackupPolicyConfig {
  id: string;
  policyCode: string;
  policyName: string;
  branchScope: string; // 'all' or specific branchId
  frequency: BackupPolicyFrequency;
  schedulingMode: BackupSchedulingMode;
  autoSchedulerAvailable: false;
  eligibleCategories: BackupCategory[];
  retentionDays: number;
  enabled: boolean;
  lastSuccessfulBackupId?: string;
  lastSuccessfulBackupAt?: string;
  nextPlannedBackupDueAt?: string; // Planning reminder window only, NOT server cron
  responsibleAdminUid: string;
  responsibleAdminName: string;
  notes?: string;
  currentVersion: number;
  versionHistory: Array<{
    version: number;
    updatedAt: string;
    updatedByUid: string;
    updatedByName: string;
    changeReason: string;
    frequency: BackupPolicyFrequency;
    retentionDays: number;
    enabled: boolean;
  }>;
  createdAt: string;
  updatedAt: string;
}

export type BackupJobExecutionStatus = 'Pending' | 'Running' | 'Completed' | 'Failed' | 'Cancelled';
export type BackupIntegrityStatus = 'Pending Verification' | 'Verified' | 'Tampered / Corrupted' | 'Missing / Unverified';
export type BackupLifecycleStatus = 'Active' | 'Nearing Expiry' | 'Expired - Pending Review' | 'Legal / Clinical Hold' | 'Archival Approved' | 'Archived';

export interface BackupVerificationAuditEntry {
  id: string;
  verifiedAt: string;
  verifiedByUid: string;
  verifiedByName: string;
  integrityStatus: BackupIntegrityStatus;
  checksumMatched: boolean;
  expectedSha256?: string;
  computedSha256?: string;
  expectedRecordCount: number;
  verifiedRecordCount: number;
  expectedFileCount: number;
  verifiedFileCount: number;
  encryptionImplemented: false;
  integrityNote: string;
  findings: string[];
}

export interface BackupLifecycleHistoryEntry {
  id: string;
  timestamp: string;
  action: 'Created' | 'Hold Placed' | 'Hold Released' | 'Archival Requested' | 'Archival Approved' | 'Archived' | 'Retention Reviewed';
  previousLifecycleStatus: BackupLifecycleStatus;
  newLifecycleStatus: BackupLifecycleStatus;
  actorUid: string;
  actorName: string;
  notes: string;
}

export interface BackupExecutionJobRecord {
  id: string;
  jobCode: string;
  policyId?: string;
  policyCode?: string;
  idempotencyKey: string;
  branchScope: string;
  status: BackupJobExecutionStatus;
  startedAt: string;
  completedAt?: string;
  backupId?: string;
  fileReference?: string; // Private internal storage key / filename only; NO http/https URLs
  format: BackupFileFormat;
  categories: BackupCategory[];
  totalRecords: number;
  byteSize: number;
  checksumSha256?: string;
  encryptionImplemented: false;
  encryptionNotice: string;
  initiatedByUid: string;
  initiatedByName: string;
  failureReason?: string;
  integrityStatus: BackupIntegrityStatus;
  verificationHistory: BackupVerificationAuditEntry[];
  retentionDays: number;
  expiresAt: string;
  lifecycleStatus: BackupLifecycleStatus;
  holdReason?: string;
  holdPlacedByUid?: string;
  holdPlacedByName?: string;
  archivalApprovedByUid?: string;
  archivalApprovedByName?: string;
  archivalApprovedAt?: string;
  lifecycleHistory: BackupLifecycleHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DrPlanStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Needs Review' | 'Archived';
export type DrCriticalityTier = 'Critical (Tier 1)' | 'Essential (Tier 2)' | 'Standard (Tier 3)';

export interface DrSystemDependency {
  id: string;
  systemName: string;
  linkedAssetCategory?: string;
  criticality: DrCriticalityTier;
  dependencies: string[];
  recoveryPriorityOrder: number;
}

export interface DrProcedureStep {
  stepNumber: number;
  title: string;
  responsibleRole: string;
  estimatedMinutes: number;
  instructions: string;
}

export interface DrEscalationContact {
  roleTitle: string;
  contactName: string;
  internalRef: string;
}

export interface DrPlanVersionEntry {
  version: number;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  changeSummary: string;
  status: DrPlanStatus;
  rpoMinutes: number;
  rtoMinutes: number;
}

export interface DisasterRecoveryPlanRecord {
  id: string;
  planCode: string;
  planName: string;
  branchId: string;
  version: number;
  status: DrPlanStatus;
  criticalSystems: DrSystemDependency[];
  rpoMinutes: number; // Planning target only, not a guarantee
  rtoMinutes: number; // Planning target only, not a guarantee
  targetsArePlanningEstimatesNotice: true;
  responsibleRoles: string[];
  escalationContacts: DrEscalationContact[];
  procedureSteps: DrProcedureStep[];
  lastReviewedAt: string;
  nextReviewDueAt: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  versionHistory: DrPlanVersionEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type RecoveryDrillStatus = 'Planned' | 'Pre-Check Verified' | 'Approved for Drill' | 'Completed - Passed' | 'Completed - Issues Found' | 'Rejected / Aborted';

export interface RecoveryChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  checkedByName?: string;
  checkedAt?: string;
}

export interface RecoveryDrillAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  previousStatus: string;
  newStatus: RecoveryDrillStatus;
  actorUid: string;
  actorName: string;
  notes: string;
}

export interface RecoveryDrillRecord {
  id: string;
  drillCode: string;
  branchId: string;
  planId?: string;
  planCode?: string;
  backupJobId?: string;
  backupId: string;
  fileReference?: string;
  isolatedDrillOnly: true;
  noProductionOverwriteNotice: true;
  integrityVerifiedBeforeDrill: boolean;
  validationChecksumMatched: boolean;
  affectedCategoriesPreview: Array<{
    category: string;
    createCount: number;
    updateCount: number;
    skipCount: number;
  }>;
  preRecoveryChecklist: RecoveryChecklistItem[];
  postRecoveryChecklist: RecoveryChecklistItem[];
  reviewerUid?: string;
  reviewerName?: string;
  reviewedAt?: string;
  executedByUid: string;
  executedByName: string;
  startedAt: string;
  completedAt?: string;
  actualRecoveryTimeMinutes?: number; // Recorded ONLY when an isolated drill actually completed
  actualDataLossWindowMinutes?: number; // Measured from backup timestamp vs drill target when actually tested
  status: RecoveryDrillStatus;
  outcomeSummary?: string;
  findings?: string[];
  auditHistory: RecoveryDrillAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export type ContinuityIncidentType =
  | 'Application Outage'
  | 'Data Access Disruption'
  | 'Backup Failure'
  | 'Storage Unavailability'
  | 'Network or Infrastructure Disruption'
  | 'Branch Operational Interruption';

export type ContinuityIncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type ContinuityIncidentStatus =
  | 'Reported'
  | 'Triaged'
  | 'Recovery Active'
  | 'Monitoring'
  | 'Resolved'
  | 'Closed';

export interface ContinuityIncidentStatusEntry {
  id: string;
  timestamp: string;
  previousStatus: string;
  newStatus: ContinuityIncidentStatus;
  actorUid: string;
  actorName: string;
  note: string;
}

export interface ContinuityIncidentRecord {
  id: string;
  incidentCode: string;
  title: string;
  incidentType: ContinuityIncidentType;
  severity: ContinuityIncidentSeverity;
  status: ContinuityIncidentStatus;
  branchId: string;
  startedAt: string;
  resolvedAt?: string;
  assignedOwnerUid?: string;
  assignedOwnerName?: string;
  reportedByUid: string;
  reportedByName: string;
  safeImpactSummary: string; // Zero patient PII or clinical details
  linkedSecurityIncidentId?: string; // Coordination link with Phase 70 without merging domains
  linkedDrPlanId?: string;
  responseActions: string[];
  recoveryProgressNotes: string[];
  resolutionReviewNotes?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  statusHistory: ContinuityIncidentStatusEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface BusinessContinuityDashboardSummary {
  branchScope: string;
  latestSuccessfulBackup: {
    jobId: string;
    backupId: string;
    completedAt: string;
    integrityStatus: BackupIntegrityStatus;
    totalRecords: number;
    byteSize: number;
  } | null;
  failedOrPendingJobsCount: number;
  verifiedBackupsCount: number;
  unverifiedOrFailedBackupsCount: number;
  backupsNearingExpiryCount: number;
  expiredBackupsPendingReviewCount: number;
  activeHoldsCount: number;
  activePoliciesCount: number;
  overduePolicyRemindersCount: number;
  totalPlansCount: number;
  approvedPlansCount: number;
  plansNeedingReviewCount: number;
  openIncidentsCount: number;
  criticalOrHighIncidentsCount: number;
  recentDrillsCount: number;
  passedDrillsCount: number;
  branchReadinessRows: Array<{
    branchId: string;
    latestBackupAt: string | null;
    hasApprovedDrPlan: boolean;
    rpoTargetMinutes: number | null;
    rtoTargetMinutes: number | null;
    lastDrillRtoMinutes: number | null;
    lastDrillRpoMinutes: number | null;
    lastDrillAt: string | null;
    lastDrillStatus: RecoveryDrillStatus | null;
    openIncidentsCount: number;
    readinessLabel: 'Ready (Verified Drill)' | 'Planned Only (No Verified Drill)' | 'Needs Attention';
  }>;
  disclosures: {
    schedulingNotice: string;
    integrityNotEncryptionNotice: string;
    drillIsolationNotice: string;
  };
}

// ============================================================================
// PHASE 74: CLINIC CRM, PATIENT ENGAGEMENT & LOYALTY MANAGEMENT
// ============================================================================

export type PatientRelationshipStatus =
  | 'Active'
  | 'New / Recent'
  | 'Loyal / Regular'
  | 'Dormant'
  | 'Consent Withdrawn / Opted Out';

export interface CrmPatientOverview {
  patientId: string;
  patientDocId: string;
  patientCode: string;
  patientName: string;
  phone: string;
  branchId: string;
  registrationDate: string;
  lastVisitDate: string | null;
  relationshipStatus: PatientRelationshipStatus;
  upcomingAppointmentRef: {
    id: string;
    date: string;
    time: string;
    type: string;
  } | null;
  followUpStatus: {
    id: string;
    dueDate: string;
    status: string;
    overdue: boolean;
  } | null;
  consentStatus: 'Granted' | 'Withdrawn' | 'Not Recorded';
  communicationChannelsAllowed: {
    inApp: boolean;
    phone: boolean;
    desk: boolean;
  };
  feedbackFollowUpPending: boolean;
  loyaltyPointsBalance: number;
  lastEngagementDate: string | null;
}

export type CrmSegmentType =
  | 'recently_registered'
  | 'upcoming_appointments'
  | 'scheduled_followup_due'
  | 'unresolved_feedback'
  | 'dormant_no_visit'
  | 'incomplete_portal_onboarding';

export interface CrmSegmentConfig {
  id: string;
  segmentCode: string;
  name: string;
  description: string;
  type: CrmSegmentType;
  daysThreshold?: number;
  branchScope: string; // 'all' or branchId
  isActive: boolean;
  computedAudienceCount: number;
  computedEligibleWithConsentCount: number;
  lastComputedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type CrmTemplateCategory =
  | 'appointment_reminder'
  | 'follow_up_reminder'
  | 'clinic_announcement'
  | 'general_health_info'
  | 'feedback_request';

export interface CrmTemplateVersionHistory {
  version: number;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  bodyTemplate: string;
  changeNotes: string;
}

export interface CrmMessageTemplate {
  id: string;
  templateCode: string;
  title: string;
  category: CrmTemplateCategory;
  language: 'en' | 'hi';
  subjectTemplate?: string;
  bodyTemplate: string;
  version: number;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  isActive: boolean;
  versionHistory: CrmTemplateVersionHistory[];
  createdAt: string;
  updatedAt: string;
}

export type CrmCampaignStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Cancelled'
  | 'Completed';

export type CrmCampaignChannel =
  | 'Internal Clinic Task / In-Person Note'
  | 'In-App Notification';

export interface CrmCampaignExecutionSummary {
  executedAt: string;
  executedByUid: string;
  executedByName: string;
  tasksCreatedCount: number;
  notificationsQueuedCount: number;
  skippedDueToConsentCount: number;
  notes: string;
}

export interface CrmCampaignRecord {
  id: string;
  campaignCode: string;
  name: string;
  purpose: string;
  segmentId: string;
  segmentName: string;
  templateId: string;
  templateTitle: string;
  channel: CrmCampaignChannel;
  status: CrmCampaignStatus;
  branchScope: string;
  targetAudienceCount: number;
  eligibleConsentingAudienceCount: number;
  draftedByUid: string;
  draftedByName: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  executionSummary?: CrmCampaignExecutionSummary;
  createdAt: string;
  updatedAt: string;
}

export type CrmFollowUpOutcome =
  | 'Pending Contact'
  | 'Contacted - Confirmed'
  | 'Contacted - Rescheduled'
  | 'No Answer / Left Note'
  | 'Unreachable'
  | 'Patient Declined Outreach';

export interface CrmContactAttempt {
  id: string;
  attemptedAt: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  channel: 'Phone Call' | 'In-Person Desk' | 'In-App Portal Note';
  outcome: CrmFollowUpOutcome;
  notes: string;
}

export type CrmEngagementTaskCategory =
  | 'Appointment Reminder'
  | 'Care Follow-Up'
  | 'Feedback Follow-Up'
  | 'General Outreach';

export interface CrmEngagementTask {
  id: string;
  taskCode: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  branchId: string;
  category: CrmEngagementTaskCategory;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  dueDate: string;
  assignedStaffUid: string;
  assignedStaffName: string;
  assignedStaffRole: StaffRole;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Escalated' | 'Cancelled';
  outcome: CrmFollowUpOutcome;
  contactAttempts: CrmContactAttempt[];
  linkedAppointmentId?: string;
  linkedFollowUpId?: string;
  linkedFeedbackId?: string;
  linkedComplaintId?: string;
  linkedCampaignId?: string;
  isNonMarketingServiceRecovery?: boolean;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoyaltyProgramConfig {
  enabled: boolean;
  programName: string;
  pointsPerCompletedVisit: number;
  pointsRedemptionRate: number; // e.g. 1 point = 1 rupee discount
  minimumPointsToRedeem: number;
  expiryDays: number;
  termsAndConditions: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export type LoyaltyLedgerEntryType = 'Earned' | 'Redeemed' | 'Adjusted' | 'Expired';

export interface LoyaltyLedgerEntry {
  id: string;
  entryCode: string;
  patientId: string;
  patientName: string;
  branchId: string;
  type: LoyaltyLedgerEntryType;
  pointsDelta: number; // integer (positive or negative)
  balanceAfter: number; // integer >= 0
  reason: string;
  linkedVisitId?: string;
  linkedInvoiceId?: string;
  authorizedByUid: string;
  authorizedByName: string;
  authorizedByRole: StaffRole;
  idempotencyKey?: string;
  createdAt: string;
}

export interface PatientLoyaltySummary {
  patientId: string;
  currentBalance: number;
  totalEarned: number;
  totalRedeemed: number;
  totalExpired: number;
  lastActivityAt: string | null;
}

export interface CrmDashboardSummary {
  branchScope: string;
  totalPatientsCount: number;
  activePatientsCount: number;
  dormantPatientsCount: number;
  upcomingAppointmentsCount: number;
  pendingFollowUpsCount: number;
  consentCoveragePercentage: number;
  campaignsCount: {
    draft: number;
    pending: number;
    approved: number;
    completed: number;
    cancelled: number;
  };
  openEngagementTasksCount: number;
  loyaltyOverview: {
    programEnabled: boolean;
    totalActiveMembers: number;
    totalPointsLiability: number;
    totalPointsEarned: number;
    totalPointsRedeemed: number;
  };
  feedbackFollowUpPendingCount: number;
  disclosures: {
    noExternalGatewayNotice: string;
    antiClinicalMarketingNotice: string;
    consentRequiredNotice: string;
    nonClinicalLoyaltyNotice: string;
  };
}

// ============================================================================
// PHASE 75: PATIENT JOURNEY, DIGITAL FRONT DESK & PORTAL EXPERIENCE
// ============================================================================

export type PatientJourneyStageKey =
  | 'appointment_booked'
  | 'appointment_confirmed'
  | 'patient_checked_in'
  | 'waiting_in_queue'
  | 'room_assigned'
  | 'consultation_started'
  | 'consultation_completed'
  | 'billing_status'
  | 'visit_closed'
  | 'followup_scheduled';

export type PatientJourneyStageStatus =
  | 'Completed'
  | 'In Progress'
  | 'Pending'
  | 'Paused'
  | 'Cancelled'
  | 'Unavailable';

export interface PatientJourneyStage {
  key: PatientJourneyStageKey;
  label: string;
  order: number;
  status: PatientJourneyStageStatus;
  timestamp: string | null;
  timestampAvailable: boolean;
  actorLabel?: string;
  detail: string;
  sourceRecordId?: string;
}

export interface PatientJourneyTimeline {
  appointmentId: string;
  visitId?: string;
  patientId: string;
  patientLabel: string;
  branchId: string;
  branchName: string;
  tokenNumber: number;
  doctorName: string;
  department: string;
  appointmentDate: string;
  appointmentTime: string;
  currentAppointmentStatus: AppointmentStatus;
  bookingSource: NonNullable<Appointment['bookingSource']>;
  confirmationStatus: PortalBookingConfirmationStatus;
  stages: PatientJourneyStage[];
  completedStagesCount: number;
  totalStagesCount: number;
  progressPercent: number;
  waitingMinutesActual: number | null;
  visitDurationMinutesActual: number | null;
  clinicalDetailsVisible: boolean;
  financialDetailsVisible: boolean;
  pharmacyStatusLabel?: string;
  billingStatusLabel?: string;
  clinicalSummaryLabel?: string;
  followUpStatusLabel?: string;
  feedbackSubmitted: boolean;
  feedbackEligible: boolean;
}

export type WaitingRoomDisplayMode = 'token_only' | 'token_and_masked_name';

export interface WaitingRoomAnnouncement {
  id: string;
  branchId: string;
  title: string;
  message: string;
  active: boolean;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export interface WaitingRoomDisplayConfig {
  branchId: string;
  displayMode: WaitingRoomDisplayMode;
  showDepartment: boolean;
  showRoomNumber: boolean;
  announcements: WaitingRoomAnnouncement[];
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export type PatientInstructionCategory =
  | 'Appointment Preparation'
  | 'Arrival & Registration'
  | 'Document Checklist'
  | 'Follow-up Instructions'
  | 'Visit Completion Guidance';

export type PatientInstructionStatus = 'Draft' | 'Approved' | 'Published' | 'Archived';

export interface PatientVisitInstruction {
  id: string;
  branchId: string;
  title: string;
  category: PatientInstructionCategory;
  department?: string;
  doctorName?: string;
  appointmentType?: AppointmentType;
  content: string;
  checklistItems: string[];
  status: PatientInstructionStatus;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  publishedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VisitCoordinationItem {
  appointmentId: string;
  tokenNumber: number;
  patientId: string;
  patientName: string;
  branchId: string;
  branchCode: string;
  doctorName: string;
  department: string;
  scheduledTime: string;
  status: AppointmentStatus;
  arrivalStatus?: Appointment['arrivalStatus'];
  identityConfirmed: boolean;
  isDelayed: boolean;
  delayMinutes: number | null;
  assignedRoomNumber?: string;
  checkedInAt: string | null;
  calledAt: string | null;
  consultationStatus: 'Not Started' | 'In Progress' | 'Completed';
  billingStatus: 'Settled' | 'Pending Payment' | 'No Invoice Yet' | 'Restricted';
  visitClosed: boolean;
  completedStagesCount: number;
  totalStagesCount: number;
  progressPercent: number;
}

export interface VisitCoordinationSummary {
  branchScope: string;
  date: string;
  checkedInCount: number;
  waitingCount: number;
  pausedCount: number;
  calledCount: number;
  inConsultationCount: number;
  delayedCount: number;
  billingPendingCount: number;
  visitClosedCount: number;
  pendingPortalConfirmationsCount: number;
  pendingRescheduleRequestsCount: number;
  pendingCancellationRequestsCount: number;
  items: VisitCoordinationItem[];
}

export interface PatientJourneyAnalytics {
  scope: {
    startDate: string;
    endDate: string;
    selectedBranchIds: string[];
  };
  zeroPatientPiiNotice: true;
  totalAppointmentsCount: number;
  checkedInCount: number;
  appointmentToCheckInConversionPct: number;
  averageWaitingMinutes: number | null;
  waitingTimeSampleCount: number;
  waitingTimeUnavailableCount: number;
  waitingTimeNote: string;
  consultationThroughputCount: number;
  averageVisitCompletionMinutes: number | null;
  visitCompletionSampleCount: number;
  visitCompletionUnavailableCount: number;
  visitCompletionNote: string;
  cancelledCount: number;
  cancellationRatePct: number;
  noShowCount: number;
  missedTokenNoShowRatePct: number;
  portalBookingCount: number;
  portalBookingUsagePct: number;
  followUpRecommendedCount: number;
  followUpScheduledOrCompletedCount: number;
  followUpCompletionPct: number;
  feedbackEligibleCount: number;
  feedbackResponsesCount: number;
  feedbackResponseRatePct: number;
  missingDataSignals: string[];
}

// ============================================================================
// PHASE 76: Doctor Productivity, Clinical Documentation & Consultation Workspace
// ============================================================================

export type ClinicalTemplateCategory =
  | 'General consultation'
  | 'Follow-up consultation'
  | 'Preventive check-up'
  | 'Chronic care review'
  | 'Procedure-related documentation';

export interface ClinicalDocumentationTemplateField {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  sectionType: 'examination' | 'diagnosis_context' | 'treatment_plan' | 'follow_up' | 'procedure_notes';
}

export interface ClinicalDocumentationTemplateVersion {
  version: number;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  changeNote: string;
  fields: ClinicalDocumentationTemplateField[];
  optionalSections: string[];
}

export interface ClinicalDocumentationTemplate {
  id: string;
  code: string;
  name: string;
  category: ClinicalTemplateCategory;
  department?: string;
  branchId?: string;
  description: string;
  fields: ClinicalDocumentationTemplateField[];
  optionalSections: string[];
  version: number;
  versionHistory: ClinicalDocumentationTemplateVersion[];
  active: boolean;
  nonFabricatedNotice: true;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export interface ConsultationDraftBackup {
  draftKey: string;
  appointmentId?: string;
  patientId: string;
  branchId: string;
  doctorUid: string;
  doctorName: string;
  baseConsultationId?: string;
  baseRevisionNumber?: number;
  baseUpdatedAt?: string;
  vitals: Consultation['vitals'];
  chiefComplaints: string;
  examinationNotes: string;
  diagnosis: string;
  treatmentPlan: string;
  clinicalNotes: string;
  followUpDays: number;
  templateId?: string;
  templateVersion?: number;
  structuredSections: Record<string, string>;
  prescriptions: PrescriptionItem[];
  identityConfirmed: boolean;
  updatedAt: string;
}

export interface PharmacyAvailabilityHint {
  medicineName: string;
  matchedMedicineId?: string;
  matchedMedicineName?: string;
  availableStock: number;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Not in Formulary';
  unit?: string;
}

export interface DoctorPendingInvestigationItem {
  id: string;
  modality: 'Laboratory' | 'Radiology';
  orderId: string;
  orderNumber: string;
  consultationId?: string;
  patientId: string;
  patientName: string;
  branchId: string;
  title: string;
  verificationStatus: string;
  isCritical: boolean;
  criticalAcknowledged: boolean;
  criticalAlertId?: string;
  revisionCount: number;
  recordedAt?: string;
}

export interface DoctorWorkspaceSummary {
  doctorName: string;
  branchScope: string;
  date: string;
  todaysAppointments: Appointment[];
  awaitingConsultation: Appointment[];
  inConsultation: Appointment[];
  pendingDocumentation: Array<{
    sourceType: 'consultation' | 'appointment';
    id: string;
    appointmentId?: string;
    consultationId?: string;
    patientId: string;
    patientName: string;
    branchId: string;
    reason: string;
    date: string;
  }>;
  draftPrescriptionsAwaitingReview: Consultation[];
  pendingDiagnosticReviews: DoctorPendingInvestigationItem[];
  dueFollowUps: FollowUpRecommendation[];
  incompleteVisitClosures: Consultation[];
  workloadSummary: {
    todaysAppointmentsCount: number;
    awaitingConsultationCount: number;
    inConsultationCount: number;
    pendingDocumentationCount: number;
    draftRxReviewCount: number;
    pendingResultReviewCount: number;
    criticalAlertsPendingCount: number;
    dueFollowUpsCount: number;
    incompleteClosuresCount: number;
  };
}

export interface DoctorConsultationContext {
  patient: Patient;
  currentAppointment?: Appointment | null;
  currentConsultation?: Consultation | null;
  historicalConsultations: Consultation[];
  activeAllergies: PatientAllergyRecord[];
  adverseDrugReactions: AdverseDrugReactionRecord[];
  chronicConditions: ChronicConditionRecord[];
  activeCarePlans: ClinicalCarePlanRecord[];
  linkedFollowUps: FollowUpRecommendation[];
  outstandingLabOrders: DiagnosticOrder[];
  outstandingImagingOrders: ImagingOrder[];
  visitClosure: VisitClosureRecord | null;
  historicalSeparationNotice: string;
}

export interface DoctorProductivityMetrics {
  doctorName: string;
  branchScope: string;
  startDate: string;
  endDate: string;
  consultationsCompleted: number;
  documentationPending: number;
  averageConsultationMinutes: number | null;
  durationSampleCount: number;
  durationUnavailableCount: number;
  followUpTotalCount: number;
  followUpCompletedOrScheduledCount: number;
  followUpCompletionRatePct: number;
  pendingResultReviewsCount: number;
  workloadTrend: Array<{
    date: string;
    consultationsCount: number;
    completedAppointmentsCount: number;
  }>;
  methodologyDisclaimer: string;
}

// ==========================================
// Phase 77: Clinical Knowledge Base, Medical Protocols & Standard Operating Procedures
// ==========================================

export type KnowledgeDocumentType = 'Clinical Protocol' | 'Standard Operating Procedure';

export type KnowledgeDocumentStatus =
  | 'Draft'
  | 'Under Review'
  | 'Approved'
  | 'Published'
  | 'Archived'
  | 'Rejected';

export type KnowledgeVisibilityScope =
  | 'All Clinic Staff'
  | 'Clinical Staff Only'
  | 'Doctor & Admin Only'
  | 'Pharmacy & Admin'
  | 'Front Desk & Admin';

export type KnowledgeReviewDecision = 'Approved' | 'Rejected' | 'Changes Requested';

export type KnowledgeReviewDueState = 'Current' | 'Due Soon' | 'Overdue';

export type KnowledgeAuditAction =
  | 'Created'
  | 'DraftUpdated'
  | 'SubmittedForReview'
  | 'ReviewerAssigned'
  | 'Approved'
  | 'Rejected'
  | 'ChangesRequested'
  | 'Published'
  | 'NewVersionDrafted'
  | 'Archived'
  | 'AttachmentAdded'
  | 'AttachmentDownloaded'
  | 'AccessDenied';

export interface KnowledgeDocumentAttachment {
  id: string;
  storageObjectKey: string;
  sanitizedFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
  storageModeUsed: 'r2_presigned_private' | 'demo_memory_only' | 'metadata_only';
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: StaffRole;
  uploadedAt: string;
  notes?: string;
}

export interface KnowledgeDocumentVersion {
  versionNumber: number;
  title: string;
  documentType: KnowledgeDocumentType;
  department: string;
  category: string;
  tags: string[];
  summary: string;
  instructions: string;
  effectiveDate: string;
  reviewDueDate: string;
  status: KnowledgeDocumentStatus;
  savedAt: string;
  savedByUid: string;
  savedByName: string;
  savedByRole: StaffRole;
  changeNote: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByRole?: StaffRole;
  approvedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
  attachmentIds?: string[];
}

export interface KnowledgeReviewRecord {
  id: string;
  versionNumber: number;
  reviewerUid: string;
  reviewerName: string;
  reviewerRole: StaffRole;
  decision: KnowledgeReviewDecision;
  comments: string;
  reviewedAt: string;
}

export interface KnowledgeAuditEntry {
  id: string;
  action: KnowledgeAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  versionNumber: number;
  details: string;
}

export interface ClinicalKnowledgeDocument {
  id: string;
  documentCode: string; // e.g. CKB-SOP-2026-0001
  title: string;
  documentType: KnowledgeDocumentType;
  department: string;
  category: string;
  tags: string[];
  summary: string;
  instructions: string;
  branchId: string; // specific branchId or 'all'
  visibilityScope: KnowledgeVisibilityScope;
  status: KnowledgeDocumentStatus;
  versionNumber: number;
  effectiveDate: string; // YYYY-MM-DD
  reviewDueDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  ownerUid: string;
  ownerName: string;
  ownerRole: StaffRole;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: StaffRole;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByRole?: StaffRole;
  approvedAt?: string;
  publishedByUid?: string;
  publishedByName?: string;
  publishedAt?: string;
  rejectedReason?: string;
  archivedAt?: string;
  archivedByUid?: string;
  archivedByName?: string;
  archiveReason?: string;
  relatedDocumentIds: string[];
  attachments: KnowledgeDocumentAttachment[];
  versions: KnowledgeDocumentVersion[];
  reviews: KnowledgeReviewRecord[];
  auditHistory: KnowledgeAuditEntry[];
  referenceOnlyDisclaimer: true;
  noAiClinicalDecisionNotice: true;
  noAutoApplyToPatientNotice: true;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeBaseDashboardSummary {
  totalAccessible: number;
  publishedCount: number;
  protocolsPublishedCount: number;
  sopsPublishedCount: number;
  draftCount: number;
  underReviewCount: number;
  approvedPendingPublishCount: number;
  archivedCount: number;
  rejectedCount: number;
  overdueReviewCount: number;
  dueSoonReviewCount: number;
  departmentBreakdown: Array<{ department: string; count: number }>;
}

// ==========================================
// Phase 78: Clinic Patient Safety, Medical Incident & Corrective Action Management
// ==========================================

export type SafetyIncidentReportType = 'Incident' | 'Near Miss';

export type SafetyIncidentCategory =
  | 'Medication and dispensing incidents'
  | 'Patient identification incidents'
  | 'Clinical documentation incidents'
  | 'Laboratory and diagnostic incidents'
  | 'Infection prevention incidents'
  | 'Equipment and infrastructure incidents'
  | 'Patient falls and physical safety incidents'
  | 'Privacy and information-handling incidents'
  | 'Other operational safety incidents';

export type SafetyIncidentStatus =
  | 'Submitted'
  | 'Acknowledged'
  | 'Under Investigation'
  | 'Root Cause Analysis'
  | 'Corrective Action Required'
  | 'Monitoring'
  | 'Resolved'
  | 'Closed';

export type SafetyCapaType = 'Corrective' | 'Preventive';

export type SafetyCapaPriority = 'Low' | 'Moderate' | 'High' | 'Urgent';

export type SafetyCapaStatus =
  | 'Open'
  | 'In Progress'
  | 'Pending Verification'
  | 'Verified'
  | 'Rejected'
  | 'Overdue'
  | 'Closed';

export type SafetyContributingFactorCategory =
  | 'Human Factors'
  | 'Process & Workflow'
  | 'Equipment & Environment'
  | 'Training & Communication'
  | 'Medication & Supply'
  | 'Information & Documentation';

export type SafetyRcaReviewDecision = 'Pending Review' | 'Accepted' | 'Revision Requested';

export interface OriginalIncidentSubmissionSnapshot {
  reportType: SafetyIncidentReportType;
  category: SafetyIncidentCategory;
  title: string;
  description: string;
  occurredAt: string;
  branchId: string;
  department: string;
  immediateSafetyActions: string;
  patientReferenceId?: string;
  patientReferenceCode?: string;
  supportingDocumentRefs: string[];
  confidentialReport: boolean;
  submittedAt: string;
  submittedByRole: StaffRole;
}

export interface SafetyIncidentFiveWhyEntry {
  level: 1 | 2 | 3 | 4 | 5;
  prompt: string;
  finding: string;
}

export interface IncidentInvestigationRevision {
  revisionNumber: number;
  investigationNotes: string;
  contributingFactors: SafetyContributingFactorCategory[];
  contributingFactorDetails: string;
  fiveWhys: SafetyIncidentFiveWhyEntry[];
  processWorkflowAnalysis: string;
  equipmentEnvironmentFactors: string;
  trainingCommunicationFactors: string;
  humanFactorConsiderations: string;
  rootCauseFindings: string;
  evidenceReferences: string[];
  reviewDecision: SafetyRcaReviewDecision;
  reviewDecisionNotes?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedByRole?: StaffRole;
  reviewedAt?: string;
  authoredByUid: string;
  authoredByName: string;
  authoredByRole: StaffRole;
  authoredAt: string;
  nonPunitiveNotice: true;
  noAutomatedLiabilityNotice: true;
}

export interface SafetyIncidentAuditEntry {
  id: string;
  action:
    | 'Submitted'
    | 'Acknowledged'
    | 'InvestigatorAssigned'
    | 'StatusChanged'
    | 'InvestigationUpdated'
    | 'RcaReviewed'
    | 'CapaLinked'
    | 'CapaUpdated'
    | 'CapaVerified'
    | 'CapaRejected'
    | 'CapaClosed'
    | 'Resolved'
    | 'Closed'
    | 'Reopened'
    | 'AccessDenied';
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  details: string;
}

export interface PatientSafetyIncidentRecord {
  id: string;
  incidentReference: string; // e.g. PSI-2026-0001 or PNM-2026-0001
  reportType: SafetyIncidentReportType;
  category: SafetyIncidentCategory;
  title: string;
  description: string;
  occurredAt: string; // YYYY-MM-DDTHH:mm or ISO string
  branchId: string;
  department: string;
  reportedByUid?: string; // Masked to undefined in projections for unauthorized viewers when confidential
  reporterName: string; // Masked as 'Confidential Reporter' when confidential & unauthorized
  reporterRole?: StaffRole;
  confidentialReport: boolean;
  confidentialMasked?: boolean;
  assignedInvestigatorUid?: string;
  assignedInvestigatorName?: string;
  assignedInvestigatorRole?: StaffRole;
  assignedAt?: string;
  investigationDueDate?: string; // YYYY-MM-DD
  patientReferenceId?: string;
  patientReferenceCode?: string;
  patientHarmOccurred: boolean;
  immediateSafetyActions: string;
  supportingDocumentRefs: string[];
  linkedClinicalSafetyId?: string;
  status: SafetyIncidentStatus;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  investigationNotes?: string;
  contributingFactors: SafetyContributingFactorCategory[];
  currentRcaRevisionNumber: number;
  investigationRevisions: IncidentInvestigationRevision[];
  rcaReviewStatus: SafetyRcaReviewDecision;
  linkedCapaIds: string[];
  resolutionSummary?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  originalSubmission: OriginalIncidentSubmissionSnapshot; // Immutable verbatim initial submission
  auditHistory: SafetyIncidentAuditEntry[];
  nonPunitiveCultureNotice: true;
  noAutomatedStaffScoringNotice: true;
  createdAt: string;
  updatedAt: string;
  updatedByUid: string;
}

export interface PatientSafetyCapaRecord {
  id: string;
  capaReference: string; // e.g. CAPA-2026-0001
  incidentId: string;
  incidentReference: string;
  incidentCategory: SafetyIncidentCategory;
  branchId: string;
  department: string;
  actionType: SafetyCapaType;
  title: string;
  description: string;
  responsiblePersonUid: string;
  responsiblePersonName: string;
  responsiblePersonRole: StaffRole;
  dueDate: string; // YYYY-MM-DD
  priority: SafetyCapaPriority;
  mandatoryForResolution: boolean;
  status: SafetyCapaStatus;
  verificationMethod: string;
  progressNotes?: string;
  completionEvidenceRefs: string[];
  completionSummary?: string;
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewerRole?: StaffRole;
  approvalStatus: 'Pending' | 'Approved' | 'Rejected';
  verificationNotes?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  closedAt?: string;
  closedByUid?: string;
  auditHistory: SafetyIncidentAuditEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyMonitoringDashboardSummary {
  authorized: boolean;
  totalAccessible: number;
  openIncidentsCount: number;
  nearMissCount: number;
  awaitingInvestigationCount: number;
  pendingRootCauseReviewCount: number;
  openCapaCount: number;
  overdueCapaCount: number;
  recentlyResolvedCount: number;
  branchTrends: Array<{
    branchId: string;
    branchName: string;
    openIncidents: number;
    nearMisses: number;
    openCapas: number;
    overdueCapas: number;
    resolvedOrClosed: number;
  }>;
  categoryTrends: Array<{
    category: SafetyIncidentCategory;
    totalCount: number;
    openCount: number;
    nearMissCount: number;
  }>;
  nonPunitiveNotice: true;
}

// ==========================================
// Phase 79: Clinical Handover, Shift Transfer & Continuity of Care
// ==========================================

export type ClinicalHandoverType =
  | 'Shift-to-Shift'
  | 'Doctor-to-Doctor'
  | 'Department-to-Department'
  | 'Branch Transfer'
  | 'Temporary Responsibility Transfer'
  | 'End-of-Day Pending Care';

export type ClinicalHandoverStatus =
  | 'Draft'
  | 'Submitted'
  | 'Awaiting Acknowledgement'
  | 'Clarification Requested'
  | 'Acknowledged'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type ClinicalHandoverPriority = 'Low' | 'Moderate' | 'High' | 'Urgent';

export interface HandoverSbarContent {
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
}

export type HandoverAttachedItemKind =
  | 'workflow_task'
  | 'lab_review'
  | 'radiology_review'
  | 'follow_up'
  | 'prescription_review'
  | 'consultation_doc';

export interface HandoverPendingItemRef {
  id: string;
  itemKind: HandoverAttachedItemKind;
  sourceCollection: string;
  sourceRecordId: string;
  referenceCode: string;
  title: string;
  statusAtAttachment: string;
  currentResponsibleUid?: string;
  currentResponsibleName?: string;
  currentResponsibleRole?: StaffRole;
  dueDate?: string;
  transferredOwnership: boolean;
  transferredAt?: string;
}

export interface HandoverClinicalContextSnapshot {
  capturedAt: string;
  clinicalAlerts: string[];
  allergiesSummary: string[];
  latestVitalsSummary?: string;
  latestVitalsRecordedAt?: string;
  pendingInvestigationsSummary: string[];
  pendingReportsReviewSummary: string[];
  activeCarePlansSummary: string[];
  followUpRequirementsSummary: string[];
  outstandingClinicalTasksSummary: string[];
  sourceTimestamps: {
    consultationUpdatedAt?: string;
    vitalsRecordedAt?: string;
    allergyUpdatedAt?: string;
    labUpdatedAt?: string;
    radiologyUpdatedAt?: string;
    carePlanUpdatedAt?: string;
  };
  readOnlySourceNotice: true;
}

export interface HandoverSubmittedSnapshot {
  handoverType: ClinicalHandoverType;
  priority: ClinicalHandoverPriority;
  sourceBranchId: string;
  destinationBranchId: string;
  sourceDepartment: string;
  destinationDepartment: string;
  receivingStaffUid: string;
  receivingStaffName: string;
  receivingStaffRole: StaffRole;
  patientReferenceId?: string;
  patientReferenceCode?: string;
  sbar: HandoverSbarContent;
  clinicalContext?: HandoverClinicalContextSnapshot;
  submittedAt: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: StaffRole;
}

export interface HandoverClarificationEntry {
  id: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: StaffRole;
  requestedAt: string;
  question: string;
  responseText?: string;
  respondedByUid?: string;
  respondedByName?: string;
  respondedAt?: string;
}

export interface HandoverAmendmentRecord {
  versionNumber: number;
  amendedAt: string;
  amendedByUid: string;
  amendedByName: string;
  amendedByRole: StaffRole;
  reason: string;
  previousSbar: HandoverSbarContent;
  updatedSbar: HandoverSbarContent;
  previousPriority: ClinicalHandoverPriority;
  updatedPriority: ClinicalHandoverPriority;
}

export type HandoverAuditAction =
  | 'Created'
  | 'DraftUpdated'
  | 'Submitted'
  | 'PatientIdentityConfirmed'
  | 'ClarificationRequested'
  | 'ClarificationResponded'
  | 'Acknowledged'
  | 'Reassigned'
  | 'Rejected'
  | 'InProgress'
  | 'Completed'
  | 'Cancelled'
  | 'Amended'
  | 'OverdueEscalated'
  | 'TaskOwnershipTransferred'
  | 'AccessDenied';

export interface HandoverAuditEntry {
  id: string;
  action: HandoverAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  timestamp: string;
  details: string;
}

export interface HandoverPatientIdentityConfirmation {
  verified: boolean;
  confirmedByUid?: string;
  confirmedByName?: string;
  confirmedAt?: string;
  matchedIdentifier?: string;
}

export interface HandoverStalenessAssessment {
  isStale: boolean;
  reasons: string[];
  snapshotAgeHours: number;
  liveVsSnapshotDifferences: string[];
}

export interface ClinicalHandoverRecord {
  id: string;
  handoverReference: string; // e.g. HND-2026-0001
  handoverType: ClinicalHandoverType;
  operationalOnly: boolean;
  confidentialClinicalMasked?: boolean;
  branchId: string; // owning branchId (= sourceBranchId)
  sourceBranchId: string;
  destinationBranchId: string;
  sourceDepartment: string;
  destinationDepartment: string;
  shiftLabel?: string;
  handoverDate: string; // YYYY-MM-DD
  handoverTime: string; // HH:mm
  acknowledgementDueAt: string; // ISO UTC timestamp
  priority: ClinicalHandoverPriority;
  status: ClinicalHandoverStatus;
  sourceStaffUid: string;
  sourceStaffName: string;
  sourceStaffRole: StaffRole;
  receivingStaffUid: string;
  receivingStaffName: string;
  receivingStaffRole: StaffRole;
  patientReferenceId?: string;
  patientReferenceCode?: string;
  patientIdentityConfirmation?: HandoverPatientIdentityConfirmation;
  sbar: HandoverSbarContent;
  clinicalContextSnapshot?: HandoverClinicalContextSnapshot;
  attachedTasks: HandoverPendingItemRef[];
  clarifications: HandoverClarificationEntry[];
  amendments: HandoverAmendmentRecord[];
  versionNumber: number;
  isAmended: boolean;
  lockedAfterAcknowledgement: boolean;
  submittedSnapshot?: HandoverSubmittedSnapshot;
  acknowledgedByUid?: string;
  acknowledgedByName?: string;
  acknowledgedByRole?: StaffRole;
  acknowledgedAt?: string;
  acknowledgementNotes?: string;
  rejectionOrReassignmentReason?: string;
  escalated: boolean;
  escalatedAt?: string;
  escalatedToUid?: string;
  escalatedToName?: string;
  completedAt?: string;
  completedByUid?: string;
  completedByName?: string;
  completionNotes?: string;
  cancelledAt?: string;
  cancelledByUid?: string;
  cancelledByName?: string;
  cancellationReason?: string;
  safetyBoundaryNotice: true;
  noAutoDiagnosisOrAckNotice: true;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  updatedByUid: string;
  createdAt: string;
  updatedAt: string;
  auditHistory: HandoverAuditEntry[];
}

export interface ReceiverAvailabilityResult {
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  available: boolean;
  statusLabel: 'Available / Scheduled' | 'Checked In' | 'On Approved Leave' | 'Checked Out' | 'No Duty Schedule';
  warnings: string[];
  activeShiftLabel?: string;
}

export interface ShiftHandoverReadinessSummary {
  date: string;
  branchScope: string;
  shiftStartIncomingCount: number;
  shiftEndOutgoingCount: number;
  departureWarnings: Array<{
    staffUid: string;
    staffName: string;
    staffRole: StaffRole;
    checkOutTime?: string;
    unresolvedHandoverIds: string[];
    unresolvedHandoverRefs: string[];
    message: string;
  }>;
  unavailableReceiverAlerts: Array<{
    handoverId: string;
    handoverReference: string;
    receivingStaffUid: string;
    receivingStaffName: string;
    reason: string;
  }>;
}

export interface ClinicalHandoverDashboardSummary {
  authorized: boolean;
  totalAccessible: number;
  incomingCount: number;
  outgoingCount: number;
  awaitingAcknowledgementCount: number;
  clarificationRequestedCount: number;
  highPriorityCount: number;
  pendingClinicalTasksCount: number;
  overdueCount: number;
  recentlyCompletedCount: number;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    incoming: number;
    awaitingAck: number;
    overdue: number;
    completed: number;
  }>;
  byType: Array<{
    handoverType: ClinicalHandoverType;
    total: number;
    active: number;
  }>;
}

// ============================================================================
// PHASE 80: CLINIC PATIENT SAFETY ALERTS & CLINICAL WARNING MANAGEMENT
// ============================================================================

export type PatientSafetyAlertCategory =
  | 'Known allergies'
  | 'Adverse drug reactions'
  | 'Medication safety warnings'
  | 'Critical clinical history'
  | 'Infection prevention precautions'
  | 'Fall and mobility risks'
  | 'Relevant procedure-related precautions'
  | 'Other doctor-verified safety concerns';

export type PatientSafetyAlertSeverity =
  | 'Low'
  | 'Moderate'
  | 'High'
  | 'Critical / STAT';

export type PatientSafetyAlertStatus =
  | 'Draft'
  | 'Submitted for Verification'
  | 'Verified'
  | 'Active'
  | 'Review Required'
  | 'Resolved'
  | 'Archived'
  | 'Rejected';

export type PatientSafetyAlertSource =
  | 'Doctor Verified'
  | 'Clinical Encounter'
  | 'Diagnostic / Lab Finding'
  | 'Pharmacy Clinical Review'
  | 'Patient Reported & Clinically Validated'
  | 'External Medical Record';

export type PatientSafetyAlertReviewDecision =
  | 'Maintained'
  | 'Amended'
  | 'Requires Re-Verification'
  | 'Resolved'
  | 'Archived';

export interface PatientSafetyAlertAcknowledgement {
  id: string;
  alertId: string;
  alertVersion: number;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  acknowledgedAt: string; // ISO
  encounterReference?: string; // consultationId, appointmentId, prescriptionId, handoverRef, etc.
  notes?: string;
  disclaimer: 'Acknowledged for clinical situational awareness. This acknowledgement does not constitute autonomous treatment determination.';
}

export interface PatientSafetyAlertVersionEntry {
  version: number;
  amendedAt: string;
  amendedByUid: string;
  amendedByName: string;
  amendedByRole: StaffRole;
  amendmentReason: string;
  snapshot: {
    title: string;
    description: string;
    category: PatientSafetyAlertCategory;
    severity: PatientSafetyAlertSeverity;
    clinicalRationale?: string;
    status: PatientSafetyAlertStatus;
    reviewDueDate?: string;
  };
}

export type PatientSafetyAlertAuditAction =
  | 'Created'
  | 'Updated'
  | 'SubmittedForVerification'
  | 'Verified'
  | 'Activated'
  | 'FlaggedForReview'
  | 'Reviewed'
  | 'Amended'
  | 'Acknowledged'
  | 'Resolved'
  | 'Archived'
  | 'Rejected';

export interface PatientSafetyAlertAuditEntry {
  id: string;
  action: PatientSafetyAlertAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient' | 'System';
  timestamp: string; // ISO
  details: string;
  reason?: string;
}

export interface PatientSafetyAlert {
  id: string;
  alertReference: string; // e.g., PSA-2026-0001
  patientId: string;
  patientCode?: string;
  patientName: string;
  patientAgeGender?: string;
  category: PatientSafetyAlertCategory;
  title: string;
  description: string;
  clinicalRationale?: string;
  severity: PatientSafetyAlertSeverity;
  source: PatientSafetyAlertSource;
  supportingReference?: string; // e.g. consultationId, labResultId, incidentId, prescriptionId
  branchId: string;
  branchIds?: string[];
  branchVisibility: 'Single Branch' | 'All Branches';
  status: PatientSafetyAlertStatus;
  version: number;
  isCurrentVersion: boolean;
  rootAlertId?: string;
  previousVersionId?: string;
  amendmentReason?: string;
  resolutionReason?: string;
  resolvedAt?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  archivalReason?: string;
  archivedAt?: string;
  archivedByUid?: string;
  archivedByName?: string;
  rejectionReason?: string;
  rejectedAt?: string;
  rejectedByUid?: string;
  rejectedByName?: string;
  verifiedAt?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedByRole?: StaffRole;
  verificationNotes?: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  reviewDueDate?: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  lastReviewedByUid?: string;
  lastReviewedByName?: string;
  reviewComments?: string;
  reviewDecision?: PatientSafetyAlertReviewDecision;
  patientPortalApproved: boolean;
  patientFacingSummary?: string;
  safetyNotice: true;
  noAutoFactNotice: true;
  acknowledgements: PatientSafetyAlertAcknowledgement[];
  versionHistory: PatientSafetyAlertVersionEntry[];
  auditHistory: PatientSafetyAlertAuditEntry[];
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedByUid: string;
  updatedByName?: string;
  updatedAt: string;
}

export interface PatientSafetyAlertDashboardSummary {
  authorized: boolean;
  totalActive: number;
  totalAwaitingVerification: number;
  totalReviewRequired: number;
  totalOverdueReview: number;
  totalCritical: number;
  recentlyAmendedCount: number;
  totalResolved: number;
  byCategory: Array<{
    category: PatientSafetyAlertCategory;
    count: number;
    criticalCount: number;
  }>;
  bySeverity: Array<{
    severity: PatientSafetyAlertSeverity;
    count: number;
  }>;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    activeCount: number;
    pendingVerificationCount: number;
    overdueReviewCount: number;
  }>;
  byStatus: Array<{
    status: PatientSafetyAlertStatus;
    count: number;
  }>;
}

// ============================================================================
// PHASE 81: CLINICAL QUALITY INDICATORS, AUDITS & CONTINUOUS IMPROVEMENT
// ============================================================================

export type ClinicalQualityIndicatorKey =
  | 'patient_identification_compliance'
  | 'clinical_documentation_completeness'
  | 'prescription_review_compliance'
  | 'allergy_documentation_completeness'
  | 'follow_up_completion_rates'
  | 'investigation_result_review_completion'
  | 'patient_handover_acknowledgement_rates'
  | 'infection_prevention_checklist_compliance'
  | 'patient_feedback_resolution_rates'
  | 'patient_safety_action_closure_rates'
  | 'custom_clinical_indicator';

export type ClinicalQualityIndicatorCategory =
  | 'Patient Safety'
  | 'Clinical Documentation'
  | 'Medication & Pharmacy'
  | 'Care Continuity'
  | 'Diagnostics & Lab'
  | 'Infection Prevention'
  | 'Patient Experience'
  | 'Operational Quality';

export interface ClinicalQualityIndicatorDefinitionChange {
  id: string;
  changedAt: string;
  changedByUid: string;
  changedByName: string;
  changedByRole: StaffRole;
  reason: string;
  previousTargetValue: number;
  newTargetValue: number;
  previousMeasurementDefinition: string;
  newMeasurementDefinition: string;
}

export interface ClinicalQualityIndicatorDefinition {
  id: string;
  indicatorCode: string; // e.g., CQI-2026-0001
  indicatorKey: ClinicalQualityIndicatorKey;
  name: string;
  description: string;
  category: ClinicalQualityIndicatorCategory;
  measurementDefinition: string;
  numeratorDefinition: string;
  denominatorDefinition: string;
  unit: '%' | 'count';
  targetValue: number;
  targetDirection: 'higher_is_better' | 'lower_is_better';
  clinicDefinedTarget: true; // Strictly configured by clinic administrators; never invented external clinical benchmarks
  targetRationale: string;
  branchId: string; // 'all' or specific branchId
  department: string; // 'all' or specific department
  dataSource: string;
  active: boolean;
  version: number;
  definitionHistory: ClinicalQualityIndicatorDefinitionChange[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export interface ClinicalQualityIndicatorComputedResult {
  indicatorId: string;
  indicatorCode: string;
  indicatorKey: ClinicalQualityIndicatorKey;
  name: string;
  description: string;
  category: ClinicalQualityIndicatorCategory;
  measurementDefinition: string;
  numeratorDefinition: string;
  denominatorDefinition: string;
  numeratorCount: number;
  denominatorCount: number;
  zeroDenominator: boolean;
  actualValue: number | null; // null when denominator === 0
  unit: '%' | 'count';
  targetValue: number;
  targetDirection: 'higher_is_better' | 'lower_is_better';
  targetMet: boolean | null; // null when denominator === 0
  varianceFromTarget: number | null;
  clinicDefinedTarget: true;
  targetRationale: string;
  reportingPeriodStart: string; // YYYY-MM-DD
  reportingPeriodEnd: string; // YYYY-MM-DD
  branchId: string;
  department: string;
  dataSource: string;
  lastCalculatedAt: string; // ISO
  active: boolean;
}

export type ClinicalQualityAuditType =
  | 'Clinical documentation audits'
  | 'Pharmacy process audits'
  | 'Laboratory workflow audits'
  | 'Patient safety audits'
  | 'Infection prevention audits'
  | 'Operational quality audits';

export type ClinicalQualityAuditStatus =
  | 'Planned'
  | 'Checklist Ready'
  | 'In Progress'
  | 'Submitted for Review'
  | 'Returned for Revision'
  | 'Reviewed'
  | 'Approved'
  | 'Closed';

export type AuditChecklistResponse =
  | 'Pending'
  | 'Compliant'
  | 'Partial'
  | 'Non-Compliant'
  | 'N/A';

export interface ClinicalQualityAuditChecklistItem {
  id: string;
  section: string;
  criterion: string;
  guidance?: string;
  required: boolean;
  response: AuditChecklistResponse;
  evidenceNote?: string;
}

export type AuditFindingSeverity = 'Observation' | 'Minor' | 'Major' | 'Critical';

export interface ClinicalQualityAuditFinding {
  id: string;
  findingCode: string; // e.g., FND-01
  severity: AuditFindingSeverity;
  summary: string;
  affectedProcess: string;
  requiresCorrectiveAction: boolean;
  linkedCapaId?: string;
  linkedCapaCode?: string;
  linkedCapaSource?: 'patientSafetyCapas' | 'qualityCapaPlans';
  linkedImprovementPlanId?: string;
  linkedImprovementPlanCode?: string;
}

export interface ClinicalQualityAuditTrailEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'System';
  details: string;
  previousStatus?: string;
  newStatus?: string;
}

export interface ClinicalQualityAuditRecord {
  id: string;
  auditCode: string; // CQA-2026-0001
  title: string;
  auditType: ClinicalQualityAuditType;
  branchId: string;
  department: string;
  scheduledDate: string; // YYYY-MM-DD
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  scopeSummary: string;
  status: ClinicalQualityAuditStatus;
  checklistItems: ClinicalQualityAuditChecklistItem[];
  checklistCompliancePct: number | null; // null if no scored items (0 denominator)
  evidenceStorageKeys: string[]; // Sanitized private storage keys; zero PII or secret keys
  findings: ClinicalQualityAuditFinding[];
  auditorUid: string;
  auditorName: string;
  auditorRole: StaffRole;
  reviewerUid?: string;
  reviewerName?: string;
  reviewerRole?: StaffRole;
  reviewerComments?: string;
  reviewedAt?: string;
  approverUid?: string;
  approverName?: string;
  approverRole?: StaffRole;
  approvalNotes?: string;
  approvedAt?: string;
  closureNotes?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  immutableClosed: boolean;
  linkedCapaIds: string[];
  linkedImprovementPlanIds: string[];
  confidentialClinicalRestricted: boolean;
  noAutoJudgmentNotice: true;
  zeroPatientPiiNotice: true;
  auditHistory: ClinicalQualityAuditTrailEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export type PdsaStage = 'Plan' | 'Do' | 'Study' | 'Act';

export type ImprovementPlanStatus =
  | 'Draft'
  | 'Active'
  | 'Verification Pending'
  | 'On Hold'
  | 'Closed';

export type ImprovementClosureDecision =
  | 'Sustained & Closed'
  | 'Standardized Across Branch'
  | 'Closed - Partial Target'
  | 'Closed - Superseded';

export interface PdsaStageTransitionEntry {
  id: string;
  fromStage: PdsaStage | 'None';
  toStage: PdsaStage;
  transitionedAt: string;
  assessedByUid: string;
  assessedByName: string;
  assessedByRole: StaffRole;
  stageNotes: string;
  humanAssessedOnly: true;
}

export interface ImprovementProgressUpdate {
  id: string;
  recordedAt: string;
  recordedByUid: string;
  recordedByName: string;
  recordedByRole: StaffRole;
  pdsaStage: PdsaStage;
  progressPct: number;
  summary: string;
  evidenceStorageKeys?: string[];
}

export interface ImprovementPlanVersionSnapshot {
  versionNumber: number;
  amendedAt: string;
  amendedByUid: string;
  amendedByName: string;
  amendedByRole: StaffRole;
  amendmentReason: string;
  snapshot: {
    title: string;
    identifiedOpportunity: string;
    objective: string;
    plannedAction: string;
    dueDate: string;
    successMeasurement: string;
    responsibleUid: string;
    responsibleName: string;
    pdsaStage: PdsaStage;
    status: ImprovementPlanStatus;
  };
}

export interface ClinicalQualityImprovementPlan {
  id: string;
  planCode: string; // CIP-2026-0001
  title: string;
  sourceType: 'Quality Audit Finding' | 'Quality Indicator' | 'Combined';
  linkedAuditId?: string;
  linkedAuditCode?: string;
  linkedFindingId?: string;
  linkedIndicatorId?: string;
  linkedIndicatorCode?: string;
  linkedIndicatorName?: string;
  branchId: string;
  department: string;
  identifiedOpportunity: string;
  objective: string;
  plannedAction: string;
  responsibleUid: string;
  responsibleName: string;
  responsibleRole: StaffRole;
  dueDate: string; // YYYY-MM-DD
  successMeasurement: string;
  pdsaStage: PdsaStage;
  pdsaNotes: {
    plan: string;
    do: string;
    study: string;
    act: string;
  };
  pdsaStageHistory: PdsaStageTransitionEntry[];
  status: ImprovementPlanStatus;
  progressUpdates: ImprovementProgressUpdate[];
  verificationEvidenceRefs: string[];
  verificationNotes?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  closureDecision?: ImprovementClosureDecision;
  closureNotes?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  versionNumber: number;
  versionHistory: ImprovementPlanVersionSnapshot[];
  noAutoEffectivenessNotice: true;
  zeroPatientPiiNotice: true;
  auditHistory: ClinicalQualityAuditTrailEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export interface ClinicalQualityDashboardSummary {
  authorized: boolean;
  accountantAggregateOnly: boolean;
  totalActiveIndicators: number;
  indicatorsMeetingTarget: number;
  indicatorsBelowTarget: number;
  indicatorsZeroDenominator: number;
  openAuditsCount: number;
  pendingAuditReviewsCount: number;
  completedAuditsCount: number;
  openImprovementPlansCount: number;
  overdueImprovementPlansCount: number;
  closedImprovementPlansCount: number;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    indicatorsMeetingTarget: number;
    indicatorsBelowTarget: number;
    openAudits: number;
    completedAudits: number;
    openPlans: number;
    overduePlans: number;
  }>;
  byCategory: Array<{
    category: ClinicalQualityIndicatorCategory;
    indicatorCount: number;
    meetingTarget: number;
    belowTarget: number;
    zeroDenominator: number;
  }>;
  completedAuditSummaries: Array<{
    auditId: string;
    auditCode: string;
    title: string;
    auditType: ClinicalQualityAuditType;
    branchId: string;
    department: string;
    status: ClinicalQualityAuditStatus;
    checklistCompliancePct: number | null;
    findingsCount: number;
    closedAt?: string;
  }>;
}

// --- Phase 83: Clinical Governance, Medical Policy & Compliance Oversight ---

export type ClinicalGovernancePolicyCategory =
  | 'Clinical Practice'
  | 'Patient Safety'
  | 'Medication Management'
  | 'Infection Prevention'
  | 'Laboratory and Diagnostics'
  | 'Medical Documentation'
  | 'Patient Privacy'
  | 'Emergency Response'
  | 'Staff Responsibilities & Operations';

export type ClinicalGovernancePolicyStatus =
  | 'Draft'
  | 'Submitted for Review'
  | 'Under Review'
  | 'Approved'
  | 'Published'
  | 'Rejected'
  | 'Archived';

export interface ClinicalGovernancePolicyVersion {
  version: number;
  status: string;
  content: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
  changeNote?: string;
}

export interface ClinicalGovernancePolicyRecord {
  id: string;
  policyCode: string; // e.g., POL-2026-0001
  title: string;
  category: ClinicalGovernancePolicyCategory;
  purpose: string;
  scope: string;
  policyOwnerUid: string;
  policyOwnerName: string;
  department: string;
  applicableBranches: string[]; // branchIds or ['all']
  content: string;
  effectiveDate: string; // YYYY-MM-DD
  reviewDate: string; // YYYY-MM-DD
  status: ClinicalGovernancePolicyStatus;
  version: number;
  versionHistory: ClinicalGovernancePolicyVersion[];
  authorUid: string;
  authorName: string;
  approverUid?: string;
  approverName?: string;
  approvedAt?: string;
  rejectedReason?: string;
  archivedReason?: string;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface GovernanceCommitteeMember {
  uid: string;
  name: string;
  role: StaffRole;
}

export interface GovernanceCommitteeRecord {
  id: string;
  committeeCode: string;
  name: string;
  purpose: string;
  chairpersonUid: string;
  chairpersonName: string;
  members: GovernanceCommitteeMember[];
  meetingSchedule: string;
  active: boolean;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommitteeMeetingAgendaItem {
  id: string;
  topic: string;
  description: string;
  assignedActionIds?: string[];
}

export interface CommitteeMeetingDecision {
  id: string;
  topic: string;
  decisionSummary: string;
  authoredByUid: string;
  authoredByName: string;
  timestamp: string;
}

export interface CommitteeMeetingRecord {
  id: string;
  committeeId: string;
  committeeName: string;
  meetingDate: string; // YYYY-MM-DD
  agendaItems: CommitteeMeetingAgendaItem[];
  decisions: CommitteeMeetingDecision[];
  minutes: string;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export interface InternalComplianceChecklistItem {
  id: string;
  item: string;
  compliant: boolean;
  remarks?: string;
}

export type InternalComplianceOutcome =
  | 'Satisfactory'
  | 'Needs Improvement'
  | 'Non-Compliant'
  | 'Pending CAPA';

export type InternalComplianceApprovalStatus =
  | 'Draft'
  | 'Submitted'
  | 'Approved'
  | 'Closed';

export interface InternalComplianceReviewRecord {
  id: string;
  reviewCode: string;
  scope: string;
  linkedPolicyId?: string;
  linkedPolicyTitle?: string;
  branchId: string;
  department: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerRole: StaffRole;
  checklist: InternalComplianceChecklistItem[];
  evidenceReferences?: string;
  findings: string;
  linkedCapaId?: string;
  outcome: InternalComplianceOutcome;
  approvalStatus: InternalComplianceApprovalStatus;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type StaffPolicyAcknowledgementStatus = 'Pending' | 'Acknowledged';

export interface StaffPolicyAcknowledgementRecord {
  id: string;
  policyId: string;
  policyCode: string;
  policyTitle: string;
  policyVersion: number;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  branchId: string;
  status: StaffPolicyAcknowledgementStatus;
  acknowledgedAt?: string;
  reminderCount: number;
  reminderLastSentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type GovernanceActionStatus =
  | 'Pending'
  | 'In Progress'
  | 'Evidence Submitted'
  | 'Verified & Closed'
  | 'Overdue';

export interface GovernanceActionProgressUpdate {
  id: string;
  timestamp: string;
  authorUid: string;
  authorName: string;
  updateText: string;
}

export interface GovernanceActionRecord {
  id: string;
  actionCode: string;
  title: string;
  description: string;
  category?: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  dueDate: string; // YYYY-MM-DD
  assignedStaffUid: string;
  assignedStaffName: string;
  assignedStaffRole: StaffRole;
  branchId: string;
  status: GovernanceActionStatus;
  progressUpdates: GovernanceActionProgressUpdate[];
  evidenceReferences?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Phase 84: Staff Training, Competency & Professional Development ---

export type StaffTrainingCategory =
  | 'Patient Safety'
  | 'Infection Prevention'
  | 'Emergency Preparedness'
  | 'Medication Safety'
  | 'Clinical Documentation'
  | 'Patient Privacy & Data Protection'
  | 'Laboratory Safety'
  | 'Radiology Safety'
  | 'Pharmacy Operations'
  | 'Reception & Patient Communication'
  | 'Equipment Handling'
  | 'Fire Safety & Biomedical Waste';

export type StaffTrainingStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Overdue'
  | 'Cancelled';

export interface StaffTrainingRecord {
  id: string;
  trainingCode: string; // e.g., TRN-2026-0001
  title: string;
  description: string;
  category: StaffTrainingCategory;
  learningObjectives: string[];
  department: string;
  applicableBranches: string[]; // branchIds or ['all']
  trainerUid: string;
  trainerName: string;
  scheduledDate: string; // YYYY-MM-DD
  completionDeadline: string; // YYYY-MM-DD
  status: StaffTrainingStatus;
  linkedPolicyId?: string;
  linkedPolicyCode?: string;
  linkedPolicyVersion?: number;
  approvedMaterialUrls?: string[];
  trainerFeedback?: string;
  branchId: string;
  createdAt: string;
  updatedAt: string;
}

export type StaffTrainingAssignmentStatus =
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Overdue'
  | 'Exempted';

export interface StaffTrainingAssignmentRecord {
  id: string;
  assignmentCode: string; // e.g., TRA-2026-0001
  trainingId: string;
  trainingCode: string;
  trainingTitle: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  assignedAt: string;
  assignedByUid: string;
  assignedByName: string;
  completionDeadline: string;
  status: StaffTrainingAssignmentStatus;
  attendanceRecorded: boolean;
  attendedAt?: string;
  completedAt?: string;
  completionScore?: number;
  trainerNotes?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  policyAcknowledgementRequired?: boolean;
  policyAcknowledged?: boolean;
  policyAcknowledgedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type CompetencyResult =
  | 'Not Assessed'
  | 'Competent'
  | 'Further Training Required'
  | 'Reassessment Pending';

export interface StaffCompetencyHistoryEntry {
  result: CompetencyResult;
  date: string;
  assessorUid: string;
  assessorName: string;
  feedback: string;
}

export interface StaffCompetencyRecord {
  id: string;
  competencyCode: string; // e.g., CMP-2026-0001
  title: string;
  relatedJobRole: StaffRole;
  assessmentCriteria: string[];
  assessmentMethod: string;
  staffUid: string;
  staffName: string;
  department: string;
  branchId: string;
  assessorUid: string;
  assessorName: string;
  assessorRole: StaffRole;
  assessmentDate: string;
  result: CompetencyResult;
  evidenceReferences: string;
  feedback: string;
  reassessmentDate?: string;
  history: StaffCompetencyHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type InternalCertificateStatus = 'Active' | 'Renewal Due' | 'Expired' | 'Revoked';

export interface InternalTrainingCertificateRecord {
  id: string;
  certificateCode: string; // e.g., CRT-2026-0001
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId?: string;
  trainingId: string;
  trainingCode: string;
  trainingTitle: string;
  completionDate: string;
  issuingAuthority: string;
  validityMonths?: number;
  renewalDueDate?: string;
  status: InternalCertificateStatus;
  certificateDisclaimer: string; // Explicit notice that certificate is an internal clinic verification and NOT statutory licensure
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 86 — CLINIC STAFF SCHEDULING, WORKFORCE PLANNING & DUTY ROSTER OPTIMIZATION
// ============================================================================

export type WorkforceShiftCategory =
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Night'
  | 'Flexible'
  | 'Custom';

export type WorkforceShiftStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Published'
  | 'Completed'
  | 'Cancelled';

export type WorkforceApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export type WorkforceAssignmentStatus = 'Assigned' | 'Removed';

export interface WorkforceShiftAssignment {
  id: string;
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  status: WorkforceAssignmentStatus;
  assignedAt: string;
  assignedByUid: string;
  assignedByName: string;
  removedAt?: string;
  removedByUid?: string;
  removalReason?: string;
}

export interface WorkforceShiftAmendmentEntry {
  id: string;
  timestamp: string;
  rosterVersion: number;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  reason?: string;
  details: string;
}

export interface WorkforceShiftRecord {
  id: string;
  shiftCode: string; // e.g. SHF-2026-0001
  title: string;
  shiftCategory: WorkforceShiftCategory;
  branchId: string;
  department: string;
  timezone: string; // e.g. Asia/Kolkata
  date: string; // YYYY-MM-DD (shift start date in branch timezone)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  isOvernight: boolean; // True when endTime <= startTime (ends on date + 1)
  requiredStaffCount: number;
  requiredCredentialTypes?: StaffCredentialType[];
  assignments: WorkforceShiftAssignment[];
  shiftStatus: WorkforceShiftStatus;
  approvalStatus: WorkforceApprovalStatus;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  rosterId?: string;
  rosterVersion: number;
  assignmentLockVersion: number; // Optimistic concurrency token for transaction-safe updates
  allowHolidayOverride?: boolean;
  notes?: string;
  amendmentHistory: WorkforceShiftAmendmentEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkforceRosterSnapshotShift {
  shiftId: string;
  shiftCode: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  department: string;
  requiredStaffCount: number;
  assignedStaffUids: string[];
  assignedStaffNames: string[];
}

export interface WorkforceRosterVersionRecord {
  id: string;
  rosterCode: string; // e.g. RST-2026-0001
  branchId: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  versionNumber: number;
  publishedByUid: string;
  publishedByName: string;
  publishedAt: string;
  notes?: string;
  shiftsSnapshot: WorkforceRosterSnapshotShift[];
  totalShiftCount: number;
  totalAssignedPositions: number;
  totalRequiredPositions: number;
  immutable: true;
  createdAt: string;
}

export type WorkforceCoverageDepartment =
  | 'Doctor Availability'
  | 'Pharmacy Staffing'
  | 'Reception Coverage'
  | 'Laboratory Staffing'
  | 'Radiology Staffing'
  | 'Custom Department';

export interface WorkforceCoverageRequirement {
  id: string;
  branchId: string;
  department: string;
  indicatorGroup: WorkforceCoverageDepartment;
  targetMinStaffPerShift: number;
  targetDailyStaffCount: number;
  targetBasis: 'Clinic-Defined Operational Target';
  disclaimerNotice: string;
  active: boolean;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export type ShiftSwapRequestType = 'Shift Swap' | 'Replacement Request';

export type ShiftSwapStatus =
  | 'Pending Counterpart'
  | 'Pending Manager Approval'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

export interface ShiftSwapHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: ShiftSwapStatus;
  newStatus: ShiftSwapStatus;
  notes?: string;
}

export interface ShiftSwapRequestRecord {
  id: string;
  swapCode: string; // e.g. SWP-2026-0001
  requestType: ShiftSwapRequestType;
  branchId: string;
  department: string;
  sourceShiftId: string;
  sourceShiftCode: string;
  sourceDate: string;
  sourceTimeWindow: string;
  requesterStaffId: string;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole;
  targetShiftId?: string;
  targetShiftCode?: string;
  targetDate?: string;
  targetTimeWindow?: string;
  targetStaffId: string;
  targetUid: string;
  targetName: string;
  targetRole: StaffRole;
  reason: string;
  status: ShiftSwapStatus;
  counterpartAcceptedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  history: ShiftSwapHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkforceCoverageGapIndicator {
  branchId: string;
  department: string;
  indicatorGroup: WorkforceCoverageDepartment;
  targetMinStaffPerShift: number;
  targetDailyStaffCount: number;
  scheduledStaffCount: number;
  requiredPositions: number;
  filledPositions: number;
  unfilledPositions: number;
  coveragePercent: number;
  status: 'Adequate' | 'Under-Target' | 'Critical Gap';
  targetBasis: 'Clinic-Defined Operational Target';
}

export interface WorkforceAnalyticsSummary {
  periodStart: string;
  periodEnd: string;
  totalShifts: number;
  publishedShifts: number;
  unfilledShiftsCount: number;
  totalRequiredPositions: number;
  totalFilledPositions: number;
  scheduledStaffHours: number; // Strictly scheduled roster hours (distinct from actual attendance hours)
  recordedAttendanceDaysCount: number;
  overtimeIndicatorStaffCount: number; // Informational indicator (>48h/week scheduled), non-punitive
  overtimeStaffNotices: Array<{ staffUid: string; staffName: string; scheduledHours: number }>;
  pendingSwapCount: number;
  approvedSwapCount: number;
  rejectedSwapCount: number;
  absenceCoverageGapCount: number;
  departmentCoverage: WorkforceCoverageGapIndicator[];
  branchBreakdown: Record<
    string,
    { totalShifts: number; unfilledShifts: number; scheduledHours: number; filledPositions: number; requiredPositions: number }
  >;
}

// ============================================================================
// PHASE 87 — CLINIC STAFF PERFORMANCE, APPRAISAL & PROFESSIONAL DEVELOPMENT
// ============================================================================

export type AppraisalCycleStatus = 'Draft' | 'Open' | 'Closed' | 'Archived';

export type AppraisalRecordStatus =
  | 'Draft'
  | 'Self-Assessment'
  | 'Manager Review'
  | 'Revision Requested'
  | 'Approved'
  | 'Closed';

export type AppraisalEvaluationCategory =
  | 'Professional Conduct & Teamwork'
  | 'Communication & Patient Service'
  | 'Punctuality & Attendance Summaries'
  | 'Assigned Operational Responsibilities'
  | 'Training & Verified Competency Progress'
  | 'Documentation & Workflow Compliance'
  | 'Individual Development Objectives';

export type QualitativePerformanceDescriptor =
  | 'Exceeds Expectations'
  | 'Meets Expectations'
  | 'Developing'
  | 'Needs Support';

export type AppraisalDisputeStatus =
  | 'None'
  | 'Submitted'
  | 'Under Review'
  | 'Resolved - Revision Issued'
  | 'Resolved - Upheld';

export interface AppraisalCategoryEvaluation {
  category: AppraisalEvaluationCategory;
  recordedFactsSummary: string; // Read-only operational facts strictly distinct from reviewer opinions
  reviewerObservations: string; // Reviewer contextual observation & qualitative note
  staffSelfNotes?: string;
  qualitativeDescriptor?: QualitativePerformanceDescriptor;
  evidenceRefs?: string[];
}

export interface StaffReadOnlyReferenceSnapshot {
  capturedAt: string;
  attendanceRecordedDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  approvedLeaveDays: number;
  trainingAssignedCount: number;
  trainingCompletedCount: number;
  trainingOverdueCount: number;
  competencyAssessedCount: number;
  competentCount: number;
  reassessmentPendingCount: number;
  referenceBoundaryNotice: string;
}

export interface AppraisalVersionSnapshot {
  versionNumber: number;
  capturedAt: string;
  capturedByUid: string;
  capturedByName: string;
  capturedByRole: StaffRole;
  reason: string;
  statusAtCapture: AppraisalRecordStatus;
  categoryEvaluations: AppraisalCategoryEvaluation[];
  strengths: string;
  improvementAreas: string;
  managerFeedback: string;
  staffComments?: string;
  evidenceReferences: string[];
}

export interface AppraisalHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: AppraisalRecordStatus;
  newStatus: AppraisalRecordStatus;
  revisionNumber: number;
  details: string;
}

export interface AppraisalCycleRecord {
  id: string;
  cycleCode: string; // e.g. CYC-2026-0001
  title: string;
  periodLabel: string; // e.g. "H2 2026"
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  branchScopeIds: string[]; // Empty array means all clinic branches
  applicableRoles: StaffRole[];
  evaluationCategories: AppraisalEvaluationCategory[];
  status: AppraisalCycleStatus;
  notes?: string;
  closedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAppraisalRecord {
  id: string;
  appraisalCode: string; // e.g. APR-2026-0001
  cycleId: string;
  cycleCode: string;
  cycleTitle: string;
  periodLabel: string;
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerRole: StaffRole;
  status: AppraisalRecordStatus;
  revisionNumber: number;
  lockVersion: number;
  dueDate: string;
  readOnlyReferences: StaffReadOnlyReferenceSnapshot;
  categoryEvaluations: AppraisalCategoryEvaluation[];
  selfAssessmentStrengths?: string;
  selfAssessmentChallenges?: string;
  selfAssessmentSummary?: string;
  selfAssessmentSubmittedAt?: string;
  strengths: string;
  improvementAreas: string;
  managerFeedback: string;
  evidenceReferences: string[];
  revisionReason?: string;
  staffComments?: string;
  acknowledgedByStaff: boolean;
  acknowledgedAt?: string;
  disputeStatus: AppraisalDisputeStatus;
  disputeReason?: string;
  disputeSubmittedAt?: string;
  disputeResolutionNotes?: string;
  disputeResolvedAt?: string;
  disputeResolvedByName?: string;
  confidentialReviewerNotes?: string;
  confidentialNoteUpdatedByUid?: string;
  confidentialNoteUpdatedAt?: string;
  submittedForReviewAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedAt?: string;
  immutableSnapshot?: AppraisalVersionSnapshot;
  versionHistory: AppraisalVersionSnapshot[];
  history: AppraisalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type DevelopmentGoalStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Postponed'
  | 'Cancelled';

export interface DevelopmentGoalMilestone {
  id: string;
  title: string;
  targetDate: string;
  completed: boolean;
  completedAt?: string;
}

export interface DevelopmentGoalProgressEntry {
  id: string;
  timestamp: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus: DevelopmentGoalStatus;
  newStatus: DevelopmentGoalStatus;
  progressPercent: number;
  note: string;
  reason?: string;
  reviewMeetingDate?: string;
}

export interface StaffDevelopmentGoalRecord {
  id: string;
  goalCode: string; // e.g. GOL-2026-0001
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  managerUid: string;
  managerName: string;
  appraisalId?: string;
  appraisalCode?: string;
  title: string;
  description: string;
  targetDate: string;
  status: DevelopmentGoalStatus;
  progressPercent: number;
  milestones: DevelopmentGoalMilestone[];
  linkedTrainingIds: string[];
  linkedCompetencyIds: string[];
  reviewMeetingDate?: string;
  reviewMeetingNotes?: string;
  statusChangeReason?: string;
  linkedTaskIds: string[];
  history: DevelopmentGoalProgressEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type StaffRecognitionSupportType =
  | 'Recognition'
  | 'Coaching Plan'
  | 'Improvement Support Plan';

export type StaffRecognitionSupportStatus =
  | 'Active'
  | 'Acknowledged'
  | 'In Review'
  | 'Completed'
  | 'Closed';

export interface StaffRecognitionSupportHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  details: string;
}

export interface StaffRecognitionSupportRecord {
  id: string;
  recordCode: string; // e.g. REC-2026-0001 or SUP-2026-0001
  recordType: StaffRecognitionSupportType;
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  authorUid: string;
  authorName: string;
  authorRole: StaffRole;
  title: string;
  summary: string;
  positiveContribution?: string;
  supportObjectives?: string[];
  reviewDate?: string;
  staffResponse?: string;
  acknowledgedByStaff: boolean;
  acknowledgedAt?: string;
  confidentialReviewerNotes?: string;
  status: StaffRecognitionSupportStatus;
  nonDisciplinaryNotice: string;
  history: StaffRecognitionSupportHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffPerformanceDashboardSummary {
  totalAppraisals: number;
  draftCount: number;
  pendingSelfAssessmentCount: number;
  pendingManagerReviewCount: number;
  revisionRequestedCount: number;
  approvedOrClosedCount: number;
  acknowledgedCount: number;
  overdueAppraisalsCount: number;
  upcomingDeadlinesCount: number;
  activeCyclesCount: number;
  totalGoalsCount: number;
  goalsInProgressCount: number;
  goalsCompletedCount: number;
  avgGoalProgressPercent: number;
  recognitionCount: number;
  coachingAndSupportCount: number;
  departmentTrends: Array<{
    department: string;
    totalAppraisals: number;
    completedCount: number;
    pendingCount: number;
    avgGoalProgress: number;
  }>;
  branchTrends: Array<{
    branchId: string;
    totalAppraisals: number;
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
  }>;
}

// ============================================================================
// PHASE 88 — CLINIC STAFF WELLNESS, OCCUPATIONAL HEALTH & WORKPLACE SAFETY
// ============================================================================

export type WellnessProgramCategory =
  | 'Voluntary Programme'
  | 'General Wellbeing Resource'
  | 'Ergonomics & Rest Guide'
  | 'Peer Support Session'
  | 'Wellness Announcement';

export type WellnessProgramStatus = 'Draft' | 'Active' | 'Archived';

export type WellnessEnergyBand = 'Energized' | 'Balanced' | 'Stretched' | 'Need Break';
export type WellnessWorkloadFeel = 'Manageable' | 'Busy' | 'Heavy';

export interface StaffWellnessProgramRecord {
  id: string;
  programCode: string; // e.g. WEL-2026-0001
  title: string;
  category: WellnessProgramCategory;
  description: string;
  resourceGuidance: string;
  internalKbDocRef?: string;
  branchScopeIds: string[]; // Empty = all branches
  department?: string;
  scheduleLabel?: string;
  status: WellnessProgramStatus;
  voluntaryParticipationNotice: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffWellnessParticipationRecord {
  id: string; // deterministic `${programId}__${staffUid}` or check-in id
  programId: string;
  programCode: string;
  programTitle: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  branchId: string;
  department: string;
  recordType: 'Program Enrollment' | 'Optional Check-In';
  participating: boolean;
  declinedExplicitly?: boolean;
  withdrawnAt?: string;
  energyBand?: WellnessEnergyBand;
  workloadFeel?: WellnessWorkloadFeel;
  restedBeforeShift?: boolean;
  nonSensitiveNote?: string;
  checkedInDate?: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export type OccupationalHealthAssessmentType =
  | 'Post-Exposure Review'
  | 'Fitness-for-Duty Administrative Status'
  | 'Immunization / Screening Status'
  | 'Work Restriction Review'
  | 'Scheduled Follow-Up';

export type OccupationalHealthAssessmentStatus =
  | 'Pending Assignment'
  | 'Scheduled'
  | 'In Review'
  | 'Assessed'
  | 'Follow-Up Required'
  | 'Closed';

export type OccupationalFitnessStatus =
  | 'Not Assessed'
  | 'Fit for Duty'
  | 'Fit with Temporary Restriction'
  | 'Temporarily Restricted'
  | 'Pending OH Review';

export type OccupationalWorkRestrictionType =
  | 'None'
  | 'Temporary Light Duty'
  | 'Avoid Heavy Lifting'
  | 'No Sterile / Sharps Duty Pending Review'
  | 'Modified Shift Pattern'
  | 'Other Authorized Restriction';

export type OccupationalDocumentVerificationStatus =
  | 'Unverified'
  | 'Pending Verification'
  | 'Verified'
  | 'Expired';

export interface OccupationalHealthHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: OccupationalHealthAssessmentStatus;
  newStatus: OccupationalHealthAssessmentStatus;
  nonMedicalSummary: string;
}

/**
 * Administrative & Scheduling-Safe Occupational Health Record.
 * Deliberately excludes clinical diagnoses, detailed medical histories, prescriptions,
 * or confidential assessment notes (which live in OccupationalHealthConfidentialRecord).
 */
export interface OccupationalHealthRecord {
  id: string;
  recordCode: string; // e.g. OHR-2026-0001
  staffId: string;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  department: string;
  branchId: string;
  assessmentType: OccupationalHealthAssessmentType;
  assessmentStatus: OccupationalHealthAssessmentStatus;
  fitnessForDutyStatus: OccupationalFitnessStatus;
  workRestrictionStatus: OccupationalWorkRestrictionType;
  workRestrictionReviewDate?: string; // YYYY-MM-DD
  followUpDueDate?: string; // YYYY-MM-DD
  documentVerificationStatus: OccupationalDocumentVerificationStatus;
  privateDocumentKey?: string; // Private clinic storage key only (no public URLs)
  privateDocumentFileName?: string;
  exposureIncidentId?: string;
  exposureIncidentRef?: string;
  assignedOhReviewerUid?: string;
  assignedOhReviewerName?: string;
  approvedByOhUid?: string;
  approvedByOhName?: string;
  approvedAt?: string;
  humanApprovalNotice: string;
  lockVersion: number;
  history: OccupationalHealthHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Split-collection Confidential Occupational Health Record.
 * Accessible strictly to authorized Occupational Health Professionals (and read-only by own staff if permitted),
 * NEVER exposed to Admin/HR, ordinary managers, Receptionist, Pharmacist, or Accountant by default.
 */
export interface OccupationalHealthConfidentialRecord {
  id: string; // Matches OccupationalHealthRecord.id
  ohRecordId: string;
  recordCode: string;
  staffUid: string;
  branchId: string;
  confidentialAssessmentSummary: string;
  restrictedProtocolGuidance: string;
  supportingDocumentRef?: string;
  supportingDocumentFileName?: string;
  enteredByOhUid: string;
  enteredByOhName: string;
  verifiedByOhUid?: string;
  verifiedByOhName?: string;
  verifiedAt?: string;
  updatedAt: string;
}

export type WorkplaceExposureCategory =
  | 'Needlestick / Sharps Exposure'
  | 'Blood / Body-Fluid Exposure'
  | 'Chemical Exposure'
  | 'Workplace Injury'
  | 'Infection-Control Exposure'
  | 'Equipment-Related Safety Incident'
  | 'Other Workplace Hazard';

export type WorkplaceExposureFollowUpStatus =
  | 'Reported'
  | 'Escalated'
  | 'Under Review'
  | 'Corrective Action Assigned'
  | 'Follow-Up Pending'
  | 'Verified & Closed';

export type ImmediateEscalationStatus =
  | 'Standard Review'
  | 'Immediate Escalation Required'
  | 'Escalated to Safety & OH';

export interface WorkplaceExposureHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  status: WorkplaceExposureFollowUpStatus;
  notes: string;
}

export interface WorkplaceExposureIncidentRecord {
  id: string;
  exposureCode: string; // e.g. EXP-2026-0001
  category: WorkplaceExposureCategory;
  branchId: string;
  department: string;
  locationArea: string;
  incidentDate: string; // YYYY-MM-DD
  incidentTime?: string;
  confidentialReport: boolean;
  reportedByUid: string;
  reportedByName: string;
  reportedByRole: StaffRole;
  affectedStaffUid?: string;
  affectedStaffName?: string;
  description: string; // Sanitized operational summary; zero diagnoses/treatments
  immediateEscalationStatus: ImmediateEscalationStatus;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: string;
  followUpStatus: WorkplaceExposureFollowUpStatus;
  linkedSafetyIncidentId?: string; // Links to PatientSafetyIncidentRecord
  linkedSafetyIncidentRef?: string;
  linkedIpcIncidentId?: string; // Links to InfectionControlIncidentRecord
  linkedMaintenanceRequestId?: string; // Links to MaintenanceRequestRecord
  linkedOhRecordId?: string; // Links to OccupationalHealthRecord
  correctiveActionRefs: string[]; // Links to SafetyCapa / Maintenance / WorkflowTask refs
  linkedTaskIds: string[];
  protocolNotice: string;
  closureVerifiedByUid?: string;
  closureVerifiedByName?: string;
  closureVerifiedAt?: string;
  closureVerificationNotes?: string;
  lockVersion: number;
  history: WorkplaceExposureHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export type SafetyInspectionAreaType =
  | 'Clinical Work Areas'
  | 'Pharmacy'
  | 'Laboratory'
  | 'Radiology'
  | 'Reception & Waiting Areas'
  | 'Storage & Utility Areas'
  | 'Staff Facilities';

export type SafetyInspectionRiskLevel = 'Low' | 'Moderate' | 'High' | 'Critical';

export type SafetyInspectionStatus =
  | 'Scheduled'
  | 'In Progress'
  | 'Findings Recorded'
  | 'Corrective Action Pending'
  | 'Verified & Closed';

export interface SafetyInspectionChecklistItem {
  id: string;
  itemTitle: string;
  category: string;
  result: 'Pending' | 'Pass' | 'Attention Needed' | 'Hazard Flagged' | 'N/A';
  riskLevel: SafetyInspectionRiskLevel;
  findingNotes?: string;
  correctiveActionAssigned?: string;
  correctiveActionDueDate?: string;
  verifiedAt?: string;
}

export interface SafetyInspectionHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  previousStatus?: SafetyInspectionStatus;
  newStatus: SafetyInspectionStatus;
  details: string;
}

export interface WorkplaceSafetyInspectionRecord {
  id: string;
  inspectionCode: string; // e.g. INSP-2026-0001
  title: string;
  areaType: SafetyInspectionAreaType;
  branchId: string;
  department: string;
  scheduledDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  inspectorUid: string;
  inspectorName: string;
  inspectorRole: string;
  status: SafetyInspectionStatus;
  overallRiskLevel: SafetyInspectionRiskLevel;
  checklistItems: SafetyInspectionChecklistItem[];
  findingsSummary?: string;
  correctiveActionOwnerUid?: string;
  correctiveActionOwnerName?: string;
  correctiveActionDueDate?: string;
  linkedMaintenanceRequestId?: string;
  linkedIpcAuditId?: string;
  linkedExposureIncidentId?: string;
  linkedSafetyIncidentId?: string;
  linkedTaskIds: string[];
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  nonCertificationNotice: string;
  isFinalized: boolean;
  lockVersion: number;
  history: SafetyInspectionHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkloadFatiguePolicyConfig {
  id: string;
  maxConsecutiveShiftDays: number;
  minRestHoursBetweenShifts: number;
  maxWeeklyScheduledHours: number;
  maxOvernightShiftsPerWeek: number;
  operationalAwarenessNotice: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export interface StaffWorkloadWarningItem {
  staffUid: string;
  staffId: string;
  staffName: string;
  staffRole: StaffRole;
  branchId: string;
  department: string;
  consecutiveScheduledDays: number;
  overnightShiftsCount: number;
  weeklyScheduledHours: number;
  shortRestIntervalsCount: number;
  minObservedRestHours?: number;
  hasLeaveConflictOrCoverageGap: boolean;
  warningReasons: string[];
  severity: 'Normal' | 'Advisory' | 'Elevated Workload';
}

export interface StaffWorkloadAwarenessSummary {
  periodStart: string;
  periodEnd: string;
  policySnapshot: WorkloadFatiguePolicyConfig;
  operationalNotice: string;
  staffWarnings: StaffWorkloadWarningItem[];
  unfilledShiftsCount: number;
  missingCoverageAlerts: Array<{
    shiftId: string;
    shiftCode: string;
    branchId: string;
    department: string;
    date: string;
    reason: string;
  }>;
  openFatigueConcernRequestsCount: number;
}

export type WellnessSupportRequestCategory =
  | 'Fatigue / Workload Concern'
  | 'Schedule & Rest Support'
  | 'Workplace Ergonomics'
  | 'Workplace Safety Hazard'
  | 'Wellbeing Support Request'
  | 'Confidential OH Callback Request';

export type WellnessSupportRequestStatus =
  | 'Submitted'
  | 'Assigned'
  | 'In Follow-Up'
  | 'Acknowledged'
  | 'Closed';

export interface WellnessSupportHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  status: WellnessSupportRequestStatus;
  summary: string;
}

export interface StaffWellnessSupportRequestRecord {
  id: string;
  requestCode: string; // e.g. WSR-2026-0001
  category: WellnessSupportRequestCategory;
  staffUid: string;
  staffName: string;
  staffRole: StaffRole;
  branchId: string;
  department: string;
  isConfidential: boolean;
  summary: string;
  preferredFollowUpChannel: 'In-Person Confidential' | 'Private Phone / Call' | 'Clinic Workflow Task';
  status: WellnessSupportRequestStatus;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: string;
  followUpNotes?: string;
  linkedTaskId?: string;
  staffAcknowledgedAt?: string;
  closedByUid?: string;
  closedByName?: string;
  closedAt?: string;
  nonSurveillanceNotice: string;
  history: WellnessSupportHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StaffWellnessDashboardSummary {
  activeProgramsCount: number;
  aggregateParticipantCount: number;
  totalOptionalCheckInsCount: number;
  openExposureIncidentsCount: number;
  immediateEscalationIncidentsCount: number;
  scheduledInspectionsCount: number;
  inspectionsPendingVerificationCount: number;
  highOrCriticalHazardCount: number;
  pendingOhReviewsCount: number;
  upcomingRestrictionReviewsCount: number;
  staffWorkloadAdvisoryCount: number;
  missingCoverageAlertsCount: number;
  openSupportRequestsCount: number;
  branchOperationalSummary: Array<{
    branchId: string;
    openExposures: number;
    pendingInspections: number;
    workloadAdvisories: number;
    openSupportRequests: number;
  }>;
}

// ============================================================================
// PHASE 90: CLINIC PATIENT FINANCIAL ASSISTANCE, SUBSIDY & PAYMENT SUPPORT MANAGEMENT
// ============================================================================

export type AssistanceCategory =
  | 'Low Income Subsidy'
  | 'Senior Citizen Care'
  | 'Emergency Relief'
  | 'Chronic Disease Support'
  | 'Maternal & Child Assistance'
  | 'BPL / Ayushman Co-pay Relief'
  | 'Staff & Community Hardship'
  | 'Disaster & Epidemic Relief'
  | 'Custom Clinic Relief';

export type AssistanceProgramStatus = 'Active' | 'Suspended' | 'Closed';

export type AssistanceApplicationStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'More Information Required'
  | 'Approved'
  | 'Partially Approved'
  | 'Rejected'
  | 'Withdrawn'
  | 'Closed';

export type PaymentSupportType =
  | 'Partial Payment Plan'
  | 'Payment Deferral'
  | 'Due Date Extension';

export type PaymentSupportStatus =
  | 'Requested'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Active'
  | 'Completed'
  | 'Defaulted'
  | 'Cancelled';

export interface AssistanceDocumentRef {
  id: string;
  docType: string;
  title: string;
  docRefNumber?: string;
  issuingAuthority?: string;
  issueDate?: string;
  expiryDate?: string;
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  notes?: string;
}

export interface AssistanceChecklistItem {
  id: string;
  criterion: string;
  satisfied: boolean;
  reviewerNotes?: string;
}

export interface AssistancePolicyVersion {
  version: number;
  effectiveFrom: string;
  updatedByUid: string;
  updatedByName: string;
  summaryOfChanges: string;
  maxAssistanceLimitPaise: number;
  maxPercentage?: number;
  requiredDocumentTypes: string[];
}

export interface FinancialAssistanceProgramRecord {
  id: string;
  code: string; // e.g. FAP-2026-001
  name: string;
  description: string;
  category: AssistanceCategory;
  status: AssistanceProgramStatus;
  effectiveStartDate: string;
  effectiveEndDate?: string;
  applicableBranchIds: string[]; // ['all'] or specific branch IDs
  assistanceType: 'Fixed' | 'Percentage' | 'Hybrid';
  maxAssistanceLimitPaise: number; // in integer paise (e.g. 500000 = ₹5,000)
  maxPercentage?: number; // e.g. 50%
  secondLevelApprovalThresholdPaise: number; // default e.g. 1000000 paise (₹10,000)
  totalBudgetPaise: number;
  totalUtilizedPaise: number;
  eligibilityCriteria: string[];
  requiredDocumentTypes: string[];
  version: number;
  policyHistory: AssistancePolicyVersion[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssistanceDecisionSnapshot {
  decision: AssistanceApplicationStatus;
  approvedAmountPaise: number;
  approvedPercentage?: number;
  decisionDate: string;
  firstApproverUid: string;
  firstApproverName: string;
  firstApproverRole: StaffRole;
  secondApproverUid?: string;
  secondApproverName?: string;
  secondApproverRole?: StaffRole;
  secondApprovedAt?: string;
  reason?: string; // Mandatory when Rejected or Partially Approved
  specialConditions?: string;
  validUntil?: string;
}

export type AssistanceAuditAction =
  | 'Program Created'
  | 'Program Updated'
  | 'Program Status Changed'
  | 'Application Draft Created'
  | 'Application Submitted'
  | 'Reviewer Assigned'
  | 'More Information Requested'
  | 'More Information Provided'
  | 'First Level Approved'
  | 'Fully Approved'
  | 'Partially Approved'
  | 'Application Rejected'
  | 'Decision Revised'
  | 'Application Withdrawn'
  | 'Subsidy Applied To Invoice'
  | 'Subsidy Reversed'
  | 'Payment Support Requested'
  | 'Payment Support Approved'
  | 'Payment Support Rejected'
  | 'Payment Support Reminder Sent'
  | 'Installment Recorded'
  | 'Payment Support Completed'
  | 'Application Closed';

export interface AssistanceAuditHistoryEntry {
  id: string;
  timestamp: string;
  action: AssistanceAuditAction;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  notes?: string;
  previousStatus?: string;
  newStatus?: string;
}

export interface FinancialAssistanceApplicationRecord {
  id: string;
  applicationNumber: string; // e.g. FAA-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  patientPhone: string;
  branchId: string;
  programId: string;
  programName: string;
  category: AssistanceCategory;
  requestedAmountPaise: number;
  requestedPercentage?: number;
  requestedReason: string;
  status: AssistanceApplicationStatus;
  submittedByUid: string; // Separation of duties: submitter cannot approve
  submittedByName: string;
  submittedByRole: StaffRole | 'Patient';
  submittedAt: string;
  assignedReviewerUid?: string;
  assignedReviewerName?: string;
  assignedReviewerRole?: StaffRole;
  assignedAt?: string;
  documents: AssistanceDocumentRef[];
  eligibilityChecklist: AssistanceChecklistItem[];
  reviewerNotes?: string;
  moreInfoRequestedNotes?: string;
  moreInfoRequestedAt?: string;
  moreInfoSubmittedAt?: string;
  rejectionReason?: string;
  partialApprovalReason?: string;
  withdrawalReason?: string;
  closureReason?: string;
  decision?: AssistanceDecisionSnapshot;
  decisionHistory?: AssistanceDecisionSnapshot[];
  approvedAmountPaise: number;
  utilizedAmountPaise: number;
  remainingApprovedAmountPaise: number;
  appliedInvoiceIds: string[];
  requiresSecondApproval: boolean;
  revision: number;
  history: AssistanceAuditHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentSupportInstallment {
  installmentNumber: number;
  dueDate: string;
  amountPaise: number;
  status: 'Pending' | 'Paid' | 'Overdue';
  paidAmountPaise?: number;
  paidAt?: string;
  paymentRecordId?: string;
  receiptNumber?: string;
}

export interface PaymentSupportRecord {
  id: string;
  supportCode: string; // e.g. PSR-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  invoiceId: string;
  invoiceNumber: string;
  supportType: PaymentSupportType;
  status: PaymentSupportStatus;
  requestedByUid: string;
  requestedByName: string;
  requestedAt: string;
  reason: string;
  originalInvoiceAmountPaise: number;
  subsidizedPayablePaise: number;
  downPaymentPaise: number;
  remainingBalancePaise: number;
  // For Deferral & Extension
  originalDueDate?: string;
  extendedDueDate?: string;
  // For Installment Plan
  numberOfInstallments?: number;
  frequency?: 'Weekly' | 'Bi-weekly' | 'Monthly';
  installments: PaymentSupportInstallment[];
  // Approvals
  approvedByUid?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  history: AssistanceAuditHistoryEntry[];
  reminderSentCount: number;
  lastReminderSentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialAssistanceAnalyticsSummary {
  totalProgramsCount: number;
  activeProgramsCount: number;
  expiringProgramsCount: number;
  totalApplicationsCount: number;
  pendingReviewCount: number;
  approvedApplicationsCount: number;
  rejectedApplicationsCount: number;
  totalAllocatedBudgetPaise: number;
  totalApprovedAssistancePaise: number;
  totalUtilizedSubsidyPaise: number;
  totalActivePaymentPlansCount: number;
  totalPaymentPlanOutstandingPaise: number;
  overdueInstallmentsCount: number;
  branchBreakdown: Array<{
    branchId: string;
    applicationsCount: number;
    approvedAmountPaise: number;
    utilizedAmountPaise: number;
    activePaymentPlansCount: number;
  }>;
  categoryBreakdown: Array<{
    category: AssistanceCategory;
    applicationsCount: number;
    approvedAmountPaise: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    applicationsCount: number;
    approvedAmountPaise: number;
    utilizedAmountPaise: number;
  }>;
}

// ============================================================================
// PHASE 91 — PATIENT INSURANCE, TPA & CASHLESS CLAIMS MANAGEMENT
// ============================================================================

export type InsuranceClaimType = 'Cashless' | 'Reimbursement';
export type InsuranceProviderType = 'Insurer' | 'TPA' | 'Combined Insurer & TPA';
export type InsuranceDirectoryStatus = 'Active' | 'Inactive';

export interface InsuranceProviderConfigVersion {
  version: number;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
  summaryOfChanges: string;
  supportedClaimTypes: InsuranceClaimType[];
  applicableBranchIds: string[];
  requiredDocumentsClaim: string[];
  status: InsuranceDirectoryStatus;
}

export interface InsuranceProviderDirectoryRecord {
  id: string;
  providerCode: string; // e.g. INS-2026-0001
  name: string;
  providerType: InsuranceProviderType;
  tpaName?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  supportDeskHours?: string;
  supportedClaimTypes: InsuranceClaimType[];
  requiredDocumentsPolicy: string[];
  requiredDocumentsPreAuth: string[];
  requiredDocumentsClaim: string[];
  applicableBranchIds: string[]; // ['all'] or branch IDs
  status: InsuranceDirectoryStatus;
  notes?: string;
  directoryDisclosure: string;
  version: number;
  configHistory: InsuranceProviderConfigVersion[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type InsurancePolicyType =
  | 'Individual'
  | 'Family Floater'
  | 'Corporate / Group'
  | 'Senior Citizen'
  | 'Government / Trust Panel'
  | 'Other';

export type InsuranceDependentRelationship =
  | 'Self'
  | 'Spouse'
  | 'Child'
  | 'Parent'
  | 'Other Dependent';

export type InsuranceProfileVerificationStatus =
  | 'Unverified'
  | 'Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Rejected'
  | 'Expired';

export type InsurancePreAuthStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Query Raised'
  | 'Approved'
  | 'Partially Approved'
  | 'Rejected'
  | 'Expired'
  | 'Cancelled';

export type InsuranceClaimStatus =
  | 'Draft'
  | 'Ready for Submission'
  | 'Submitted'
  | 'Under Review'
  | 'Query Raised'
  | 'Approved'
  | 'Partially Approved'
  | 'Settled'
  | 'Partially Settled'
  | 'Rejected'
  | 'Appealed'
  | 'Closed'
  | 'Cancelled';

export type InsuranceSettlementMode =
  | 'NEFT / RTGS'
  | 'TPA Remittance'
  | 'Bank Transfer'
  | 'Cheque';

export interface InsuranceDocumentLink {
  id: string;
  documentId: string; // Links directly to private PatientDocumentRecord
  category: DocumentCategory;
  sanitizedFilename: string;
  storageObjectKey: string;
  sha256Checksum: string;
  uploadedAt: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: StaffRole | 'Patient';
  verified: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
}

export interface InsurerQueryEntry {
  id: string;
  raisedAt: string;
  queryReference?: string;
  queryMessage: string;
  requestedDocs: string[];
  raisedRecordedByUid: string;
  raisedRecordedByName: string;
  raisedRecordedByRole: StaffRole;
  respondedAt?: string;
  responseMessage?: string;
  responseDocumentIds: string[];
  respondedByUid?: string;
  respondedByName?: string;
  respondedByRole?: StaffRole | 'Patient';
  status: 'Open' | 'Responded';
}

export interface InsuranceAppealEntry {
  id: string;
  appealNumber: number;
  submittedAt: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: StaffRole;
  reason: string;
  additionalDocumentIds: string[];
  resubmittedAmountPaise: number;
  outcome?: 'Pending' | 'Upheld Rejection' | 'Reversed / Approved';
  outcomeNotes?: string;
  outcomeRecordedAt?: string;
}

export interface InsuranceClaimStatusHistoryEntry {
  id: string;
  timestamp: string;
  previousStatus?: InsuranceClaimStatus;
  newStatus: InsuranceClaimStatus;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  notes?: string;
}

export type InsuranceAuditAction =
  | 'Provider Created'
  | 'Provider Updated'
  | 'Provider Status Changed'
  | 'Profile Created'
  | 'Profile Submitted'
  | 'Profile Verified'
  | 'Profile Rejected'
  | 'Profile Marked Expired'
  | 'Document Linked'
  | 'Pre-Auth Draft Created'
  | 'Pre-Auth Submitted'
  | 'Pre-Auth Clinical Note Updated'
  | 'Pre-Auth Query Raised'
  | 'Pre-Auth Query Responded'
  | 'Pre-Auth Decision Recorded'
  | 'Pre-Auth Cancelled'
  | 'Claim Draft Created'
  | 'Claim Submitted'
  | 'Claim Query Raised'
  | 'Claim Query Responded'
  | 'Claim Decision Recorded'
  | 'Claim Appealed / Resubmitted'
  | 'Claim Settlement Reconciled'
  | 'Claim Closed'
  | 'Claim Cancelled';

export interface InsuranceAuditRecord {
  id: string;
  timestamp: string;
  entityType: 'Provider' | 'Profile' | 'PreAuth' | 'Claim' | 'Settlement' | 'Document';
  entityId: string;
  referenceCode: string;
  branchId: string;
  patientId?: string;
  action: InsuranceAuditAction | string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  previousStatus?: string;
  newStatus?: string;
  details: string; // Zero-PII & sanitized summary (no diagnosis/doc contents/full policy no.)
}

export interface PatientInsuranceProfileRecord {
  id: string;
  profileCode: string; // e.g. PIP-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  providerId: string;
  providerName: string;
  tpaName?: string;
  tpaContact?: string;
  policyNumber: string; // Stored on restricted doc; masked in audits/notifications
  policyReferenceMasked: string; // e.g. ****4821
  policyType: InsurancePolicyType;
  policyStartDate: string; // YYYY-MM-DD
  policyExpiryDate: string; // YYYY-MM-DD
  recordedCoverageLimitPaise: number;
  policyholderName: string;
  dependentRelationship: InsuranceDependentRelationship;
  documentRefs: InsuranceDocumentLink[];
  verificationStatus: InsuranceProfileVerificationStatus;
  verificationDate?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verificationReason?: string;
  rejectionReason?: string;
  submittedByUid: string;
  submittedByName: string;
  submittedByRole: StaffRole | 'Patient';
  submittedAt: string;
  verificationDisclosure: string;
  history: InsuranceAuditRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface InsurancePreAuthRecord {
  id: string;
  preAuthNumber: string; // e.g. PAU-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  insuranceProfileId: string;
  profileCode: string;
  providerId: string;
  providerName: string;
  tpaName?: string;
  encounterType: 'Consultation' | 'Procedure' | 'Admission' | 'Diagnostic / Imaging' | 'Other';
  linkedConsultationId?: string;
  linkedProcedureId?: string;
  linkedAppointmentId?: string;
  linkedInvoiceId?: string;
  requestedServiceSummary: string;
  clinicalJustificationNote?: string;
  clinicalSupportingUpdatedByUid?: string;
  clinicalSupportingUpdatedByName?: string;
  estimatedCostPaise: number;
  authorizedAmountPaise: number;
  validityStartDate?: string;
  validityEndDate?: string;
  authorizationReferenceNumber?: string;
  supportingDocRefs: InsuranceDocumentLink[];
  submissionDate?: string;
  responsibleStaffUid?: string;
  responsibleStaffName?: string;
  status: InsurancePreAuthStatus;
  queries: InsurerQueryEntry[];
  decisionReason?: string;
  verifiedByUid?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  decisionDisclosure: string;
  history: InsuranceAuditRecord[];
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
}

export interface InsuranceClaimRecord {
  id: string;
  claimNumber: string; // e.g. CLM-2026-0001
  claimReferenceNumber?: string;
  claimType: InsuranceClaimType;
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  insuranceProfileId: string;
  profileCode: string;
  providerId: string;
  providerName: string;
  tpaName?: string;
  preAuthId?: string;
  preAuthNumber?: string;
  invoiceId: string;
  invoiceNumber: string;
  linkedServiceRefs: string[];
  invoiceGrandTotalPaise: number;
  requestedAmountPaise: number;
  submittedAmountPaise: number;
  approvedAmountPaise: number;
  deductedAmountPaise: number;
  settledAmountPaise: number;
  patientPayablePaise: number; // Estimated/approved patient balance = invoiceGrandTotal - approved (never overwrites Invoice)
  deductionReason?: string;
  status: InsuranceClaimStatus;
  statusHistory: InsuranceClaimStatusHistoryEntry[];
  queries: InsurerQueryEntry[];
  appeals: InsuranceAppealEntry[];
  supportingDocRefs: InsuranceDocumentLink[];
  clinicalSupportNotes?: string;
  submittedDate?: string;
  submittedByUid?: string;
  submittedByName?: string;
  settlementReference?: string;
  settlementDate?: string;
  settlementReconciled: boolean;
  reconciledByUid?: string;
  reconciledByName?: string;
  reconciledAt?: string;
  rejectionReason?: string;
  appealAllowedUntil?: string;
  coverageDecisionNotice: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: StaffRole;
  createdAt: string;
  updatedAt: string;
}

export interface InsuranceSettlementRecord {
  id: string;
  settlementCode: string; // e.g. SET-2026-0001
  claimId: string;
  claimNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  providerId: string;
  providerName: string;
  tpaName?: string;
  settlementReference: string;
  settlementDate: string;
  settlementAmountPaise: number;
  deductionAmountPaise: number;
  tdsOrAdjustmentPaise: number;
  netReceivedPaise: number;
  settlementMode: InsuranceSettlementMode;
  confirmationDocId?: string;
  reconciliationStatus: 'Recorded' | 'Reconciled';
  reconciledByUid: string;
  reconciledByName: string;
  reconciledByRole: StaffRole;
  reconciledAt: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InsuranceAnalyticsSummary {
  totalProviders: number;
  activeProviders: number;
  totalProfiles: number;
  pendingProfileVerifications: number;
  verifiedProfiles: number;
  expiringProfilesCount: number;
  expiredProfilesCount: number;
  totalPreAuths: number;
  preAuthStatusCounts: Record<InsurancePreAuthStatus, number>;
  totalClaims: number;
  claimsPendingSubmissionOrReview: number;
  openInsurerQueriesCount: number;
  rejectedOrAppealedClaimsCount: number;
  totalRequestedPaise: number;
  totalSubmittedPaise: number;
  totalApprovedPaise: number;
  totalDeductedPaise: number;
  totalSettledPaise: number;
  totalPendingSettlementReceivablePaise: number;
  totalPatientPayablePaise: number;
  branchBreakdown: Array<{
    branchId: string;
    claimsCount: number;
    requestedPaise: number;
    approvedPaise: number;
    settledPaise: number;
    patientPayablePaise: number;
  }>;
  providerBreakdown: Array<{
    providerId: string;
    providerName: string;
    claimsCount: number;
    approvedPaise: number;
    settledPaise: number;
    rejectedCount: number;
  }>;
}

// ============================================================================
// PHASE 92: PATIENT TRANSPORT, AMBULANCE & MEDICAL TRANSFER COORDINATION TYPES
// ============================================================================

export type TransportProviderCategory =
  | 'Clinic Owned Ambulance'
  | 'BLS Ambulance'
  | 'ALS Ambulance'
  | 'Patient Transport Van'
  | 'External Partner';

export type VehicleStatus = 'Available' | 'Dispatched' | 'In Maintenance' | 'Out of Service';

export type TransportPriority = 'Routine' | 'Urgent' | 'Emergency';

export type TransportPurpose =
  | 'Outpatient Visit'
  | 'Discharge Home'
  | 'Inter-Facility Transfer'
  | 'Emergency Transfer'
  | 'Dialysis / Therapy'
  | 'Specialist Consultation'
  | 'Other';

export type MobilityRequirement =
  | 'Walking'
  | 'Wheelchair Required'
  | 'Stretcher Required'
  | 'Bariatric Stretcher'
  | 'Oxygen Support Required';

export type TransportLifecycleStatus =
  | 'Requested'
  | 'Under Review'
  | 'Approved'
  | 'Assigned'
  | 'Ready for Pickup'
  | 'Patient Picked Up'
  | 'In Transit'
  | 'Arrived'
  | 'Handover Pending'
  | 'Completed'
  | 'Cancelled'
  | 'Failed';

export type TransferStatus =
  | 'Initiated'
  | 'Checklist Pending'
  | 'Authorized by Doctor'
  | 'In Transit'
  | 'Arrived at Receiving Facility'
  | 'Acknowledged by Receiver'
  | 'Completed'
  | 'Cancelled'
  | 'Failed';

export interface TransportProviderRecord {
  id: string;
  providerCode: string; // e.g. TRP-2026-0001
  name: string;
  category: TransportProviderCategory;
  vehicleNumberOrRef: string;
  status: VehicleStatus;
  branchId: string;
  branchIds: string[];
  driverName?: string;
  driverPhone?: string;
  capacityDetails: string;
  hasOxygenSupport: boolean;
  hasWheelchairLift: boolean;
  maintenanceNotes?: string;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransportStatusHistoryEntry {
  id: string;
  timestamp: string;
  previousStatus?: TransportLifecycleStatus;
  newStatus: TransportLifecycleStatus;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole | 'Patient';
  notes?: string;
}

export interface TransportRequestRecord {
  id: string;
  transportCode: string; // e.g. TRQ-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  requesterUid: string;
  requesterName: string;
  requesterRole: StaffRole | 'Patient';
  pickupLocation: string;
  destinationLocation: string;
  scheduledDateTime: string; // YYYY-MM-DDTHH:mm
  purpose: TransportPurpose;
  priority: TransportPriority;
  mobilityRequirement: MobilityRequirement;
  requiresWheelchair: boolean;
  requiresStretcher: boolean;
  attendantInfo?: string;
  specialHandlingNotes?: string; // Restricted access
  assignedProviderId?: string;
  assignedVehicleRef?: string;
  assignedDriverName?: string;
  assignedDriverPhone?: string;
  chargeable: boolean;
  estimatedCostPaise: number;
  finalCostPaise: number;
  invoiceId?: string;
  invoiceNumber?: string;
  status: TransportLifecycleStatus;
  statusHistory: TransportStatusHistoryEntry[];
  emergencyLinked: boolean;
  emergencyIncidentId?: string;
  referralId?: string;
  medicalTransferId?: string;
  documentRefs: InsuranceDocumentLink[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalTransferChecklistItem {
  id: string;
  itemText: string;
  completed: boolean;
  verifiedByUid?: string;
  verifiedByName?: string;
}

export interface MedicalTransferRecord {
  id: string;
  transferCode: string; // e.g. MTR-2026-0001
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  sendingBranchId: string;
  receivingFacilityName: string;
  receivingFacilityContact?: string;
  transferReason: string;
  doctorAuthorizationUid: string;
  doctorAuthorizationName: string;
  doctorAuthorizationDate: string;
  referralId?: string;
  transportRequestId?: string;
  transferChecklist: MedicalTransferChecklistItem[];
  departureConfirmedAt?: string;
  arrivalConfirmedAt?: string;
  receiverAcknowledgementNotes?: string;
  status: TransferStatus;
  history: InsuranceAuditRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface TransportAnalyticsSummary {
  totalProviders: number;
  availableProviders: number;
  totalRequests: number;
  statusCounts: Record<TransportLifecycleStatus, number>;
  priorityCounts: Record<TransportPriority, number>;
  emergencyTransfersCount: number;
  completedTransfersCount: number;
  totalBilledTransportPaise: number;
  branchBreakdown: Array<{
    branchId: string;
    requestsCount: number;
    completedCount: number;
    billedPaise: number;
  }>;
}














