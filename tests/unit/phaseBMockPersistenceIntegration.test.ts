import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * PHASE B MOCKED-FIRESTORE & SYSTEM INTEGRATION TESTS
 *
 * IMPORTANT: These tests use mocked `firebase/firestore` primitives (`vi.mock`) and
 * source-level contract verification. They do NOT execute against a live Firebase
 * Firestore Emulator (see STAGE_7_3_LOCAL_EMULATOR_VERIFICATION_REPORT.md /
 * PHASE_B_SYSTEM_INTEGRATION_REPORT.md — real Emulator tests require Java 17/21 LTS).
 */

const {
  mockTxGet,
  mockTxSet,
  mockTxUpdate,
  mockBatchSet,
  mockBatchUpdate,
  mockBatchCommit,
  mockSetDoc,
  mockUpdateDoc,
  mockGetDoc,
  mockGetDocs,
  mockRunTransaction,
} = vi.hoisted(() => {
  const txGet = vi.fn();
  const txSet = vi.fn();
  const txUpdate = vi.fn();
  return {
    mockTxGet: txGet,
    mockTxSet: txSet,
    mockTxUpdate: txUpdate,
    mockBatchSet: vi.fn(),
    mockBatchUpdate: vi.fn(),
    mockBatchCommit: vi.fn(),
    mockSetDoc: vi.fn(),
    mockUpdateDoc: vi.fn(),
    mockGetDoc: vi.fn(),
    mockGetDocs: vi.fn(),
    mockRunTransaction: vi.fn(async (_db: unknown, cb: (tx: any) => Promise<any>) => {
      return cb({
        get: txGet,
        set: txSet,
        update: txUpdate,
      });
    }),
  };
});

vi.mock('../../src/lib/firebase', () => ({
  db: { __mockDb: true },
  auth: {
    currentUser: {
      uid: 'uid-admin-1',
      email: 'nitesh933438@gmail.com',
      emailVerified: true,
    },
  },
  googleProvider: null,
  testConnection: async () => true,
}));

vi.mock('firebase/firestore', () => ({
  arrayUnion: (...vals: unknown[]) => ({ __arrayUnion: vals }),
  collection: (_db: unknown, name: string) => ({ __collection: name }),
  doc: (_db: unknown, col: string, id?: string) => ({
    id: id || 'auto-id',
    path: `${col}/${id || 'auto-id'}`,
    __col: col,
  }),
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  limit: (n: number) => ({ __limit: n }),
  query: (...args: unknown[]) => ({ __query: args }),
  runTransaction: mockRunTransaction,
  setDoc: mockSetDoc,
  startAfter: (snap: unknown) => ({ __startAfter: snap }),
  updateDoc: mockUpdateDoc,
  where: (field: string, op: string, val: unknown) => ({ __where: [field, op, val] }),
  writeBatch: () => ({
    set: mockBatchSet,
    update: mockBatchUpdate,
    commit: mockBatchCommit,
  }),
}));

import {
  administerVaccinationInFirestore,
  recordFinancialSupplierPaymentAtomicInFirestore,
  saveEmergencyResponseEventToFirestore,
  saveMedicalElectricalAssetToFirestore,
  saveWaterSourceToFirestore,
} from '../../src/lib/firestore';

describe('Phase B — Mocked-Firestore Persistence, Rules Alignment & UI Error Contracts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBatchCommit.mockResolvedValue(undefined);
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
  });

  it('1. recordFinancialSupplierPaymentAtomicInFirestore commits supplierPayments, suppliers.balanceDue, and purchaseInvoices atomically and propagates failure', async () => {
    const existingSupplierSnap = { exists: () => true, data: () => ({ id: 'sup-1', balanceDue: 12000 }) };
    const existingInvSnap = { exists: () => true, data: () => ({ id: 'pinv-1', outstandingAmount: 5000 }) };
    mockTxGet.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'supplierPayments/spay-1') return { exists: () => false };
      if (ref.path === 'suppliers/sup-1') return existingSupplierSnap;
      if (ref.path === 'purchaseInvoices/pinv-1') return existingInvSnap;
      return { exists: () => false };
    });

    const ok = await recordFinancialSupplierPaymentAtomicInFirestore({
      payment: {
        id: 'spay-1',
        paymentId: 'SPAY-001',
        supplierId: 'sup-1',
        supplierName: 'Deccan Pharma',
        amount: 4000,
        date: '2026-06-15',
        paymentMethod: 'Bank Transfer',
        paymentRef: 'UTR-100',
        recordedBy: 'Accountant',
      },
      nextSupplierBalanceDue: 8000,
      updatedPurchaseInvoice: {
        id: 'pinv-1',
        paidAmount: 4000,
        outstandingAmount: 1000,
        paymentStatus: 'Partial',
      },
    });
    expect(ok).toBe(true);
    expect(mockRunTransaction).toHaveBeenCalledTimes(1);
    expect(mockTxUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'suppliers/sup-1' }),
      expect.objectContaining({ balanceDue: 8000 })
    );

    // Rejected Firestore write must throw structured error rather than returning false/success
    mockRunTransaction.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(
      recordFinancialSupplierPaymentAtomicInFirestore({
        payment: { id: 'spay-fail', supplierId: 'sup-1', amount: 1000 },
        nextSupplierBalanceDue: 7000,
      })
    ).rejects.toThrow(/permission-denied/i);
  });

  it('2. administerVaccinationInFirestore updates vaccinationRecords, medicineBatches, medicines, and stockMovements inside one transaction', async () => {
    mockTxGet.mockImplementation(async (ref: { path: string }) => {
      if (ref.path === 'vaccinationRecords/vac-1') {
        return {
          exists: () => true,
          data: () => ({
            id: 'vac-1',
            vaccinationNumber: 'VAC-2026-101',
            patientId: 'pat-1',
            patientName: 'Aarav Kulkarni',
            vaccineName: 'Hepatitis B Vaccine',
            medicineId: 'med-vac-1',
            doseNumber: 1,
            scheduledDate: '2026-06-15',
            status: 'Scheduled',
            consentObtained: true,
            safetyChecklist: [{ key: 'cold_chain', label: 'Cold chain intact', verified: true }],
            auditHistory: [],
            branchId: 'branch-main',
            createdAt: '2026-06-15T08:00:00Z',
            updatedAt: '2026-06-15T08:00:00Z',
          }),
        };
      }
      if (ref.path === 'medicineBatches/bat-vac-1') {
        return {
          exists: () => true,
          data: () => ({
            id: 'bat-vac-1',
            medicineId: 'med-vac-1',
            medicineName: 'Hepatitis B Vaccine',
            batchNumber: 'HBV-99',
            expiryDate: '2027-06-30',
            mrp: 450,
            sellingPrice: 450,
            purchasePrice: 300,
            stock: 10,
            unit: 'Vial',
            rackLocation: 'COLD-01',
          }),
        };
      }
      if (ref.path === 'medicines/med-vac-1') {
        return {
          exists: () => true,
          data: () => ({
            id: 'med-vac-1',
            name: 'Hepatitis B Vaccine',
            genericName: 'Hepatitis B Surface Antigen',
            category: 'Vaccines',
            manufacturer: 'Serum Labs',
            batchNumber: 'HBV-99',
            expiryDate: '2027-06-30',
            mrp: 450,
            sellingPrice: 450,
            purchasePrice: 300,
            stock: 10,
            unit: 'Vial',
            reorderLevel: 3,
            rackLocation: 'COLD-01',
            prescriptionRequired: true,
          }),
        };
      }
      return { exists: () => false };
    });

    const result = await administerVaccinationInFirestore({
      recordId: 'vac-1',
      batchId: 'bat-vac-1',
      actor: {
        uid: 'uid-pharm-1',
        name: 'Priya Pharmacist',
        role: 'Pharmacist',
        status: 'active',
        branchId: 'branch-main',
      },
      doctorAuthorizer: {
        uid: 'uid-doc-1',
        name: 'Dr. Kavita Rao',
        role: 'Doctor',
        status: 'active',
      },
      administrationSite: 'Left Deltoid',
      route: 'IM',
      doseVolumeMl: '1.0',
      screeningObservations: 'Afebrile, alert, vitals normal',
      currentDateStr: '2026-06-15',
    });

    expect(result.updatedRecord.status).toBe('Administered');
    expect(result.updatedBatch.stock).toBe(9);
    expect(result.updatedMedicine?.stock).toBe(9);
    expect(mockTxSet).toHaveBeenCalledTimes(4);
  });

  it('3. Safety module writers propagate Firestore write errors instead of swallowing them', async () => {
    mockSetDoc.mockRejectedValueOnce(new Error('network-unavailable'));
    await expect(
      saveEmergencyResponseEventToFirestore({ id: 'em-1', branchId: 'branch-main' } as never)
    ).rejects.toThrow(/network-unavailable/i);

    mockSetDoc.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(
      saveMedicalElectricalAssetToFirestore({ id: 'el-1', branchId: 'branch-main' } as never)
    ).rejects.toThrow(/permission-denied/i);

    mockSetDoc.mockRejectedValueOnce(new Error('unavailable'));
    await expect(
      saveWaterSourceToFirestore({ id: 'ws-1', branchId: 'branch-main' } as never)
    ).rejects.toThrow(/unavailable/i);
  });

  it('4. Verifies DataContext applies firestore.rules role gates on hydration and persists HR/Finance/Procurement mutations before setState', () => {
    const dcSource = fs.readFileSync(path.resolve(process.cwd(), 'src/context/DataContext.tsx'), 'utf8');

    // Role hydration gates present in initFirestore and refreshFromFirestore
    expect(dcSource).toMatch(/const canReadBilling = role !== 'Doctor';/);
    expect(dcSource).toMatch(
      /const canReadRefunds =\s*role === 'Admin' \|\| role === 'Accountant' \|\| role === 'Receptionist';/
    );
    expect(dcSource).toMatch(
      /const canReadProcurement =\s*role === 'Admin' \|\| role === 'Pharmacist' \|\| role === 'Accountant';/
    );
    expect(dcSource).toMatch(/where\('staffUid', '==', firebaseUser\.uid\)/);

    // billVaccinationRecord persists billingStatus to Firestore
    expect(dcSource).toMatch(/updateVaccinationRecordInFirestore\(updatedRecord\.id,/);

    // Safety contexts no longer swallow primary persistence errors with .catch(() => {})
    for (const relPath of [
      'src/context/EmergencyCoordinationContext.tsx',
      'src/context/MedicalGasContext.tsx',
      'src/context/MedicalElectricalSafetyContext.tsx',
      'src/context/WaterSafetyContext.tsx',
    ]) {
      const ctxSource = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(ctxSource).not.toMatch(/save[A-Za-z0-9_]+ToFirestore\([^)]*\)\s*\.catch\s*\(/);
    }

    // Repaired UI modules handle rejections and display errors instead of silent submits
    for (const relPath of [
      'src/pages/PurchasesPage.tsx',
      'src/pages/SuppliersPage.tsx',
      'src/pages/ExpensesPage.tsx',
      'src/components/finance/PayrollTab.tsx',
      'src/components/finance/ReconciliationSection.tsx',
      'src/pages/InventoryPage.tsx',
      'src/pages/PatientsPage.tsx',
    ]) {
      const uiSource = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(uiSource).toMatch(/isSubmitting|isSavingPolicy|safetyBusy|portalBusyId/);
      expect(uiSource).toMatch(/catch\s*\(\s*err/);
    }

    const invSource = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/InventoryPage.tsx'), 'utf8');
    expect(invSource).toMatch(/setSafetyError\(err\?\.message/);
    const patSource = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/PatientsPage.tsx'), 'utf8');
    expect(patSource).toMatch(/reviewPatientCorrectionRequest[\s\S]*?setPortalNotice\(\{\s*type:\s*'err'/);
  });

  it('5. Verifies firestore.rules aligns doctor stock deduction, accountant supplier balance settlement, and staff expense approvals without opening public access', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    expect(rules).toMatch(
      /incoming\(\)\.get\('stock', existing\(\)\.get\('stock', 0\)\) <= existing\(\)\.get\('stock', 0\)/
    );
    expect(rules).toMatch(
      /isAccountantOrAdmin\(\) &&\s*incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['balanceDue', 'updatedAt'\]\)/
    );
    expect(rules).toMatch(
      /match \/vaccinationRecords\/\{recordId\}[\s\S]*?staffRole\(\) == 'Accountant' &&[\s\S]*?hasOnly\(\[\s*'billingStatus', 'billedInvoiceId', 'billedInvoiceNumber', 'updatedAt'\s*\]\)/
    );
    expect(rules).not.toMatch(/allow read, write: if true;/);
    expect(rules).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  });
});
