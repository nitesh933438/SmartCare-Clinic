import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('../../src/lib/firebase', () => ({
  db: null,
  auth: { currentUser: null },
  googleProvider: null,
  testConnection: async () => false,
}));

import {
  fetchPilotControlFromFirestore,
  fetchPilotIssuesFromFirestore,
} from '../../src/lib/pilotApproval';
import * as firestoreApi from '../../src/lib/firestore';
import {
  createTelemedicineSession,
  transitionTelemedicineSessionStatus,
  validateAndCreateTelemedicineConsent,
} from '../../src/lib/telemedicine';
import {
  approveCampaign,
  createCampaignDraft,
  DEFAULT_LOYALTY_CONFIG,
  DEFAULT_SEGMENTS,
  DEFAULT_TEMPLATES,
  executeApprovedCampaign,
  redeemLoyaltyPoints,
  updateLoyaltyConfig,
} from '../../src/lib/crmEngagement';
import { Patient } from '../../src/types/clinic';

function collectSourceFiles(dirPath: string): string[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const samplePatient: Patient = {
  id: 'pat-f-1',
  patientId: 'SC-2026-9901',
  name: 'Kavya Nair',
  age: 34,
  gender: 'Female',
  phone: '+91-90000-2201',
  address: '12 Park Street',
  bloodGroup: 'O+',
  allergies: ['None'],
  emergencyContact: '+91-90000-2202',
  registrationDate: '2026-11-15',
  lastVisit: '2026-12-01',
  totalVisits: 2,
  branchId: 'branch-main',
  status: 'Active',
};

describe('Phase F — Workflow Completion, Persistence & iFrame Safety Verification', () => {
  it('1. Eliminates all native browser alert(), window.confirm(), window.prompt(), and window.open() calls in src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files = collectSourceFiles(srcRoot);
    const forbiddenCallRegex =
      /(?<![.\w])(?:alert|confirm|prompt)\s*\((?!\s*s\s*\))|window\.(?:alert|confirm|prompt|open)\s*\(/;
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      // Strip string/template literals and comments so prose like "alert(s)" or "alert (...)" never triggers false positives
      const stripped = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/`(?:\\.|[^`\\])*`/gs, '``')
        .replace(/'(?:\\.|[^'\\])*'/g, "''")
        .replace(/"(?:\\.|[^"\\])*"/g, '""');

      const lines = stripped.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (forbiddenCallRegex.test(line)) {
          violations.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('2. Exports real Firestore persistence helpers for Pilot, Telemedicine, and Phase 74 CRM modules', () => {
    expect(typeof fetchPilotIssuesFromFirestore).toBe('function');
    expect(typeof fetchPilotControlFromFirestore).toBe('function');

    const requiredExports = [
      'listTelemedicineConsentsFromFirestore',
      'saveTelemedicineConsentInFirestore',
      'listTelemedicineSessionsFromFirestore',
      'saveTelemedicineSessionInFirestore',
      'listCrmTemplatesFromFirestore',
      'saveCrmTemplateInFirestore',
      'listCrmCampaignsFromFirestore',
      'saveCrmCampaignInFirestore',
      'listCrmEngagementTasksFromFirestore',
      'saveCrmEngagementTaskInFirestore',
      'executeCrmCampaignAtomicInFirestore',
    ] as const;

    for (const fnName of requiredExports) {
      expect(typeof (firestoreApi as Record<string, unknown>)[fnName]).toBe('function');
    }
  });

  it('3. Defines zero-trust firestore.rules for Telemedicine & CRM collections before terminal default-deny', () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    expect(rules).toContain('match /telemedicineConsents/{consentId}');
    expect(rules).toContain("incoming().get('recordingConsentGranted', false) == false");
    expect(rules).toContain('match /telemedicineSessions/{sessionId}');
    expect(rules).toContain('match /crmTemplates/{templateId}');
    expect(rules).toContain('match /crmCampaigns/{campaignId}');
    expect(rules).toContain('match /crmEngagementTasks/{taskId}');

    const lastDenyIndex = rules.lastIndexOf('match /{document=**}');
    const crmTasksIndex = rules.indexOf('match /crmEngagementTasks/{taskId}');
    const teleIndex = rules.indexOf('match /telemedicineSessions/{sessionId}');
    expect(lastDenyIndex).toBeGreaterThan(crmTasksIndex);
    expect(lastDenyIndex).toBeGreaterThan(teleIndex);
  });

  it('4. Hydrates extended clinic modules in both initFirestore and refreshFromFirestore inside DataContext.tsx', () => {
    const dataCtxPath = path.resolve(process.cwd(), 'src/context/DataContext.tsx');
    const source = fs.readFileSync(dataCtxPath, 'utf8');

    const matches = source.match(/hydrateExtendedClinicModulesFromFirestore\(/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(source).toContain('saveTelemedicineConsentInFirestore');
    expect(source).toContain('saveTelemedicineSessionInFirestore');
    expect(source).toContain('executeCrmCampaignAtomicInFirestore');
    expect(source).toContain('saveCrmEngagementTaskInFirestore');
  });

  it('5. Enforces telemedicine consent & recording prohibition and valid session transitions', () => {
    const actor = {
      uid: 'doc-f-1',
      name: 'Dr. Meera Iyer',
      role: 'Doctor' as const,
      status: 'active',
      branchId: 'branch-main',
    };

    expect(() =>
      validateAndCreateTelemedicineConsent({
        actor,
        patient: samplePatient,
        purpose: 'Routine follow-up check',
        limitationsAcknowledged: false,
        branchId: 'branch-main',
      })
    ).toThrow(/acknowledge/i);

    const consent = validateAndCreateTelemedicineConsent({
      actor,
      patient: samplePatient,
      purpose: 'Routine follow-up review',
      limitationsAcknowledged: true,
      branchId: 'branch-main',
    });
    expect(consent.recordingConsentGranted).toBe(false);
    expect(consent.status).toBe('Granted');

    const session = createTelemedicineSession({
      actor,
      sessionNumber: 'TELE-2026-8001',
      patient: samplePatient,
      doctorId: 'doc-f-1',
      doctorName: 'Dr. Meera Iyer',
      branchId: 'branch-main',
      scheduledDate: '2026-12-15',
      scheduledTime: '10:30',
      consent,
      existingSessions: [],
    });

    const waiting = transitionTelemedicineSessionStatus({
      actor,
      session,
      nextStatus: 'Waiting for Doctor',
    });
    const docJoined = transitionTelemedicineSessionStatus({
      actor,
      session: waiting,
      nextStatus: 'Doctor Joined',
    });
    expect(docJoined.participants.doctorJoinedAt).toBeTruthy();

    expect(() =>
      transitionTelemedicineSessionStatus({
        actor,
        session: docJoined,
        nextStatus: 'Completed',
      })
    ).toThrow(/Invalid virtual session transition/i);
  });

  it('6. Enforces CRM Admin approval gates, consent filtering, clinical-text guards, and loyalty bounds', () => {
    const admin = {
      uid: 'adm-f-1',
      name: 'Clinic Admin',
      role: 'Admin' as const,
      status: 'active',
      branchId: 'branch-main',
    };

    const segment = {
      ...DEFAULT_SEGMENTS[0],
      computedAudienceCount: 1,
      computedEligibleWithConsentCount: 1,
      lastComputedAt: '2026-12-13T00:00:00.000Z',
    };
    const template = DEFAULT_TEMPLATES[0];

    const draft = createCampaignDraft({
      name: 'Appointment Reminder Wave',
      purpose: 'Remind scheduled patients before clinic arrival',
      segment,
      template,
      channel: 'In-App Notification',
      branchScope: 'branch-main',
      allPatients: [],
      actor: admin,
    });

    expect(() =>
      executeApprovedCampaign({
        campaign: draft,
        allPatients: [],
        existingTasks: [],
        actor: admin,
      })
    ).toThrow(/Approval gate safeguard/i);

    const approved = approveCampaign({
      campaign: draft,
      approvalNotes: 'Reviewed non-clinical wording.',
      actor: admin,
    });
    expect(approved.status).toBe('Approved');

    expect(() =>
      updateLoyaltyConfig({
        config: {
          ...DEFAULT_LOYALTY_CONFIG,
          programName: 'Diabetes Discount Bonus',
        },
        actor: admin,
      })
    ).toThrow(/Privacy safeguard/i);

    expect(() =>
      redeemLoyaltyPoints({
        patientId: 'pat-f-1',
        patientName: 'Kavya Nair',
        branchId: 'branch-main',
        pointsToRedeem: 200,
        config: DEFAULT_LOYALTY_CONFIG,
        existingEntries: [],
        actor: admin,
      })
    ).toThrow(/Negative balance protection/i);
  });
});
