import { describe, expect, it } from 'vitest';
import {
  PHARMACIST_ALLOWED_CATEGORIES,
  PSA_CATEGORIES,
  SafetyAlertActorContext,
  acknowledgePatientSafetyAlert,
  amendPatientSafetyAlertRecord,
  archivePatientSafetyAlertRecord,
  buildPatientSafetyAlertDashboardSummary,
  calculateDefaultReviewDueDate,
  canActorAccessAlertsModule,
  canActorAcknowledgeAlert,
  canActorAmendAlert,
  canActorCreateAlert,
  canActorResolveOrArchive,
  canActorVerifyAlert,
  canStaffAcknowledgeAlert,
  createPatientSafetyAlertRecord,
  exportScrubbedPatientSafetyAlertsCsv,
  filterAlertsForActor,
  filterAlertsForPatientPortal,
  formatAlertReference,
  getActiveAlertsForPatient,
  getClinicalEncounterAlertSummary,
  isAlertReviewDueSoon,
  isAlertReviewOverdue,
  recordAlertPeriodicReview,
  rejectPatientSafetyAlertRecord,
  resolvePatientSafetyAlertRecord,
  sanitizeAlertForViewer,
  submitAlertForVerification,
  verifyPatientSafetyAlertRecord,
} from '../../src/lib/patientSafetyAlerts';
import {
  canUserViewNotification,
  createPatientSafetyAlertNotification,
} from '../../src/lib/notifications';
import { ClinicBranch, Patient, PatientSafetyAlert } from '../../src/types/clinic';

const INITIAL_PATIENT_SAFETY_ALERTS: PatientSafetyAlert[] = [
  {
    id: 'psa_seed_001',
    alertReference: 'PSA-2026-0001',
    patientId: 'pat-1',
    patientCode: 'SC-2026-1001',
    patientName: 'Aarav TestPatient',
    category: 'Known allergies',
    title: 'Penicillin Anaphylaxis Allergy',
    description: 'Severe anaphylactic history documented with beta-lactam antibiotics.',
    severity: 'Critical / STAT',
    source: 'Doctor Verified',
    branchId: 'branch-main',
    branchVisibility: 'Single Branch',
    status: 'Active',
    reviewDueDate: '2027-01-15',
    patientPortalApproved: true,
    patientFacingSummary: 'Severe allergy to Penicillin.',
    safetyNotice: true,
    noAutoFactNotice: true,
    version: 1,
    versionHistory: [],
    acknowledgements: [],
    auditHistory: [],
    createdByUid: 'user-doc-1',
    createdByName: 'Dr. Kavita Rao',
    createdByRole: 'Doctor',
    verifiedByUid: 'user-doc-1',
    verifiedByName: 'Dr. Kavita Rao',
    verifiedAt: '2026-01-15T10:00:00.000Z',
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
  },
];

const MOCK_BRANCHES: ClinicBranch[] = [
  {
    id: 'branch-main',
    name: 'SmartCare Central Clinic',
    code: 'MAIN',
    address: '100 Clinic Ave',
    phone: '011-0000001',
    email: 'main@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00',
    closingHours: '20:00',
    active: true,
    isDefault: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'branch-west',
    name: 'SmartCare West Clinic',
    code: 'WEST',
    address: '200 West Ave',
    phone: '011-0000002',
    email: 'west@smartcare.test',
    timezone: 'Asia/Kolkata',
    openingHours: '08:00',
    closingHours: '20:00',
    active: true,
    isDefault: false,
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const MOCK_PATIENT: Pick<Patient, 'id' | 'patientId' | 'name' | 'age' | 'gender'> = {
  id: 'pat-1',
  patientId: 'SC-2026-1001',
  name: 'Aarav TestPatient',
  age: 45,
  gender: 'Male',
};

const ACTOR_ADMIN: SafetyAlertActorContext = {
  uid: 'user-admin',
  name: 'Clinic Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-west'],
};

const ACTOR_DOCTOR: SafetyAlertActorContext = {
  uid: 'user-doc-1',
  name: 'Dr. Kavita Rao',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_DOCTOR_WEST: SafetyAlertActorContext = {
  uid: 'user-doc-west',
  name: 'Dr. Rohan West',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-west',
  branchIds: ['branch-west'],
};

const ACTOR_PHARMACIST: SafetyAlertActorContext = {
  uid: 'user-pharm-1',
  name: 'Meera Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_RECEPTIONIST: SafetyAlertActorContext = {
  uid: 'user-rec-1',
  name: 'Priya FrontDesk',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_ACCOUNTANT: SafetyAlertActorContext = {
  uid: 'user-acc-1',
  name: 'Suresh Accounts',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const ACTOR_PATIENT: SafetyAlertActorContext = {
  uid: 'pat-uid-1',
  name: 'Aarav TestPatient',
  role: 'Patient',
  isPatientSession: true,
  patientRecordId: 'pat-1',
};

describe('Phase 80: Patient Safety Alerts & Clinical Warning Management', () => {
  describe('1. Role Access Control & Authoring Restrictions', () => {
    it('blocks Accountants and Patient sessions from staff module access', () => {
      expect(canActorAccessAlertsModule(ACTOR_ADMIN)).toBe(true);
      expect(canActorAccessAlertsModule(ACTOR_DOCTOR)).toBe(true);
      expect(canActorAccessAlertsModule(ACTOR_PHARMACIST)).toBe(true);
      expect(canActorAccessAlertsModule(ACTOR_RECEPTIONIST)).toBe(true);
      expect(canActorAccessAlertsModule(ACTOR_ACCOUNTANT)).toBe(false);
      expect(canActorAccessAlertsModule(ACTOR_PATIENT)).toBe(false);
      expect(canActorAccessAlertsModule(null)).toBe(false);
    });

    it('restricts Pharmacists strictly to medication safety categories and blocks Receptionists/Accountants/Patients from authoring', () => {
      for (const cat of PSA_CATEGORIES) {
        expect(canActorCreateAlert(ACTOR_DOCTOR, cat).allowed).toBe(true);
        expect(canActorCreateAlert(ACTOR_ADMIN, cat).allowed).toBe(true);
        expect(canActorCreateAlert(ACTOR_RECEPTIONIST, cat).allowed).toBe(false);
        expect(canActorCreateAlert(ACTOR_ACCOUNTANT, cat).allowed).toBe(false);
        expect(canActorCreateAlert(ACTOR_PATIENT, cat).allowed).toBe(false);

        const pharmCheck = canActorCreateAlert(ACTOR_PHARMACIST, cat);
        expect(pharmCheck.allowed).toBe(PHARMACIST_ALLOWED_CATEGORIES.has(cat));
      }
    });

    it('creates Draft/Submitted alerts for Pharmacist and prevents immediate verification by non-doctors', () => {
      const immediateAttempt = createPatientSafetyAlertRecord({
        actor: ACTOR_PHARMACIST,
        patient: MOCK_PATIENT,
        category: 'Medication safety warnings',
        title: 'Renal dose adjustment precaution for Metformin',
        description: 'eGFR reduced on recent panel; verify before dispensing full dose.',
        severity: 'High',
        source: 'Pharmacy Clinical Review',
        branchId: 'branch-main',
        verifyImmediately: true,
        existingAlertsCount: 0,
        nowIso: '2026-12-10T10:00:00.000Z',
      });
      expect(immediateAttempt.error).toBeDefined();
      expect(immediateAttempt.record).toBeUndefined();

      const validDraft = createPatientSafetyAlertRecord({
        actor: ACTOR_PHARMACIST,
        patient: MOCK_PATIENT,
        category: 'Medication safety warnings',
        title: 'Renal dose adjustment precaution for Metformin',
        description: 'eGFR reduced on recent panel; verify before dispensing full dose.',
        severity: 'High',
        source: 'Pharmacy Clinical Review',
        branchId: 'branch-main',
        submitForVerification: true,
        existingAlertsCount: 4,
        nowIso: '2026-12-10T10:00:00.000Z',
      });

      expect(validDraft.error).toBeUndefined();
      expect(validDraft.record?.alertReference).toBe(formatAlertReference(4, '2026'));
      expect(validDraft.record?.status).toBe('Submitted for Verification');
      expect(validDraft.record?.verifiedAt).toBeUndefined();
      expect(validDraft.record?.safetyNotice).toBe(true);
      expect(validDraft.record?.noAutoFactNotice).toBe(true);
    });
  });

  describe('2. Verification Workflow & Unverified Exclusion', () => {
    it('excludes Draft and Submitted for Verification alerts from active clinical encounter warnings', () => {
      const draftRes = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Infection prevention precautions',
        title: 'Droplet isolation precaution',
        description: 'Pending triage isolation review prior to consultation.',
        severity: 'Critical / STAT',
        source: 'Clinical Encounter',
        branchId: 'branch-main',
        submitForVerification: true,
        existingAlertsCount: 0,
        nowIso: '2026-12-10T09:00:00.000Z',
      });
      expect(draftRes.record).toBeDefined();
      const unverifiedAlert = draftRes.record!;

      const activeList = getActiveAlertsForPatient([unverifiedAlert], MOCK_PATIENT.id, {
        actor: ACTOR_DOCTOR,
      });
      expect(activeList).toHaveLength(0);

      const encSummary = getClinicalEncounterAlertSummary({
        alerts: [unverifiedAlert],
        patientId: MOCK_PATIENT.id,
        encounterReference: 'cons-101',
        actor: ACTOR_DOCTOR,
      });
      expect(encSummary.totalActiveCount).toBe(0);
      expect(encSummary.hasUnacknowledgedCritical).toBe(false);
    });

    it('allows only Doctor/Admin to verify or reject, and requires a mandatory rejection reason', () => {
      const draftRes = createPatientSafetyAlertRecord({
        actor: ACTOR_PHARMACIST,
        patient: MOCK_PATIENT,
        category: 'Adverse drug reactions',
        title: 'Sulfonamide rash precaution',
        description: 'Patient reported cutaneous rash following sulfamethoxazole.',
        severity: 'High',
        source: 'Pharmacy Clinical Review',
        branchId: 'branch-main',
        submitForVerification: false,
        existingAlertsCount: 1,
        nowIso: '2026-12-10T09:00:00.000Z',
      });
      const draft = draftRes.record!;

      // Submit Draft -> Submitted for Verification
      const submittedRes = submitAlertForVerification({
        alert: draft,
        actor: ACTOR_PHARMACIST,
        notes: 'Ready for attending doctor check',
        nowIso: '2026-12-10T09:05:00.000Z',
      });
      expect(submittedRes.updated?.status).toBe('Submitted for Verification');

      // Pharmacist cannot verify
      const pharmVerify = verifyPatientSafetyAlertRecord({
        alert: submittedRes.updated!,
        actor: ACTOR_PHARMACIST,
      });
      expect(pharmVerify.error).toBeDefined();
      expect(canActorVerifyAlert(ACTOR_RECEPTIONIST, submittedRes.updated!).allowed).toBe(false);
      expect(canActorVerifyAlert(ACTOR_ACCOUNTANT, submittedRes.updated!).allowed).toBe(false);

      // Doctor verifies
      const docVerify = verifyPatientSafetyAlertRecord({
        alert: submittedRes.updated!,
        actor: ACTOR_DOCTOR,
        verificationNotes: 'Confirmed against chart history',
        nowIso: '2026-12-10T09:15:00.000Z',
      });
      expect(docVerify.error).toBeUndefined();
      expect(docVerify.updated?.status).toBe('Active');
      expect(docVerify.updated?.verifiedByUid).toBe(ACTOR_DOCTOR.uid);
      expect(docVerify.updated?.verifiedAt).toBe('2026-12-10T09:15:00.000Z');

      // Rejection enforces minimum 5-char reason and blocks Pharmacist
      const shortReject = rejectPatientSafetyAlertRecord({
        alert: submittedRes.updated!,
        actor: ACTOR_DOCTOR,
        rejectionReason: 'no',
      });
      expect(shortReject.error).toBeDefined();

      const pharmReject = rejectPatientSafetyAlertRecord({
        alert: submittedRes.updated!,
        actor: ACTOR_PHARMACIST,
        rejectionReason: 'Duplicate report already entered',
      });
      expect(pharmReject.error).toBeDefined();

      const validReject = rejectPatientSafetyAlertRecord({
        alert: submittedRes.updated!,
        actor: ACTOR_DOCTOR,
        rejectionReason: 'Superseded by confirmed negative drug challenge test',
        nowIso: '2026-12-10T09:20:00.000Z',
      });
      expect(validReject.updated?.status).toBe('Rejected');
      expect(validReject.updated?.rejectionReason).toContain('negative drug challenge');
    });
  });

  describe('3. Encounter Acknowledgement & Deduplication', () => {
    it('deduplicates acknowledgements per (staffUid, alertVersion, encounterReference) and requires re-ack on v2 or new encounter', () => {
      const created = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Known allergies',
        title: 'Severe Latex Sensitivity',
        description: 'Avoid latex gloves and catheters during all procedures.',
        severity: 'Critical / STAT',
        source: 'Doctor Verified',
        branchId: 'branch-main',
        verifyImmediately: true,
        existingAlertsCount: 0,
        nowIso: '2026-12-10T08:00:00.000Z',
      }).record!;

      // First encounter acknowledgement
      expect(canStaffAcknowledgeAlert(created, ACTOR_DOCTOR.uid, 1, 'cons-201')).toBe(true);
      const ack1 = acknowledgePatientSafetyAlert({
        alert: created,
        actor: ACTOR_DOCTOR,
        encounterReference: 'cons-201',
        notes: 'Reviewed prior to procedure',
        nowIso: '2026-12-10T08:10:00.000Z',
      });
      expect(ack1.alreadyAcknowledged).toBe(false);
      expect(ack1.updated?.acknowledgements).toHaveLength(1);
      expect(ack1.acknowledgement?.disclaimer).toContain('situational awareness');

      // Duplicate in same encounter & version should be ignored
      expect(canStaffAcknowledgeAlert(ack1.updated!, ACTOR_DOCTOR.uid, 1, 'cons-201')).toBe(false);
      const dupAck = acknowledgePatientSafetyAlert({
        alert: ack1.updated!,
        actor: ACTOR_DOCTOR,
        encounterReference: 'cons-201',
      });
      expect(dupAck.alreadyAcknowledged).toBe(true);
      expect(dupAck.updated?.acknowledgements).toHaveLength(1);

      // Different encounter should allow new acknowledgement
      const ackOtherEnc = acknowledgePatientSafetyAlert({
        alert: ack1.updated!,
        actor: ACTOR_DOCTOR,
        encounterReference: 'cons-202',
        nowIso: '2026-12-10T11:00:00.000Z',
      });
      expect(ackOtherEnc.alreadyAcknowledged).toBe(false);
      expect(ackOtherEnc.updated?.acknowledgements).toHaveLength(2);

      // Encounter summary reflects unacknowledged state until current version acknowledged
      const summaryAcked = getClinicalEncounterAlertSummary({
        alerts: [ackOtherEnc.updated!],
        patientId: MOCK_PATIENT.id,
        encounterReference: 'cons-201',
        actor: ACTOR_DOCTOR,
      });
      expect(summaryAcked.unacknowledgedCount).toBe(0);
      expect(summaryAcked.hasUnacknowledgedCritical).toBe(false);

      const summaryUnacked = getClinicalEncounterAlertSummary({
        alerts: [ackOtherEnc.updated!],
        patientId: MOCK_PATIENT.id,
        encounterReference: 'cons-999',
        actor: ACTOR_DOCTOR,
      });
      expect(summaryUnacked.unacknowledgedCount).toBe(1);
      expect(summaryUnacked.hasUnacknowledgedCritical).toBe(true);
    });
  });

  describe('4. Versioned Amendments, Resolution, Archival & Periodic Reviews', () => {
    it('preserves version snapshots on amendment and routes Pharmacist material edits on active alerts to re-verification', () => {
      const baseAlert = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Medication safety warnings',
        title: 'Warfarin bleeding precaution',
        description: 'Verify current INR prior to NSAID or antiplatelet additions.',
        severity: 'High',
        source: 'Doctor Verified',
        branchId: 'branch-main',
        verifyImmediately: true,
        existingAlertsCount: 2,
        nowIso: '2026-12-01T10:00:00.000Z',
      }).record!;

      // Amendment requires reason >= 5 chars
      const badAmend = amendPatientSafetyAlertRecord({
        alert: baseAlert,
        actor: ACTOR_DOCTOR,
        amendmentReason: 'fix',
        changes: { title: 'Updated' },
      });
      expect(badAmend.error).toBeDefined();

      // Receptionist cannot amend
      expect(canActorAmendAlert(ACTOR_RECEPTIONIST, baseAlert).allowed).toBe(false);

      // Pharmacist amending active medication warning triggers re-verification
      const pharmAmend = amendPatientSafetyAlertRecord({
        alert: baseAlert,
        actor: ACTOR_PHARMACIST,
        amendmentReason: 'Latest lab INR 4.2 requires heightened warning severity',
        changes: {
          severity: 'Critical / STAT',
          description: 'INR elevated (4.2). Hold interacting agents pending physician review.',
        },
        nowIso: '2026-12-05T12:00:00.000Z',
      });
      expect(pharmAmend.error).toBeUndefined();
      expect(pharmAmend.updated?.version).toBe(2);
      expect(pharmAmend.updated?.status).toBe('Submitted for Verification');
      expect(pharmAmend.updated?.versionHistory).toHaveLength(1);
      expect(pharmAmend.updated?.versionHistory[0].snapshot.severity).toBe('High');
      expect(pharmAmend.updated?.versionHistory[0].snapshot.status).toBe('Active');
    });

    it('detects due soon / overdue reviews without auto-deleting and enforces mandatory resolution/archival reasons', () => {
      const overdueAlert: PatientSafetyAlert = {
        ...INITIAL_PATIENT_SAFETY_ALERTS[0],
        reviewDueDate: '2026-12-01',
      };
      expect(isAlertReviewOverdue(overdueAlert, '2026-12-10T00:00:00.000Z')).toBe(true);
      expect(isAlertReviewDueSoon(overdueAlert, '2026-12-10T00:00:00.000Z')).toBe(false);

      const dueSoonAlert: PatientSafetyAlert = {
        ...INITIAL_PATIENT_SAFETY_ALERTS[0],
        reviewDueDate: '2026-12-20',
      };
      expect(isAlertReviewOverdue(dueSoonAlert, '2026-12-10T00:00:00.000Z')).toBe(false);
      expect(isAlertReviewDueSoon(dueSoonAlert, '2026-12-10T00:00:00.000Z')).toBe(true);

      // Periodic review extends due date and preserves audit entry
      const reviewed = recordAlertPeriodicReview({
        alert: overdueAlert,
        actor: ACTOR_DOCTOR,
        decision: 'Maintained',
        comments: 'Allergy remains clinically confirmed; extend review 12 months.',
        newReviewDueDate: calculateDefaultReviewDueDate('Low', '2026-12-10T00:00:00.000Z'),
        nowIso: '2026-12-10T10:00:00.000Z',
      });
      expect(reviewed.error).toBeUndefined();
      expect(reviewed.updated?.reviewDueDate).toBe('2027-12-10');
      expect(isAlertReviewOverdue(reviewed.updated!, '2026-12-10T00:00:00.000Z')).toBe(false);

      // Only Doctor/Admin can resolve or archive, and reason is mandatory
      expect(canActorResolveOrArchive(ACTOR_PHARMACIST).allowed).toBe(false);
      expect(
        resolvePatientSafetyAlertRecord({
          alert: reviewed.updated!,
          actor: ACTOR_DOCTOR,
          resolutionReason: 'ok',
        }).error
      ).toBeDefined();

      const resolved = resolvePatientSafetyAlertRecord({
        alert: reviewed.updated!,
        actor: ACTOR_DOCTOR,
        resolutionReason: 'Negative allergy provocation completed in immunology clinic',
        nowIso: '2026-12-11T10:00:00.000Z',
      });
      expect(resolved.updated?.status).toBe('Resolved');

      const archived = archivePatientSafetyAlertRecord({
        alert: resolved.updated!,
        actor: ACTOR_ADMIN,
        archivalReason: 'Historical resolved record moved to archive storage',
        nowIso: '2026-12-12T10:00:00.000Z',
      });
      expect(archived.updated?.status).toBe('Archived');
      // Preserved, never deleted
      expect(archived.updated?.auditHistory.some((e) => e.action === 'Archived')).toBe(true);
    });
  });

  describe('5. Branch Isolation, Role Masking, Patient Portal Scoping, Notifications & Non-PII Governance', () => {
    it('enforces single-branch vs cross-branch visibility and masks clinical details for Receptionists', () => {
      const mainClinicalAlert = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Critical clinical history',
        title: 'Hypertrophic Cardiomyopathy Syncope History',
        description: 'Prior exertion-induced syncope; monitor hemodynamic tolerance.',
        clinicalRationale: 'Avoid vasodilators and aggressive diuresis.',
        severity: 'Critical / STAT',
        source: 'Doctor Verified',
        supportingReference: 'CONS-555',
        branchId: 'branch-main',
        branchVisibility: 'Single Branch',
        verifyImmediately: true,
        existingAlertsCount: 10,
        nowIso: '2026-12-10T08:00:00.000Z',
      }).record!;

      const mobilityAlert = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Fall and mobility risks',
        title: 'Wheelchair assistance required at reception',
        description: 'Provide wheelchair and escort from waiting bay to consultation room.',
        severity: 'Moderate',
        source: 'Clinical Encounter',
        branchId: 'branch-main',
        branchVisibility: 'All Branches',
        verifyImmediately: true,
        existingAlertsCount: 11,
        nowIso: '2026-12-10T08:05:00.000Z',
      }).record!;

      // West branch doctor cannot view Single Branch main alert, can view All Branches mobility alert
      const westAlerts = filterAlertsForActor([mainClinicalAlert, mobilityAlert], ACTOR_DOCTOR_WEST);
      expect(westAlerts.map((a) => a.id)).toEqual([mobilityAlert.id]);

      // Receptionist gets clinical details masked on clinical alert, operational description intact on mobility alert
      const recClinicalMasked = sanitizeAlertForViewer(mainClinicalAlert, ACTOR_RECEPTIONIST);
      expect(recClinicalMasked.description).toContain('Clinical details restricted');
      expect(recClinicalMasked.clinicalRationale).toBeUndefined();
      expect(recClinicalMasked.supportingReference).toBeUndefined();
      expect(canActorAcknowledgeAlert(ACTOR_RECEPTIONIST, mainClinicalAlert).allowed).toBe(false);

      const recMobility = sanitizeAlertForViewer(mobilityAlert, ACTOR_RECEPTIONIST);
      expect(recMobility.description).toBe(mobilityAlert.description);
      expect(canActorAcknowledgeAlert(ACTOR_RECEPTIONIST, mobilityAlert).allowed).toBe(true);

      // Accountant receives empty list and unauthorized dashboard
      expect(filterAlertsForActor([mainClinicalAlert, mobilityAlert], ACTOR_ACCOUNTANT)).toEqual([]);
      const accDash = buildPatientSafetyAlertDashboardSummary({
        alerts: [mainClinicalAlert, mobilityAlert],
        actor: ACTOR_ACCOUNTANT,
        branches: MOCK_BRANCHES,
      });
      expect(accDash.authorized).toBe(false);
    });

    it('restricts Patient Portal strictly to own portal-approved active alerts without clinical rationale or audit history', () => {
      const portalApproved = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Known allergies',
        title: 'Penicillin Allergy',
        description: 'Internal clinical anaphylaxis details.',
        clinicalRationale: 'Internal mast cell tryptase and IgE data.',
        severity: 'Critical / STAT',
        source: 'Doctor Verified',
        supportingReference: 'internal-ref-99',
        branchId: 'branch-main',
        verifyImmediately: true,
        patientPortalApproved: true,
        patientFacingSummary: 'Severe allergy to Penicillin antibiotics. Please inform care teams.',
        existingAlertsCount: 20,
      }).record!;

      const staffOnlyAlert = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: MOCK_PATIENT,
        category: 'Critical clinical history',
        title: 'Internal Staff Alert',
        description: 'Not for portal display.',
        severity: 'High',
        source: 'Doctor Verified',
        branchId: 'branch-main',
        verifyImmediately: true,
        patientPortalApproved: false,
        existingAlertsCount: 21,
      }).record!;

      const otherPatientApproved = createPatientSafetyAlertRecord({
        actor: ACTOR_DOCTOR,
        patient: { id: 'pat-2', patientId: 'SC-2026-1002', name: 'Other', age: 30, gender: 'Female' },
        category: 'Known allergies',
        title: 'Other Patient Allergy',
        description: 'Other details',
        severity: 'High',
        source: 'Doctor Verified',
        branchId: 'branch-main',
        verifyImmediately: true,
        patientPortalApproved: true,
        patientFacingSummary: 'Other summary',
        existingAlertsCount: 22,
      }).record!;

      const portalView = filterAlertsForPatientPortal(
        [portalApproved, staffOnlyAlert, otherPatientApproved],
        MOCK_PATIENT.id
      );

      expect(portalView).toHaveLength(1);
      expect(portalView[0].id).toBe(portalApproved.id);
      expect(portalView[0].description).toBe(portalApproved.patientFacingSummary);
      expect(portalView[0].clinicalRationale).toBeUndefined();
      expect(portalView[0].supportingReference).toBeUndefined();
      expect(portalView[0].auditHistory).toEqual([]);
      expect(portalView[0].acknowledgements).toEqual([]);
      expect(portalView[0].versionHistory).toEqual([]);
    });

    it('generates zero-PII notifications restricted to authorized clinical roles and scrubs patient PII from CSV exports', () => {
      const notif = createPatientSafetyAlertNotification({
        type: 'psa_alert_verified',
        alertId: 'psa_1',
        alertReference: 'PSA-2026-0099',
        category: 'Known allergies',
        severity: 'Critical / STAT',
        recipientRoles: ['Doctor', 'Pharmacist', 'Admin'],
        branchId: 'branch-main',
        createdByUid: ACTOR_DOCTOR.uid,
        dedupKey: 'psa-verified-psa_1-v1',
      });

      expect(notif.category).toBe('patient_safety_alerts');
      expect(notif.title).not.toContain(MOCK_PATIENT.name);
      expect(notif.message).not.toContain(MOCK_PATIENT.name);
      expect(notif.message).not.toContain(MOCK_PATIENT.patientId);
      expect(
        canUserViewNotification(notif, ACTOR_DOCTOR.uid, 'Doctor')
      ).toBe(true);
      expect(
        canUserViewNotification(notif, ACTOR_PHARMACIST.uid, 'Pharmacist')
      ).toBe(true);
      expect(
        canUserViewNotification(notif, ACTOR_ACCOUNTANT.uid, 'Accountant')
      ).toBe(false);
      expect(
        canUserViewNotification(notif, ACTOR_RECEPTIONIST.uid, 'Receptionist')
      ).toBe(false);

      const csv = exportScrubbedPatientSafetyAlertsCsv({
        alerts: INITIAL_PATIENT_SAFETY_ALERTS,
        branches: MOCK_BRANCHES,
      });
      expect(csv).toContain('Alert Reference,Category,Severity,Status');
      expect(csv).toContain('PSA-2026-0001');
      for (const item of INITIAL_PATIENT_SAFETY_ALERTS) {
        expect(csv).not.toContain(item.patientName);
        expect(csv).not.toContain(item.patientCode);
        expect(csv).not.toContain(item.description);
      }
    });
  });
});
