import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const capturedWhereArgs: Array<[string, string, unknown]> = [];
const capturedLimits: number[] = [];

vi.mock('firebase/firestore', () => ({
  arrayUnion: vi.fn((...args: unknown[]) => args),
  collection: vi.fn((_db: unknown, name: string) => ({ collectionName: name })),
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => null })),
  getDocs: vi.fn(async () => ({ docs: [] })),
  limit: vi.fn((n: number) => {
    capturedLimits.push(n);
    return { type: 'limit', n };
  }),
  query: vi.fn((colRef: unknown, ...constraints: unknown[]) => ({ colRef, constraints })),
  runTransaction: vi.fn(),
  setDoc: vi.fn(),
  startAfter: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn((field: string, op: string, value: unknown) => {
    capturedWhereArgs.push([field, op, value]);
    return { type: 'where', field, op, value };
  }),
  writeBatch: vi.fn(),
}));

vi.mock('../../src/lib/firebase', () => ({
  db: { __mockDb: true },
  auth: { currentUser: { uid: 'uid-staff-1' } },
  googleProvider: null,
  testConnection: async () => true,
}));

import {
  fetchEmergencyResponseEventsFromFirestore,
  fetchMedicalElectricalInspectionsFromFirestore,
  fetchMedicalGasCylindersFromFirestore,
  fetchWaterSourcesFromFirestore,
  setActiveFirestoreBranchScope,
} from '../../src/lib/firestore';

describe('Auth & Branch Firestore Query Gates', () => {
  it('1. Enforces auth, active staff, non-patient, and non-demo gates in all top-level Phase 96-99 providers', () => {
    const gatedFiles = [
      'src/context/EmergencyCoordinationContext.tsx',
      'src/context/MedicalGasContext.tsx',
      'src/context/MedicalElectricalSafetyContext.tsx',
      'src/context/WaterSafetyContext.tsx',
    ];

    for (const relPath of gatedFiles) {
      const source = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(source).toContain('if (isAuthLoading) return;');
      expect(source).toContain('if (!isAuthenticated || isPatientSession || !isAuthorized)');
      expect(source).toContain('if (isDemoMode || !firebaseUser)');
      expect(source).toContain('canPersistToFirestore');
    }

    const pilotApprovalSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/pages/PilotApprovalPage.tsx'),
      'utf8'
    );
    expect(pilotApprovalSource).toContain(
      'if (isDemoMode || !firebaseUser || !isAuthorized || isPatientSession) return;'
    );
  });

  it('2. Fails closed when branch scope is unset and enforces authorized branchId/branchIds for non-Admin queries', async () => {
    capturedWhereArgs.length = 0;
    capturedLimits.length = 0;

    // Unset branch scope MUST fail closed without issuing any Firestore query
    setActiveFirestoreBranchScope(null);
    expect(await fetchEmergencyResponseEventsFromFirestore({ branchId: 'branch-main' })).toEqual([]);
    expect(capturedLimits.length).toBe(0);

    // Multi-branch non-Admin staff: authorized branches succeed; 'all' is constrained to authorized branchIds; unauthorized branch fails closed
    setActiveFirestoreBranchScope({
      role: 'Doctor',
      branchId: 'branch-main',
      branchIds: ['branch-main', 'branch-north'],
    });
    await fetchEmergencyResponseEventsFromFirestore({ branchId: 'branch-main' });
    await fetchMedicalGasCylindersFromFirestore({ branchId: 'branch-north' });
    await fetchMedicalElectricalInspectionsFromFirestore({ branchId: 'branch-main' });
    await fetchWaterSourcesFromFirestore({ branchId: 'all' });
    expect(await fetchMedicalGasCylindersFromFirestore({ branchId: 'branch-west' })).toEqual([]);

    expect(capturedWhereArgs).toEqual([
      ['branchId', '==', 'branch-main'],
      ['branchId', '==', 'branch-north'],
      ['branchId', '==', 'branch-main'],
      ['branchId', 'in', ['branch-main', 'branch-north']],
    ]);
    expect(capturedLimits.length).toBe(4);

    // Admin global access: 'all' proceeds without branchId where-clause
    capturedWhereArgs.length = 0;
    capturedLimits.length = 0;
    setActiveFirestoreBranchScope({ role: 'Admin' });
    await fetchWaterSourcesFromFirestore({ branchId: 'all' });
    expect(capturedWhereArgs).toEqual([]);
    expect(capturedLimits.length).toBe(1);

    setActiveFirestoreBranchScope(null);
  });
});
