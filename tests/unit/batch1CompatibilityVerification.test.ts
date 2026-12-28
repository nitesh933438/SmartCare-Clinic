import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildQueueCounterId,
  prepareScheduleIntervalAppend,
} from '../../src/lib/patientPortal';

const firestoreMocks = vi.hoisted(() => ({
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ col, id })),
}));

vi.mock('../../src/lib/firebase', () => ({
  auth: { currentUser: { uid: 'pat-uid-1', email: 'pat@example.com' } },
  db: { __mock: true },
}));

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    doc: firestoreMocks.doc,
    getDoc: firestoreMocks.getDoc,
    setDoc: firestoreMocks.setDoc,
  };
});

import { syncPatientAccountOnLogin } from '../../src/lib/firestore';

const readFile = (rel: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

function extractMatchBlock(rules: string, matchHeader: string): string {
  const start = rules.indexOf(matchHeader);
  expect(start, `Missing rule block: ${matchHeader}`).toBeGreaterThan(-1);
  const lineEnd = rules.indexOf('\n', start);
  const openBrace = rules.lastIndexOf('{', lineEnd === -1 ? rules.length : lineEnd);
  expect(openBrace, `Missing opening brace for ${matchHeader}`).toBeGreaterThan(start);
  let depth = 0;
  for (let i = openBrace; i < rules.length; i++) {
    if (rules[i] === '{') depth++;
    else if (rules[i] === '}') {
      depth--;
      if (depth === 0) return rules.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed rule block: ${matchHeader}`);
}

/**
 * Exact step-by-step JS model of the CEL expressions in firestore.rules:
 *   truncate120('qcnt_' + doctorKey.lower().replace('[^a-z0-9]+', '_').replace('^_+', '').replace('_+$', '') + '_' + dateStr.replace('[^0-9-]+', ''))
 */
function simulateRulesQueueCounterIdFor(doctorKey: string, dateStr: string): string {
  const cleanDoc = doctorKey
    .toLowerCase()
    .replace(new RegExp('[^a-z0-9]+', 'g'), '_')
    .replace(new RegExp('^_+', 'g'), '')
    .replace(new RegExp('_+$', 'g'), '');
  const cleanDate = dateStr.replace(new RegExp('[^0-9-]+', 'g'), '');
  const raw = `qcnt_${cleanDoc}_${cleanDate}`;
  return raw.length > 120 ? raw.slice(0, 120) : raw;
}

describe('Batch 1 Post-Implementation Compatibility & Security Verification', () => {
  const rules = readFile('firestore.rules');
  const authCtx = readFile('src/context/AuthContext.tsx');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Queue Counter ID Parity (buildQueueCounterId vs queueCounterIdFor)', () => {
    it('keeps firestore.rules queueCounterIdFor aligned with buildQueueCounterId normalization', () => {
      expect(rules).toContain('function truncate120(val)');
      expect(rules).toContain('return val.size() > 120 ? val[0:120] : val;');
      expect(rules).toContain("doctorKey.lower().replace('[^a-z0-9]+', '_').replace('^_+', '').replace('_+$', '')");
      expect(rules).toContain("dateStr.replace('[^0-9-]+', '')");
    });

    it('produces identical IDs across normal, uppercase, spaces, punctuation, edge, empty, non-ASCII, and >120-char inputs', () => {
      const cases: Array<[string, string, string]> = [
        ['doc-1', '2026-12-10', 'qcnt_doc_1_2026-12-10'],
        ['DOC_99', '2026-12-10', 'qcnt_doc_99_2026-12-10'],
        ['Dr. Rajesh Sharma', '2026-12-10', 'qcnt_dr_rajesh_sharma_2026-12-10'],
        [' Dr. Anita Nair! ', '2026-12-10', 'qcnt_dr_anita_nair_2026-12-10'],
        ['(doc-1) [OPD]', '2026-12-10', 'qcnt_doc_1_opd_2026-12-10'],
        ['___doc___abc___', '2026-12-10', 'qcnt_doc_abc_2026-12-10'],
        ['doc.1', ' 2026/12/10 ', 'qcnt_doc_1_20261210'],
        ['', '2026-12-10', 'qcnt__2026-12-10'],
        ['!!!', '2026-12-10', 'qcnt__2026-12-10'],
        ['डॉ. शर्मा', '2026-12-10', 'qcnt__2026-12-10'],
        ['doc-1', '', 'qcnt_doc_1_'],
        [`${'A'.repeat(140)}!`, '2026-12-10', `qcnt_${'a'.repeat(115)}`],
      ];

      for (const [doctorKey, dateStr, expected] of cases) {
        const appId = buildQueueCounterId(doctorKey, dateStr);
        const ruleId = simulateRulesQueueCounterIdFor(doctorKey, dateStr);
        expect(appId, `app output for (${JSON.stringify(doctorKey)}, ${JSON.stringify(dateStr)})`).toBe(expected);
        expect(ruleId, `rule parity for (${JSON.stringify(doctorKey)}, ${JSON.stringify(dateStr)})`).toBe(appId);
      }
    });
  });

  describe('2. Patient Login Compatibility (syncPatientAccountOnLogin & AuthContext)', () => {
    const fbUser = { uid: 'pat-uid-1', email: 'pat@example.com', displayName: 'Test Patient' };

    it('updates lastLogin for active and pending patient accounts', async () => {
      for (const status of ['active', 'pending']) {
        vi.clearAllMocks();
        firestoreMocks.getDoc.mockResolvedValueOnce({
          exists: () => true,
          data: () => ({ uid: 'pat-uid-1', email: 'pat@example.com', name: 'Test Patient', status }),
        });
        firestoreMocks.setDoc.mockResolvedValueOnce(undefined);

        const acct = await syncPatientAccountOnLogin(fbUser);
        expect(firestoreMocks.setDoc).toHaveBeenCalledTimes(1);
        expect(Object.keys(firestoreMocks.setDoc.mock.calls[0][1])).toEqual(['lastLogin']);
        expect(acct.status).toBe(status);
      }
    });

    it('returns suspended and rejected accounts without attempting a denied lastLogin write', async () => {
      for (const status of ['suspended', 'rejected']) {
        vi.clearAllMocks();
        firestoreMocks.getDoc.mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            uid: 'pat-uid-1',
            email: 'pat@example.com',
            name: 'Test Patient',
            status,
            rejectionReason: 'Please visit reception desk.',
          }),
        });

        const acct = await syncPatientAccountOnLogin(fbUser);
        expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
        expect(acct.status).toBe(status);
        expect(acct.rejectionReason).toBe('Please visit reception desk.');
      }
    });

    it('handles concurrent suspension race when setDoc throws permission-denied', async () => {
      firestoreMocks.getDoc
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({ uid: 'pat-uid-1', email: 'pat@example.com', name: 'Test Patient', status: 'active' }),
        })
        .mockResolvedValueOnce({
          exists: () => true,
          data: () => ({
            uid: 'pat-uid-1',
            email: 'pat@example.com',
            name: 'Test Patient',
            status: 'suspended',
            rejectionReason: 'Suspended mid-login.',
          }),
        });
      firestoreMocks.setDoc.mockRejectedValueOnce({
        code: 'permission-denied',
        message: 'Missing or insufficient permissions.',
      });

      const acct = await syncPatientAccountOnLogin(fbUser);
      expect(acct.status).toBe('suspended');
      expect(acct.rejectionReason).toBe('Suspended mid-login.');
    });

    it('clears patientAccount on failure and prevents onAuthStateChanged from freezing loading state', () => {
      expect(authCtx).toContain('setPatientAccount(null);');
      expect(authCtx).toContain("setSessionStatus('signed_out');");
      expect(authCtx).toContain('Failed to synchronize authenticated session profile:');
    });
  });

  describe('3. Booking Atomicity, Counter Binding & Cross-Field Rule Hardening', () => {
    it('binds queueCounters counterId, locks date/doctorId on update, guards legacy staff create, and blocks patient counter reuse', () => {
      const counterBlock = extractMatchBlock(rules, 'match /queueCounters/{counterId}');
      expect(counterBlock).toContain('counterId == queueCounterIdFor(');
      expect(counterBlock).toContain('existing().nextSequence is int');
      expect(counterBlock).toContain('incoming().nextSequence is int');
      expect(counterBlock).toContain('incoming().date == existing().date');
      expect(counterBlock).toContain("incoming().get('doctorId', '') == existing().get('doctorId', '')");
      expect(counterBlock).toContain('incoming().nextSequence >= 2');
      expect(counterBlock).toContain('incoming().nextSequence == 2');
      expect(counterBlock).toContain('!exists(/databases/$(database)/documents/appointments/$(incoming().lastAppointmentId))');
      expect(counterBlock).toContain('allow delete: if false;');
    });

    it('catches doctorName transfers and locks tokenNumber on non-transfer staff appointment updates', () => {
      const aptBlock = extractMatchBlock(rules, 'match /appointments/{appointmentId}');
      expect(aptBlock).toContain("incoming().get('doctorName', '') != existing().get('doctorName', '')");
      expect(aptBlock).toContain("incoming().get('tokenNumber', 0) == existing().get('tokenNumber', 0)");
    });

    it('binds patient slot and schedule writes to the owning appointment date and doctorName', () => {
      const slotBlock = extractMatchBlock(rules, 'match /appointmentSlots/{slotId}');
      const schedBlock = extractMatchBlock(rules, 'match /doctorDaySchedules/{scheduleId}');
      expect(slotBlock).toContain("incoming().get('date', '') == getAfter(/databases/$(database)/documents/appointments/$(incoming().appointmentId)).data.get('date', '')");
      expect(slotBlock).toContain("incoming().get('doctorName', '') == getAfter(/databases/$(database)/documents/appointments/$(incoming().appointmentId)).data.get('doctorName', '')");
      expect(schedBlock).toContain("incoming().get('date', '') == getAfter(/databases/$(database)/documents/appointments/$(incoming().lastAppointmentId)).data.get('date', '')");
    });
  });

  describe('4. Legacy Cancelled bookedIntervals Compatibility', () => {
    const dataCtx = readFile('src/context/DataContext.tsx');
    const secTests = readFile('tests/firestore/securityRules.test.ts');

    it('excludes legacy Cancelled intervals from overlap checks while preserving them to keep size non-shrinking', () => {
      const rawLegacy = [
        { appointmentId: 'apt-active', startMinutes: 600, endMinutes: 615, time: '10:00 AM', status: 'Booked' },
        { appointmentId: 'apt-old-c1', startMinutes: 630, endMinutes: 645, time: '10:30 AM', status: 'Cancelled' },
        { appointmentId: 'apt-old-c2', startMinutes: 660, endMinutes: 675, time: '11:00 AM', status: 'Cancelled' },
      ];
      // New patient booking re-uses the previously cancelled 10:30 AM slot
      const newInterval = {
        appointmentId: 'apt-new',
        startMinutes: 630,
        endMinutes: 645,
        time: '10:30 AM',
        status: 'Booked' as const,
      };

      const { activeIntervals, nextIntervals } = prepareScheduleIntervalAppend(rawLegacy, newInterval);
      expect(activeIntervals).toHaveLength(1);
      expect(activeIntervals[0].appointmentId).toBe('apt-active');
      // Active overlap check allows booking the freed 10:30 AM slot
      expect(
        activeIntervals.some(
          (iv) => Math.max(newInterval.startMinutes, iv.startMinutes) < Math.min(newInterval.endMinutes, iv.endMinutes)
        )
      ).toBe(false);
      // Preserves all prior entries including legacy Cancelled so bookedIntervals.size() increases (4 >= 3)
      expect(nextIntervals).toHaveLength(4);
      expect(nextIntervals.length).toBeGreaterThanOrEqual(rawLegacy.length);
      expect(nextIntervals.map((iv) => iv.appointmentId)).toEqual([
        'apt-active',
        'apt-old-c1',
        'apt-old-c2',
        'apt-new',
      ]);
    });

    it('handles non-array legacy values and idempotent same-appointment re-appends without shrinking', () => {
      const newIv = {
        appointmentId: 'apt-retry',
        startMinutes: 600,
        endMinutes: 615,
        time: '10:00 AM',
        status: 'Booked' as const,
      };
      expect(prepareScheduleIntervalAppend(undefined, newIv)).toEqual({
        activeIntervals: [],
        nextIntervals: [newIv],
      });
      expect(prepareScheduleIntervalAppend(null, newIv)).toEqual({
        activeIntervals: [],
        nextIntervals: [newIv],
      });

      const existingWithRetry = [
        { appointmentId: 'apt-retry', startMinutes: 600, endMinutes: 615, time: '10:00 AM', status: 'Booked' as const },
        { appointmentId: 'apt-old-c1', startMinutes: 630, endMinutes: 645, time: '10:30 AM', status: 'Cancelled' as const },
      ];
      const retried = prepareScheduleIntervalAppend(existingWithRetry, newIv);
      expect(retried.activeIntervals).toHaveLength(0);
      expect(retried.nextIntervals).toHaveLength(2);
      expect(retried.nextIntervals.length).toBeGreaterThanOrEqual(existingWithRetry.length);
    });

    it('wires prepareScheduleIntervalAppend into both patient booking transactions and includes emulator regression test', () => {
      const matches = dataCtx.match(/prepareScheduleIntervalAppend\(/g) || [];
      expect(matches.length).toBeGreaterThanOrEqual(2);
      expect(secTests).toContain('legacy doctorDaySchedules containing Cancelled intervals');
    });
  });
});
