import {
  collection,
  doc,
  getDocs,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { StaffRole } from '../types/clinic';

export type PilotChecklistStatus = 'PASS' | 'FAIL' | 'NOT REVIEWED';
export type PilotExplicitApproval = 'PENDING' | 'APPROVED' | 'REJECTED';
export type PilotScenarioStatus = 'NOT EXECUTED' | 'PASS' | 'FAIL';
export type PilotIssueSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type PilotIssueStatus = 'Open' | 'Mitigated' | 'Resolved';

export interface PilotChecklistItem {
  id: string;
  label: string;
  status: PilotChecklistStatus;
  notes: string;
}

export interface HumanApprovalRecord {
  id: string;
  reviewerRole: StaffRole;
  reviewScope: string;
  reviewerName: string;
  reviewDate: string | null;
  status: PilotChecklistStatus;
  explicitApproval: PilotExplicitApproval;
  reviewerComments: string;
  outstandingIssues: string[];
  checklistItems: PilotChecklistItem[];
  updatedAt?: string | null;
}

export interface SupervisedTestScenario {
  id: string;
  number: number;
  title: string;
  ownerRole: StaffRole | 'Patient';
  fictionalInputs: string;
  expectedOutcome: string;
  status: PilotScenarioStatus;
  executedBy: string;
  executedAt: string | null;
  notes: string;
}

export interface PilotIssueItem {
  id: string;
  title: string;
  category: 'Security' | 'Persistence' | 'Storage' | 'Backup' | 'Clinical' | 'TypeSafety' | 'Governance';
  severity: PilotIssueSeverity;
  status: PilotIssueStatus;
  blocksPilot: boolean;
  owner: string;
  description: string;
  mitigationStep: string;
  createdAt: string;
}

export interface ControlledPilotConfig {
  environmentLabel: 'Development / Supervised Pilot Prep';
  fictionalDataOnly: true;
  pilotActivated: boolean;
  stopPilotActive: boolean;
  stopPilotReason: string;
  approvedRoles: StaffRole[];
  branchScope: string;
  testPeriodStart: string;
  testPeriodEnd: string;
  trainingCompletedConfirmed: boolean;
  backupRestoreVerifiedConfirmed: boolean;
  roleSupervisors: Record<StaffRole, string>;
  escalationContacts: string[];
  stopPilotProcedure: string[];
}

export interface PilotOverallReadiness {
  doctorApproval: PilotExplicitApproval;
  pharmacistApproval: PilotExplicitApproval;
  receptionistApproval: PilotExplicitApproval;
  accountantApproval: PilotExplicitApproval;
  adminSecurityApproval: PilotExplicitApproval;
  criticalUnresolvedIssues: number;
  trainingCompletion: 'COMPLETE' | 'INCOMPLETE';
  backupRecoveryStatus: 'VERIFIED' | 'NOT VERIFIED';
  overallStatus: 'BLOCKED' | 'READY FOR SUPERVISED PILOT';
  classification: 'NOT APPROVED — PILOT BLOCKED' | 'APPROVED FOR SUPERVISED PILOT';
  blockingReasons: string[];
}

export interface Stage7PilotState {
  approvals: HumanApprovalRecord[];
  scenarios: SupervisedTestScenario[];
  issues: PilotIssueItem[];
  controls: ControlledPilotConfig;
}

const STORAGE_KEY = 'smartcare_stage7_pilot_state_v1';

export const CLINICAL_SAFETY_RESTRICTIONS: readonly string[] = [
  'Doctor approval is mandatory for all diagnoses, care plans, and prescriptions (prescriptionStatus === "Approved").',
  'Automated/AI features must NEVER autonomously diagnose patients or issue prescriptions.',
  'Patient Portal accounts remain strictly read-only for linked clinic records and cannot view unapproved drafts.',
  'Real patient records (PII/PHI) are strictly prohibited during the supervised pilot; fictional test data only.',
  'No production deployment or live clinical switchover is allowed while Overall Pilot Approval is BLOCKED.',
];

export function createInitialHumanApprovals(): HumanApprovalRecord[] {
  return [
    {
      id: 'approval-doctor',
      reviewerRole: 'Doctor',
      reviewScope: 'Clinical workflows, OPD consultation, diagnosis entry, and prescription approval gates.',
      reviewerName: '',
      reviewDate: null,
      status: 'NOT REVIEWED',
      explicitApproval: 'PENDING',
      reviewerComments: '',
      outstandingIssues: ['ISS-006'],
      checklistItems: [
        { id: 'doc-1', label: 'OPD consultation workflow records history, vitals, and diagnosis cleanly', status: 'NOT REVIEWED', notes: '' },
        { id: 'doc-2', label: 'Draft vs Approved prescription boundary prevents premature portal release', status: 'NOT REVIEWED', notes: '' },
        { id: 'doc-3', label: 'Allergies & Adverse Drug Reaction (ADR) warnings appear before approval', status: 'NOT REVIEWED', notes: '' },
        { id: 'doc-4', label: 'No automated AI diagnosis or autonomous prescribing exists', status: 'NOT REVIEWED', notes: '' },
      ],
    },
    {
      id: 'approval-pharmacist',
      reviewerRole: 'Pharmacist',
      reviewScope: 'Medicine catalogue, batch numbers, expiry blocking (FEFO), dispensing accuracy, and returns.',
      reviewerName: '',
      reviewDate: null,
      status: 'NOT REVIEWED',
      explicitApproval: 'PENDING',
      reviewerComments: '',
      outstandingIssues: ['ISS-006'],
      checklistItems: [
        { id: 'pharm-1', label: 'Medicine catalogue & batch stock balances match dispensed quantities', status: 'NOT REVIEWED', notes: '' },
        { id: 'pharm-2', label: 'Expired medicine batches are strictly blocked from POS dispensing', status: 'NOT REVIEWED', notes: '' },
        { id: 'pharm-3', label: 'FEFO batch order & prescription-linked dispensing reconcile accurately', status: 'NOT REVIEWED', notes: '' },
        { id: 'pharm-4', label: 'Medicine return & restock/write-off workflow enforces audit logs', status: 'NOT REVIEWED', notes: '' },
      ],
    },
    {
      id: 'approval-receptionist',
      reviewerRole: 'Receptionist',
      reviewScope: 'Patient registration, duplicate phone check, appointments, queue flow, and check-in.',
      reviewerName: '',
      reviewDate: null,
      status: 'NOT REVIEWED',
      explicitApproval: 'PENDING',
      reviewerComments: '',
      outstandingIssues: ['ISS-006'],
      checklistItems: [
        { id: 'rec-1', label: 'Patient registration assigns unique clinic ID and prevents duplicate entries', status: 'NOT REVIEWED', notes: '' },
        { id: 'rec-2', label: 'Repeat visit lookup & appointment booking update live OPD queue', status: 'NOT REVIEWED', notes: '' },
        { id: 'rec-3', label: 'Receptionist cannot access restricted clinical prescribing or audit-log deletion', status: 'NOT REVIEWED', notes: '' },
      ],
    },
    {
      id: 'approval-accountant',
      reviewerRole: 'Accountant',
      reviewScope: 'Invoices, split/cash/UPI payments, refunds, ledger reconciliation, and financial reports.',
      reviewerName: '',
      reviewDate: null,
      status: 'NOT REVIEWED',
      explicitApproval: 'PENDING',
      reviewerComments: '',
      outstandingIssues: ['ISS-006'],
      checklistItems: [
        { id: 'acc-1', label: 'Consultation-only, medicine-only, and combined bills compute GST & totals accurately', status: 'NOT REVIEWED', notes: '' },
        { id: 'acc-2', label: 'Billing refunds require approval and adjust net revenue/cash reconciliation', status: 'NOT REVIEWED', notes: '' },
        { id: 'acc-3', label: 'Accountant cannot edit clinical notes or doctor prescriptions', status: 'NOT REVIEWED', notes: '' },
      ],
    },
    {
      id: 'approval-admin',
      reviewerRole: 'Admin',
      reviewScope: 'User permissions, Firestore security rules, branch isolation, private storage, and backup/recovery.',
      reviewerName: '',
      reviewDate: null,
      status: 'NOT REVIEWED',
      explicitApproval: 'PENDING',
      reviewerComments: '',
      outstandingIssues: ['ISS-001', 'ISS-003', 'ISS-004', 'ISS-006'],
      checklistItems: [
        { id: 'adm-1', label: 'Default-deny firestore.rules deployed and verified against Firebase Emulator', status: 'NOT REVIEWED', notes: '' },
        { id: 'adm-2', label: 'Public staff signup defaults to pending and blocks Admin/Accountant escalation', status: 'NOT REVIEWED', notes: '' },
        { id: 'adm-3', label: 'Branch isolation & patient-to-patient Firestore isolation verified live', status: 'NOT REVIEWED', notes: '' },
        { id: 'adm-4', label: 'Backup export and full staged restore drill executed on live target', status: 'NOT REVIEWED', notes: '' },
      ],
    },
  ];
}

export function createInitialSupervisedScenarios(): SupervisedTestScenario[] {
  return [
    {
      id: 'SCN-01',
      number: 1,
      title: 'Patient registration and repeat visits',
      ownerRole: 'Receptionist',
      fictionalInputs: 'Fictional patient Aarav Mehta (+91-90000-1041), Main Branch, Repeat OPD visit.',
      expectedOutcome: 'Unique patient ID generated, repeat lookup avoids duplicate record, visit appears in queue.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-02',
      number: 2,
      title: 'Consultation-only',
      ownerRole: 'Doctor',
      fictionalInputs: 'Fictional OPD visit with chief complaint, vitals, clinical assessment, and zero pharmacy items.',
      expectedOutcome: 'Consultation saved under active branch; consultation-only fee invoice generated cleanly.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-03',
      number: 3,
      title: 'Medicine-only sale',
      ownerRole: 'Pharmacist',
      fictionalInputs: 'Walk-in fictional OTC medicine sale via Pharmacy POS with batch/FEFO selection.',
      expectedOutcome: 'Stock batch decremented, invoice & payment recorded, audit log appended.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-04',
      number: 4,
      title: 'Consultation plus medicines',
      ownerRole: 'Doctor',
      fictionalInputs: 'Combined Doctor OPD consultation + prescribed medicine dispensed by Pharmacist.',
      expectedOutcome: 'Combined invoice reconciles consultation fee and dispensed batch line items accurately.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-05',
      number: 5,
      title: 'Prescription approval',
      ownerRole: 'Doctor',
      fictionalInputs: 'Draft prescription created then explicitly approved by Doctor before portal release.',
      expectedOutcome: 'Draft remains hidden from Patient Portal; approved prescription becomes read-only visible.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-06',
      number: 6,
      title: 'Pharmacy stock and expiry',
      ownerRole: 'Pharmacist',
      fictionalInputs: 'Attempt to dispense an expired fictional batch vs nearest non-expired FEFO batch.',
      expectedOutcome: 'Expired batch blocked by hard validation; FEFO non-expired batch succeeds.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-07',
      number: 7,
      title: 'Billing and refunds',
      ownerRole: 'Accountant',
      fictionalInputs: 'Partial/full invoice payment followed by supervised refund request and approval.',
      expectedOutcome: 'Refund adjusts financial reconciliation and creates immutable audit event.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-08',
      number: 8,
      title: 'Appointments and queue',
      ownerRole: 'Receptionist',
      fictionalInputs: 'Book 2 fictional appointments, check-in to queue, mark in-consultation and completed.',
      expectedOutcome: 'Queue token ordering, status transitions, and doctor filter update accurately.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-09',
      number: 9,
      title: 'Patient portal isolation',
      ownerRole: 'Patient',
      fictionalInputs: 'Fictional Patient A attempts to query Patient B document or staff collection.',
      expectedOutcome: 'Patient A sees only own approved linked records; cross-patient and staff reads denied.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-10',
      number: 10,
      title: 'Private document upload/download',
      ownerRole: 'Admin',
      fictionalInputs: 'Fictional lab PDF uploaded with branch & clinical classification; cross-branch read attempted.',
      expectedOutcome: 'Authorized same-branch staff downloads with SHA-256 check; cross-branch/unauth blocked.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
    {
      id: 'SCN-11',
      number: 11,
      title: 'Backup and recovery',
      ownerRole: 'Admin',
      fictionalInputs: 'Clinic Admin exports fictional pilot backup bundle, runs validation, and executes staged restore.',
      expectedOutcome: 'Manifest checksum validates; staged restore verifies record counts and logs audit trail.',
      status: 'NOT EXECUTED',
      executedBy: '',
      executedAt: null,
      notes: '',
    },
  ];
}

export function createInitialPilotIssues(): PilotIssueItem[] {
  return [
    {
      id: 'ISS-001',
      title: 'Hardened firestore.rules not yet deployed or emulator-verified on live target',
      category: 'Security',
      severity: 'Critical',
      status: 'Open',
      blocksPilot: true,
      owner: 'Admin / Security Lead',
      description:
        'Stage 7 audit discovered legacy catch-all permissions in firestore.rules and repaired them locally with zero-trust default-deny rules, but live Firebase project rules have not been updated (blocked by no-production-deploy rule) and Java/Firebase Emulator was unavailable in the dev container.',
      mitigationStep:
        'Run `npm run test:rules` in a JDK 17+ environment with Firebase Emulator, inspect diff, then deploy rules after Admin sign-off.',
      createdAt: '2026-12-12',
    },
    {
      id: 'ISS-002',
      title: 'Core domain persistence adapters in src/lib/firestore.ts replaced with real Firestore SDK operations',
      category: 'Persistence',
      severity: 'Critical',
      status: 'Resolved',
      blocksPilot: false,
      owner: 'Engineering / Admin',
      description:
        'Stage 7.1 removed all generic stubs, no-ops, and Proxy fallbacks in src/lib/firestore.ts and implemented real Firebase Firestore SDK queries, bounded reads, writeBatch/runTransaction writes, fail-loudly handleFirestoreError JSON exceptions, and role/UID-scoped occupational health readers.',
      mitigationStep:
        'Technically resolved in Stage 7.1 (verified via stage7_1FirestoreContract.test.ts); live multi-device workflow verification tracked under ISS-006.',
      createdAt: '2026-12-12',
    },
    {
      id: 'ISS-003',
      title: 'Private R2 presigned URL backend endpoint (VITE_R2_PRESIGN_ENDPOINT) unconfigured',
      category: 'Storage',
      severity: 'High',
      status: 'Open',
      blocksPilot: false,
      owner: 'Admin / IT',
      description:
        'Private document storage supports Firebase Storage and R2 presigned architecture, but VITE_R2_PRESIGN_ENDPOINT is empty in .env.example and runtime config.',
      mitigationStep:
        'Confirm Firebase Storage rules or deploy private presigned URL worker and inject VITE_R2_PRESIGN_ENDPOINT prior to multi-user document storage testing.',
      createdAt: '2026-12-12',
    },
    {
      id: 'ISS-004',
      title: 'Live backup export & staged recovery drill not yet executed by Clinic Admin',
      category: 'Backup',
      severity: 'High',
      status: 'Open',
      blocksPilot: true,
      owner: 'Admin',
      description:
        'BackupRecoveryTab provides manifest export and synthetic validation, but a full backup/restore drill against live Firestore pilot data has not been signed off.',
      mitigationStep:
        'Execute Scenario 11 (backup export + checksum validation + staged restore) in supervised test environment and record evidence.',
      createdAt: '2026-12-12',
    },
    {
      id: 'ISS-005',
      title: 'Pre-existing TypeScript declaration mismatches and test suite failures resolved',
      category: 'TypeSafety',
      severity: 'Medium',
      status: 'Resolved',
      blocksPilot: false,
      owner: 'Engineering',
      description:
        'Stage 7.1 restored missing domain type exports in src/types/clinic.ts, completed Phase 95 handlers in DataContext.tsx, and isolated unit test fixtures so `npm run lint` (tsc --noEmit) exits 0 and all 81 Vitest unit test files pass.',
      mitigationStep:
        'Resolved in Stage 7.1; `npm run lint` and `npx vitest run tests/unit` pass cleanly.',
      createdAt: '2026-12-12',
    },
    {
      id: 'ISS-006',
      title: 'Mandatory 5-role human reviews, staff training signatures, and 11 fictional workflow runs pending',
      category: 'Governance',
      severity: 'Critical',
      status: 'Open',
      blocksPilot: true,
      owner: 'Doctor, Pharmacist, Receptionist, Accountant, Admin',
      description:
        'No human reviewer has yet executed live fictional workflows or submitted an explicit PASS + APPROVED sign-off in the Human Approval Register.',
      mitigationStep:
        'Complete training checklist signatures, execute Scenarios 01–11 using fictional data only, and collect all 5 mandatory role approvals.',
      createdAt: '2026-12-12',
    },
  ];
}

export function createInitialControlledPilotConfig(): ControlledPilotConfig {
  return {
    environmentLabel: 'Development / Supervised Pilot Prep',
    fictionalDataOnly: true,
    pilotActivated: false,
    stopPilotActive: false,
    stopPilotReason: '',
    approvedRoles: ['Doctor', 'Pharmacist', 'Receptionist', 'Accountant', 'Admin'],
    branchScope: 'Main Clinic Branch (Fictional Test Dataset Only)',
    testPeriodStart: 'TBD — Pending All 5 Role Approvals',
    testPeriodEnd: 'TBD — 7-Day Supervised Window Post-Approval',
    trainingCompletedConfirmed: false,
    backupRestoreVerifiedConfirmed: false,
    roleSupervisors: {
      Doctor: 'Medical Director / Senior Physician [Pending Assignment]',
      Pharmacist: 'Chief Pharmacist [Pending Assignment]',
      Receptionist: 'Front Desk Supervisor [Pending Assignment]',
      Accountant: 'Senior Accountant / Finance Lead [Pending Assignment]',
      Admin: 'Primary Clinic Admin (nitesh933438@gmail.com)',
    },
    escalationContacts: [
      'Level 1 (Clinical / Prescription Pause): Assigned Pilot Doctor Supervisor',
      'Level 2 (Pharmacy / Expiry Block): Assigned Chief Pharmacist Supervisor',
      'Level 3 (Security / Access / Data Isolation): Primary Clinic Admin (nitesh933438@gmail.com)',
    ],
    stopPilotProcedure: [
      '1. Trigger "Activate Stop-Pilot Pause" in Pilot Approval Dashboard (or revoke non-Admin access in Staff & Roles).',
      '2. Instruct clinic staff immediately to switch to offline paper contingency forms.',
      '3. Export current audit logs and backup manifest for incident investigation.',
      '4. Log root cause in Pilot Issue Log (`SMARTCARE_PILOT_ISSUE_LOG.md`) before resuming.',
    ],
  };
}

export function createInitialStage7PilotState(): Stage7PilotState {
  return {
    approvals: createInitialHumanApprovals(),
    scenarios: createInitialSupervisedScenarios(),
    issues: createInitialPilotIssues(),
    controls: createInitialControlledPilotConfig(),
  };
}

export function computePilotOverallReadiness(state: Stage7PilotState): PilotOverallReadiness {
  const byRole = (role: StaffRole): PilotExplicitApproval =>
    state.approvals.find((a) => a.reviewerRole === role)?.explicitApproval || 'PENDING';

  const doctorApproval = byRole('Doctor');
  const pharmacistApproval = byRole('Pharmacist');
  const receptionistApproval = byRole('Receptionist');
  const accountantApproval = byRole('Accountant');
  const adminSecurityApproval = byRole('Admin');

  const criticalUnresolvedIssues = state.issues.filter(
    (issue) => issue.status !== 'Resolved' && (issue.severity === 'Critical' || issue.blocksPilot)
  ).length;

  const trainingCompletion: 'COMPLETE' | 'INCOMPLETE' = state.controls.trainingCompletedConfirmed
    ? 'COMPLETE'
    : 'INCOMPLETE';

  const backupRecoveryStatus: 'VERIFIED' | 'NOT VERIFIED' = state.controls.backupRestoreVerifiedConfirmed
    ? 'VERIFIED'
    : 'NOT VERIFIED';

  const blockingReasons: string[] = [];
  if (state.controls.stopPilotActive) {
    blockingReasons.push(
      `Emergency Stop-Pilot is active${state.controls.stopPilotReason ? `: ${state.controls.stopPilotReason}` : '.'}`
    );
  }
  if (doctorApproval !== 'APPROVED') blockingReasons.push(`Doctor approval is ${doctorApproval}.`);
  if (pharmacistApproval !== 'APPROVED') blockingReasons.push(`Pharmacist approval is ${pharmacistApproval}.`);
  if (receptionistApproval !== 'APPROVED') blockingReasons.push(`Receptionist approval is ${receptionistApproval}.`);
  if (accountantApproval !== 'APPROVED') blockingReasons.push(`Accountant approval is ${accountantApproval}.`);
  if (adminSecurityApproval !== 'APPROVED') blockingReasons.push(`Admin security approval is ${adminSecurityApproval}.`);
  if (criticalUnresolvedIssues > 0) {
    blockingReasons.push(`${criticalUnresolvedIssues} unresolved critical/blocking issue(s) remain open.`);
  }
  if (trainingCompletion !== 'COMPLETE') {
    blockingReasons.push('Mandatory staff training sign-off is INCOMPLETE.');
  }
  if (backupRecoveryStatus !== 'VERIFIED') {
    blockingReasons.push('Live backup & staged recovery verification is NOT VERIFIED.');
  }
  if (!state.controls.pilotActivated) {
    blockingReasons.push('Pilot activation toggle remains OFF (human release sign-off required).');
  }

  const allApproved =
    !state.controls.stopPilotActive &&
    doctorApproval === 'APPROVED' &&
    pharmacistApproval === 'APPROVED' &&
    receptionistApproval === 'APPROVED' &&
    accountantApproval === 'APPROVED' &&
    adminSecurityApproval === 'APPROVED' &&
    criticalUnresolvedIssues === 0 &&
    trainingCompletion === 'COMPLETE' &&
    backupRecoveryStatus === 'VERIFIED' &&
    state.controls.pilotActivated;

  return {
    doctorApproval,
    pharmacistApproval,
    receptionistApproval,
    accountantApproval,
    adminSecurityApproval,
    criticalUnresolvedIssues,
    trainingCompletion,
    backupRecoveryStatus,
    overallStatus: allApproved ? 'READY FOR SUPERVISED PILOT' : 'BLOCKED',
    classification: allApproved ? 'APPROVED FOR SUPERVISED PILOT' : 'NOT APPROVED — PILOT BLOCKED',
    blockingReasons,
  };
}

export function loadLocalStage7PilotState(): Stage7PilotState {
  if (typeof window === 'undefined') return createInitialStage7PilotState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStage7PilotState();
    const parsed = JSON.parse(raw) as Partial<Stage7PilotState>;
    const defaults = createInitialStage7PilotState();
    return {
      approvals: Array.isArray(parsed.approvals) && parsed.approvals.length === 5 ? parsed.approvals : defaults.approvals,
      scenarios: Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0 ? parsed.scenarios : defaults.scenarios,
      issues: Array.isArray(parsed.issues) && parsed.issues.length > 0 ? parsed.issues : defaults.issues,
      controls: parsed.controls ? { ...defaults.controls, ...parsed.controls, fictionalDataOnly: true } : defaults.controls,
    };
  } catch {
    return createInitialStage7PilotState();
  }
}

export function saveLocalStage7PilotState(state: Stage7PilotState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export async function syncPilotApprovalToFirestore(record: HumanApprovalRecord): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'pilotApprovals', record.id),
      {
        ...record,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function syncPilotIssueToFirestore(issue: PilotIssueItem): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'pilotIssueLogs', issue.id),
      {
        ...issue,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function syncPilotControlToFirestore(controls: ControlledPilotConfig): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'pilotControls', 'default-supervised-pilot'),
      {
        ...controls,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchPilotApprovalsFromFirestore(): Promise<HumanApprovalRecord[] | null> {
  if (!db) return null;
  try {
    const snap = await getDocs(collection(db, 'pilotApprovals'));
    if (snap.empty) return null;
    return snap.docs.map((d) => d.data() as HumanApprovalRecord);
  } catch {
    return null;
  }
}

export async function fetchPilotIssuesFromFirestore(): Promise<PilotIssueItem[] | null> {
  if (!db) return null;
  try {
    const snap = await getDocs(collection(db, 'pilotIssueLogs'));
    if (snap.empty) return null;
    return snap.docs.map((d) => d.data() as PilotIssueItem);
  } catch {
    return null;
  }
}

export async function fetchPilotControlFromFirestore(): Promise<ControlledPilotConfig | null> {
  if (!db) return null;
  try {
    const snap = await getDocs(collection(db, 'pilotControls'));
    if (snap.empty) return null;
    const defaultDoc = snap.docs.find((d) => d.id === 'default-supervised-pilot') || snap.docs[0];
    return defaultDoc ? (defaultDoc.data() as ControlledPilotConfig) : null;
  } catch {
    return null;
  }
}
