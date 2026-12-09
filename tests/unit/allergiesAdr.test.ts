import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  INGREDIENT_MAPPING_LIMITATION_NOTICE,
  buildAllergyHistoryEntry,
  buildAdrHistoryEntry,
  checkPrescriptionAllergies,
  generateAdrReference,
  generateAllergyReference,
  reviewAdrHelper,
  ruleOutAllergyHelper,
  sanitizeAdrForPatientPortal,
  sanitizeAllergyForPatientPortal,
  updateAllergyStatusHelper,
  validateAdrRecord,
  validateAllergyRecord,
  verifyAllergyHelper,
} from '../../src/lib/allergySafety';
import { canStaffAccessBranch, resolveRecordBranchId } from '../../src/lib/branchIsolation';
import { isRecordOwnedByPatient } from '../../src/lib/patientPortal';
import { DEFAULT_ROLE_PERMISSIONS, hasModulePermission } from '../../src/lib/permissions';
import {
  AdverseDrugReactionRecord,
  PatientAllergyRecord,
  StaffRole,
} from '../../src/types/clinic';

function makeAllergy(overrides: Partial<PatientAllergyRecord> = {}): PatientAllergyRecord {
  return {
    id: 'alg-test-1',
    allergyReference: generateAllergyReference(1),
    patientId: 'pat-doc-1',
    patientCode: 'PAT-001',
    patientName: 'Aarav Kumar',
    substance: 'Penicillin',
    category: 'Medication',
    reportedReaction: 'Urticaria and facial swelling',
    severity: 'Severe',
    source: 'Patient Reported',
    status: 'Patient Reported',
    recordedByUid: 'patient-uid-1',
    recordedByName: 'Aarav Kumar',
    recordedByRole: 'Patient',
    clinicalNotes: 'Internal staff chart note — must not leak to patient portal',
    branchId: 'branch-main',
    history: [
      buildAllergyHistoryEntry(
        'Created',
        undefined,
        'Patient Reported',
        { uid: 'patient-uid-1', name: 'Aarav Kumar', role: 'Patient' },
        'Submitted via Patient Portal',
        { clinicalNotes: 'Internal screening comment' }
      ),
    ],
    createdAt: '2026-06-01T09:00:00Z',
    createdByUid: 'patient-uid-1',
    updatedAt: '2026-06-01T09:00:00Z',
    updatedByUid: 'patient-uid-1',
    ...overrides,
  };
}

function makeAdr(overrides: Partial<AdverseDrugReactionRecord> = {}): AdverseDrugReactionRecord {
  return {
    id: 'adr-test-1',
    adrReference: generateAdrReference(1),
    patientId: 'pat-doc-1',
    patientCode: 'PAT-001',
    patientName: 'Aarav Kumar',
    suspectedMedicine: 'Amoxicillin 500mg',
    suspectedBatchNumber: 'AMX-26-09A',
    prescriptionId: 'cons-101',
    dispensingId: 'disp-201',
    reactionDescription: 'Generalized pruritic maculopapular rash within 2 hours of dose',
    reactionType: 'Type B (Idiosyncratic / Allergic)',
    severity: 'Moderate',
    reportedOnsetDate: '2026-06-02',
    resolutionStatus: 'Reported',
    reportingSource: 'Pharmacist',
    reportedByUid: 'pharm-1',
    reportedByName: 'Riya Sharma (Pharmacist)',
    reportedByRole: 'Pharmacist',
    clinicalNotes: 'Internal pharmacist pharmacovigilance follow-up note',
    convertedToVerifiedAllergy: false,
    branchId: 'branch-main',
    history: [
      buildAdrHistoryEntry(
        'Reported',
        undefined,
        'Reported',
        { uid: 'pharm-1', name: 'Riya Sharma', role: 'Pharmacist' },
        'Suspected reaction reported after dispensing batch AMX-26-09A',
        'Internal investigation note'
      ),
    ],
    createdAt: '2026-06-02T11:30:00Z',
    createdByUid: 'pharm-1',
    updatedAt: '2026-06-02T11:30:00Z',
    updatedByUid: 'pharm-1',
    ...overrides,
  };
}

describe('Phase 45 — Patient Allergies & Adverse Drug Reaction (ADR) Management', () => {
  it('validates structured allergy and ADR records and rejects incomplete submissions', () => {
    const validAlg = validateAllergyRecord(makeAllergy());
    expect(validAlg.valid).toBe(true);
    expect(validAlg.errors).toEqual([]);

    const invalidAlg = validateAllergyRecord({
      patientId: '',
      patientName: '',
      substance: 'A',
      reportedReaction: '',
    });
    expect(invalidAlg.valid).toBe(false);
    expect(invalidAlg.errors.length).toBeGreaterThanOrEqual(4);

    const validAdr = validateAdrRecord(makeAdr());
    expect(validAdr.valid).toBe(true);

    const invalidAdr = validateAdrRecord({
      patientId: '',
      suspectedMedicine: 'X',
      reactionDescription: 'ok',
    });
    expect(invalidAdr.valid).toBe(false);
    expect(invalidAdr.errors.length).toBeGreaterThanOrEqual(4);
  });

  it('keeps patient-reported allergies unverified and restricts verification/rule-out strictly to Doctors', () => {
    const reported = makeAllergy({ status: 'Patient Reported' });
    expect(reported.status).toBe('Patient Reported');
    expect(reported.verifiedByDoctorUid).toBeUndefined();

    const nonDoctors: StaffRole[] = ['Pharmacist', 'Receptionist', 'Admin', 'Accountant'];
    for (const role of nonDoctors) {
      const verifyAttempt = verifyAllergyHelper(
        reported,
        { uid: `uid-${role}`, name: `${role} User`, role },
        'Attempted clinical verification'
      );
      expect(verifyAttempt.error).toMatch(/Doctor authorization required/i);
      expect(verifyAttempt.allergy.status).toBe('Patient Reported');

      const ruleOutAttempt = ruleOutAllergyHelper(
        reported,
        { uid: `uid-${role}`, name: `${role} User`, role },
        'Attempted rule out'
      );
      expect(ruleOutAttempt.error).toMatch(/Doctor authorization required/i);
      expect(ruleOutAttempt.allergy.status).toBe('Patient Reported');
    }

    // Pharmacist & Receptionist also cannot change status via updateAllergyStatusHelper
    const pharmStatusAttempt = updateAllergyStatusHelper(
      reported,
      { uid: 'pharm-1', name: 'Pharmacist', role: 'Pharmacist' },
      'Resolved or Inactive',
      'Trying to resolve'
    );
    expect(pharmStatusAttempt.error).toMatch(/Clinical authorization required/i);
  });

  it('preserves append-only history audit trail when a Doctor verifies, rules out, or updates allergy status', () => {
    const reported = makeAllergy({ status: 'Patient Reported' });
    const doctor = { uid: 'doc-1', name: 'Ananya Verma', role: 'Doctor' as const };

    const missingAssessment = verifyAllergyHelper(reported, doctor, 'ok');
    expect(missingAssessment.error).toMatch(/documented clinical assessment/i);

    const verifiedRes = verifyAllergyHelper(
      reported,
      doctor,
      'Confirmed IgE-mediated urticaria history on chart review',
      'Severe'
    );
    expect(verifiedRes.error).toBeUndefined();
    expect(verifiedRes.allergy.status).toBe('Doctor Verified');
    expect(verifiedRes.allergy.verifiedByDoctorUid).toBe('doc-1');
    expect(verifiedRes.allergy.verifiedByDoctorName).toBe('Dr. Ananya Verma');
    expect(verifiedRes.allergy.history).toHaveLength(2);
    expect(verifiedRes.allergy.history[1].previousStatus).toBe('Patient Reported');
    expect(verifiedRes.allergy.history[1].newStatus).toBe('Doctor Verified');
    expect(verifiedRes.allergy.history[1].performedByUid).toBe('doc-1');

    const ruledOutRes = ruleOutAllergyHelper(
      verifiedRes.allergy,
      doctor,
      'Oral challenge tolerated without reaction at specialist clinic'
    );
    expect(ruledOutRes.error).toBeUndefined();
    expect(ruledOutRes.allergy.status).toBe('Ruled Out');
    expect(ruledOutRes.allergy.history).toHaveLength(3);
    expect(ruledOutRes.allergy.history[2].previousStatus).toBe('Doctor Verified');
    expect(ruledOutRes.allergy.history[2].newStatus).toBe('Ruled Out');
  });

  it('enforces ADR clinical review without auto-converting ADRs unless explicitly Doctor-confirmed', () => {
    const adr = makeAdr();
    const pharmAttempt = reviewAdrHelper(
      adr,
      { uid: 'pharm-1', name: 'Riya', role: 'Pharmacist' },
      {
        status: 'Confirmed',
        causality: 'Probable',
        clinicalNotes: 'Pharmacist trying to confirm',
        convertToVerifiedAllergy: true,
      }
    );
    expect(pharmAttempt.error).toMatch(/Doctor authorization required/i);
    expect(pharmAttempt.newAllergy).toBeUndefined();

    const doctor = { uid: 'doc-1', name: 'Dr. Ananya Verma', role: 'Doctor' as const };

    // Review WITHOUT conversion -> convertedToVerifiedAllergy must remain false and no allergy created
    const underReview = reviewAdrHelper(adr, doctor, {
      status: 'Under Review',
      causality: 'Possible',
      clinicalNotes: 'Monitoring rash resolution and reviewing concurrent meds',
      convertToVerifiedAllergy: true, // ignored unless status === 'Confirmed'
    });
    expect(underReview.error).toBeUndefined();
    expect(underReview.adr.resolutionStatus).toBe('Under Review');
    expect(underReview.adr.convertedToVerifiedAllergy).toBe(false);
    expect(underReview.newAllergy).toBeUndefined();

    // Confirmed WITH explicit convertToVerifiedAllergy -> creates linked Doctor Verified allergy
    const confirmed = reviewAdrHelper(underReview.adr, doctor, {
      status: 'Confirmed',
      causality: 'Probable',
      clinicalNotes: 'Confirmed beta-lactam hypersensitivity following dose challenge evaluation',
      convertToVerifiedAllergy: true,
      allergySeverity: 'Severe',
    });
    expect(confirmed.error).toBeUndefined();
    expect(confirmed.adr.resolutionStatus).toBe('Confirmed');
    expect(confirmed.adr.convertedToVerifiedAllergy).toBe(true);
    expect(confirmed.adr.linkedAllergyId).toBe(confirmed.newAllergy?.id);
    expect(confirmed.newAllergy?.status).toBe('Doctor Verified');
    expect(confirmed.newAllergy?.severity).toBe('Severe');
    expect(confirmed.newAllergy?.substance).toBe('Amoxicillin 500mg');
    expect(confirmed.adr.history).toHaveLength(3);
  });

  it('detects exact matches, brand-to-ingredient mappings, and cross-reactive drug classes while distinguishing verified vs unverified and surfacing limitations notice', () => {
    const allergies: PatientAllergyRecord[] = [
      makeAllergy({
        id: 'alg-pen',
        allergyReference: 'ALG-2026-0001',
        substance: 'Penicillin',
        severity: 'Severe',
        status: 'Doctor Verified',
      }),
      makeAllergy({
        id: 'alg-asp',
        allergyReference: 'ALG-2026-0002',
        substance: 'Aspirin',
        severity: 'Moderate',
        status: 'Patient Reported',
      }),
      makeAllergy({
        id: 'alg-ruled',
        allergyReference: 'ALG-2026-0003',
        substance: 'Paracetamol',
        severity: 'Mild',
        status: 'Ruled Out',
      }),
      makeAllergy({
        id: 'alg-inact',
        allergyReference: 'ALG-2026-0004',
        substance: 'Azithromycin',
        severity: 'Mild',
        status: 'Resolved or Inactive',
      }),
    ];

    const check = checkPrescriptionAllergies(
      [
        { name: 'Augmentin 625 Duo' }, // Brand -> Amoxicillin/Beta-Lactam Penicillin (Doctor Verified -> CRITICAL)
        { name: 'Cefixime 200mg' },    // Cross-reactive Cephalosporin <-> Penicillin (Doctor Verified -> CRITICAL)
        { name: 'Ibuprofen 400mg' },   // Cross-reactive NSAID <-> Aspirin (Patient Reported -> WARNING)
        { name: 'Dolo 650' },          // Paracetamol was Ruled Out -> must NOT warn
        { name: 'Azithral 500' },      // Azithromycin is Resolved or Inactive -> must NOT warn
      ],
      allergies
    );

    expect(check.hasWarnings).toBe(true);
    expect(check.hasCriticalWarnings).toBe(true);
    expect(check.ingredientMappingLimitationsNotice).toBe(INGREDIENT_MAPPING_LIMITATION_NOTICE);
    expect(check.warnings).toHaveLength(3);

    const augmentinWarn = check.warnings.find((w) => w.medicineName === 'Augmentin 625 Duo');
    expect(augmentinWarn?.warningLevel).toBe('CRITICAL_DOCTOR_VERIFIED');
    expect(augmentinWarn?.matchType).toBe('Ingredient / Class Match');
    expect(augmentinWarn?.isDoctorVerified).toBe(true);

    const cefiximeWarn = check.warnings.find((w) => w.medicineName === 'Cefixime 200mg');
    expect(cefiximeWarn?.warningLevel).toBe('CRITICAL_DOCTOR_VERIFIED');
    expect(cefiximeWarn?.matchedIngredient).toMatch(/Cross-reactive with Cephalosporin/i);

    const ibuprofenWarn = check.warnings.find((w) => w.medicineName === 'Ibuprofen 400mg');
    expect(ibuprofenWarn?.warningLevel).toBe('WARNING_PATIENT_REPORTED');
    expect(ibuprofenWarn?.isDoctorVerified).toBe(false);
  });

  it('strips internal clinical notes for Patient Portal and enforces patient ownership isolation', () => {
    const internalAllergy = makeAllergy({
      clinicalNotes: 'Sensitive physician note: possible malingering vs psychogenic itch',
      ruledOutReason: 'Internal diagnostic reasoning',
    });
    const portalAllergy = sanitizeAllergyForPatientPortal(internalAllergy);
    expect(portalAllergy.clinicalNotes).toBeUndefined();
    expect(portalAllergy.ruledOutReason).toBeUndefined();
    expect(portalAllergy.history[0].clinicalNotes).toBeUndefined();
    expect(portalAllergy.substance).toBe('Penicillin');

    const internalAdr = makeAdr({
      clinicalNotes: 'Internal staff investigation note on batch handling',
    });
    const portalAdr = sanitizeAdrForPatientPortal(internalAdr);
    expect(portalAdr.clinicalNotes).toBeUndefined();
    expect(portalAdr.history[0].clinicalNotes).toBeUndefined();
    expect(portalAdr.suspectedMedicine).toBe('Amoxicillin 500mg');

    // Cross-patient ownership check
    expect(isRecordOwnedByPatient('pat-doc-1', 'pat-doc-1', 'PAT-001')).toBe(true);
    expect(isRecordOwnedByPatient('pat-doc-2', 'pat-doc-1', 'PAT-001')).toBe(false);
  });

  it('enforces RBAC role permissions and branch isolation on allergy and ADR records', () => {
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Doctor', 'allergiesAdr', 'approve')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'allergiesAdr', 'approve')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'allergiesAdr', 'edit')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Pharmacist', 'allergiesAdr', 'create')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'allergiesAdr', 'create')).toBe(true);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Receptionist', 'allergiesAdr', 'approve')).toBe(false);
    expect(hasModulePermission(DEFAULT_ROLE_PERMISSIONS, 'Accountant', 'allergiesAdr', 'view')).toBe(false);

    const branchADoc = { role: 'Doctor' as const, branchId: 'branch-north' };
    const mainAllergy = makeAllergy({ branchId: 'branch-main' });
    expect(canStaffAccessBranch(branchADoc, resolveRecordBranchId(mainAllergy.branchId))).toBe(false);
    expect(canStaffAccessBranch({ role: 'Doctor', branchId: 'branch-main' }, resolveRecordBranchId(mainAllergy.branchId))).toBe(true);
  });

  it('contains hardened Firestore security rules for patientAllergies and adverseDrugReactions', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain('match /patientAllergies/{allergyId}');
    expect(rules).toContain('match /adverseDrugReactions/{adrId}');
    expect(rules).toContain('function isValidPatientAllergy(data)');
    expect(rules).toContain('function isValidAdverseDrugReaction(data)');
    // Ensure Doctor-only clinical verification & rule-out enforcement exists in rules
    expect(rules).toContain("(!(incoming().status in ['Doctor Verified', 'Ruled Out']) || isDoctorRoleOnly())");
    // Ensure ADR conversion requires Confirmed status and Doctor-only updates
    expect(rules).toContain("(!(incoming().convertedToVerifiedAllergy == true) || incoming().resolutionStatus == 'Confirmed')");
  });
});
