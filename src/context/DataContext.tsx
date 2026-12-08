import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  limit,
} from 'firebase/firestore';
import { db, testConnection } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { toPaise, fromPaise, getInvoicePaidPaise } from '../lib/financeMath';
import {
  Patient,
  Medicine,
  Invoice,
  PaymentRecord,
  BillingRefund,
  PaymentMode,
  VerificationStatus,
  Appointment,
  Consultation,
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
} from '../data/mockData';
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
  CLINIC_ID,
} from '../lib/firestore';
import {
  buildAppointmentSlotId,
  buildPrivacySafePatientNotificationText,
  computeDoctorAvailableSlots,
  evaluateAppointmentCancellation,
  isConsultationApprovedForPatient,
  isRecordOwnedByPatient,
  validatePermittedContactUpdate,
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
} from '../lib/notifications';
import {
  assertBackupExportAuthorized,
  buildSanitizedBackupBundle,
  computeSha256Hex,
  convertDatasetsToCsv,
  createBackupHistoryEntry,
  RestoreValidationReport,
  validateRestoreBackupJson,
} from '../lib/backupManager';
import { useLanguage } from './LanguageContext';
import { useTheme } from './ThemeContext';

const DEFAULT_EXPENSE_POLICY: ExpenseApprovalPolicy = {
  autoApproveLimit: 1000,
  accountantLimit: 25000,
  allowReceptionistSubmit: true,
  allowPharmacistSubmit: true,
  allowDoctorSubmit: true,
};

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
  invoices: Invoice[];
  payments: PaymentRecord[];
  refunds: BillingRefund[];
  appointments: Appointment[];
  consultations: Consultation[];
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
    patient: Omit<Patient, 'id' | 'patientId' | 'registrationDate' | 'lastVisit'>
  ) => Promise<Patient>;
  checkDuplicatePatient: (phone: string, name: string) => Patient | null;
  addPatientVisit: (visit: Omit<Consultation, 'id' | 'date'>) => Promise<Consultation>;
  addMedicine: (med: Omit<Medicine, 'id'>) => Promise<Medicine>;
  adjustMedicineStock: (id: string, amount: number) => Promise<void>;
  addInvoice: (
    invoice: Omit<Invoice, 'id' | 'invoiceNumber' | 'date' | 'time'>
  ) => Promise<Invoice>;
  recordInvoicePayment: (
    invoiceId: string,
    amount: number,
    paymentMode: Exclude<PaymentMode, 'Pending'>,
    transactionRef?: string,
    collectedBy?: string,
    notes?: string
  ) => Promise<PaymentRecord>;
  createBillingRefund: (
    data: Omit<BillingRefund, 'id' | 'refundNumber' | 'date' | 'status'>,
    autoApprove?: boolean
  ) => Promise<BillingRefund>;
  reviewBillingRefund: (
    refundId: string,
    decision: 'Approved' | 'Rejected',
    actorName: string,
    notes?: string
  ) => Promise<void>;
  bookAppointment: (
    apt: Omit<Appointment, 'id' | 'tokenNumber' | 'status'>
  ) => Promise<Appointment>;
  updateAppointmentStatus: (id: string, status: Appointment['status']) => Promise<void>;
  addConsultation: (cons: Omit<Consultation, 'id' | 'date'>) => Promise<Consultation>;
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
  updateUserPreferences: (
    prefs: AppPreferences,
    applyAsClinicDefault?: boolean
  ) => Promise<void>;
  createNotification: (params: {
    recipientUid?: string;
    recipientRoles?: StaffRole[];
    title: string;
    message: string;
    type: NotificationType;
    category: NotificationCategory;
    relatedRecordId?: string;
    actionModule?: ClinicModuleId;
    priority?: 'normal' | 'high';
  }) => Promise<AppNotification>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  isNotificationRead: (notif: AppNotification) => boolean;
  exportClinicBackup: (
    categories: BackupCategory[],
    format: BackupFileFormat
  ) => Promise<{ record: BackupRecord; content: string; filename: string }>;
  validateRestoreBundle: (rawJson: string) => Promise<RestoreValidationReport>;
  applyValidatedRestore: (
    report: RestoreValidationReport,
    confirmationText: string
  ) => Promise<{ addedCount: number; skippedDuplicates: number }>;
  formatDate: (input: string | Date) => string;
  formatTime: (input: string | Date) => string;
  formatDateTime: (input: string | Date) => string;
  formatCurrency: (amount: number) => string;
  getClinicToday: () => string;
  isFirebaseLive: boolean;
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
  }) => Promise<Appointment>;
  requestPatientAppointmentCancellation: (
    appointmentId: string,
    reason: string
  ) => Promise<void>;
  setConsultationApprovalStatus: (
    consultationId: string,
    status: PrescriptionApprovalStatus
  ) => Promise<void>;
  markPatientNotificationRead: (notifId: string) => Promise<void>;
  markAllPatientNotificationsRead: () => Promise<void>;
  refreshPatientWorkspace: () => Promise<void>;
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
    isAuthLoading,
    refreshPatientAccount,
    pendingAuthAuditEvents,
    consumeAuthAuditEvents,
  } = useAuth();

  const { setLanguage } = useLanguage();
  const { setTheme } = useTheme();
  const [patients, setPatients] = useState<Patient[]>(INITIAL_PATIENTS);
  const [medicines, setMedicines] = useState<Medicine[]>(INITIAL_MEDICINES);
  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [refunds, setRefunds] = useState<BillingRefund[]>(INITIAL_REFUNDS);
  const [appointments, setAppointments] = useState<Appointment[]>(INITIAL_APPOINTMENTS);
  const [consultations, setConsultations] = useState<Consultation[]>(INITIAL_CONSULTATIONS);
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
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsMatrix>(() =>
    cloneDefaultRolePermissions()
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);

  // Phase 11 States
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [departments, setDepartments] = useState<DepartmentSetting[]>(INITIAL_DEPARTMENTS);
  const [doctors, setDoctors] = useState<DoctorSetting[]>(INITIAL_DOCTORS);
  const [clinicDefaultPreferences, setClinicDefaultPreferences] = useState<AppPreferences>(
    DEFAULT_APP_PREFERENCES
  );
  const [userPreferences, setUserPreferences] = useState<AppPreferences>(DEFAULT_APP_PREFERENCES);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([]);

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

  const [isFirebaseLive, setIsFirebaseLive] = useState<boolean>(true);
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
  const [patientLoading, setPatientLoading] = useState<boolean>(false);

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

  // Startup connection & role-isolated collection hydration
  useEffect(() => {
    let isMounted = true;
    if (isAuthLoading) return;

    // Strictly isolated Patient Portal hydration — NEVER touches staff collections
    if (isPatientSession) {
      async function initPatientWorkspace() {
        setPatientLoading(true);
        try {
          if (isDemoPatient) {
            const demoPatient = INITIAL_PATIENTS.find((p) => p.id === 'pat-1') || INITIAL_PATIENTS[0];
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
            setPatientScopedNotifications([
              createSafeNotification({
                id: 'pat-notif-1',
                recipientUid: 'demo-patient-pat-1',
                title: 'Approved Prescription Available',
                message: 'Your doctor-approved prescription order from Dr. Rajesh Sharma is ready to view or print.',
                type: 'patient_prescription_ready',
                category: 'patient_portal',
                relatedRecordId: 'con-1',
              }),
              createSafeNotification({
                id: 'pat-notif-2',
                recipientUid: 'demo-patient-pat-1',
                title: 'Payment Receipt Recorded',
                message: 'Payment receipt for invoice INV-2026-0891 is settled and available for download.',
                type: 'patient_payment_updated',
                category: 'finance',
                relatedRecordId: 'inv-1',
              }),
              createSafeNotification({
                id: 'pat-notif-3',
                recipientUid: 'demo-patient-pat-1',
                title: 'Follow-up Reminder',
                message: 'Your attending physician scheduled a routine follow-up review in 14 days.',
                type: 'follow_up_reminder',
                category: 'appointments',
              }),
            ]);
            return;
          }

          if (firebaseUser) {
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
            } else {
              setMyPatientRecord(null);
              setPatientScopedAppointments([]);
              setPatientScopedConsultations([]);
              setPatientScopedInvoices([]);
              setPatientScopedPayments([]);
              setPatientScopedRefunds([]);
              setPatientScopedNotifications([]);
            }
          }
        } finally {
          if (isMounted) setPatientLoading(false);
        }
      }

      initPatientWorkspace();
      return () => {
        isMounted = false;
      };
    }

    async function initFirestore() {
      setIsSyncing(true);
      try {
        await testConnection();

        const patSnap = await getDocs(query(collection(db, 'patients'), limit(50)));
        if (!patSnap.empty) {
          if (isMounted) setPatients(patSnap.docs.map((d) => d.data() as Patient));
        } else {
          for (const p of INITIAL_PATIENTS) {
            await setDoc(doc(db, 'patients', p.id), p).catch(() => {});
          }
        }

        const medSnap = await getDocs(query(collection(db, 'medicines'), limit(50)));
        if (!medSnap.empty) {
          if (isMounted) setMedicines(medSnap.docs.map((d) => d.data() as Medicine));
        } else {
          for (const m of INITIAL_MEDICINES) {
            await setDoc(doc(db, 'medicines', m.id), m).catch(() => {});
          }
        }

        const invSnap = await getDocs(query(collection(db, 'invoices'), limit(50)));
        if (!invSnap.empty) {
          if (isMounted) setInvoices(invSnap.docs.map((d) => d.data() as Invoice));
        } else {
          for (const inv of INITIAL_INVOICES) {
            await setDoc(doc(db, 'invoices', inv.id), inv).catch(() => {});
          }
        }

        const paySnap = await getDocs(query(collection(db, 'payments'), limit(50)));
        if (!paySnap.empty) {
          if (isMounted) setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
        } else {
          for (const pay of INITIAL_PAYMENTS) {
            await setDoc(doc(db, 'payments', pay.id), pay).catch(() => {});
          }
        }

        const refSnap = await getDocs(query(collection(db, 'refunds'), limit(50)));
        if (!refSnap.empty) {
          if (isMounted) setRefunds(refSnap.docs.map((d) => d.data() as BillingRefund));
        } else {
          for (const ref of INITIAL_REFUNDS) {
            await setDoc(doc(db, 'refunds', ref.id), ref).catch(() => {});
          }
        }

        const aptSnap = await getDocs(query(collection(db, 'appointments'), limit(50)));
        if (!aptSnap.empty) {
          const loadedApts = aptSnap.docs.map((d) => d.data() as Appointment);
          if (isMounted) setAppointments(loadedApts);
        } else {
          for (const a of INITIAL_APPOINTMENTS) {
            await setDoc(doc(db, 'appointments', a.id), a).catch(() => {});
          }
        }

        const consSnap = await getDocs(query(collection(db, 'consultations'), limit(50)));
        if (!consSnap.empty) {
          if (isMounted) {
            setConsultations(
              consSnap.docs.map((d) => {
                const raw = d.data() as Consultation;
                return {
                  ...raw,
                  prescriptionStatus: raw.prescriptionStatus || 'Approved',
                };
              })
            );
          }
        } else {
          for (const c of INITIAL_CONSULTATIONS) {
            await setDoc(doc(db, 'consultations', c.id), c).catch(() => {});
          }
        }

        const expSnap = await getDocs(query(collection(db, 'expenses'), limit(50)));
        if (!expSnap.empty) {
          if (isMounted) setExpenses(expSnap.docs.map((d) => d.data() as Expense));
        } else {
          for (const exp of INITIAL_EXPENSES) {
            await setDoc(doc(db, 'expenses', exp.id), exp).catch(() => {});
          }
        }

        const eappSnap = await getDocs(query(collection(db, 'expenseApprovals'), limit(50)));
        if (!eappSnap.empty) {
          if (isMounted) setExpenseApprovals(eappSnap.docs.map((d) => d.data() as ExpenseApproval));
        } else {
          for (const ea of INITIAL_EXPENSE_APPROVALS) {
            await setDoc(doc(db, 'expenseApprovals', ea.id), ea).catch(() => {});
          }
        }

        const spaySnap = await getDocs(query(collection(db, 'supplierPayments'), limit(50)));
        if (!spaySnap.empty) {
          if (isMounted) setSupplierPayments(spaySnap.docs.map((d) => d.data() as SupplierPayment));
        } else {
          for (const sp of INITIAL_SUPPLIER_PAYMENTS) {
            await setDoc(doc(db, 'supplierPayments', sp.id), sp).catch(() => {});
          }
        }

        // Phase 13: Staff-visible patient portal linking requests, accounts, corrections, and slots
        if (firebaseUser) {
          const [remotePatAccts, remoteLinkReqs, remoteCorrReqs, remoteSlots] = await Promise.all([
            listPatientAccountsFromFirestore(100).catch(() => []),
            listAllPatientLinkRequestsFromFirestore(100).catch(() => []),
            listAllCorrectionRequestsFromFirestore(100).catch(() => []),
            getDocs(query(collection(db, 'appointmentSlots'), limit(200)))
              .then((s) => s.docs.map((d) => d.data() as AppointmentSlotRecord))
              .catch(() => []),
          ]);
          if (isMounted) {
            if (remotePatAccts.length > 0) setPatientAccounts(remotePatAccts);
            if (remoteLinkReqs.length > 0) setPatientLinkRequests(remoteLinkReqs);
            if (remoteCorrReqs.length > 0) setPatientCorrectionRequests(remoteCorrReqs);
            if (remoteSlots.length > 0) setAppointmentSlots(remoteSlots);
          }
        }

        const remoteStaff = await listStaffMembersFromFirestore(100);
        if (remoteStaff.length > 0 && isMounted) {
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

        // Phase 11: Load clinicSettings, clinicalConfig, and clinic default preferences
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
      } catch {
        console.warn('Firestore initial sync notice: using in-memory demo cache alongside live connection.');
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
    isPatientSession,
    isDemoPatient,
    isPatientActiveLinked,
    patientAccount?.linkedPatientDocId,
    patientAccount?.linkedPatientId,
    firebaseUser,
  ]);

  // Role-gated Salary Payment sync
  useEffect(() => {
    let isMounted = true;
    if (!canAccessPayroll) return;

    async function syncSalaryPayments() {
      try {
        const salSnap = await getDocs(query(collection(db, 'salaryPayments'), limit(50)));
        if (!salSnap.empty) {
          if (isMounted) setSalaryPayments(salSnap.docs.map((d) => d.data() as SalaryPayment));
        } else {
          for (const sal of INITIAL_SALARY_PAYMENTS) {
            await setDoc(doc(db, 'salaryPayments', sal.id), sal).catch(() => {});
          }
        }
      } catch {
        // Keep local cache if offline or demo session
      }
    }

    syncSalaryPayments();
    return () => {
      isMounted = false;
    };
  }, [canAccessPayroll]);

  // Admin-gated Users, Invitations & Audit Logs hydration
  useEffect(() => {
    let isMounted = true;
    if (!firebaseUser || !isAdminActor) return;

    async function syncAdminGovernance() {
      try {
        const [usersList, invitesList] = await Promise.all([
          listAllStaff(100),
          listStaffInvitationsFromFirestore(100),
        ]);
        if (isMounted && usersList.length > 0) {
          setStaffUsers(usersList);
        }
        if (isMounted && invitesList.length > 0) {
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
  }, [firebaseUser, isAdminActor]);

  useEffect(() => {
    let isMounted = true;
    if (!firebaseUser || !canReadAuditLogs) return;

    async function syncAuditLogs() {
      try {
        const logs = await listAuditLogsFromFirestore(250);
        if (isMounted && logs.length > 0) {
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
  }, [firebaseUser, canReadAuditLogs]);

  // Phase 11: Sync userPreferences/{uid}, role-scoped /notifications, and Admin /backupHistory
  useEffect(() => {
    let isMounted = true;
    if (!isAuthenticated || !currentUser) return;

    async function syncUserScopedPhase11() {
      const uid = currentUser!.id;
      const role = currentUser!.role;
      let resolvedPrefs: AppPreferences | null = null;

      if (firebaseUser) {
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

      if (firebaseUser) {
        const remoteNotifs = await listNotificationsFromFirestore(uid, role);
        if (isMounted && remoteNotifs.length > 0) {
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
          if (isMounted && remoteBackups.length > 0) {
            setBackupHistory(remoteBackups);
          }
        }
      }
    }

    syncUserScopedPhase11();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, currentUser?.id, currentUser?.role, firebaseUser, clinicDefaultPreferences]);

  const refreshFromFirestore = async () => {
    setIsSyncing(true);
    try {
      const [pSnap, mSnap, iSnap, paySnap, refSnap, aSnap, expSnap, eappSnap, spaySnap] =
        await Promise.all([
          getDocs(query(collection(db, 'patients'), limit(50))),
          getDocs(query(collection(db, 'medicines'), limit(50))),
          getDocs(query(collection(db, 'invoices'), limit(50))),
          getDocs(query(collection(db, 'payments'), limit(50))),
          getDocs(query(collection(db, 'refunds'), limit(50))),
          getDocs(query(collection(db, 'appointments'), limit(50))),
          getDocs(query(collection(db, 'expenses'), limit(50))),
          getDocs(query(collection(db, 'expenseApprovals'), limit(50))),
          getDocs(query(collection(db, 'supplierPayments'), limit(50))),
        ]);

      if (!pSnap.empty) setPatients(pSnap.docs.map((d) => d.data() as Patient));
      if (!mSnap.empty) setMedicines(mSnap.docs.map((d) => d.data() as Medicine));
      if (!iSnap.empty) setInvoices(iSnap.docs.map((d) => d.data() as Invoice));
      if (!paySnap.empty) setPayments(paySnap.docs.map((d) => d.data() as PaymentRecord));
      if (!refSnap.empty) setRefunds(refSnap.docs.map((d) => d.data() as BillingRefund));
      if (!aSnap.empty) setAppointments(aSnap.docs.map((d) => d.data() as Appointment));
      if (!expSnap.empty) setExpenses(expSnap.docs.map((d) => d.data() as Expense));
      if (!eappSnap.empty) setExpenseApprovals(eappSnap.docs.map((d) => d.data() as ExpenseApproval));
      if (!spaySnap.empty) setSupplierPayments(spaySnap.docs.map((d) => d.data() as SupplierPayment));

      const remoteStaff = await listStaffMembersFromFirestore(100);
      if (remoteStaff.length > 0) setStaff(remoteStaff);

      if (canAccessPayroll) {
        const salSnap = await getDocs(query(collection(db, 'salaryPayments'), limit(50)));
        if (!salSnap.empty) setSalaryPayments(salSnap.docs.map((d) => d.data() as SalaryPayment));
      }

      if (firebaseUser && isAdminActor) {
        const [usersList, invitesList] = await Promise.all([
          listAllStaff(100),
          listStaffInvitationsFromFirestore(100),
        ]);
        if (usersList.length > 0) setStaffUsers(usersList);
        if (invitesList.length > 0) setStaffInvitations(invitesList);
      }

      if (firebaseUser && canReadAuditLogs) {
        const logs = await listAuditLogsFromFirestore(250);
        if (logs.length > 0) setAuditLogs(logs);
      }

      if (firebaseUser && currentUser?.role) {
        const scopedNotifs = await listNotificationsFromFirestore(
          currentUser.id,
          currentUser.role
        );
        if (scopedNotifs.length > 0) setNotifications(scopedNotifs);
        if (isAdminActor) {
          const hist = await listBackupHistoryFromFirestore(40);
          if (hist.length > 0) setBackupHistory(hist);
        }
      }
    } catch (e) {
      console.warn('Refresh notice:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  const lowStockMedicines = medicines.filter((m) => m.stock <= m.reorderLevel);

  const expiringMedicines = medicines.filter((m) => {
    const expDate = new Date(m.expiryDate).getTime();
    const cutoff = new Date('2026-06-30').getTime();
    return expDate <= cutoff;
  });

  const visibleNotifications = notifications.filter((n) =>
    canUserViewNotification(
      n,
      currentUser?.id,
      currentUser?.role,
      userPreferences.notificationPreferences
    )
  );

  const unreadNotificationsCount = visibleNotifications.filter(
    (n) => !isNotificationReadByUser(n, currentUser?.id)
  ).length;

  const unreadAlertsCount = unreadNotificationsCount > 0
    ? unreadNotificationsCount
    : lowStockMedicines.length + expiringMedicines.length;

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
        actorUid: currentUser?.id || firebaseUser?.uid || 'terminal-local',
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

      if (firebaseUser) {
        await appendAuditLogInFirestore(newLog).catch(() => {});
      }
    },
    [currentUser, firebaseUser, resolveCurrentStaffEmployeeId]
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

    if (firebaseUser) {
      await saveStaffMemberInFirestore(newMember);
    }

    return newMember;
  };

  const updateStaffMember = async (id: string, updates: Partial<StaffMember>): Promise<void> => {
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('staffRoles', 'edit', id, err.message);
      throw err;
    }

    const existing = staff.find((s) => s.id === id);
    if (!existing) throw new Error('Staff record not found.');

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
      if (firebaseUser) {
        await updateStaffRoleAndStatus(
          updated.uid,
          updated.role,
          updated.employmentStatus === 'Active' ? 'active' : 'suspended'
        );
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

    if (firebaseUser) {
      await saveStaffMemberInFirestore(updated);
    }
  };

  const deactivateStaffMember = async (id: string, reason: string): Promise<void> => {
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
      if (firebaseUser) {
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

    if (firebaseUser) {
      await saveStaffMemberInFirestore(updated);
    }
  };

  const reactivateStaffMember = async (id: string, reason: string): Promise<void> => {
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
      if (firebaseUser) {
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

    if (firebaseUser) {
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

    if (firebaseUser) {
      await saveStaffInvitationInFirestore(newInv);
    }

    return newInv;
  };

  const revokeStaffInvitation = async (id: string, reason?: string): Promise<void> => {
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

    if (firebaseUser) {
      await saveStaffInvitationInFirestore(updated);
    }
  };

  const authorizePendingUser = async (
    uid: string,
    approvedRole: StaffRole,
    decision: 'active' | 'rejected',
    reason?: string
  ): Promise<void> => {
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

    if (firebaseUser) {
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
        if (firebaseUser) await saveStaffInvitationInFirestore(activatedInv);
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
        if (firebaseUser) await saveStaffMemberInFirestore(linked);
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
        if (firebaseUser) await saveStaffMemberInFirestore(createdStaff);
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

    if (firebaseUser) {
      await saveRolePermissionsInFirestore(targetRole, normalized, currentUser?.id || 'admin');
    }
  };

  // =========================================================================
  // PHASE 11: CLINIC SETTINGS, DOCTORS/DEPTS, PREFERENCES, NOTIFICATIONS, BACKUP
  // =========================================================================

  const createNotification: DataContextType['createNotification'] = useCallback(
    async (params) => {
      if (params.type === 'admin_alert' && currentUser?.role !== 'Admin') {
        throw new Error('Only an Admin can create administrative broadcast alerts.');
      }
      const notif = createSafeNotification({
        ...params,
        createdByUid: currentUser?.id,
      });

      setNotifications((prev) => [notif, ...prev]);

      if (firebaseUser) {
        await createNotificationInFirestore(notif).catch(() => {});
      }
      return notif;
    },
    [currentUser?.id, currentUser?.role, firebaseUser]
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
      if (firebaseUser) {
        await markNotificationReadInFirestore(id, uid).catch(() => {});
      }
    },
    [currentUser?.id, firebaseUser]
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

    if (firebaseUser) {
      await Promise.all(
        unreadIds.map((nid) => markNotificationReadInFirestore(nid, uid).catch(() => {}))
      );
    }
  }, [currentUser?.id, firebaseUser, visibleNotifications]);

  const isNotificationRead = useCallback(
    (notif: AppNotification) => isNotificationReadByUser(notif, currentUser?.id),
    [currentUser?.id]
  );

  const updateClinicSettings = async (updates: ClinicSettings): Promise<void> => {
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

    if (firebaseUser) {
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
    try {
      assertAdminActor(currentUser?.role, rolePermissions);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/clinicalConfig', err.message);
      throw err;
    }

    setDepartments(nextDepts);
    setDoctors(nextDoctors);

    if (firebaseUser) {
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

  const updateUserPreferences = async (
    prefs: AppPreferences,
    applyAsClinicDefault: boolean = false
  ): Promise<void> => {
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

    if (firebaseUser) {
      await saveUserPreferencesInFirestore(uid, nextPrefs);
    }

    if (applyAsClinicDefault) {
      if (currentUser?.role !== 'Admin') {
        await logAccessDenied('settings', 'edit', 'clinicSettings/preferences');
        throw new Error('Only Clinic Admins can save clinic-wide default application preferences.');
      }
      setClinicDefaultPreferences(nextPrefs);
      if (firebaseUser) {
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
    const prescriptions = consultations.map((c) => ({
      id: `rx-${c.id}`,
      visitId: c.id,
      patientId: c.patientId,
      patientName: c.patientName,
      doctorName: c.doctorName,
      date: c.date,
      diagnosis: c.diagnosis,
      items: c.prescriptions,
    }));

    return {
      patients,
      visits,
      appointments,
      consultations,
      prescriptions,
      medicines,
      medicineBatches: medicines.map((m) => ({
        id: `batch-${m.id}`,
        medicineId: m.id,
        medicineName: m.name,
        batchNumber: m.batchNumber,
        expiryDate: m.expiryDate,
        mrp: m.mrp,
        sellingPrice: m.sellingPrice,
        purchasePrice: m.purchasePrice,
        stock: m.stock,
      })),
      stockMovements: auditLogs
        .filter((l) => l.action === 'MEDICINE_DISPENSED' || l.action === 'STOCK_ADJUSTED')
        .map((l) => ({ id: l.id, timestamp: l.timestamp, action: l.action, details: l.details })),
      invoices,
      payments,
      refunds,
      suppliers,
      purchases: [
        ...purchases,
        ...purchaseReceipts,
        ...purchaseInvoices,
        ...supplierPayments,
        ...purchaseReturns,
      ],
      expenses: [...expenses, ...expenseApprovals],
      staff,
      auditLogs,
      settings: [
        { id: 'clinicSettings-general', ...clinicSettings },
        { id: 'clinicSettings-clinicalConfig', departments, doctors },
        { id: 'clinicSettings-preferences', ...clinicDefaultPreferences },
      ],
    };
  }, [
    patients,
    appointments,
    consultations,
    medicines,
    invoices,
    payments,
    refunds,
    suppliers,
    purchases,
    purchaseReceipts,
    purchaseInvoices,
    supplierPayments,
    purchaseReturns,
    expenses,
    expenseApprovals,
    staff,
    auditLogs,
    clinicSettings,
    departments,
    doctors,
    clinicDefaultPreferences,
  ]);

  const exportClinicBackup = async (
    categories: BackupCategory[],
    format: BackupFileFormat
  ): Promise<{ record: BackupRecord; content: string; filename: string }> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'export', 'backupExport', err.message);
      throw err;
    }

    const datasets = buildBackupDatasets();
    const dateStamp = getClinicToday();
    let content = '';
    let checksumSha256 = '';
    let totalRecords = 0;

    if (format === 'JSON') {
      const built = await buildSanitizedBackupBundle({
        clinicId: CLINIC_ID,
        timezone: clinicSettings.timezone,
        actorName: currentUser!.name,
        actorUid: currentUser!.id,
        actorRole: currentUser!.role,
        categories,
        datasets,
      });
      content = built.jsonString;
      checksumSha256 = built.bundle.checksumSha256;
      totalRecords = built.totalRecords;
    } else {
      const csv = convertDatasetsToCsv(categories, datasets);
      content = csv.csvString;
      totalRecords = csv.totalRecords;
      checksumSha256 = await computeSha256Hex(content);
    }

    const filename = `smartcare-backup-${dateStamp}-${format.toLowerCase()}.${format.toLowerCase()}`;
    const record = createBackupHistoryEntry({
      categories,
      format,
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: 'Completed',
      fileReference: filename,
      verificationStatus: 'Verified Checksum',
      checksumSha256,
      totalRecords,
      notes: `Manual ${format} export (${categories.length} categories, ${totalRecords} records).`,
    });

    setBackupHistory((prev) => [record, ...prev]);

    if (firebaseUser) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      'BACKUP_EXPORTED',
      'Settings',
      `Exported ${format} clinic backup (${record.backupId}) covering ${categories.length} category(ies) and ${totalRecords} record(s).`,
      currentUser?.name,
      {
        targetId: record.backupId,
        metadata: { format, totalRecords, checksumPrefix: checksumSha256.slice(0, 12) },
      }
    );

    return { record, content, filename };
  };

  const validateRestoreBundle = async (rawJson: string): Promise<RestoreValidationReport> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'backupRestoreValidate', err.message);
      throw err;
    }

    const existingIds: Partial<Record<BackupCategory, Set<string>>> = {
      patients: new Set(patients.map((x) => x.id)),
      appointments: new Set(appointments.map((x) => x.id)),
      consultations: new Set(consultations.map((x) => x.id)),
      medicines: new Set(medicines.map((x) => x.id)),
      invoices: new Set(invoices.map((x) => x.id)),
      payments: new Set(payments.map((x) => x.id)),
      refunds: new Set(refunds.map((x) => x.id)),
      suppliers: new Set(suppliers.map((x) => x.id)),
      expenses: new Set(expenses.map((x) => x.id)),
      staff: new Set(staff.map((x) => x.id)),
      auditLogs: new Set(auditLogs.map((x) => x.id)),
    };

    const report = await validateRestoreBackupJson(rawJson, existingIds);

    const record = createBackupHistoryEntry({
      categories: report.categoriesFound.length > 0 ? report.categoriesFound : ['settings'],
      format: 'JSON',
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: report.valid ? 'Restore Validated' : 'Restore Rejected',
      fileReference: 'uploaded-restore-bundle.json',
      verificationStatus: report.valid ? 'Verified Checksum' : 'Validation Failed',
      checksumSha256: report.parsedBundle?.checksumSha256 || 'invalid',
      totalRecords: report.totalRecordsInFile,
      notes: report.valid
        ? `Dry-run validation passed: ${report.newNonDuplicateCount} new, ${report.duplicateIdsCount} existing duplicates skipped.`
        : `Validation failed: ${report.errors[0] || 'Schema error'}`,
    });

    setBackupHistory((prev) => [record, ...prev]);
    if (firebaseUser) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      report.valid ? 'RESTORE_VALIDATED' : 'RESTORE_VALIDATION_FAILED',
      'Settings',
      report.valid
        ? `Validated backup bundle (${report.newNonDuplicateCount} new, ${report.duplicateIdsCount} duplicate records detected).`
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
    confirmationText: string
  ): Promise<{ addedCount: number; skippedDuplicates: number }> => {
    try {
      assertBackupExportAuthorized(currentUser?.role);
    } catch (err: any) {
      await logAccessDenied('settings', 'manage', 'backupRestoreApply', err.message);
      throw err;
    }

    if (!report.valid || !report.parsedBundle) {
      throw new Error('Cannot apply restore: backup validation failed.');
    }
    if (confirmationText.trim() !== 'RESTORE') {
      throw new Error('Explicit confirmation required: type RESTORE to proceed.');
    }

    const bundle = report.parsedBundle;
    let addedCount = 0;

    const mergeUnique = <T extends { id: string }>(current: T[], incoming: unknown[] | undefined): T[] => {
      if (!Array.isArray(incoming)) return current;
      const existingSet = new Set(current.map((item) => item.id));
      const additions: T[] = [];
      for (const raw of incoming) {
        const candidate = raw as T;
        if (candidate?.id && !existingSet.has(candidate.id)) {
          existingSet.add(candidate.id);
          additions.push(candidate);
          addedCount += 1;
        }
      }
      return additions.length > 0 ? [...additions, ...current] : current;
    };

    if (bundle.records.patients) setPatients((prev) => mergeUnique(prev, bundle.records.patients));
    if (bundle.records.medicines) setMedicines((prev) => mergeUnique(prev, bundle.records.medicines));
    if (bundle.records.appointments) setAppointments((prev) => mergeUnique(prev, bundle.records.appointments));
    if (bundle.records.consultations) setConsultations((prev) => mergeUnique(prev, bundle.records.consultations));
    if (bundle.records.invoices) setInvoices((prev) => mergeUnique(prev, bundle.records.invoices));
    if (bundle.records.payments) setPayments((prev) => mergeUnique(prev, bundle.records.payments));
    if (bundle.records.refunds) setRefunds((prev) => mergeUnique(prev, bundle.records.refunds));
    if (bundle.records.suppliers) setSuppliers((prev) => mergeUnique(prev, bundle.records.suppliers));
    if (bundle.records.expenses) {
      setExpenses((prev) =>
        mergeUnique(
          prev,
          (bundle.records.expenses as any[]).filter((e) => e && typeof e.amount === 'number' && e.category)
        )
      );
    }
    if (bundle.records.staff) setStaff((prev) => mergeUnique(prev, bundle.records.staff));
    // Note: auditLogs are NEVER overwritten or cleared during restore to preserve compliance trail.

    const record = createBackupHistoryEntry({
      categories: report.categoriesFound,
      format: 'JSON',
      initiatedByName: currentUser!.name,
      initiatedByUid: currentUser!.id,
      status: 'Restore Applied',
      fileReference: `restore-${bundle.exportedAt.slice(0, 10)}.json`,
      verificationStatus: 'Verified Checksum',
      checksumSha256: bundle.checksumSha256,
      totalRecords: addedCount,
      notes: `Safe non-destructive merge applied: ${addedCount} new record(s) added, ${report.duplicateIdsCount} existing record(s) preserved untouched.`,
    });

    setBackupHistory((prev) => [record, ...prev]);
    if (firebaseUser) {
      await appendBackupHistoryInFirestore(record).catch(() => {});
    }

    await logAction(
      'RESTORE_APPLIED',
      'Settings',
      `Applied verified non-destructive restore (${addedCount} new records added, ${report.duplicateIdsCount} duplicates skipped; audit logs preserved).`,
      currentUser?.name,
      {
        targetId: record.backupId,
        metadata: { addedCount, skippedDuplicates: report.duplicateIdsCount },
      }
    );

    return { addedCount, skippedDuplicates: report.duplicateIdsCount };
  };

  // =========================================================================
  // EXISTING PHASE 3-9 OPERATIONS WITH ENHANCED PHASE 10 AUDIT TELEMETRY
  // =========================================================================

  const addPatient = async (
    data: Omit<Patient, 'id' | 'patientId' | 'registrationDate' | 'lastVisit'>
  ): Promise<Patient> => {
    const nextNum = 1040 + patients.length + 1;
    const today = getClinicToday();
    const newPatient: Patient = {
      ...data,
      id: `pat-${Date.now()}`,
      patientId: `SC-2026-${nextNum}`,
      registrationDate: today,
      lastVisit: today,
    };

    setPatients((prev) => [newPatient, ...prev]);
    await logAction(
      'PATIENT_REGISTERED',
      'Patients',
      `Registered new patient: ${newPatient.name} (${newPatient.patientId})`,
      currentUser?.name,
      { targetId: newPatient.patientId, metadata: { gender: newPatient.gender } }
    );

    try {
      await setDoc(doc(db, 'patients', newPatient.id), newPatient);
    } catch (error) {
      console.warn('Firestore write notice (cached locally):', error);
    }

    return newPatient;
  };

  const checkDuplicatePatient = (phone: string, _name: string): Patient | null => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length < 10) return null;
    return (
      patients.find((p) => {
        const pPhone = p.phone.replace(/\D/g, '').slice(-10);
        return pPhone === cleanPhone;
      }) || null
    );
  };

  const addPatientVisit = async (
    data: Omit<Consultation, 'id' | 'date'>
  ): Promise<Consultation> => {
    const today = getClinicToday();
    const newVisit: Consultation = {
      ...data,
      id: `visit-${Date.now()}`,
      date: today,
    };

    setConsultations((prev) => [newVisit, ...prev]);
    setPatients((prev) =>
      prev.map((p) => (p.id === data.patientId ? { ...p, lastVisit: today } : p))
    );

    await logAction(
      'VISIT_RECORDED',
      'Consultations',
      `Recorded clinical visit for ${data.patientName} (Visit ID: ${newVisit.id})`,
      currentUser?.name,
      {
        targetId: newVisit.id,
        metadata: { patientId: data.patientId, prescriptionsCount: data.prescriptions.length },
      }
    );

    try {
      await setDoc(doc(db, 'patients', data.patientId, 'visits', newVisit.id), newVisit);
      await setDoc(doc(db, 'consultations', newVisit.id), newVisit);
    } catch (error) {
      console.warn('Firestore visit save notice:', error);
    }

    return newVisit;
  };

  const addMedicine = async (data: Omit<Medicine, 'id'>): Promise<Medicine> => {
    const newMed: Medicine = {
      ...data,
      id: `med-${Date.now()}`,
    };
    setMedicines((prev) => [newMed, ...prev]);
    await logAction(
      'MEDICINE_ADDED',
      'Pharmacy',
      `Added medicine: ${newMed.name} (Batch: ${newMed.batchNumber})`,
      currentUser?.name,
      { targetId: newMed.id, metadata: { category: newMed.category, stock: newMed.stock } }
    );

    try {
      await setDoc(doc(db, 'medicines', newMed.id), newMed);
    } catch (error) {
      console.warn('Firestore write notice (cached locally):', error);
    }

    return newMed;
  };

  const adjustMedicineStock = async (id: string, amount: number): Promise<void> => {
    let targetMed: Medicine | undefined;
    setMedicines((prev) =>
      prev.map((m) => {
        if (m.id === id) {
          const newStock = Math.max(0, m.stock + amount);
          targetMed = { ...m, stock: newStock };
          return targetMed;
        }
        return m;
      })
    );

    if (targetMed) {
      await logAction(
        amount < 0 ? 'MEDICINE_DISPENSED' : 'STOCK_ADJUSTED',
        'Inventory',
        `Adjusted stock for ${targetMed.name} by ${amount > 0 ? `+${amount}` : amount} (New stock: ${targetMed.stock})`,
        currentUser?.name,
        { targetId: id, metadata: { delta: amount, newStock: targetMed.stock } }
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
      try {
        await updateDoc(doc(db, 'medicines', id), { stock: targetMed.stock });
      } catch (error) {
        console.warn('Firestore stock update notice:', error);
      }
    }
  };

  const addInvoice = async (
    data: Omit<Invoice, 'id' | 'invoiceNumber' | 'date' | 'time'>
  ): Promise<Invoice> => {
    const nextInvNum = 890 + invoices.length + 1;
    const now = new Date();
    const today = getClinicToday();
    const timeStr = formatTime(now);

    const grandTotalPaise = toPaise(data.grandTotal);
    let paidPaise = 0;
    if (data.paymentStatus === 'Pending' || data.paymentMode === 'Pending') {
      paidPaise = 0;
    } else if (data.paymentStatus === 'Partial') {
      paidPaise = Math.min(grandTotalPaise, Math.max(0, toPaise(data.paidAmount || 0)));
    } else {
      paidPaise = grandTotalPaise;
    }

    const derivedStatus: Invoice['paymentStatus'] =
      paidPaise <= 0 ? 'Pending' : paidPaise >= grandTotalPaise ? 'Paid' : 'Partial';

    const prefix = clinicSettings.invoicePrefix || 'INV-2026-';
    const newInvoice: Invoice = {
      ...data,
      id: `inv-${Date.now()}`,
      invoiceNumber: `${prefix}0${nextInvNum}`,
      date: today,
      time: timeStr,
      paidAmount: fromPaise(paidPaise),
      refundedAmount: 0,
      paymentStatus: derivedStatus,
    };

    setInvoices((prev) => [newInvoice, ...prev]);

    if (derivedStatus === 'Pending' || derivedStatus === 'Partial') {
      createNotification({
        recipientRoles: ['Admin', 'Accountant', 'Receptionist'],
        title: 'Outstanding Patient Invoice',
        message: `Invoice ${newInvoice.invoiceNumber} has ${derivedStatus.toLowerCase()} balance due.`,
        type: 'outstanding_invoice',
        category: 'finance',
        relatedRecordId: newInvoice.invoiceNumber,
        actionModule: 'salesBilling',
      }).catch(() => {});
    }

    data.items.forEach((item) => {
      adjustMedicineStock(item.medicineId, -item.quantity);
    });

    if (paidPaise > 0 && data.paymentMode !== 'Pending') {
      const newPay: PaymentRecord = {
        id: `pay-rec-${Date.now()}`,
        paymentId: `RCPT-2026-${501 + payments.length}`,
        invoiceId: newInvoice.id,
        invoiceNumber: newInvoice.invoiceNumber,
        patientId: newInvoice.patientId,
        patientName: newInvoice.patientName,
        amount: fromPaise(paidPaise),
        paymentMode: data.paymentMode,
        paymentStatus: derivedStatus,
        transactionRef: `${data.paymentMode.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-6)}`,
        timestamp: `${today} ${timeStr}`,
        date: today,
        collectedBy: data.billedBy,
        verificationStatus: 'Recorded',
      };
      setPayments((prev) => [newPay, ...prev]);
      setDoc(doc(db, 'payments', newPay.id), newPay).catch(() => {});
    }

    await logAction(
      'INVOICE_GENERATED',
      'Billing',
      `Created invoice ${newInvoice.invoiceNumber} (Billed: ₹${newInvoice.grandTotal.toFixed(2)}, Paid: ₹${fromPaise(paidPaise).toFixed(2)}) for ${newInvoice.patientName}`,
      currentUser?.name,
      { targetId: newInvoice.invoiceNumber, metadata: { grandTotal: newInvoice.grandTotal, status: derivedStatus } }
    );

    try {
      await setDoc(doc(db, 'invoices', newInvoice.id), newInvoice);
    } catch (error) {
      console.warn('Firestore invoice save notice:', error);
    }

    return newInvoice;
  };

  const recordInvoicePayment = async (
    invoiceId: string,
    amount: number,
    paymentMode: Exclude<PaymentMode, 'Pending'>,
    transactionRef?: string,
    collectedBy?: string,
    notes?: string
  ): Promise<PaymentRecord> => {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Invoice not found.');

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

    const today = '2026-03-07';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const collector = collectedBy || currentUser?.name || 'Clinic Staff';

    const newPayment: PaymentRecord = {
      id: `pay-rec-${Date.now()}`,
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
      notes: notes?.trim() || undefined,
    };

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
      { targetId: newPayment.paymentId, metadata: { invoiceNumber: inv.invoiceNumber, amount: newPayment.amount } }
    );

    try {
      await setDoc(doc(db, 'payments', newPayment.id), newPayment);
      await updateDoc(doc(db, 'invoices', invoiceId), {
        paidAmount: fromPaise(newTotalPaidPaise),
        paymentStatus: newStatus,
      });
    } catch (e) {
      console.warn('Payment record persist notice:', e);
    }

    return newPayment;
  };

  const createBillingRefund = async (
    data: Omit<BillingRefund, 'id' | 'refundNumber' | 'date' | 'status'>,
    autoApprove = false
  ): Promise<BillingRefund> => {
    const inv = invoices.find((i) => i.id === data.invoiceId);
    if (!inv) throw new Error('Referenced invoice not found.');

    const paidPaise = getInvoicePaidPaise(inv, payments);
    const alreadyRefundedPaise = toPaise(inv.refundedAmount || 0);
    const maxRefundablePaise = Math.max(0, paidPaise - alreadyRefundedPaise);
    const reqPaise = toPaise(data.amount);

    if (reqPaise <= 0 || reqPaise > maxRefundablePaise) {
      throw new Error(
        `Refund amount exceeds refundable collected amount (Max: ₹${fromPaise(maxRefundablePaise).toFixed(2)}).`
      );
    }

    const today = '2026-03-07';
    const newRefund: BillingRefund = {
      ...data,
      id: `ref-${Date.now()}`,
      refundNumber: `CRN-2026-${String(refunds.length + 1).padStart(3, '0')}`,
      date: today,
      status: autoApprove ? 'Approved' : 'Pending',
      approvedBy: autoApprove ? data.createdBy : undefined,
      verificationStatus: 'Recorded',
    };

    setRefunds((prev) => [newRefund, ...prev]);

    if (autoApprove) {
      const updatedRefundedPaise = alreadyRefundedPaise + reqPaise;
      setInvoices((prev) =>
        prev.map((item) =>
          item.id === inv.id
            ? { ...item, refundedAmount: fromPaise(updatedRefundedPaise) }
            : item
        )
      );
      updateDoc(doc(db, 'invoices', inv.id), {
        refundedAmount: fromPaise(updatedRefundedPaise),
      }).catch(() => {});
    }

    await logAction(
      autoApprove ? 'REFUND_APPROVED' : 'REFUND_REQUESTED',
      'Billing',
      `${newRefund.refundNumber} (₹${newRefund.amount.toFixed(2)}) for ${newRefund.invoiceNumber}`,
      currentUser?.name,
      { targetId: newRefund.refundNumber, metadata: { amount: newRefund.amount } }
    );

    try {
      await setDoc(doc(db, 'refunds', newRefund.id), newRefund);
    } catch (e) {
      console.warn('Refund save notice:', e);
    }

    return newRefund;
  };

  const reviewBillingRefund = async (
    refundId: string,
    decision: 'Approved' | 'Rejected',
    actorName: string,
    notes?: string
  ): Promise<void> => {
    const target = refunds.find((r) => r.id === refundId);
    if (!target || target.status !== 'Pending') return;

    setRefunds((prev) =>
      prev.map((r) =>
        r.id === refundId
          ? {
              ...r,
              status: decision,
              approvedBy: actorName,
              notes: notes || r.notes,
            }
          : r
      )
    );

    if (decision === 'Approved') {
      const inv = invoices.find((i) => i.id === target.invoiceId);
      const updatedRefunded = fromPaise(
        toPaise(inv?.refundedAmount || 0) + toPaise(target.amount)
      );
      setInvoices((prev) =>
        prev.map((i) =>
          i.id === target.invoiceId ? { ...i, refundedAmount: updatedRefunded } : i
        )
      );
      updateDoc(doc(db, 'invoices', target.invoiceId), {
        refundedAmount: updatedRefunded,
      }).catch(() => {});
    }

    await logAction(
      `REFUND_${decision.toUpperCase()}`,
      'Billing',
      `${decision} refund ${target.refundNumber} (₹${target.amount.toFixed(2)}) by ${actorName}`,
      currentUser?.name,
      { targetId: target.refundNumber, metadata: { amount: target.amount, decision } }
    );

    try {
      await updateDoc(doc(db, 'refunds', refundId), {
        status: decision,
        approvedBy: actorName,
      });
    } catch (e) {
      console.warn('Refund review update notice:', e);
    }
  };

  const bookAppointment = async (
    data: Omit<Appointment, 'id' | 'tokenNumber' | 'status'>
  ): Promise<Appointment> => {
    const todayAppts = appointments.filter((a) => a.date === data.date);
    const token = todayAppts.length + 1;

    const newApt: Appointment = {
      ...data,
      id: `apt-${Date.now()}`,
      tokenNumber: token,
      status: 'Scheduled',
    };

    setAppointments((prev) => [...prev, newApt]);
    await logAction(
      'APPOINTMENT_BOOKED',
      'Appointments',
      `Booked Token #${token} for ${newApt.patientName} with ${newApt.doctorName}`,
      currentUser?.name,
      { targetId: newApt.id, metadata: { tokenNumber: token } }
    );

    createNotification({
      recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
      title: 'New Appointment Scheduled',
      message: `Token #${token} booked for ${newApt.doctorName} on ${newApt.date} (${newApt.time}).`,
      type: 'new_appointment',
      category: 'appointments',
      relatedRecordId: newApt.id,
      actionModule: 'appointments',
    }).catch(() => {});

    try {
      await setDoc(doc(db, 'appointments', newApt.id), newApt);
      await syncSlotLockFromStaffAppointment({
        id: buildAppointmentSlotId(newApt.doctorName, newApt.date, newApt.time),
        doctorName: newApt.doctorName,
        date: newApt.date,
        time: newApt.time,
        status: 'Booked',
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.warn('Firestore appointment save notice:', error);
    }

    // Notify linked patient portal user cleanly without exposing symptoms
    const linkedPat = patients.find((p) => p.id === newApt.patientId);
    if (linkedPat?.portalUid) {
      const safeMsg = buildPrivacySafePatientNotificationText(
        'Appointment Scheduled',
        `Your appointment with ${newApt.doctorName} on ${newApt.date} at ${newApt.time} is scheduled (Token #${token}).`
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
    const targetApt = appointments.find((a) => a.id === id);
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

    await logAction(
      'APPOINTMENT_STATUS_UPDATED',
      'Appointments',
      `Appointment ${id} updated to status '${status}'.`,
      currentUser?.name,
      { targetId: id, metadata: { status } }
    );

    if (status === 'Cancelled') {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Appointment Cancelled',
        message: `Token #${targetApt?.tokenNumber || id} for ${targetApt?.doctorName || 'OPD'} was cancelled.`,
        type: 'appointment_cancelled',
        category: 'appointments',
        relatedRecordId: id,
        actionModule: 'appointments',
      }).catch(() => {});
      if (targetApt) {
        syncSlotLockFromStaffAppointment({
          id: buildAppointmentSlotId(targetApt.doctorName, targetApt.date, targetApt.time),
          doctorName: targetApt.doctorName,
          date: targetApt.date,
          time: targetApt.time,
          status: 'Cancelled',
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
    } else if (status === 'In Consultation') {
      createNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Patient Checked In for Consultation',
        message: `Token #${targetApt?.tokenNumber || id} is now active with ${targetApt?.doctorName || 'Doctor'}.`,
        type: 'patient_checked_in',
        category: 'appointments',
        relatedRecordId: id,
        actionModule: 'consultations',
      }).catch(() => {});
    }

    const linkedPat = targetApt ? patients.find((p) => p.id === targetApt.patientId) : undefined;
    if (linkedPat?.portalUid && targetApt) {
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

    try {
      await updateDoc(doc(db, 'appointments', id), {
        status,
        ...(status === 'Cancelled' ? { cancellationRequested: false } : {}),
      });
    } catch (error) {
      console.warn('Firestore appointment update notice:', error);
    }
  };

  const addConsultation = async (
    data: Omit<Consultation, 'id' | 'date'>
  ): Promise<Consultation> => {
    const status: PrescriptionApprovalStatus = data.prescriptionStatus || 'Approved';
    const newCons: Consultation = {
      ...data,
      id: `con-${Date.now()}`,
      date: getClinicToday(),
      prescriptionStatus: status,
      ...(status === 'Approved' ? { approvedAt: new Date().toISOString() } : {}),
    };

    setConsultations((prev) => [newCons, ...prev]);
    if (data.appointmentId && status === 'Approved') {
      updateAppointmentStatus(data.appointmentId, 'Completed');
    }
    await logAction(
      'CONSULTATION_SAVED',
      'Consultations',
      `Consultation & prescription (${status}) saved for ${data.patientName} (${data.prescriptions.length} medicine(s))`,
      currentUser?.name,
      {
        targetId: newCons.id,
        metadata: {
          patientId: data.patientId,
          prescriptionsCount: data.prescriptions.length,
          prescriptionStatus: status,
        },
      }
    );

    if (status === 'Approved') {
      const linkedPat = patients.find((p) => p.id === data.patientId);
      if (linkedPat?.portalUid) {
        const safeMsg = buildPrivacySafePatientNotificationText(
          'Approved Prescription Available',
          `A finalized consultation summary and prescription from ${data.doctorName} is ready in your patient portal.`
        );
        createNotification({
          recipientUid: linkedPat.portalUid,
          title: safeMsg.title,
          message: safeMsg.message,
          type: 'patient_prescription_ready',
          category: 'patient_portal',
          relatedRecordId: newCons.id,
        }).catch(() => {});
      }
    }

    try {
      await setDoc(doc(db, 'consultations', newCons.id), newCons);
    } catch (error) {
      console.warn('Firestore consultation save notice:', error);
    }

    return newCons;
  };

  const addExpense = async (
    data: Omit<Expense, 'id' | 'date'>,
    actorRole: string = currentUser?.role || 'Admin'
  ): Promise<Expense> => {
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

    try {
      await setDoc(doc(db, 'expenses', newExp.id), newExp);
      await setDoc(doc(db, 'expenseApprovals', approvalEntry.id), approvalEntry);
    } catch (error) {
      console.warn('Firestore expense save notice:', error);
    }

    return newExp;
  };

  const updateDraftExpense = async (
    id: string,
    updates: Partial<Expense>,
    actorName: string,
    actorRole: string
  ): Promise<void> => {
    const existing = expenses.find((e) => e.id === id);
    if (!existing) throw new Error('Expense record not found.');
    if ((existing.status || 'Approved') !== 'Draft') {
      throw new Error('Only Draft expenses can be edited. Finalized or submitted records are locked.');
    }

    const today = '2026-03-07';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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

    try {
      await updateDoc(doc(db, 'expenses', id), { ...updates, updatedAt: today });
      await setDoc(doc(db, 'expenseApprovals', approvalEntry.id), approvalEntry);
    } catch (e) {
      console.warn('Draft expense update notice:', e);
    }
  };

  const transitionExpenseStatus = async (
    id: string,
    newStatus: ExpenseStatus,
    actorName: string,
    actorRole: string,
    reason?: string
  ): Promise<void> => {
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

    const today = '2026-03-07';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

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
  };

  const updateExpensePolicy = async (
    policy: ExpenseApprovalPolicy,
    actorName: string
  ): Promise<void> => {
    setExpensePolicy(policy);
    await logAction(
      'EXPENSE_POLICY_UPDATED',
      'Expenses',
      `Updated approval limits (Auto: ₹${policy.autoApproveLimit}, Accountant cap: ₹${policy.accountantLimit}) by ${actorName}`,
      currentUser?.name,
      { targetId: 'expensePolicy' }
    );
    try {
      await setDoc(doc(db, 'clinicSettings', 'expensePolicy'), {
        ...policy,
        updatedBy: actorName,
      });
    } catch {
      // cache fallback
    }
  };

  const addSalaryPayment = async (
    data: Omit<SalaryPayment, 'id' | 'paymentId' | 'netAmount' | 'createdAt'>
  ): Promise<SalaryPayment> => {
    const netPaise = Math.max(0, toPaise(data.grossAmount) - toPaise(data.deductions));
    const today = '2026-03-07';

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

    try {
      await setDoc(doc(db, 'salaryPayments', newSal.id), newSal);
    } catch (e) {
      console.warn('Salary payment persist notice:', e);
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
    const verifiedAt = `2026-03-07 ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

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
      updateDoc(doc(db, 'payments', sourceId), {
        verificationStatus: status,
        verifiedBy,
        verifiedAt,
        ...(bankRef ? { bankStatementRef: bankRef } : {}),
      }).catch(() => {});
    } else if (sourceType === 'Patient Refund') {
      setRefunds((prev) =>
        prev.map((r) => (r.id === sourceId ? { ...r, verificationStatus: status } : r))
      );
      updateDoc(doc(db, 'refunds', sourceId), { verificationStatus: status }).catch(() => {});
    } else if (sourceType === 'Supplier Payment') {
      setSupplierPayments((prev) =>
        prev.map((sp) =>
          sp.id === sourceId
            ? { ...sp, verificationStatus: status, verifiedBy, verifiedAt }
            : sp
        )
      );
      updateDoc(doc(db, 'supplierPayments', sourceId), {
        verificationStatus: status,
        verifiedBy,
        verifiedAt,
      }).catch(() => {});
    } else if (sourceType === 'Operating Expense') {
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === sourceId ? { ...e, verificationStatus: status, verifiedBy } : e
        )
      );
      updateDoc(doc(db, 'expenses', sourceId), {
        verificationStatus: status,
        verifiedBy,
      }).catch(() => {});
    } else if (sourceType === 'Staff Salary') {
      setSalaryPayments((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, verificationStatus: status } : s))
      );
      updateDoc(doc(db, 'salaryPayments', sourceId), { verificationStatus: status }).catch(
        () => {}
      );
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
    const nextIdNum = suppliers.length + 1;
    const today = '2026-03-07';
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

    try {
      await setDoc(doc(db, 'suppliers', newSup.id), newSup);
    } catch (error) {
      console.warn('Firestore supplier save notice:', error);
    }

    return newSup;
  };

  const updateSupplier = async (id: string, data: Partial<Supplier>): Promise<void> => {
    setSuppliers((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...data, updatedAt: '2026-03-07' } : s))
    );
    await logAction('SUPPLIER_UPDATED', 'Suppliers', `Updated supplier record (${id})`, currentUser?.name, {
      targetId: id,
    });
    try {
      await updateDoc(doc(db, 'suppliers', id), { ...data, updatedAt: '2026-03-07' });
    } catch (e) {
      console.warn('Supplier update notice:', e);
    }
  };

  const addPurchaseOrder = async (
    data: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'date' | 'status'>
  ): Promise<PurchaseOrder> => {
    const nextPoNum = 315 + purchases.length;
    const newPo: PurchaseOrder = {
      ...data,
      id: `po-${Date.now()}`,
      orderNumber: `PO-2026-0${nextPoNum}`,
      date: '2026-03-07',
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

    try {
      await setDoc(doc(db, 'purchases', newPo.id), newPo);
    } catch (error) {
      console.warn('Firestore PO save notice:', error);
    }

    return newPo;
  };

  const updatePOStatus = async (id: string, status: POStatus): Promise<void> => {
    setPurchases((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    await logAction(
      'PO_STATUS_UPDATED',
      'Purchases',
      `Purchase order ${id} status changed to '${status}'.`,
      currentUser?.name,
      { targetId: id, metadata: { status } }
    );
    try {
      await updateDoc(doc(db, 'purchases', id), { status });
    } catch (e) {
      console.warn('PO status update notice:', e);
    }
  };

  const receiveGoods = async (
    poId: string,
    receiptData: Omit<PurchaseReceipt, 'id' | 'receiptNumber'>
  ): Promise<PurchaseReceipt> => {
    const nextGrnNum = 89 + purchaseReceipts.length;
    const receipt: PurchaseReceipt = {
      ...receiptData,
      id: `rcpt-${Date.now()}`,
      receiptNumber: `GRN-2026-0${nextGrnNum}`,
    };

    setPurchaseReceipts((prev) => [receipt, ...prev]);

    setPurchases((prev) =>
      prev.map((po) =>
        po.id === poId
          ? {
              ...po,
              status: 'Received',
              receiptRef: receipt.receiptNumber,
              items: po.items.map((it) => {
                const recItem = receipt.items.find((ri) => ri.medicineId === it.medicineId);
                return recItem ? { ...it, receivedQuantity: it.quantity } : it;
              }),
            }
          : po
      )
    );

    for (const ri of receipt.items) {
      setMedicines((prev) =>
        prev.map((m) =>
          m.id === ri.medicineId
            ? {
                ...m,
                stock: m.stock + ri.receivedQty + ri.freeQty,
                purchasePrice: ri.purchaseRate,
                mrp: ri.mrp,
                sellingPrice: ri.sellingPrice,
                batchNumber: ri.batchNumber,
                expiryDate: ri.expiryDate,
              }
            : m
        )
      );

      try {
        const batchId = `bat-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        await setDoc(doc(db, 'medicineBatches', batchId), {
          id: batchId,
          medicineId: ri.medicineId,
          medicineName: ri.medicineName,
          batchNumber: ri.batchNumber,
          expiryDate: ri.expiryDate,
          mrp: ri.mrp,
          sellingPrice: ri.sellingPrice,
          purchasePrice: ri.purchaseRate,
          stock: ri.receivedQty + ri.freeQty,
          receivedDate: '2026-03-07',
        });
      } catch (e) {
        console.warn('Batch creation notice:', e);
      }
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
      date: '2026-03-07',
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

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === receipt.supplierId
          ? { ...s, balanceDue: fromPaise(toPaise(s.balanceDue) + grandTotalPaise) }
          : s
      )
    );

    const newLedger: SupplierLedgerEntry = {
      id: `led-${Date.now()}`,
      supplierId: receipt.supplierId,
      date: '2026-03-07',
      type: 'Purchase Invoice',
      referenceNumber: newInv.invoiceNumber,
      debit: newInv.grandTotal,
      credit: 0,
      balance: 0,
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

    try {
      await setDoc(doc(db, 'purchaseReceipts', receipt.id), receipt);
      await setDoc(doc(db, 'purchaseInvoices', newInv.id), newInv);
    } catch (e) {
      console.warn('Receipt persist notice:', e);
    }

    return receipt;
  };

  const addSupplierPayment = async (
    payData: Omit<SupplierPayment, 'id' | 'paymentId' | 'date'>
  ): Promise<SupplierPayment> => {
    const pay: SupplierPayment = {
      ...payData,
      id: `pay-${Date.now()}`,
      paymentId: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
      date: '2026-03-07',
      verificationStatus: 'Recorded',
    };

    setSupplierPayments((prev) => [pay, ...prev]);

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === pay.supplierId
          ? { ...s, balanceDue: fromPaise(Math.max(0, toPaise(s.balanceDue) - toPaise(pay.amount))) }
          : s
      )
    );

    const led: SupplierLedgerEntry = {
      id: `led-${Date.now()}`,
      supplierId: pay.supplierId,
      date: '2026-03-07',
      type: 'Payment Made',
      referenceNumber: pay.paymentId,
      debit: 0,
      credit: pay.amount,
      balance: 0,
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

    try {
      await setDoc(doc(db, 'supplierPayments', pay.id), pay);
    } catch (e) {
      console.warn('Payment persist notice:', e);
    }

    return pay;
  };

  const addPurchaseReturn = async (
    retData: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'date'>
  ): Promise<PurchaseReturn> => {
    const ret: PurchaseReturn = {
      ...retData,
      id: `ret-${Date.now()}`,
      returnNumber: `RET-2026-${Math.floor(100 + Math.random() * 900)}`,
      date: '2026-03-07',
    };

    setPurchaseReturns((prev) => [ret, ...prev]);

    if (ret.status === 'Approved') {
      setMedicines((prev) =>
        prev.map((m) =>
          m.name.toLowerCase().includes(ret.medicineName.toLowerCase())
            ? { ...m, stock: Math.max(0, m.stock - ret.returnQty) }
            : m
        )
      );

      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === ret.supplierId
            ? {
                ...s,
                balanceDue: fromPaise(
                  Math.max(0, toPaise(s.balanceDue) - toPaise(ret.creditAmount))
                ),
              }
            : s
        )
      );
    }

    await logAction(
      'PURCHASE_RETURN',
      'Purchases',
      `Logged return of ${ret.returnQty} units of ${ret.medicineName} to ${ret.supplierName}`,
      currentUser?.name,
      { targetId: ret.returnNumber }
    );

    try {
      await setDoc(doc(db, 'purchaseReturns', ret.id), ret);
    } catch (e) {
      console.warn('Return persist notice:', e);
    }

    return ret;
  };

  const syncBoundedAnalyticsWindow = useCallback(
    async (startDate: string, endDate: string): Promise<void> => {
      if (!firebaseUser) return;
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
      } finally {
        setIsSyncing(false);
      }
    },
    [firebaseUser]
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

      if (firebaseUser && currentUser) {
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
    [canPerform, currentUser, firebaseUser, logAccessDenied, logAction]
  );

  // =========================================================================
  // PHASE 13: PATIENT PORTAL & STAFF LINKING GOVERNANCE ACTIONS
  // =========================================================================

  const refreshPatientWorkspace = useCallback(async () => {
    if (!isPatientSession) return;
    if (firebaseUser) {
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
      }
    }
  }, [
    isPatientSession,
    firebaseUser,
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

    if (firebaseUser) {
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

    if (firebaseUser) {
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
      title: safeNotif.title,
      message: safeNotif.message,
      type: 'patient_link_approved',
      category: 'patient_portal',
      relatedRecordId: targetPatient.patientId,
    }).catch(() => {});
  };

  const rejectPatientLinkRequest = async (requestId: string, reason: string): Promise<void> => {
    if (!canPerform('patients', 'edit') && currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'approve', requestId);
      throw new Error('Only authorized clinic staff can reject patient portal link requests.');
    }

    const req = patientLinkRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Link request not found.');

    if (firebaseUser) {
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
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Receptionist') {
      await logAccessDenied('patients', 'manage', patientUid);
      throw new Error('Only authorized clinic staff can update patient portal access.');
    }

    const acct = patientAccounts.find((a) => a.uid === patientUid);
    if (firebaseUser) {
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

    if (firebaseUser) {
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
  }): Promise<Appointment> => {
    if (!isPatientActiveLinked || !patientAccount || !myPatientRecord) {
      throw new Error('Only verified, staff-linked patient accounts can book appointments.');
    }

    const doctor = doctors.find((d) => d.name === params.doctorName);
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

    const newApt: Appointment = {
      id: `apt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tokenNumber: Math.max(1, patientScopedAppointments.length + 1),
      patientId: myPatientRecord.id,
      patientName: myPatientRecord.name,
      patientPhone: myPatientRecord.phone,
      doctorName: params.doctorName,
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
    };

    const slotLock: AppointmentSlotRecord = {
      id: chosenSlot.slotId,
      doctorName: newApt.doctorName,
      date: newApt.date,
      time: newApt.time,
      status: 'Booked',
      bookedByUid: patientAccount.uid,
      updatedAt: new Date().toISOString(),
    };

    if (firebaseUser && !isDemoPatient) {
      await createPatientSlotAndAppointmentInFirestore(newApt, slotLock);
      const safeStaffNotif = createSafeNotification({
        recipientRoles: ['Admin', 'Doctor', 'Receptionist'],
        title: 'Online Portal Appointment Booked',
        message: `New Patient Portal appointment scheduled with ${newApt.doctorName} on ${newApt.date} (${newApt.time}).`,
        type: 'new_appointment',
        category: 'appointments',
        relatedRecordId: newApt.id,
        createdByUid: firebaseUser.uid,
      });
      await createNotificationInFirestore(safeStaffNotif).catch(() => {});
    }

    setAppointmentSlots((prev) => [
      ...prev.filter((s) => s.id !== slotLock.id),
      slotLock,
    ]);
    setPatientScopedAppointments((prev) => [newApt, ...prev]);
    setAppointments((prev) => [newApt, ...prev]);

    const patientConfirmNotif = createSafeNotification({
      recipientUid: patientAccount.uid,
      title: 'Appointment Request Confirmed',
      message: `Your appointment with ${newApt.doctorName} on ${newApt.date} at ${newApt.time} is scheduled.`,
      type: 'new_appointment',
      category: 'appointments',
      relatedRecordId: newApt.id,
    });
    setPatientScopedNotifications((prev) => [patientConfirmNotif, ...prev]);

    return newApt;
  };

  const requestPatientAppointmentCancellation = async (
    appointmentId: string,
    reason: string
  ): Promise<void> => {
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
    status: PrescriptionApprovalStatus
  ): Promise<void> => {
    if (currentUser?.role !== 'Admin' && currentUser?.role !== 'Doctor') {
      await logAccessDenied('prescriptions', 'approve', consultationId);
      throw new Error('Only an authorized Doctor or Admin can approve or hold digital prescriptions.');
    }

    const target = consultations.find((c) => c.id === consultationId);
    if (!target) throw new Error('Consultation record not found.');

    const approvedAt = status === 'Approved' ? new Date().toISOString() : undefined;
    setConsultations((prev) =>
      prev.map((c) =>
        c.id === consultationId ? { ...c, prescriptionStatus: status, approvedAt } : c
      )
    );

    if (firebaseUser) {
      await updateDoc(doc(db, 'consultations', consultationId), {
        prescriptionStatus: status,
        ...(approvedAt ? { approvedAt } : {}),
      }).catch((err) => {
        console.warn('Consultation status update notice:', err);
      });
    }

    await logAction(
      status === 'Approved' ? 'PRESCRIPTION_APPROVED' : 'PRESCRIPTION_HELD_AS_DRAFT',
      'Prescriptions',
      `Consultation ${consultationId} prescription status set to '${status}' by ${currentUser?.name}.`,
      currentUser?.name,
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
    if (firebaseUser && !isDemoPatient) {
      await markNotificationReadInFirestore(notifId, uid).catch(() => {});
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

    if (firebaseUser && !isDemoPatient) {
      await Promise.all(
        unreadIds.map((id) => markNotificationReadInFirestore(id, uid).catch(() => {}))
      );
    }
  };

  return (
    <DataContext.Provider
      value={{
        patients,
        medicines,
        invoices,
        payments,
        refunds,
        appointments,
        consultations,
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
        checkDuplicatePatient,
        addPatientVisit,
        addMedicine,
        adjustMedicineStock,
        addInvoice,
        recordInvoicePayment,
        createBillingRefund,
        reviewBillingRefund,
        bookAppointment,
        updateAppointmentStatus,
        addConsultation,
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
        updateUserPreferences,
        createNotification,
        markNotificationRead,
        markAllNotificationsRead,
        isNotificationRead,
        exportClinicBackup,
        validateRestoreBundle,
        applyValidatedRestore,
        formatDate,
        formatTime,
        formatDateTime,
        formatCurrency,
        getClinicToday,
        isFirebaseLive,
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
