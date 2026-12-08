/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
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
} from '../../src/lib/branchIsolation';
import {
  Appointment,
  BillingRefund,
  ClinicBranch,
  DispensingRecord,
  DoctorSetting,
  Expense,
  Invoice,
  Medicine,
  MedicineBatch,
  Patient,
  PatientVisit,
  PaymentRecord,
  StaffLeaveRequest,
  StockMovementRecord,
} from '../../src/types/clinic';

describe('Phase 33 — Multi-Branch Data Isolation & Cross-Branch Transactions', () => {
  const today = '2026-06-15'; // Monday

  const mainBranch: ClinicBranch = {
    id: 'branch-main',
    code: 'MAIN',
    name: 'SmartCare Central Clinic',
    address: '123 Main Rd',
    phone: '9876543210',
    email: 'main@clinic.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00 AM',
    closingHours: '08:00 PM',
    active: true,
    isDefault: true,
    updatedAt: '2026-06-01',
  };

  const northBranch: ClinicBranch = {
    id: 'branch-north',
    code: 'NORTH',
    name: 'SmartCare North Wing',
    address: '45 North Ave',
    phone: '9876543211',
    email: 'north@clinic.test',
    timezone: 'Asia/Kolkata',
    openingHours: '09:00 AM',
    closingHours: '06:00 PM',
    active: true,
    isDefault: false,
    updatedAt: '2026-06-01',
  };

  const inactiveBranch: ClinicBranch = {
    ...northBranch,
    id: 'branch-closed',
    code: 'CLOSED',
    name: 'Closed Satellite',
    active: false,
  };

  const drMain: DoctorSetting = {
    id: 'doc-1',
    staffId: 'stf-doc-1',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    name: 'Dr. A. Sharma',
    qualification: 'MBBS, MD',
    registrationNumber: 'REG-101',
    specialization: 'Internal Medicine',
    department: 'General Medicine',
    consultationFee: 600,
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    workingHours: '09:00 AM - 05:00 PM',
    slotDurationMinutes: 15,
    maxDailyCapacity: 24,
    active: true,
    updatedAt: '2026-06-01',
  };

  const drMulti: DoctorSetting = {
    ...drMain,
    id: 'doc-2',
    staffId: 'stf-doc-2',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
    name: 'Dr. R. Iyer',
  };

  const sampleMedicine: Medicine = {
    id: 'med-1',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin',
    category: 'Antibiotics',
    manufacturer: 'Cipla',
    batchNumber: 'AMX-101',
    expiryDate: '2027-06-01',
    mrp: 120,
    sellingPrice: 100,
    purchasePrice: 70,
    stock: 95,
    unit: 'Strip (10 tabs)',
    reorderLevel: 10,
    rackLocation: 'A1',
    prescriptionRequired: true,
  };

  describe('1. Staff Branch Authorization & Cross-Branch Clinical Visit Isolation', () => {
    it('enforces Admin bypass, multi-branch access, unassigned legacy fallback, and blocks unauthorized branches', () => {
      expect(canStaffAccessBranch({ role: 'Admin', branchId: 'branch-main' }, 'branch-north')).toBe(true);
      expect(canStaffAccessBranch({ role: 'Receptionist', branchId: 'branch-main', branchIds: ['branch-main', 'branch-north'] }, 'branch-north')).toBe(true);
      expect(canStaffAccessBranch({ role: 'Receptionist', branchId: 'branch-main' }, 'branch-north')).toBe(false);
      // Unassigned legacy staff defaults cleanly to DEFAULT_BRANCH_ID only
      expect(canStaffAccessBranch({ role: 'Pharmacist' }, DEFAULT_BRANCH_ID)).toBe(true);
      expect(canStaffAccessBranch({ role: 'Pharmacist' }, 'branch-north')).toBe(false);
      expect(canStaffAccessBranch(null, 'branch-main')).toBe(false);
    });

    it('permits explicit cross-branch clinical history access only for Doctors and Admins', () => {
      expect(canDoctorAccessPatientCrossBranch({ role: 'Doctor', branchId: 'branch-main' }, 'branch-north', true).allowed).toBe(true);
      expect(canDoctorAccessPatientCrossBranch({ role: 'Receptionist', branchId: 'branch-main' }, 'branch-north', true).allowed).toBe(false);
      expect(canDoctorAccessPatientCrossBranch({ role: 'Pharmacist', branchId: 'branch-main' }, 'branch-north', true).allowed).toBe(false);
      expect(canDoctorAccessPatientCrossBranch({ role: 'Admin', branchId: 'branch-main' }, 'branch-north', false).allowed).toBe(true);
    });

    it('filters patient visits per staff branch permissions and supports doctor cross-branch unlock', () => {
      const visits: PatientVisit[] = [
        {
          id: 'vis-main',
          patientId: 'pat-1',
          patientName: 'Ananya',
          doctorName: 'Dr. A. Sharma',
          date: '2026-06-10',
          vitals: { bloodPressure: '120/80', pulse: 72, temperature: 98.4, weight: 60, spo2: 99 },
          chiefComplaints: 'Fever',
          diagnosis: 'Viral',
          clinicalNotes: 'Rest',
          followUpDays: 5,
          branchId: 'branch-main',
        },
        {
          id: 'vis-north',
          patientId: 'pat-1',
          patientName: 'Ananya',
          doctorName: 'Dr. R. Iyer',
          date: '2026-06-12',
          vitals: { bloodPressure: '118/78', pulse: 74, temperature: 98.6, weight: 60, spo2: 99 },
          chiefComplaints: 'Follow-up',
          diagnosis: 'Recovering',
          clinicalNotes: 'Hydration',
          followUpDays: 0,
          branchId: 'branch-north',
        },
      ];

      const docMain = { role: 'Doctor' as const, branchId: 'branch-main', branchIds: ['branch-main'] };
      expect(filterPatientVisitsForStaff(visits, docMain, 'branch-main', false)).toHaveLength(1);
      expect(filterPatientVisitsForStaff(visits, docMain, 'branch-main', true)).toHaveLength(2);

      const receptionistMain = { role: 'Receptionist' as const, branchId: 'branch-main' };
      expect(filterPatientVisitsForStaff(visits, receptionistMain, 'branch-main', true)).toHaveLength(1);

      const admin = { role: 'Admin' as const, branchId: 'branch-main' };
      expect(filterPatientVisitsForStaff(visits, admin, 'branch-main', false)).toHaveLength(2);
    });
  });

  describe('2. Appointment Branch Validation & Leave Enforcement', () => {
    it('validates active branch, doctor assignment, operating hours, working days, and approved leaves', () => {
      expect(canDoctorServeBranch(drMain, 'branch-north')).toBe(false);
      expect(canDoctorServeBranch(drMulti, 'branch-north')).toBe(true);

      // Valid slot
      const ok = validateAppointmentBranch({
        branch: northBranch,
        doctor: drMulti,
        date: today, // Monday
        time: '10:30 AM',
      });
      expect(ok.valid).toBe(true);

      // Inactive branch
      const badBranch = validateAppointmentBranch({
        branch: inactiveBranch,
        doctor: drMulti,
        date: today,
        time: '10:30 AM',
      });
      expect(badBranch.valid).toBe(false);

      // Doctor unassigned to north branch
      const badDoc = validateAppointmentBranch({
        branch: northBranch,
        doctor: drMain,
        date: today,
        time: '10:30 AM',
      });
      expect(badDoc.valid).toBe(false);

      // Outside branch operating hours (northBranch closes 06:00 PM)
      const afterHours = validateAppointmentBranch({
        branch: northBranch,
        doctor: drMulti,
        date: today,
        time: '07:15 PM',
      });
      expect(afterHours.valid).toBe(false);

      // Off-day schedule (2026-06-14 is Sunday)
      const offDay = validateAppointmentBranch({
        branch: northBranch,
        doctor: drMulti,
        date: '2026-06-14',
        time: '10:30 AM',
      });
      expect(offDay.valid).toBe(false);

      // Overlapping approved leave
      const leaves: StaffLeaveRequest[] = [
        {
          id: 'lv-1',
          staffId: 'stf-doc-2',
          staffName: 'Dr. R. Iyer',
          leaveType: 'Casual',
          startDate: '2026-06-14',
          endDate: '2026-06-16',
          reason: 'Conference',
          status: 'Approved',
          appliedAt: '2026-06-01',
        },
      ];
      const onLeave = validateAppointmentBranch({
        branch: northBranch,
        doctor: drMulti,
        date: today,
        time: '10:30 AM',
        approvedLeaves: leaves,
      });
      expect(onLeave.valid).toBe(false);
    });
  });

  describe('3. Branch-Specific Pharmacy FEFO & Controlled Stock Transfers', () => {
    const batches: MedicineBatch[] = [
      {
        id: 'bat-main-exp',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'EXP-OLD',
        expiryDate: '2026-05-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 20,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2025-01-01',
        branchId: 'branch-main',
      },
      {
        id: 'bat-main-recalled',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'REC-1',
        expiryDate: '2027-01-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 25,
        unit: 'Strip (10 tabs)',
        rackLocation: 'Q1',
        receivedDate: '2026-01-01',
        branchId: 'branch-main',
        recalled: true,
        recallReason: 'Manufacturer recall',
      },
      {
        id: 'bat-main-later',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'MAIN-LATE',
        expiryDate: '2028-02-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 30,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A2',
        receivedDate: '2026-02-01',
        branchId: 'branch-main',
      },
      {
        id: 'bat-main-soon',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'MAIN-SOON',
        expiryDate: '2026-10-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 15,
        unit: 'Strip (10 tabs)',
        rackLocation: 'A1',
        receivedDate: '2026-01-15',
        branchId: 'branch-main',
      },
      {
        id: 'bat-north-1',
        medicineId: 'med-1',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'NORTH-1',
        expiryDate: '2026-09-01',
        mrp: 120,
        sellingPrice: 100,
        purchasePrice: 70,
        stock: 50,
        unit: 'Strip (10 tabs)',
        rackLocation: 'N1',
        receivedDate: '2026-01-20',
        branchId: 'branch-north',
      },
    ];

    it('allocates branch-isolated FEFO excluding expired, recalled, quarantined, and other branches', () => {
      const res = selectFefoBatchAllocationsForBranch({
        medicine: sampleMedicine,
        batches,
        requestedQty: 25,
        branchId: 'branch-main',
        todayIso: today,
      });

      expect(res.allocations).toHaveLength(2);
      expect(res.allocations[0]).toMatchObject({ batchId: 'bat-main-soon', quantity: 15 });
      expect(res.allocations[1]).toMatchObject({ batchId: 'bat-main-later', quantity: 10 });

      // Total usable at branch-main is only 45, even though branch-north has 50!
      expect(() =>
        selectFefoBatchAllocationsForBranch({
          medicine: sampleMedicine,
          batches,
          requestedQty: 50,
          branchId: 'branch-main',
          todayIso: today,
        })
      ).toThrow(/Insufficient stock/);
    });

    it('plans an atomic branch stock transfer with outward & inward ledger movements', () => {
      const plan = validateAndPlanStockTransfer({
        transferNumber: 'TRF-2026-0001',
        sourceBranchId: 'branch-main',
        sourceBranchName: mainBranch.name,
        sourceBranchActive: true,
        destinationBranchId: 'branch-north',
        destinationBranchName: northBranch.name,
        destinationBranchActive: true,
        medicine: sampleMedicine,
        sourceBatch: batches[2], // bat-main-later: 30 units
        quantity: 12,
        actorUid: 'uid-pharm',
        actorName: 'Pharmacist One',
        todayIso: today,
        transferId: 'tr-idempotent-1',
      });

      expect(plan.transfer.id).toBe('tr-idempotent-1');
      expect(plan.updatedSourceBatch.stock).toBe(18);
      expect(plan.updatedDestBatch.branchId).toBe('branch-north');
      expect(plan.updatedDestBatch.stock).toBe(12);
      expect(plan.outwardMovement.type).toBe('BRANCH_TRANSFER_OUT');
      expect(plan.outwardMovement.delta).toBe(-12);
      expect(plan.outwardMovement.branchId).toBe('branch-main');
      expect(plan.inwardMovement.type).toBe('BRANCH_TRANSFER_IN');
      expect(plan.inwardMovement.delta).toBe(12);
      expect(plan.inwardMovement.branchId).toBe('branch-north');
    });

    it('blocks invalid transfers: recalled, expired, same-branch, inactive destination, negative or excessive qty', () => {
      // Recalled
      expect(() =>
        validateAndPlanStockTransfer({
          transferNumber: 'TRF-1',
          sourceBranchId: 'branch-main',
          destinationBranchId: 'branch-north',
          medicine: sampleMedicine,
          sourceBatch: batches[1],
          quantity: 5,
          actorUid: 'u1',
          actorName: 'Admin',
          todayIso: today,
        })
      ).toThrow(/recalled or quarantined/i);

      // Expired
      expect(() =>
        validateAndPlanStockTransfer({
          transferNumber: 'TRF-2',
          sourceBranchId: 'branch-main',
          destinationBranchId: 'branch-north',
          medicine: sampleMedicine,
          sourceBatch: batches[0],
          quantity: 5,
          actorUid: 'u1',
          actorName: 'Admin',
          todayIso: today,
        })
      ).toThrow(/expired/i);

      // Same branch
      expect(() =>
        validateAndPlanStockTransfer({
          transferNumber: 'TRF-3',
          sourceBranchId: 'branch-main',
          destinationBranchId: 'branch-main',
          medicine: sampleMedicine,
          sourceBatch: batches[2],
          quantity: 5,
          actorUid: 'u1',
          actorName: 'Admin',
          todayIso: today,
        })
      ).toThrow(/distinct/i);

      // Inactive destination
      expect(() =>
        validateAndPlanStockTransfer({
          transferNumber: 'TRF-4',
          sourceBranchId: 'branch-main',
          destinationBranchId: 'branch-closed',
          destinationBranchActive: false,
          medicine: sampleMedicine,
          sourceBatch: batches[2],
          quantity: 5,
          actorUid: 'u1',
          actorName: 'Admin',
          todayIso: today,
        })
      ).toThrow(/inactive/i);

      // Excessive quantity
      expect(() =>
        validateAndPlanStockTransfer({
          transferNumber: 'TRF-5',
          sourceBranchId: 'branch-main',
          destinationBranchId: 'branch-north',
          medicine: sampleMedicine,
          sourceBatch: batches[2],
          quantity: 99,
          actorUid: 'u1',
          actorName: 'Admin',
          todayIso: today,
        })
      ).toThrow(/Insufficient stock/i);
    });
  });

  describe('4. Branch-Aware Billing Consistency & Integer-Paise Network Reports', () => {
    it('rejects cross-branch consultation/dispensing mismatch unless allowCrossBranch override is enabled', () => {
      expect(
        validateBranchBillingConsistency({
          invoiceBranchId: 'branch-north',
          consultationBranchId: 'branch-main',
          allowCrossBranch: false,
        }).valid
      ).toBe(false);

      expect(
        validateBranchBillingConsistency({
          invoiceBranchId: 'branch-north',
          dispensingBranchId: 'branch-main',
          allowCrossBranch: false,
        }).valid
      ).toBe(false);

      expect(
        validateBranchBillingConsistency({
          invoiceBranchId: 'branch-north',
          consultationBranchId: 'branch-main',
          dispensingBranchId: 'branch-main',
          allowCrossBranch: true,
        }).valid
      ).toBe(true);
    });

    it('computes integer-paise branch financial & operational summaries without mixing invoiced vs collected', () => {
      const invoices: Invoice[] = [
        {
          id: 'inv-1',
          invoiceNumber: 'INV-1',
          date: today,
          time: '10:00 AM',
          type: 'both',
          patientId: 'pat-1',
          patientName: 'Asha',
          patientPhone: '999',
          consultationFee: 500,
          items: [],
          subtotal: 1000.5,
          grandTotal: 1000.5,
          paymentMode: 'UPI',
          paymentStatus: 'Partial',
          status: 'Active',
          billedBy: 'Staff',
          branchId: 'branch-main',
        },
        {
          id: 'inv-2',
          invoiceNumber: 'INV-2',
          date: today,
          time: '11:00 AM',
          type: 'consultation_only',
          patientId: 'pat-2',
          patientName: 'Rohan',
          patientPhone: '888',
          consultationFee: 600,
          items: [],
          subtotal: 600,
          grandTotal: 600,
          paymentMode: 'Cash',
          paymentStatus: 'Paid',
          status: 'Active',
          billedBy: 'Staff',
          branchId: 'branch-north',
        },
        {
          id: 'inv-cancelled',
          invoiceNumber: 'INV-3',
          date: today,
          time: '12:00 PM',
          type: 'consultation_only',
          patientId: 'pat-3',
          patientName: 'Void',
          patientPhone: '777',
          consultationFee: 900,
          items: [],
          subtotal: 900,
          grandTotal: 900,
          paymentMode: 'Cash',
          paymentStatus: 'Cancelled',
          status: 'Cancelled',
          billedBy: 'Staff',
          branchId: 'branch-north',
        },
      ];

      const payments: PaymentRecord[] = [
        {
          id: 'pay-1',
          paymentId: 'RCPT-1',
          invoiceId: 'inv-1',
          patientId: 'pat-1',
          patientName: 'Asha',
          amount: 400.25,
          paymentMode: 'UPI',
          paymentStatus: 'Partial',
          status: 'Success',
          timestamp: `${today} 10:05 AM`,
          collectedBy: 'Staff',
          branchId: 'branch-main',
        },
        {
          id: 'pay-2',
          paymentId: 'RCPT-2',
          invoiceId: 'inv-2',
          patientId: 'pat-2',
          patientName: 'Rohan',
          amount: 600,
          paymentMode: 'Cash',
          paymentStatus: 'Paid',
          status: 'Success',
          timestamp: `${today} 11:05 AM`,
          collectedBy: 'Staff',
          branchId: 'branch-north',
        },
        {
          id: 'pay-failed',
          paymentId: 'RCPT-FAIL',
          invoiceId: 'inv-1',
          patientId: 'pat-1',
          patientName: 'Asha',
          amount: 500,
          paymentMode: 'Card',
          paymentStatus: 'Pending',
          status: 'Failed',
          timestamp: `${today} 10:10 AM`,
          collectedBy: 'Staff',
          branchId: 'branch-main',
        },
      ];

      const refunds: BillingRefund[] = [
        {
          id: 'ref-1',
          refundNumber: 'CRN-1',
          invoiceId: 'inv-2',
          invoiceNumber: 'INV-2',
          patientId: 'pat-2',
          patientName: 'Rohan',
          amount: 100,
          refundMode: 'Cash',
          reason: 'Overcharge',
          status: 'Approved',
          date: today,
          createdBy: 'Admin',
          branchId: 'branch-north',
        },
        {
          id: 'ref-pending',
          refundNumber: 'CRN-2',
          invoiceId: 'inv-1',
          invoiceNumber: 'INV-1',
          patientId: 'pat-1',
          patientName: 'Asha',
          amount: 50,
          refundMode: 'UPI',
          reason: 'Pending request',
          status: 'Pending',
          date: today,
          createdBy: 'Staff',
          branchId: 'branch-main',
        },
      ];

      const expenses: Expense[] = [
        {
          id: 'exp-1',
          title: 'Sanitization',
          category: 'Maintenance',
          amount: 250.5,
          date: today,
          paymentMode: 'Cash',
          recordedBy: 'Admin',
          status: 'Approved',
          branchId: 'branch-main',
        },
        {
          id: 'exp-pending',
          title: 'Draft Order',
          category: 'Office Supplies',
          amount: 999,
          date: today,
          paymentMode: 'Cash',
          recordedBy: 'Staff',
          status: 'Pending Approval',
          branchId: 'branch-north',
        },
      ];

      const fin = computeBranchFinancialReport({
        branches: [mainBranch, northBranch],
        invoices,
        payments,
        refunds,
        expenses,
      });

      const mainFin = fin.summaries.find((s) => s.branchId === 'branch-main')!;
      const northFin = fin.summaries.find((s) => s.branchId === 'branch-north')!;

      expect(mainFin.invoicedPaise).toBe(100050);
      expect(mainFin.collectedPaise).toBe(40025);
      expect(mainFin.outstandingPaise).toBe(60025);
      expect(mainFin.expensesPaise).toBe(25050);
      expect(mainFin.refundedPaise).toBe(0);

      expect(northFin.invoicedPaise).toBe(60000);
      expect(northFin.collectedPaise).toBe(60000);
      expect(northFin.refundedPaise).toBe(10000);
      expect(northFin.netRevenuePaise).toBe(50000);
      expect(northFin.expensesPaise).toBe(0);

      expect(fin.consolidated.invoicedPaise).toBe(160050);
      expect(fin.consolidated.collectedPaise).toBe(100025);
      expect(fin.consolidated.netRevenuePaise).toBe(90025);
      expect(fin.consolidated.outstandingPaise).toBe(60025);

      const op = computeBranchOperationalMetrics({
        branches: [mainBranch, northBranch],
        visits: [{ id: 'v1', branchId: 'branch-north' } as PatientVisit],
        appointments: [
          { id: 'a1' } as Appointment, // missing branchId -> resolves to branch-main
          { id: 'a2', branchId: 'branch-north' } as Appointment,
        ],
        dispensings: [
          { id: 'd1', branchId: 'branch-main', status: 'Dispensed' } as DispensingRecord,
          { id: 'd2', branchId: 'branch-main', status: 'Reversed' } as DispensingRecord,
        ],
        batches: [
          { id: 'b1', stock: 10, purchasePrice: 50, branchId: 'branch-main' } as MedicineBatch,
          { id: 'b2', stock: 20, purchasePrice: 40, branchId: 'branch-north' } as MedicineBatch,
        ],
        invoices,
        payments,
        refunds,
        expenses,
      });

      expect(op.consolidated.visitsCount).toBe(1);
      expect(op.consolidated.appointmentsCount).toBe(2);
      expect(op.consolidated.dispensingsCount).toBe(1);
      expect(op.consolidated.stockUnits).toBe(30);
      expect(op.consolidated.stockValuePaise).toBe(10 * 5000 + 20 * 4000);
    });

    it('generates a strictly read-only migration compatibility preview without mutating records', () => {
      const visits = [{ id: 'v1' } as PatientVisit, { id: 'v2', branchId: 'branch-north' } as PatientVisit];
      const appointments = [{ id: 'a1' } as Appointment];
      const batches = [{ id: 'b1', branchId: 'branch-main' } as MedicineBatch];
      const preview = generateBranchMigrationPreview({
        patients: [{ id: 'p1' } as Patient],
        visits,
        appointments,
        batches,
        dispensings: [] as DispensingRecord[],
        stockMovements: [] as StockMovementRecord[],
        invoices: [],
        payments: [],
        refunds: [],
        expenses: [],
      });

      expect(preview.totalRecordsChecked).toBe(4);
      expect(preview.recordsWithBranchId).toBe(2);
      expect(preview.recordsMissingBranchId).toBe(2);
      expect(preview.breakdown.visits.missingBranch).toBe(1);
      expect(preview.warnings.length).toBeGreaterThan(0);
      // Verify no mutation occurred on legacy records
      expect(visits[0].branchId).toBeUndefined();
      expect(resolveRecordBranchId(visits[0].branchId)).toBe(DEFAULT_BRANCH_ID);
    });
  });
});
