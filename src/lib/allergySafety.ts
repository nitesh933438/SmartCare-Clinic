import {
  PatientAllergyRecord,
  AllergyCategory,
  AllergySeverity,
  AllergyVerificationStatus,
  AllergyInfoSource,
  AllergyHistoryEntry,
  AdverseDrugReactionRecord,
  AdrSeverity,
  AdrResolutionStatus,
  AdrReactionType,
  AdrReportingSource,
  AdrHistoryEntry,
  PrescriptionAllergyWarning,
  AllergyCheckResult,
  AllergyWarningAcknowledgement,
  StaffRole,
} from '../types/clinic';

/**
 * Common pharmaceutical ingredient & class cross-reactivity mapping dictionary.
 * Maps known substances and brand names to their pharmacological class and active generic ingredients.
 */
export const PHARMACOLOGICAL_INGREDIENT_MAPPINGS: Record<
  string,
  {
    genericClass: string;
    activeIngredients: string[];
    crossReactiveClasses: string[];
    clinicalRiskNotice?: string;
  }
> = {
  // Penicillins & Beta-Lactams
  penicillin: {
    genericClass: 'Beta-Lactam Penicillin',
    activeIngredients: ['penicillin', 'benzylpenicillin', 'penicillin v', 'procaine penicillin'],
    crossReactiveClasses: ['Cephalosporin'],
    clinicalRiskNotice: 'High risk of cross-reactivity with amino-penicillins (Amoxicillin/Ampicillin) and partial cross-reactivity with early-generation Cephalosporins (~3-5%).',
  },
  amoxicillin: {
    genericClass: 'Beta-Lactam Penicillin',
    activeIngredients: ['amoxicillin', 'amoxicillin-clavulanate', 'augmentin', 'moxikind', 'amoxil'],
    crossReactiveClasses: ['Penicillin', 'Cephalosporin'],
    clinicalRiskNotice: 'Cross-reactive with all penicillin derivatives and beta-lactam antibiotics.',
  },
  ampicillin: {
    genericClass: 'Beta-Lactam Penicillin',
    activeIngredients: ['ampicillin', 'ampicillin-sulbactam', 'unasyn'],
    crossReactiveClasses: ['Penicillin', 'Cephalosporin'],
    clinicalRiskNotice: 'Cross-reactive with amoxicillin and penicillin class.',
  },
  augmentin: {
    genericClass: 'Beta-Lactam Penicillin',
    activeIngredients: ['amoxicillin', 'clavulanic acid', 'amoxicillin-clavulanate'],
    crossReactiveClasses: ['Penicillin', 'Cephalosporin'],
  },

  // Cephalosporins
  cephalosporin: {
    genericClass: 'Cephalosporin',
    activeIngredients: ['cephalexin', 'cefuroxime', 'cefixime', 'ceftriaxone', 'cefpodoxime', 'cefotaxime', 'cefepime'],
    crossReactiveClasses: ['Beta-Lactam Penicillin'],
    clinicalRiskNotice: 'Shares beta-lactam ring with penicillins. Risk is highest with 1st generation cephalosporins possessing similar R1 side chains.',
  },
  ceftriaxone: {
    genericClass: 'Cephalosporin',
    activeIngredients: ['ceftriaxone', 'monocef', 'rocephin'],
    crossReactiveClasses: ['Cephalosporin', 'Beta-Lactam Penicillin'],
  },
  cefixime: {
    genericClass: 'Cephalosporin',
    activeIngredients: ['cefixime', 'zifi', 'suprax'],
    crossReactiveClasses: ['Cephalosporin', 'Beta-Lactam Penicillin'],
  },
  cephalexin: {
    genericClass: 'Cephalosporin',
    activeIngredients: ['cephalexin', 'keflex', 'phexin'],
    crossReactiveClasses: ['Cephalosporin', 'Beta-Lactam Penicillin'],
  },

  // NSAIDs & Salicylates
  aspirin: {
    genericClass: 'NSAID / Salicylate',
    activeIngredients: ['aspirin', 'acetylsalicylic acid', 'ecosprin', 'disprin'],
    crossReactiveClasses: ['NSAID'],
    clinicalRiskNotice: 'Aspirin-exacerbated respiratory disease (AERD) / Samter triad risk. Non-selective COX inhibitors may trigger bronchospasm or severe urticaria.',
  },
  ibuprofen: {
    genericClass: 'NSAID',
    activeIngredients: ['ibuprofen', 'brufen', 'combiflam', 'advil', 'motrin'],
    crossReactiveClasses: ['NSAID', 'NSAID / Salicylate'],
    clinicalRiskNotice: 'Cross-reactive with other NSAIDs (Diclofenac, Naproxen, Aceclofenac) due to COX-1 inhibition.',
  },
  diclofenac: {
    genericClass: 'NSAID',
    activeIngredients: ['diclofenac', 'voveran', 'voltaren'],
    crossReactiveClasses: ['NSAID', 'NSAID / Salicylate'],
  },
  aceclofenac: {
    genericClass: 'NSAID',
    activeIngredients: ['aceclofenac', 'zerodol', 'hifenac'],
    crossReactiveClasses: ['NSAID', 'NSAID / Salicylate'],
  },
  naproxen: {
    genericClass: 'NSAID',
    activeIngredients: ['naproxen', 'naprosyn', 'aleve'],
    crossReactiveClasses: ['NSAID', 'NSAID / Salicylate'],
  },
  paracetamol: {
    genericClass: 'Analgesic / Antipyretic',
    activeIngredients: ['paracetamol', 'acetaminophen', 'dolo', 'crocin', 'calpol', 'tylenol'],
    crossReactiveClasses: [],
    clinicalRiskNotice: 'Generally tolerated by aspirin-sensitive patients at doses under 1000mg, but monitor for high-dose cross-reactivity.',
  },

  // Sulfonamides
  sulfa: {
    genericClass: 'Sulfonamide',
    activeIngredients: ['sulfamethoxazole', 'bactrim', 'septra', 'cotrimoxazole', 'sulfasalazine', 'dapsone'],
    crossReactiveClasses: ['Sulfonamide Antimicrobial'],
    clinicalRiskNotice: 'Risk of severe cutaneous adverse reactions (SCAR), Stevens-Johnson syndrome (SJS), and toxic epidermal necrolysis (TEN).',
  },
  sulfamethoxazole: {
    genericClass: 'Sulfonamide',
    activeIngredients: ['sulfamethoxazole', 'trimethoprim-sulfamethoxazole', 'bactrim', 'septra'],
    crossReactiveClasses: ['Sulfonamide'],
  },

  // Fluoroquinolones
  ciprofloxacin: {
    genericClass: 'Fluoroquinolone',
    activeIngredients: ['ciprofloxacin', 'ciplox', 'cipro'],
    crossReactiveClasses: ['Fluoroquinolone'],
    clinicalRiskNotice: 'Class-wide cross-reactivity among fluoroquinolones (Levofloxacin, Ofloxacin, Moxifloxacin).',
  },
  levofloxacin: {
    genericClass: 'Fluoroquinolone',
    activeIngredients: ['levofloxacin', 'levoquin', 'l-cin'],
    crossReactiveClasses: ['Fluoroquinolone'],
  },

  // Macrolides
  azithromycin: {
    genericClass: 'Macrolide',
    activeIngredients: ['azithromycin', 'azithral', 'zithromax'],
    crossReactiveClasses: ['Macrolide'],
  },
  erythromycin: {
    genericClass: 'Macrolide',
    activeIngredients: ['erythromycin', 'erythrocin'],
    crossReactiveClasses: ['Macrolide'],
  },

  // Statins
  atorvastatin: {
    genericClass: 'HMG-CoA Reductase Inhibitor (Statin)',
    activeIngredients: ['atorvastatin', 'atorva', 'lipitor'],
    crossReactiveClasses: ['Statin'],
    clinicalRiskNotice: 'Risk of myopathy / rhabdomyolysis or severe transaminitis.',
  },

  // ACE Inhibitors
  enalapril: {
    genericClass: 'ACE Inhibitor',
    activeIngredients: ['enalapril', 'envas', 'vasotec'],
    crossReactiveClasses: ['ACE Inhibitor'],
    clinicalRiskNotice: 'Bradykinin-mediated angioedema risk. Complete class cross-reactivity across all ACE inhibitors.',
  },
  ramipril: {
    genericClass: 'ACE Inhibitor',
    activeIngredients: ['ramipril', 'cardace', 'altace'],
    crossReactiveClasses: ['ACE Inhibitor'],
    clinicalRiskNotice: 'Bradykinin-mediated angioedema risk.',
  },
};

export const INGREDIENT_MAPPING_LIMITATION_NOTICE =
  'Active ingredient mapping is rule-based and may not cover all multi-ingredient or non-standard brand formulations. Doctor clinical judgment required.';

export function generateAllergyReference(sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(Math.max(1, sequenceNumber)).padStart(4, '0');
  return `ALG-${year}-${padded}`;
}

export function generateAdrReference(sequenceNumber: number): string {
  const year = new Date().getFullYear();
  const padded = String(Math.max(1, sequenceNumber)).padStart(4, '0');
  return `ADR-${year}-${padded}`;
}

export function buildAllergyHistoryEntry(
  action: AllergyHistoryEntry['action'],
  fromStatus: AllergyVerificationStatus | undefined,
  toStatus: AllergyVerificationStatus,
  actor: { uid: string; name: string; role: StaffRole | 'Patient' },
  reason: string,
  extra?: {
    previousSeverity?: AllergySeverity;
    newSeverity?: AllergySeverity;
    clinicalNotes?: string;
  }
): AllergyHistoryEntry {
  return {
    id: `alg-hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    action,
    previousStatus: fromStatus,
    newStatus: toStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: new Date().toISOString(),
    reason: reason.trim(),
    previousSeverity: extra?.previousSeverity,
    newSeverity: extra?.newSeverity,
    clinicalNotes: extra?.clinicalNotes?.trim(),
  };
}

export function buildAdrHistoryEntry(
  action: AdrHistoryEntry['action'],
  fromStatus: AdrResolutionStatus | undefined,
  toStatus: AdrResolutionStatus,
  actor: { uid: string; name: string; role: StaffRole | 'Patient' },
  reason: string,
  clinicalNotes?: string
): AdrHistoryEntry {
  return {
    id: `adr-hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    action,
    previousStatus: fromStatus,
    newStatus: toStatus,
    performedByUid: actor.uid,
    performedByName: actor.name,
    performedByRole: actor.role,
    performedAt: new Date().toISOString(),
    reason: reason.trim(),
    clinicalNotes: clinicalNotes?.trim(),
  };
}

export function validateAllergyRecord(
  record: Partial<PatientAllergyRecord>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!record.patientId?.trim()) {
    errors.push('Permanent Patient ID is required.');
  }
  if (!record.patientName?.trim()) {
    errors.push('Patient name is required.');
  }
  if (!record.substance?.trim() || record.substance.trim().length < 2) {
    errors.push('Allergy substance or medicine name is required (min 2 characters).');
  }
  if (!record.category) {
    errors.push('Allergy category is required (Medication, Food, Environmental, etc.).');
  }
  if (!record.reportedReaction?.trim() || record.reportedReaction.trim().length < 2) {
    errors.push('Reported reaction description is required (e.g. Urticaria, Anaphylaxis, Rash).');
  }
  if (!record.severity) {
    errors.push('Severity classification is required.');
  }
  if (!record.status) {
    errors.push('Verification status is required.');
  }
  if (!record.recordedByUid?.trim()) {
    errors.push('Recorded by UID is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateAdrRecord(
  record: Partial<AdverseDrugReactionRecord>
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!record.patientId?.trim()) {
    errors.push('Permanent Patient ID is required.');
  }
  if (!record.patientName?.trim()) {
    errors.push('Patient name is required.');
  }
  if (!record.suspectedMedicine?.trim() || record.suspectedMedicine.trim().length < 2) {
    errors.push('Suspected medicine name is required.');
  }
  if (!record.reactionDescription?.trim() || record.reactionDescription.trim().length < 3) {
    errors.push('Reaction description must be at least 3 characters.');
  }
  if (!record.severity) {
    errors.push('Reaction severity is required.');
  }
  if (!record.reportedOnsetDate?.trim()) {
    errors.push('Reported onset date is required.');
  }
  if (!record.resolutionStatus) {
    errors.push('Resolution status is required.');
  }
  if (!record.reportedByUid?.trim()) {
    errors.push('Reporter UID is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Normalizes text for matching by lowercasing and trimming punctuation
 */
function normalizeSubstance(val: string): string {
  return (val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .trim();
}

/**
 * Checks a proposed medicine list against a patient's active allergy records.
 * Uses exact text matching and pharmacological ingredient / class mappings.
 */
export function checkPrescriptionAllergies(
  prescribedMedicines: { name: string }[],
  activeAllergies: PatientAllergyRecord[]
): AllergyCheckResult {
  const warnings: PrescriptionAllergyWarning[] = [];

  // Filter out allergies that have been ruled out or resolved
  const relevantAllergies = activeAllergies.filter(
    (a) => a.status !== 'Ruled Out' && a.status !== 'Resolved or Inactive'
  );

  for (const med of prescribedMedicines) {
    const medNorm = normalizeSubstance(med.name);
    if (!medNorm) continue;

    for (const alg of relevantAllergies) {
      const algNorm = normalizeSubstance(alg.substance);
      if (!algNorm) continue;

      let matched = false;
      let matchType: 'Exact Substance' | 'Ingredient / Class Match' = 'Exact Substance';
      let matchedIngredient: string | undefined = undefined;

      // 1. Direct or substring match
      if (medNorm.includes(algNorm) || algNorm.includes(medNorm)) {
        matched = true;
        matchType = 'Exact Substance';
      }

      // 2. Pharmacological ingredient & class cross-matching
      if (!matched) {
        const entries = Object.entries(PHARMACOLOGICAL_INGREDIENT_MAPPINGS);
        const matchesMap = (textNorm: string, key: string, map: { activeIngredients: string[] }) =>
          textNorm.includes(normalizeSubstance(key)) ||
          map.activeIngredients.some((i) => textNorm.includes(normalizeSubstance(i)));

        const algMatchedMaps = entries
          .filter(([key, map]) => matchesMap(algNorm, key, map))
          .map(([, map]) => map);
        const medMatchedMaps = entries
          .filter(([key, map]) => matchesMap(medNorm, key, map))
          .map(([, map]) => map);

        // 2a. Same active ingredient dictionary entry or same generic pharmacological class
        for (const algMap of algMatchedMaps) {
          for (const medMap of medMatchedMaps) {
            if (normalizeSubstance(algMap.genericClass) === normalizeSubstance(medMap.genericClass)) {
              matched = true;
              matchType = 'Ingredient / Class Match';
              matchedIngredient = algMap.genericClass;
              break;
            }
          }
          if (matched) break;
        }

        // 2b. Cross-reactive pharmacological classes (e.g. Penicillin allergy vs Cefixime/Cephalosporin, Aspirin vs Ibuprofen/NSAID)
        if (!matched) {
          for (const algMap of algMatchedMaps) {
            for (const crossClass of algMap.crossReactiveClasses) {
              const crossNorm = normalizeSubstance(crossClass);
              const directMedClassMatch = medNorm.includes(crossNorm);
              const mappedMedClassMatch = medMatchedMaps.some(
                (medMap) =>
                  normalizeSubstance(medMap.genericClass) === crossNorm ||
                  normalizeSubstance(medMap.genericClass).includes(crossNorm) ||
                  crossNorm.includes(normalizeSubstance(medMap.genericClass))
              );
              if (directMedClassMatch || mappedMedClassMatch) {
                matched = true;
                matchType = 'Ingredient / Class Match';
                matchedIngredient = `${algMap.genericClass} (Cross-reactive with ${crossClass})`;
                break;
              }
            }
            if (matched) break;
          }
        }
      }

      if (matched) {
        const isDocVerified = alg.status === 'Doctor Verified';
        let warningLevel: PrescriptionAllergyWarning['warningLevel'] = 'CAUTION_UNCONFIRMED';
        if (isDocVerified) {
          warningLevel = 'CRITICAL_DOCTOR_VERIFIED';
        } else if (alg.status === 'Patient Reported' || alg.status === 'Pending Doctor Review') {
          warningLevel = 'WARNING_PATIENT_REPORTED';
        }

        warnings.push({
          medicineName: med.name,
          matchedSubstance: alg.substance,
          matchedIngredient,
          matchType,
          allergyRecordId: alg.id,
          allergyReference: alg.allergyReference,
          verificationStatus: alg.status,
          severity: alg.severity,
          reportedReaction: alg.reportedReaction,
          isDoctorVerified: isDocVerified,
          warningLevel,
        });
      }
    }
  }

  const hasCriticalWarnings = warnings.some((w) => w.warningLevel === 'CRITICAL_DOCTOR_VERIFIED');

  return {
    hasWarnings: warnings.length > 0,
    hasCriticalWarnings,
    warnings,
    ingredientMappingLimitationsNotice: INGREDIENT_MAPPING_LIMITATION_NOTICE,
  };
}

/**
 * Clinical Verification Helper: Only licensed Doctors can verify an allergy.
 */
export function verifyAllergyHelper(
  allergy: PatientAllergyRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  clinicalAssessment: string,
  newSeverity?: AllergySeverity
): { allergy: PatientAllergyRecord; error?: string } {
  if (doctor.role !== 'Doctor') {
    return {
      allergy,
      error: 'Doctor authorization required. Only a verified physician can clinically verify patient allergies.',
    };
  }

  const cleanAssessment = (clinicalAssessment || '').trim();
  if (cleanAssessment.length < 5) {
    return {
      allergy,
      error: 'A documented clinical assessment (min 5 characters) is required for verification.',
    };
  }

  const now = new Date().toISOString();
  const doctorDisplayName = doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`;
  const effectiveSeverity = newSeverity || allergy.severity;

  const updated: PatientAllergyRecord = {
    ...allergy,
    status: 'Doctor Verified',
    severity: effectiveSeverity,
    verifiedByDoctorUid: doctor.uid,
    verifiedByDoctorName: doctorDisplayName,
    verifiedAt: now,
    clinicalAssessment: cleanAssessment,
    ruledOutReason: undefined,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...allergy.history,
      buildAllergyHistoryEntry(
        'Doctor Verified',
        allergy.status,
        'Doctor Verified',
        { ...doctor, name: doctorDisplayName },
        cleanAssessment,
        {
          previousSeverity: allergy.severity,
          newSeverity: effectiveSeverity,
          clinicalNotes: `Clinically verified by ${doctorDisplayName}: ${cleanAssessment}`,
        }
      ),
    ],
  };

  return { allergy: updated };
}

/**
 * Clinical Rule-Out Helper: Only licensed Doctors can rule out an allergy.
 */
export function ruleOutAllergyHelper(
  allergy: PatientAllergyRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  ruledOutReason: string
): { allergy: PatientAllergyRecord; error?: string } {
  if (doctor.role !== 'Doctor') {
    return {
      allergy,
      error: 'Doctor authorization required. Only a physician can rule out an allergy.',
    };
  }

  const cleanReason = (ruledOutReason || '').trim();
  if (cleanReason.length < 5) {
    return {
      allergy,
      error: 'A documented clinical reason (min 5 characters) is required to rule out an allergy.',
    };
  }

  const now = new Date().toISOString();
  const doctorDisplayName = doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`;

  const updated: PatientAllergyRecord = {
    ...allergy,
    status: 'Ruled Out',
    ruledOutReason: cleanReason,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...allergy.history,
      buildAllergyHistoryEntry(
        'Ruled Out',
        allergy.status,
        'Ruled Out',
        { ...doctor, name: doctorDisplayName },
        cleanReason,
        {
          clinicalNotes: `Allergy ruled out by ${doctorDisplayName}. Reason: ${cleanReason}`,
        }
      ),
    ],
  };

  return { allergy: updated };
}

/**
 * General status update helper (e.g. Unconfirmed, Resolved or Inactive)
 */
export function updateAllergyStatusHelper(
  allergy: PatientAllergyRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  newStatus: AllergyVerificationStatus,
  reason: string
): { allergy: PatientAllergyRecord; error?: string } {
  if (doctor.role !== 'Doctor' && doctor.role !== 'Admin') {
    return {
      allergy,
      error: 'Clinical authorization required to change allergy status.',
    };
  }

  const cleanReason = (reason || '').trim();
  if (cleanReason.length < 3) {
    return {
      allergy,
      error: 'Reason is required for status change (min 3 characters).',
    };
  }

  const now = new Date().toISOString();
  const actorDisplayName = doctor.name.startsWith('Dr.') || doctor.role !== 'Doctor' ? doctor.name : `Dr. ${doctor.name}`;

  const updated: PatientAllergyRecord = {
    ...allergy,
    status: newStatus,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...allergy.history,
      buildAllergyHistoryEntry(
        'Status Changed',
        allergy.status,
        newStatus,
        { ...doctor, name: actorDisplayName },
        cleanReason
      ),
    ],
  };

  return { allergy: updated };
}

/**
 * ADR Review Helper: Doctor reviews, assesses causality, and optionally links to verified allergy.
 */
export function reviewAdrHelper(
  adr: AdverseDrugReactionRecord,
  doctor: { uid: string; name: string; role: StaffRole },
  decision: {
    status: AdrResolutionStatus;
    causality: 'Certain' | 'Probable' | 'Possible' | 'Unlikely' | 'Unclassifiable';
    clinicalNotes: string;
    convertToVerifiedAllergy?: boolean;
    allergySeverity?: AllergySeverity;
  }
): { adr: AdverseDrugReactionRecord; newAllergy?: PatientAllergyRecord; error?: string } {
  if (doctor.role !== 'Doctor') {
    return {
      adr,
      error: 'Doctor authorization required. Only an authorized doctor can confirm or close ADR reports.',
    };
  }

  const cleanNotes = (decision.clinicalNotes || '').trim();
  if (cleanNotes.length < 5) {
    return {
      adr,
      error: 'Clinical assessment notes (min 5 characters) are required for ADR review.',
    };
  }

  const now = new Date().toISOString();
  const doctorDisplayName = doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`;

  let newAllergy: PatientAllergyRecord | undefined = undefined;
  if (decision.convertToVerifiedAllergy && decision.status === 'Confirmed') {
    newAllergy = {
      id: `alg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      allergyReference: generateAllergyReference(Math.floor(Date.now() / 1000) % 9000 + 1000),
      patientId: adr.patientId,
      patientCode: adr.patientCode,
      patientName: adr.patientName,
      substance: adr.suspectedMedicine,
      category: 'Medication',
      reportedReaction: adr.reactionDescription,
      severity: (decision.allergySeverity || (adr.severity === 'Severe' || adr.severity === 'Life-Threatening' ? 'Severe' : 'Moderate')),
      dateFirstReported: adr.reportedOnsetDate,
      source: 'Clinical Observation',
      status: 'Doctor Verified',
      verifiedByDoctorUid: doctor.uid,
      verifiedByDoctorName: doctorDisplayName,
      verifiedAt: now,
      clinicalAssessment: `Converted from confirmed Adverse Drug Reaction (${adr.adrReference}). Causality: ${decision.causality}. Notes: ${cleanNotes}`,
      recordedByUid: doctor.uid,
      recordedByName: doctorDisplayName,
      recordedByRole: doctor.role,
      clinicalNotes: cleanNotes,
      branchId: adr.branchId,
      history: [
        buildAllergyHistoryEntry(
          'Created',
          undefined,
          'Doctor Verified',
          { ...doctor, name: doctorDisplayName },
          `Created from confirmed Adverse Drug Reaction report ${adr.adrReference}.`
        ),
      ],
      createdAt: now,
      createdByUid: doctor.uid,
      updatedAt: now,
      updatedByUid: doctor.uid,
    };
  }

  const updatedAdr: AdverseDrugReactionRecord = {
    ...adr,
    resolutionStatus: decision.status,
    causalityAssessment: decision.causality,
    clinicalNotes: cleanNotes,
    responsibleDoctorUid: doctor.uid,
    responsibleDoctorName: doctorDisplayName,
    reviewedAt: now,
    convertedToVerifiedAllergy: !!decision.convertToVerifiedAllergy && decision.status === 'Confirmed',
    linkedAllergyId: newAllergy?.id || adr.linkedAllergyId,
    updatedAt: now,
    updatedByUid: doctor.uid,
    history: [
      ...adr.history,
      buildAdrHistoryEntry(
        decision.status === 'Confirmed' ? 'Confirmed' : decision.status === 'Closed' ? 'Closed' : 'Under Review',
        adr.resolutionStatus,
        decision.status,
        { ...doctor, name: doctorDisplayName },
        `Causality: ${decision.causality}. ${cleanNotes}`
      ),
    ],
  };

  return { adr: updatedAdr, newAllergy };
}

/**
 * Strips internal clinical notes from allergy records before returning to Patient Portal.
 */
export function sanitizeAllergyForPatientPortal(
  rec: PatientAllergyRecord
): PatientAllergyRecord {
  return {
    ...rec,
    clinicalNotes: undefined,
    ruledOutReason: undefined,
    history: (rec.history || []).map((h) => ({
      ...h,
      clinicalNotes: undefined,
    })),
  };
}

/**
 * Strips internal clinical notes from ADR records before returning to Patient Portal.
 */
export function sanitizeAdrForPatientPortal(
  rec: AdverseDrugReactionRecord
): AdverseDrugReactionRecord {
  return {
    ...rec,
    clinicalNotes: undefined,
    history: (rec.history || []).map((h) => ({
      ...h,
      clinicalNotes: undefined,
    })),
  };
}

