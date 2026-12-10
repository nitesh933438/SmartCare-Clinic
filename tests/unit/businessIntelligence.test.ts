/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  DEFAULT_BI_PAGE_SIZE,
  MAX_BI_RANGE_DAYS,
  MAX_CONTROLLED_EXPORT_ROWS,
  assertSafeBiExportColumns,
  buildControlledBiReport,
  canViewBiDomain,
  canViewBiFinancialAnalytics,
  canViewBiHrSalaryAggregates,
  canViewBiPharmacyAnalytics,
  computeClinicalOpsBiAnalytics,
  computeExecutiveBiSummary,
  computeFinancialPerformanceBiAnalytics,
  computeHrWorkforceBiAnalytics,
  computeMultiBranchComparison,
  computePharmacyInventoryBiAnalytics,
  computeQualityExperienceBiAnalytics,
  deduplicateBiRecords,
  exportControlledBiReportCsv,
  getAllowedBiDomains,
  isAuthorizedBiStaffActor,
  normalizeBiDateRange,
  paginateBiRows,
  resolveSelectedBranchScope,
} from '../../src/lib/businessIntelligence';
import { DEFAULT_ROLE_PERMISSIONS } from '../../src/lib/permissions';
import {
  Appointment,
  BiActorContext,
  BiDataset,
  BillingRefund,
  CashRegisterSession,
  ClinicBranch,
  ClinicWorkflowTask,
  Consultation,
  DiagnosticQcRecord,
  Expense,
  FinancialAdjustmentRecord,
  FollowUpRecommendation,
  Invoice,
  Medicine,
  MedicineBatch,
  Patient,
  PatientComplaintRecord,
  PatientFeedbackRecord,
  PaymentRecord,
  PayrollRunRecord,
  PurchaseInvoice,
  PurchaseOrder,
  QualityIndicatorConfig,
  QualityIndicatorResultSnapshot,
  SalaryPayment,
  StaffAttendanceRecord,
  StaffDutySchedule,
  StaffLeaveRequest,
  StaffMember,
  Supplier,
  SupplierPayment,
} from '../../src/types/clinic';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const val of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(val);
    }
  }
  return obj;
}

const BRANCH_MAIN: ClinicBranch = {
  id: 'branch-main',
  code: 'MAIN',
  name: 'Main Fictional Clinic',
  address: '100 Clinic Lane (Fictional)',
  phone: '9000000001',
  email: 'main@smartcare-test.example',
  timezone: 'Asia/Kolkata',
  openingHours: '09:00',
  closingHours: '20:00',
  active: true,
  isDefault: true,
  updatedAt: '2026-04-01T00:00:00.000Z',
};

const BRANCH_NORTH: ClinicBranch = {
  id: 'branch-north',
  code: 'NORTH',
  name: 'North Fictional Wing',
  address: '200 North Road (Fictional)',
  phone: '9000000002',
  email: 'north@smartcare-test.example',
  timezone: 'Asia/Kolkata',
  openingHours: '09:00',
  closingHours: '20:00',
  active: true,
  isDefault: false,
  updatedAt: '2026-04-01T00:00:00.000Z',
};

const ADMIN_ACTOR: BiActorContext = {
  uid: 'uid-admin-1',
  name: 'Fictional Admin',
  role: 'Admin',
  status: 'active',
  employmentStatus: 'Active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
};

const ACCOUNTANT_MAIN: BiActorContext = {
  uid: 'uid-acct-1',
  name: 'Fictional Accountant',
  role: 'Accountant',
  status: 'active',
  employmentStatus: 'Active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const PHARMACIST_NORTH: BiActorContext = {
  uid: 'uid-pharm-2',
  name: 'Fictional Pharmacist North',
  role: 'Pharmacist',
  status: 'active',
  employmentStatus: 'Active',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
};

const DOCTOR_MAIN: BiActorContext = {
  uid: 'uid-doc-1',
  name: 'Dr. Fictional One',
  role: 'Doctor',
  status: 'active',
  employmentStatus: 'Active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const RECEPTIONIST_MAIN: BiActorContext = {
  uid: 'uid-rec-1',
  name: 'Fictional Desk',
  role: 'Receptionist',
  status: 'active',
  employmentStatus: 'Active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

function createFictionalDataset(): BiDataset {
  const patients: Patient[] = [
    {
      id: 'pat-1',
      patientId: 'SC-FICT-001',
      name: 'Fictional Patient Alpha',
      phone: '9888800001',
      age: 34,
      gender: 'Female',
      bloodGroup: 'O+',
      registrationDate: '2026-04-02',
      lastVisit: '2026-04-05',
      allergies: ['Penicillin'],
      address: 'Fictional Street 1',
      emergencyContact: { name: 'Fictional Kin A', relationship: 'Spouse', phone: '9888800099' },
      branchId: 'branch-main',
    },
    {
      id: 'pat-2',
      patientId: 'SC-FICT-002',
      name: 'Fictional Patient Beta',
      phone: '9888800002',
      age: 42,
      gender: 'Male',
      bloodGroup: 'A+',
      registrationDate: '2026-04-03',
      lastVisit: '2026-04-06',
      allergies: [],
      address: 'Fictional Street 2',
      emergencyContact: { name: 'Fictional Kin B', relationship: 'Sibling', phone: '9888800098' },
      branchId: 'branch-north',
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'apt-1',
      tokenNumber: 1,
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      patientPhone: '9888800001',
      doctorId: 'stf-doc-1',
      doctorName: 'Dr. Fictional One',
      department: 'General Medicine',
      date: '2026-04-05',
      time: '10:00',
      type: 'Consultation',
      status: 'Completed',
      symptoms: 'Fictional fever symptom',
      fee: 500,
      branchId: 'branch-main',
      checkedInAt: '2026-04-05T09:50:00.000Z',
      calledAt: '2026-04-05T10:05:00.000Z', // 15 min wait
    },
    {
      id: 'apt-2',
      tokenNumber: 2,
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      patientPhone: '9888800001',
      doctorId: 'stf-doc-1',
      doctorName: 'Dr. Fictional One',
      department: 'General Medicine',
      date: '2026-04-06',
      time: '11:00',
      type: 'Follow-up',
      status: 'No Show',
      symptoms: 'Follow up',
      fee: 500,
      branchId: 'branch-main',
    },
    {
      id: 'apt-3',
      tokenNumber: 1,
      patientId: 'pat-2',
      patientName: 'Fictional Patient Beta',
      patientPhone: '9888800002',
      doctorId: 'stf-doc-2',
      doctorName: 'Dr. Fictional Two',
      department: 'Orthopedics',
      date: '2026-04-06',
      time: '12:00',
      type: 'Consultation',
      status: 'Checked In',
      symptoms: 'Fictional joint pain',
      fee: 700,
      branchId: 'branch-north',
      checkedInAt: '2026-04-06T11:40:00.000Z',
      calledAt: '2026-04-06T12:10:00.000Z', // 30 min wait
    },
  ];

  const consultations: Consultation[] = [
    {
      id: 'con-1',
      appointmentId: 'apt-1',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      doctorId: 'stf-doc-1',
      doctorName: 'Dr. Fictional One',
      date: '2026-04-05',
      vitals: { bloodPressure: '120/80', pulse: 74, temperature: 98.6, weight: 64, spo2: 99 },
      chiefComplaints: 'Fictional viral symptoms',
      diagnosis: 'Fictional Acute URI',
      clinicalNotes: 'Fictional supportive advice',
      followUpDays: 5,
      prescriptions: [
        {
          medicineId: 'med-1',
          medicineName: 'Paracetamol 500mg',
          dosage: '500mg',
          frequency: '1-0-1',
          duration: '3 days',
          quantity: 6,
          instructions: 'After meals',
        },
      ],
      branchId: 'branch-main',
    },
  ];

  const medicines: Medicine[] = [
    {
      id: 'med-1',
      name: 'Paracetamol 500mg',
      genericName: 'Paracetamol',
      category: 'Analgesics & Pain',
      manufacturer: 'Fictional Pharma',
      batchNumber: 'B-001',
      expiryDate: '2026-04-20',
      mrp: 15,
      sellingPrice: 12,
      purchasePrice: 8,
      stock: 50,
      unit: 'Tablet',
      reorderLevel: 20,
      rackLocation: 'A1',
      prescriptionRequired: false,
    },
    {
      id: 'med-2',
      name: 'AmoxyTest 250mg',
      genericName: 'Amoxicillin',
      category: 'Antibiotics',
      manufacturer: 'Fictional Pharma',
      batchNumber: 'B-002',
      expiryDate: '2026-06-15',
      mrp: 40,
      sellingPrice: 35,
      purchasePrice: 20,
      stock: 10,
      unit: 'Capsule',
      reorderLevel: 15,
      rackLocation: 'B2',
      prescriptionRequired: true,
    },
  ];

  const medicineBatches: MedicineBatch[] = [
    {
      id: 'bat-1',
      medicineId: 'med-1',
      medicineName: 'Paracetamol 500mg',
      batchNumber: 'B-001',
      expiryDate: '2026-04-20', // 10 days from 2026-04-10 -> <= 30 days
      mrp: 15,
      sellingPrice: 12,
      purchasePrice: 8,
      stock: 50,
      unit: 'Tablet',
      rackLocation: 'A1',
      receivedDate: '2026-01-10',
      branchId: 'branch-main',
    },
    {
      id: 'bat-2',
      medicineId: 'med-2',
      medicineName: 'AmoxyTest 250mg',
      batchNumber: 'B-002',
      expiryDate: '2026-06-15', // <= 90 days from 2026-04-10
      mrp: 40,
      sellingPrice: 35,
      purchasePrice: 20,
      stock: 10,
      unit: 'Capsule',
      rackLocation: 'B2',
      receivedDate: '2026-02-01',
      branchId: 'branch-main',
    },
    {
      id: 'bat-3',
      medicineId: 'med-1',
      medicineName: 'Paracetamol 500mg',
      batchNumber: 'B-EXP',
      expiryDate: '2026-03-01', // expired before 2026-04-10
      mrp: 15,
      sellingPrice: 12,
      purchasePrice: 8,
      stock: 5,
      unit: 'Tablet',
      rackLocation: 'Q1',
      receivedDate: '2025-10-01',
      branchId: 'branch-north',
      quarantined: true,
    },
  ];

  // Include classic float-precision trap values: 0.10 + 0.20 + 19.99 + 500.00 = 520.29
  const invoices: Invoice[] = [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      date: '2026-04-05',
      time: '10:30',
      type: 'both',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      patientPhone: '9888800001',
      doctorName: 'Dr. Fictional One',
      consultationFee: 500,
      items: [
        {
          medicineId: 'med-1',
          medicineName: 'Paracetamol 500mg',
          batch: 'B-001',
          quantity: 10,
          unitPrice: 2.029,
          total: 20.29, // 0.10 + 0.20 + 19.99 equivalent
        },
      ],
      subtotal: 520.29,
      grandTotal: 520.29,
      paidAmount: 420.1,
      paymentMode: 'UPI',
      paymentStatus: 'Partial',
      status: 'Active',
      billedBy: 'Fictional Desk',
      branchId: 'branch-main',
    },
    {
      id: 'inv-2',
      invoiceNumber: 'INV-2026-0002',
      date: '2026-04-06',
      time: '12:30',
      type: 'consultation_only',
      patientId: 'pat-2',
      patientName: 'Fictional Patient Beta',
      patientPhone: '9888800002',
      doctorName: 'Dr. Fictional Two',
      consultationFee: 700,
      items: [],
      subtotal: 700,
      grandTotal: 700,
      paidAmount: 700,
      paymentMode: 'Cash',
      paymentStatus: 'Paid',
      status: 'Active',
      billedBy: 'Fictional Desk North',
      branchId: 'branch-north',
    },
    {
      id: 'inv-cancelled',
      invoiceNumber: 'INV-2026-0003',
      date: '2026-04-06',
      time: '13:00',
      type: 'consultation_only',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      patientPhone: '9888800001',
      consultationFee: 999,
      items: [],
      subtotal: 999,
      grandTotal: 999,
      paidAmount: 0,
      paymentMode: 'Pending',
      paymentStatus: 'Cancelled',
      status: 'Cancelled',
      billedBy: 'Fictional Desk',
      branchId: 'branch-main',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-1',
      paymentId: 'PAY-1',
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      amount: 420.1,
      paymentMode: 'UPI',
      paymentStatus: 'Partial',
      status: 'Success',
      timestamp: '2026-04-05T10:35:00.000Z',
      date: '2026-04-05',
      collectedBy: 'Fictional Desk',
      branchId: 'branch-main',
    },
    {
      id: 'pay-2',
      paymentId: 'PAY-2',
      invoiceId: 'inv-2',
      invoiceNumber: 'INV-2026-0002',
      patientId: 'pat-2',
      patientName: 'Fictional Patient Beta',
      amount: 700,
      paymentMode: 'Cash',
      paymentStatus: 'Paid',
      status: 'Success',
      timestamp: '2026-04-06T12:35:00.000Z',
      date: '2026-04-06',
      collectedBy: 'Fictional Desk North',
      branchId: 'branch-north',
    },
  ];

  const refunds: BillingRefund[] = [
    {
      id: 'ref-1',
      refundNumber: 'REF-1',
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      amount: 20.1,
      refundMode: 'UPI',
      reason: 'Fictional partial medicine adjustment',
      status: 'Approved',
      date: '2026-04-06',
      createdBy: 'Fictional Admin',
      approvedBy: 'Fictional Admin',
      branchId: 'branch-main',
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'exp-1',
      title: 'Electricity Utility',
      category: 'Electricity',
      amount: 150.25,
      date: '2026-04-05',
      paymentMode: 'Bank Transfer',
      recordedBy: 'Fictional Accountant',
      status: 'Approved',
      branchId: 'branch-main',
    },
    {
      id: 'exp-2',
      title: 'Pending Equipment Repair',
      category: 'Maintenance',
      amount: 90,
      date: '2026-04-06',
      paymentMode: 'Cash',
      recordedBy: 'Fictional Desk',
      status: 'Pending Approval',
      branchId: 'branch-main',
    },
  ];

  const suppliers: Supplier[] = [
    {
      id: 'sup-1',
      supplierId: 'SUP-001',
      name: 'Fictional Med Supply',
      contactPerson: 'Fictional Rep',
      phone: '9000011111',
      email: 'supply@fictional.example',
      address: 'Depot 1',
      gstin: '27AAAAA0000A1Z5',
      drugLicenseNo: 'DL-FICT-1',
      creditDays: 30,
      openingBalance: 100,
      balanceDue: 0,
      status: 'Active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-1',
      orderNumber: 'PO-2026-0001',
      supplierId: 'sup-1',
      supplierName: 'Fictional Med Supply',
      date: '2026-04-04',
      expectedDeliveryDate: '2026-04-08',
      items: [
        {
          medicineId: 'med-1',
          medicineName: 'Paracetamol 500mg',
          quantity: 100,
          estimatedPrice: 8,
          receivedQuantity: 100,
        },
      ],
      discount: 0,
      tax: 0,
      totalAmount: 800,
      totalPaise: 80000,
      itemsCount: 1,
      paymentStatus: 'Partial',
      status: 'Received',
      createdBy: 'Fictional Pharmacist',
      branchId: 'branch-main',
    },
  ];

  const purchaseInvoices: PurchaseInvoice[] = [
    {
      id: 'pinv-1',
      invoiceNumber: 'PINV-1',
      supplierId: 'sup-1',
      supplierName: 'Fictional Med Supply',
      date: '2026-04-04',
      items: [],
      subtotal: 800,
      discount: 0,
      taxAmount: 0,
      freight: 0,
      grandTotal: 800,
      paidAmount: 300,
      outstandingAmount: 500,
      paymentStatus: 'Partial',
    },
  ];

  const supplierPayments: SupplierPayment[] = [
    {
      id: 'spay-1',
      paymentId: 'SPAY-1',
      supplierId: 'sup-1',
      supplierName: 'Fictional Med Supply',
      invoiceId: 'pinv-1',
      amount: 300,
      paymentMethod: 'Bank Transfer',
      date: '2026-04-05',
      recordedBy: 'Fictional Accountant',
      branchId: 'branch-main',
    },
  ];

  const cashRegisterSessions: CashRegisterSession[] = [
    {
      id: 'csh-1',
      sessionCode: 'CSH-2026-0001',
      branchId: 'branch-main',
      registerName: 'Main Desk Till',
      sessionDate: '2026-04-05',
      status: 'Closed',
      immutableClosed: true,
      openedByUid: 'uid-rec-1',
      openedByName: 'Fictional Desk',
      openedByRole: 'Receptionist',
      openedAt: '2026-04-05T09:00:00.000Z',
      activeCashierUid: 'uid-rec-1',
      activeCashierName: 'Fictional Desk',
      authorizedCashierUids: ['uid-rec-1'],
      openingBalancePaise: 100000,
      cashReceiptsPaise: 50000,
      cashRefundsPaise: 0,
      authorizedCashExpensesPaise: 0,
      bankDepositsPaise: 0,
      expectedClosingPaise: 150000,
      countedClosingPaise: 149500,
      variancePaise: -500,
      varianceType: 'Shortage',
      varianceThresholdPaise: 1000,
      isSignificantVariance: false,
      varianceReviewStatus: 'Reviewed - Approved',
      handovers: [],
      deposits: [],
      neverSilentlyAdjustedNotice: true,
      createdAt: '2026-04-05T09:00:00.000Z',
      updatedAt: '2026-04-05T19:00:00.000Z',
    },
  ];

  const financialAdjustments: FinancialAdjustmentRecord[] = [
    {
      id: 'adj-1',
      adjustmentCode: 'ADJ-2026-0001',
      branchId: 'branch-main',
      targetType: 'CashSessionVariance',
      targetId: 'csh-1',
      targetReference: 'CSH-2026-0001',
      actionType: 'Variance Clearance Note',
      amountDeltaPaise: -500,
      reason: 'Coin rounding difference',
      preservesOriginalRecordNotice: true,
      requestedByUid: 'uid-rec-1',
      requestedByName: 'Fictional Desk',
      requestedByRole: 'Receptionist',
      approvedByUid: 'uid-acct-1',
      approvedByName: 'Fictional Accountant',
      approvedByRole: 'Accountant',
      createdAt: '2026-04-05T19:30:00.000Z',
    },
  ];

  const staff: StaffMember[] = [
    {
      id: 'stf-doc-1',
      employeeId: 'EMP-1',
      uid: 'uid-doc-1',
      branchId: 'branch-main',
      branchIds: ['branch-main'],
      name: 'Dr. Fictional One',
      role: 'Doctor',
      designation: 'Physician',
      department: 'General Medicine',
      phone: '9000000011',
      email: 'doc1@smartcare-test.example',
      shift: 'Morning (8 AM - 2 PM)',
      status: 'On Duty',
      employmentStatus: 'Active',
      joiningDate: '2025-01-01',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
    {
      id: 'stf-pharm-2',
      employeeId: 'EMP-2',
      uid: 'uid-pharm-2',
      branchId: 'branch-north',
      branchIds: ['branch-north'],
      name: 'Fictional Pharmacist North',
      role: 'Pharmacist',
      designation: 'Pharmacist',
      department: 'Pharmacy',
      phone: '9000000012',
      email: 'pharm2@smartcare-test.example',
      shift: 'Full Day',
      status: 'On Duty',
      employmentStatus: 'Active',
      joiningDate: '2025-03-01',
      createdAt: '2025-03-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ];

  const attendanceRecords: StaffAttendanceRecord[] = [
    {
      id: 'att-1',
      staffId: 'stf-doc-1',
      staffName: 'Dr. Fictional One',
      date: '2026-04-05',
      checkInTime: '09:00',
      checkOutTime: '17:00',
      status: 'Present',
      createdAt: '2026-04-05T09:00:00.000Z',
      updatedAt: '2026-04-05T17:00:00.000Z',
    },
    {
      id: 'att-2',
      staffId: 'stf-doc-1',
      staffName: 'Dr. Fictional One',
      date: '2026-04-06',
      checkInTime: '09:20',
      status: 'Late',
      lateMinutes: 20,
      createdAt: '2026-04-06T09:20:00.000Z',
      updatedAt: '2026-04-06T09:20:00.000Z',
    },
  ];

  const leaveRequests: StaffLeaveRequest[] = [
    {
      id: 'lv-1',
      staffId: 'stf-doc-1',
      staffName: 'Dr. Fictional One',
      leaveType: 'Casual',
      startDate: '2026-04-08',
      endDate: '2026-04-08',
      reason: 'Personal work',
      status: 'Pending',
      appliedAt: '2026-04-05T10:00:00.000Z',
    },
  ];

  const dutySchedules: StaffDutySchedule[] = [
    {
      id: 'ds-1',
      staffId: 'stf-doc-1',
      staffName: 'Dr. Fictional One',
      staffRole: 'Doctor',
      date: '2026-04-05',
      shiftType: 'Morning (8 AM - 2 PM)',
      startTime: '08:00',
      endTime: '14:00',
      status: 'Scheduled',
      createdBy: 'Fictional Admin',
      createdAt: '2026-04-01T10:00:00.000Z',
    },
  ];

  const payrollRuns: PayrollRunRecord[] = [
    {
      id: 'pr-1',
      payrollRunCode: 'PAYRUN-2026-0001',
      periodId: 'prd-2026-04',
      periodCode: 'PRD-2026-04',
      salaryPeriod: '2026-04',
      branchId: 'branch-main',
      staffId: 'stf-doc-1',
      staffUid: 'uid-doc-1',
      employeeId: 'EMP-1',
      staffName: 'Dr. Fictional One',
      staffRole: 'Doctor',
      department: 'General Medicine',
      designation: 'Physician',
      employmentCategory: 'Full-Time',
      compensationStructureId: 'cmp-1',
      compensationVersion: 1,
      attendanceSummary: {
        totalCalendarDays: 30,
        standardWorkingDays: 26,
        presentDays: 25,
        lateDays: 1,
        halfDays: 0,
        paidLeaveDays: 0,
        unpaidLeaveDays: 0,
        absentDays: 0,
        missingAttendanceDays: 0,
        conflictingAttendanceDays: 0,
        unverifiedAttendanceDays: 0,
        payableDays: 26,
        exceptionFlags: [],
        originalAttendanceModified: false,
      },
      earningsBreakdown: [{ label: 'Basic', category: 'Basic', amountPaise: 5000000 }],
      deductionsBreakdown: [],
      baseEarningsPaise: 5000000,
      proRatedEarningsPaise: 5000000,
      bonusAndIncentivePaise: 0,
      grossEarningsPaise: 5000000,
      authorizedDeductionsPaise: 0,
      unpaidLeaveDeductionPaise: 0,
      manualAdjustmentDeltaPaise: 0,
      totalDeductionsPaise: 0,
      netPayablePaise: 5000000,
      paidAmountPaise: 5000000,
      remainingPayablePaise: 0,
      status: 'Paid',
      immutableApproved: true,
      preparedByUid: 'uid-acct-1',
      preparedByName: 'Fictional Accountant',
      approvalHistory: [],
      linkedSalaryPaymentIds: ['sal-1'],
      noStatutoryTaxClaimNotice: true,
      createdAt: '2026-04-05T10:00:00.000Z',
      updatedAt: '2026-04-06T10:00:00.000Z',
    },
  ];

  const salaryPayments: SalaryPayment[] = [
    {
      id: 'sal-1',
      paymentId: 'SAL-2026-0001',
      staffId: 'stf-doc-1',
      staffName: 'Dr. Fictional One',
      staffRole: 'Doctor',
      salaryPeriod: '2026-04',
      grossAmount: 50000,
      deductions: 0,
      netAmount: 50000,
      paymentDate: '2026-04-06',
      paymentMethod: 'Bank Transfer',
      paymentRef: 'NEFT-FICT-01',
      paymentStatus: 'Paid',
      recordedBy: 'Fictional Accountant',
      createdAt: '2026-04-06T10:00:00.000Z',
      branchId: 'branch-main',
      payrollRunId: 'pr-1',
    },
  ];

  const patientFeedback: PatientFeedbackRecord[] = [
    {
      id: 'fb-1',
      feedbackNumber: 'FB-2026-0001',
      patientId: 'pat-1',
      patientUid: 'pt-uid-1',
      branchId: 'branch-main',
      ratingScaleMax: 5,
      overallRating: 5,
      aspectRatings: { waiting_time: 4 },
      comments: 'Fictional Patient Alpha says timely desk support',
      submissionDate: '2026-04-05',
      status: 'Reviewed',
      createdAt: '2026-04-05T15:00:00.000Z',
      updatedAt: '2026-04-05T15:00:00.000Z',
    },
  ];

  const patientComplaints: PatientComplaintRecord[] = [
    {
      id: 'cmp-1',
      complaintNumber: 'CMP-2026-0001',
      patientId: 'pat-1',
      patientUid: 'pt-uid-1',
      branchId: 'branch-main',
      categoryId: 'cat-wait',
      categoryName: 'Wait Time',
      description: 'Queue screen delayed',
      submissionDate: '2026-04-05',
      priority: 'High',
      status: 'Under Review',
      escalated: true,
      reopenCount: 0,
      internalNotes: [],
      patientResponses: [],
      statusHistory: [],
      createdAt: '2026-04-05T16:00:00.000Z',
      updatedAt: '2026-04-05T16:00:00.000Z',
    },
  ];

  const qualityIndicators: QualityIndicatorConfig[] = [
    {
      id: 'qi-1',
      indicatorCode: 'QIND-2026-0001',
      branchId: 'ALL',
      name: 'OPD Wait Adherence',
      description: 'Target adherence metric',
      category: 'Operational Flow',
      measurementMethod: 'Computed',
      unit: '%',
      targetValue: 85,
      targetDirection: 'at_least',
      reportingPeriodType: 'Monthly',
      active: true,
      nonAccreditationDisclaimer: true,
      configuredByUid: 'uid-admin-1',
      configuredByName: 'Fictional Admin',
      configuredByRole: 'Admin',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    },
  ];

  const qualityIndicatorResults: QualityIndicatorResultSnapshot[] = [
    {
      id: 'qir-1',
      indicatorId: 'qi-1',
      indicatorCode: 'QIND-2026-0001',
      indicatorName: 'OPD Wait Adherence',
      branchId: 'branch-main',
      reportingPeriod: '2026-04',
      valueSource: 'Measured',
      measuredValue: 90,
      unit: '%',
      targetValue: 85,
      targetDirection: 'at_least',
      targetMet: true,
      sampleSize: 100,
      recordedByUid: 'uid-admin-1',
      recordedByName: 'Fictional Admin',
      recordedByRole: 'Admin',
      immutableSnapshot: true,
      createdAt: '2026-04-05T18:00:00.000Z',
    },
  ];

  const diagnosticQcRecords: DiagnosticQcRecord[] = [
    {
      id: 'qc-1',
      qcNumber: 'QC-1',
      qcConfigId: 'qcc-1',
      controlTestName: 'Glucose Control',
      diagnosticTestId: 'tst-1',
      diagnosticTestCode: 'GLU',
      diagnosticTestName: 'Blood Glucose',
      branchId: 'branch-main',
      qcResult: '98 mg/dL',
      timestamp: '2026-04-05T08:00:00.000Z',
      recordedByUid: 'uid-doc-1',
      recordedByName: 'Dr. Fictional One',
      reviewStatus: 'Passed',
      qcHistory: [],
      createdAt: '2026-04-05T08:00:00.000Z',
      updatedAt: '2026-04-05T08:00:00.000Z',
    },
    {
      id: 'qc-2',
      qcNumber: 'QC-2',
      qcConfigId: 'qcc-1',
      controlTestName: 'Hb Control',
      diagnosticTestId: 'tst-2',
      diagnosticTestCode: 'HB',
      diagnosticTestName: 'Hemoglobin',
      branchId: 'branch-main',
      qcResult: 'Out of control',
      timestamp: '2026-04-06T08:00:00.000Z',
      recordedByUid: 'uid-doc-1',
      recordedByName: 'Dr. Fictional One',
      reviewStatus: 'Failed',
      blocksTestProcessing: true,
      qcHistory: [],
      createdAt: '2026-04-06T08:00:00.000Z',
      updatedAt: '2026-04-06T08:00:00.000Z',
    },
  ];

  const workflowTasks: ClinicWorkflowTask[] = [
    {
      id: 'tsk-1',
      taskReference: 'TSK-2026-0001',
      title: 'Check fridge log',
      description: 'Verify fridge temperature checklist',
      category: 'Administrative Task',
      departmentName: 'Pharmacy',
      priority: 'Medium',
      status: 'Open',
      previousAssigneeUids: [],
      sourceModule: 'manual',
      branchId: 'branch-main',
      dueDate: '2026-04-10',
      reopenCount: 0,
      escalated: false,
      escalationLevel: 0,
      escalations: [],
      progressNotes: [],
      history: [],
      clinicalActionBoundaryNotice: true,
      createdByUid: 'uid-admin-1',
      createdByName: 'Fictional Admin',
      createdByRole: 'Admin',
      createdAt: '2026-04-05T09:00:00.000Z',
      updatedAt: '2026-04-05T09:00:00.000Z',
    },
  ];

  const followUps: FollowUpRecommendation[] = [
    {
      id: 'fu-1',
      patientId: 'pat-1',
      patientName: 'Fictional Patient Alpha',
      consultationId: 'con-1',
      doctorId: 'stf-doc-1',
      doctorName: 'Dr. Fictional One',
      department: 'General Medicine',
      recommendedDate: '2026-04-09',
      reason: 'Post-fever check',
      status: 'Completed',
      doctorApproved: true,
      createdByUid: 'uid-doc-1',
      createdByName: 'Dr. Fictional One',
      createdAt: '2026-04-05T10:30:00.000Z',
      updatedAt: '2026-04-09T10:30:00.000Z',
    },
  ];

  return {
    branches: [BRANCH_MAIN, BRANCH_NORTH],
    patients,
    appointments,
    consultations,
    invoices,
    payments,
    refunds,
    expenses,
    suppliers,
    purchaseOrders,
    purchaseReceipts: [],
    purchaseInvoices,
    supplierPayments,
    medicines,
    medicineBatches,
    dispensingRecords: [],
    cashRegisterSessions,
    financialAdjustments,
    staff,
    attendanceRecords,
    leaveRequests,
    dutySchedules,
    payrollRuns,
    salaryPayments,
    workflowTasks,
    followUps,
    diagnosticOrders: [],
    diagnosticResults: [],
    diagnosticQcRecords,
    imagingOrders: [],
    imagingReports: [],
    patientFeedback,
    patientComplaints,
    qualityIndicators,
    qualityIndicatorResults,
    clinicalSafetyObservations: [],
    safetyInvestigations: [],
    emergencyIncidents: [],
    ipcIncidents: [],
    ipcHandHygieneObservations: [],
    ipcAudits: [],
    maintenanceRequests: [],
    workOrders: [],
    wasteCollections: [],
    wasteExceptions: [],
    clinicResources: [],
    resourceBookings: [],
  };
}

describe('Phase 72 - Business Intelligence, Advanced Analytics & Decision Support', () => {
  it('1. computes integer-paise financial totals without floating-point drift and never labels collections as profit', () => {
    const dataset = createFictionalDataset();
    const fin = computeFinancialPerformanceBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
        todayStr: '2026-04-10',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // inv-1 (520.29) + inv-2 (700.00); cancelled inv-cancelled excluded -> 1220.29 INR = 122029 paise
    expect(fin.grossBilledPaise).toBe(122029);
    // pay-1 (420.10) + pay-2 (700.00) -> 112010 paise
    expect(fin.grossCollectedPaise).toBe(112010);
    // ref-1 (20.10) -> 2010 paise; net = 110000 paise (1100.00 INR exact!)
    expect(fin.approvedRefundsPaise).toBe(2010);
    expect(fin.netCollectedPaise).toBe(110000);
    // inv-1 paidAmount (420.10) out of 520.29 -> 10019 paise patient receivable
    expect(fin.patientReceivablesPaise).toBe(10019);
    expect(fin.isProfitStatement).toBe(false);
    expect(fin.accountingBasisDisclaimer.toLowerCase()).toContain('not profit');
  });

  it('2. separates approved vs pending OPEX, computes supplier payables, and summarizes cash variance', () => {
    const dataset = createFictionalDataset();
    const fin = computeFinancialPerformanceBiAnalytics({
      actor: ACCOUNTANT_MAIN,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
        todayStr: '2026-04-10',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    // exp-1 approved (150.25) = 15025 paise; exp-2 pending (90.00) = 9000 paise
    expect(fin.approvedOpexPaise).toBe(15025);
    expect(fin.pendingOpexPaise).toBe(9000);
    expect(fin.supplierPaymentsPaise).toBe(30000);
    // pinv-1 outstandingAmount = 500.00 INR -> 50000 paise
    expect(fin.supplierPayablesPaise).toBe(50000);
    expect(fin.cashReconciliationSummary.sessionsCount).toBe(1);
    expect(fin.cashReconciliationSummary.shortagePaise).toBe(500);
    expect(fin.cashReconciliationSummary.netVariancePaise).toBe(-500);
    expect(fin.refundsAndAdjustmentsSummary.adjustmentsNetDeltaPaise).toBe(-500);
  });

  it('3. computes read-only pharmacy movement, cost vs MRP stock valuation, expiry buckets, and zero clinical substitutions', () => {
    const dataset = createFictionalDataset();
    const pharm = computePharmacyInventoryBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
        todayStr: '2026-04-10',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(pharm.readOnlyNotice).toBe(true);
    expect(pharm.clinicalSubstitutionGenerated).toBe(false);
    expect(pharm.totalSoldUnits).toBe(10);
    expect(pharm.totalSalesValuePaise).toBe(2029);
    expect(pharm.totalPurchasedUnits).toBe(100);
    expect(pharm.totalPurchasedCostPaise).toBe(80000);
    // Batches: 50*800 (40000) + 10*2000 (20000) + 5*800 (4000) = 64000 paise cost
    expect(pharm.stockValuationCostPaise).toBe(64000);
    // MRP: 50*1500 (75000) + 10*4000 (40000) + 5*1500 (7500) = 122500 paise
    expect(pharm.stockValuationMrpPaise).toBe(122500);
    expect(pharm.expiring30DaysBatchesCount).toBe(1);
    expect(pharm.expiring90DaysBatchesCount).toBe(1);
    expect(pharm.expiredBatchesCount).toBe(1);
    expect(pharm.quarantinedOrRecalledBatchesCount).toBe(1);
    expect(pharm.fastMovingSkus[0].medicineId).toBe('med-1');
    expect(pharm.supplierProcurementSummary[0].orderedCostPaise).toBe(80000);
  });

  it('4. enforces bounded BI date ranges and clamps spans exceeding MAX_BI_RANGE_DAYS', () => {
    const clamped = normalizeBiDateRange('2024-01-01', '2026-04-10', '2026-04-10');
    expect(clamped.clampedToMaxRange).toBe(true);
    expect(clamped.daysCount).toBe(MAX_BI_RANGE_DAYS);

    // Inverted dates swap deterministically
    const swapped = normalizeBiDateRange('2026-04-10', '2026-04-01', '2026-04-10');
    expect(swapped.startDate).toBe('2026-04-01');
    expect(swapped.endDate).toBe('2026-04-10');
    expect(swapped.clampedToMaxRange).toBe(false);
  });

  it('5. enforces strict branch isolation across queries and multi-branch comparisons', () => {
    const dataset = createFictionalDataset();

    // Pharmacist North cannot query branch-main
    expect(() =>
      resolveSelectedBranchScope({
        actor: PHARMACIST_NORTH,
        branches: dataset.branches,
        branchScope: 'branch-main',
      })
    ).toThrow(/Branch isolation enforced/i);

    // 'ALL' scopes Pharmacist North only to branch-north
    const scopedPharm = computePharmacyInventoryBiAnalytics({
      actor: PHARMACIST_NORTH,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
        todayStr: '2026-04-10',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(scopedPharm.scope.selectedBranchIds).toEqual(['branch-north']);
    expect(scopedPharm.branchComparisons).toHaveLength(1);
    expect(scopedPharm.branchComparisons[0].branchId).toBe('branch-north');

    // Doctor Main cannot compare branch-north
    const docCmp = computeMultiBranchComparison({
      actor: DOCTOR_MAIN,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(docCmp.map((r) => r.branchId)).toEqual(['branch-main']);
    // Financial metrics remain masked (null) for Doctor
    expect(docCmp[0].billedPaise).toBeNull();
    expect(docCmp[0].netCollectedPaise).toBeNull();
  });

  it('6. enforces role-based BI domain access and denies patient or inactive staff actors', () => {
    const patientSession: BiActorContext = {
      uid: 'pt-uid-1',
      name: 'Fictional Patient',
      role: 'Patient',
      isPatientSession: true,
    };
    const suspendedAdmin: BiActorContext = {
      ...ADMIN_ACTOR,
      status: 'suspended',
    };
    const pendingStaff: BiActorContext = {
      ...ACCOUNTANT_MAIN,
      employmentStatus: 'Pending',
    };

    expect(isAuthorizedBiStaffActor(patientSession)).toBe(false);
    expect(isAuthorizedBiStaffActor(suspendedAdmin)).toBe(false);
    expect(isAuthorizedBiStaffActor(pendingStaff)).toBe(false);
    expect(getAllowedBiDomains(patientSession, DEFAULT_ROLE_PERMISSIONS)).toEqual([]);

    expect(canViewBiDomain(RECEPTIONIST_MAIN, 'financial', DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewBiDomain(PHARMACIST_NORTH, 'hrWorkforce', DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewBiDomain(DOCTOR_MAIN, 'financial', DEFAULT_ROLE_PERMISSIONS)).toBe(false);
    expect(canViewBiFinancialAnalytics(ACCOUNTANT_MAIN)).toBe(true);
    expect(canViewBiPharmacyAnalytics(PHARMACIST_NORTH)).toBe(true);
    expect(canViewBiPharmacyAnalytics(DOCTOR_MAIN)).toBe(false);

    const dataset = createFictionalDataset();
    expect(() =>
      computeFinancialPerformanceBiAnalytics({
        actor: DOCTOR_MAIN,
        dataset,
        scope: {
          startDate: '2026-04-01',
          endDate: '2026-04-10',
          interval: 'daily',
          branchScope: 'branch-main',
        },
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Access denied/i);

    // Executive overview masks financial fields for Receptionist
    const recExec = computeExecutiveBiSummary({
      actor: RECEPTIONIST_MAIN,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(recExec.financialAccessRestricted).toBe(true);
    expect(recExec.totalBilledPaise).toBeNull();
    expect(recExec.netCollectedPaise).toBeNull();
    expect(recExec.notProfitStatementNotice).toBe(true);
  });

  it('7. gates HR payroll/salary aggregates to Admin/Accountant and marks overtime as not tracked when absent', () => {
    const dataset = createFictionalDataset();

    expect(canViewBiHrSalaryAggregates(ADMIN_ACTOR)).toBe(true);
    expect(canViewBiHrSalaryAggregates(ACCOUNTANT_MAIN)).toBe(true);
    expect(canViewBiHrSalaryAggregates(DOCTOR_MAIN)).toBe(false);

    const hrAdmin = computeHrWorkforceBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(hrAdmin.payrollCostAuthorized).toBe(true);
    expect(hrAdmin.totalPaidPayrollPaise).toBe(5000000);
    expect(hrAdmin.payrollByBranch[0].paidPaise).toBe(5000000);
    expect(hrAdmin.overtimeTracked).toBe(false);
    expect(hrAdmin.overtimeTotalMinutes).toBeNull();
    expect(hrAdmin.overtimeUnavailableNotice.toLowerCase()).toContain('not tracked');

    // Doctor is blocked from HR & Workforce BI by default
    expect(() =>
      computeHrWorkforceBiAnalytics({
        actor: DOCTOR_MAIN,
        dataset,
        scope: {
          startDate: '2026-04-01',
          endDate: '2026-04-10',
          interval: 'daily',
          branchScope: 'branch-main',
        },
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Access denied/i);

    // Non-admin/accountant role cannot export HR salary columns even via custom column selector
    expect(() =>
      assertSafeBiExportColumns(['Department', 'Paid Payroll (INR)'], DOCTOR_MAIN, 'hrWorkforce')
    ).toThrow(/Compensation privacy guard blocked/i);
  });

  it('8. excludes patient PII from all BI aggregates and blocks PII export columns at data layer', () => {
    const dataset = createFictionalDataset();
    const scope = {
      startDate: '2026-04-01',
      endDate: '2026-04-10',
      interval: 'daily' as const,
      branchScope: 'ALL',
      todayStr: '2026-04-10',
    };

    const exec = computeExecutiveBiSummary({ actor: ADMIN_ACTOR, dataset, scope });
    const ops = computeClinicalOpsBiAnalytics({ actor: ADMIN_ACTOR, dataset, scope });
    const qual = computeQualityExperienceBiAnalytics({ actor: ADMIN_ACTOR, dataset, scope });

    const serialized = JSON.stringify({ exec, ops, qual });
    expect(serialized).not.toContain('Fictional Patient Alpha');
    expect(serialized).not.toContain('9888800001');
    expect(serialized).not.toContain('Fictional Acute URI');
    expect(serialized).not.toContain('Paracetamol 500mg');
    expect(serialized).not.toContain('Penicillin');

    expect(qual.feedback.totalCount).toBe(1);
    expect(qual.feedback.averageOverallRating).toBe(5);
    expect(qual.diagnosticQuality.qcPassedCount).toBe(1);
    expect(qual.diagnosticQuality.qcFailedOrBlockedCount).toBe(1);

    for (const forbidden of ['Patient Name', 'Phone Number', 'Diagnosis', 'Prescription', 'Email', 'DOB']) {
      expect(() => assertSafeBiExportColumns(['Date', forbidden], ADMIN_ACTOR, 'executive')).toThrow(
        /Privacy guard blocked/i
      );
    }
  });

  it('9. builds controlled BI CSV exports with UTF-8 BOM, formula-injection escaping, filter metadata, and permission gating', () => {
    const dataset = createFictionalDataset();
    // Inject formula-looking branch name to confirm CSV formula protection
    dataset.branches[0] = {
      ...dataset.branches[0],
      name: '=CMD("calc") Main Wing',
    };

    const report = buildControlledBiReport({
      actor: ACCOUNTANT_MAIN,
      dataset,
      spec: {
        domain: 'branchComparison',
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      todayStr: '2026-04-10',
      generatedAtIso: '2026-04-10T10:00:00.000Z',
    });

    expect(report.accessDenied).toBe(false);
    expect(report.zeroPatientPiiVerified).toBe(true);
    expect(report.filterMetadata.branchScopeLabel).toContain('MAIN');

    const csv = exportControlledBiReportCsv({
      actor: ACCOUNTANT_MAIN,
      clinicName: 'SmartCare Clinic',
      report,
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('2026-04-01 to 2026-04-10 (daily)');
    expect(csv).toContain(`"'=CMD(""calc"") Main Wing"`);

    // Receptionist lacks businessIntelligence.export in DEFAULT_ROLE_PERMISSIONS
    const recReport = buildControlledBiReport({
      actor: RECEPTIONIST_MAIN,
      dataset,
      spec: {
        domain: 'operations',
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        branchScope: 'branch-main',
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(() =>
      exportControlledBiReportCsv({
        actor: RECEPTIONIST_MAIN,
        clinicName: 'SmartCare Clinic',
        report: recReport,
        rolePermissions: DEFAULT_ROLE_PERMISSIONS,
      })
    ).toThrow(/Export denied/i);
  });

  it('10. reports wait times only when valid check-in & call timestamps exist, and marks missing datasets explicitly', () => {
    const dataset = createFictionalDataset();

    // With valid timestamps: 15 min & 30 min -> avg 23 min (or single branch 15 min)
    const opsWithWait = computeClinicalOpsBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
      },
    });
    expect(opsWithWait.waitTimeAvailable).toBe(true);
    expect(opsWithWait.waitTimeSampleCount).toBe(1);
    expect(opsWithWait.averageWaitMinutes).toBe(15);
    expect(opsWithWait.noClinicalDecisionNotice).toBe(true);

    // Remove timestamps & feedback & QC -> explicit Unavailable / null (never fabricated)
    dataset.appointments = dataset.appointments.map((a) => ({
      ...a,
      checkedInAt: undefined,
      calledAt: undefined,
    }));
    dataset.patientFeedback = [];
    dataset.diagnosticQcRecords = [];

    const opsMissingWait = computeClinicalOpsBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
      },
    });
    expect(opsMissingWait.waitTimeAvailable).toBe(false);
    expect(opsMissingWait.averageWaitMinutes).toBeNull();
    expect(opsMissingWait.medianWaitMinutes).toBeNull();
    expect(opsMissingWait.waitTimeUnavailableReason).toContain('Unavailable');
    expect(opsMissingWait.resourceUtilization.tracked).toBe(false);

    const qualEmpty = computeQualityExperienceBiAnalytics({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'branch-main',
      },
    });
    expect(qualEmpty.feedback.averageOverallRating).toBeNull();
    expect(qualEmpty.incompleteSignals.length).toBeGreaterThanOrEqual(2);
  });

  it('11. paginates controlled report tables deterministically and caps export rows safely', () => {
    const sampleRows = Array.from({ length: 45 }, (_, i) => [String(i + 1)]);
    const page2 = paginateBiRows(sampleRows, 2, DEFAULT_BI_PAGE_SIZE);
    expect(page2.page).toBe(2);
    expect(page2.totalRows).toBe(45);
    expect(page2.totalPages).toBe(3);
    expect(page2.items).toHaveLength(20);
    expect(page2.items[0][0]).toBe('21');

    // Out-of-bounds page clamps cleanly
    const page99 = paginateBiRows(sampleRows, 99, DEFAULT_BI_PAGE_SIZE);
    expect(page99.page).toBe(3);
    expect(page99.items).toHaveLength(5);

    // Export truncation safety cap check via controlled branchComparison report (> 2000 rows)
    const dataset = createFictionalDataset();
    const bulkBranches: ClinicBranch[] = Array.from(
      { length: MAX_CONTROLLED_EXPORT_ROWS + 25 },
      (_, i) => ({
        ...BRANCH_MAIN,
        id: `branch-bulk-${i}`,
        code: `B${i}`,
        name: `Fictional Branch ${i}`,
      })
    );
    const bulkAdmin: BiActorContext = {
      ...ADMIN_ACTOR,
      branchIds: bulkBranches.map((b) => b.id),
    };
    const truncatedReport = buildControlledBiReport({
      actor: bulkAdmin,
      dataset: {
        ...dataset,
        branches: bulkBranches,
      },
      spec: {
        domain: 'branchComparison',
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        branchScope: 'ALL',
        pageSize: 50,
      },
      rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
    expect(truncatedReport.filterMetadata.truncatedExportRows).toBe(true);
    expect(truncatedReport.allRows).toHaveLength(MAX_CONTROLLED_EXPORT_ROWS);
    expect(truncatedReport.paginated.totalRows).toBe(MAX_CONTROLLED_EXPORT_ROWS);
    expect(truncatedReport.paginated.totalPages).toBe(
      Math.ceil(MAX_CONTROLLED_EXPORT_ROWS / 50)
    );
  });

  it('12. remains strictly read-only and never mutates frozen source clinic collections', () => {
    const frozenDataset = deepFreeze(createFictionalDataset());
    const scope = {
      startDate: '2026-04-01',
      endDate: '2026-04-10',
      interval: 'daily' as const,
      branchScope: 'ALL',
      todayStr: '2026-04-10',
    };

    expect(() => {
      computeExecutiveBiSummary({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computeFinancialPerformanceBiAnalytics({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computePharmacyInventoryBiAnalytics({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computeClinicalOpsBiAnalytics({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computeHrWorkforceBiAnalytics({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computeQualityExperienceBiAnalytics({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      computeMultiBranchComparison({ actor: ADMIN_ACTOR, dataset: frozenDataset, scope });
      buildControlledBiReport({
        actor: ADMIN_ACTOR,
        dataset: frozenDataset,
        spec: { domain: 'financial', ...scope },
      });
    }).not.toThrow();
  });

  it('13. deduplicates duplicate record IDs across aggregated clinic datasets', () => {
    const dataset = createFictionalDataset();
    // Duplicate invoice inv-1, payment pay-1, and appointment apt-1
    dataset.invoices.push({ ...dataset.invoices[0] });
    dataset.payments.push({ ...dataset.payments[0] });
    dataset.appointments.push({ ...dataset.appointments[0] });

    expect(deduplicateBiRecords(dataset.invoices)).toHaveLength(3);

    const exec = computeExecutiveBiSummary({
      actor: ADMIN_ACTOR,
      dataset,
      scope: {
        startDate: '2026-04-01',
        endDate: '2026-04-10',
        interval: 'daily',
        branchScope: 'ALL',
      },
    });

    // Exact same counts/totals as without duplicates!
    expect(exec.totalBilledPaise).toBe(122029);
    expect(exec.netCollectedPaise).toBe(110000);
    expect(exec.appointmentBookingsCount).toBe(3);
  });
});
