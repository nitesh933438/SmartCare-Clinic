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
  portalUid?: string;
  status?: PatientRecordStatus;
  archivedAt?: string;
  archivedBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type AppointmentStatus = 'Scheduled' | 'In Consultation' | 'Completed' | 'Cancelled';
export type AppointmentType = 'General Checkup' | 'Follow-up' | 'Emergency' | 'Vaccination' | 'Consultation';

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
  rescheduledAt?: string;
  rescheduleReason?: string;
  rescheduleKey?: string;
  followUpId?: string;
  branchId?: string;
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
  };
  chiefComplaints: string;
  diagnosis: string;
  clinicalNotes: string;
  followUpDays: number;
  prescriptionStatus?: PrescriptionApprovalStatus;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdAt?: string;
  createdByUid?: string;
  createdByName?: string;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
  revisionNumber?: number;
  revisionHistory?: ClinicalRevisionSnapshot[];
  idempotencyKey?: string;
  dispensedQtyByItem?: Record<string, number>;
  dispensingStatus?: RxDispensingStatus;
  lastDispensedAt?: string;
  lastDispensedByUid?: string;
  lastDispensedByName?: string;
  branchId?: string;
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
  | 'Pediatric Drops';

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
  idempotencyKey?: string;
  returnedQtyByItem?: Record<string, number>;
  branchId?: string;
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
  | 'BRANCH_TRANSFER_IN';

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
}

export type AuditResult = 'Success' | 'Failure' | 'Denied';

export interface AuditLog {
  id: string;
  timestamp: string;
  actorUid?: string;
  staffId?: string;
  userName: string;
  userRole: StaffRole | UserRole;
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
  createdAt: string;
  updatedAt: string;
}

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
  | 'pharmacy'
  | 'medicineInventory'
  | 'salesBilling'
  | 'purchases'
  | 'suppliers'
  | 'expenses'
  | 'reports'
  | 'staffRoles'
  | 'auditLogs'
  | 'settings';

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
  | 'sample_recollection_required';

export type NotificationCategory =
  | 'appointments'
  | 'inventory'
  | 'finance'
  | 'approvals'
  | 'admin'
  | 'patient_portal'
  | 'laboratory';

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
  | 'documents'
  | 'billing'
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
  | 'recall_outreach_calls';

export type ConsentChannel = 'In-App Portal' | 'Phone Outreach' | 'In-Person Desk';

export type ConsentStatus = 'Granted' | 'Withdrawn';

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
  | 'Other Authorized Clinical Document';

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
  uploadedByRole: StaffRole;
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

export type LabVerificationStatus = 'Unverified' | 'Verified';

export type LabAbnormalFlag = 'Normal' | 'Low' | 'High' | 'Unspecified';

export interface DiagnosticParameterConfig {
  parameterId: string;
  name: string;
  unit?: string;
  referenceRangeConfigured: boolean;
  refMin?: number;
  refMax?: number;
  refText?: string;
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
  reason: string;
  previousEntries: DiagnosticResultEntry[];
  previousVerificationStatus: LabVerificationStatus;
  previousVerifiedByName?: string;
  previousVerifiedAt?: string;
}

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
