/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  approveVaccineCatalogueItem,
  amendVaccinationRecord,
  buildVaccinationBillingPayload,
  buildVaccinationScheduleRecord,
  buildVaccinationStockDeduction,
  canAccessVaccinationBranch,
  canAdministerVaccination,
  canAuthorizeVaccination,
  canManageVaccineCatalogue,
  canScheduleVaccination,
  canViewVaccinationClinicalDetails,
  filterVaccinationsForPatient,
  findEligibleVaccineBatches,
  isVaccinationDoctor,
  recommendNextVaccineDose,
  recordVaccinationConsentChange,
  rescheduleVaccinationRecordHelper,
  updateVaccinationChecklistItem,
  updateVaccinationStatusHelper,
  validateAndRecordAdministration,
  validateVaccineBatchAvailability,
  validateVaccineCatalogueItem,
} from '../../src/lib/vaccinations';
import {
  evaluatePatientCommunicationEligibility,
  mapNotificationTypeToCategory,
} from '../../src/lib/communicationConsent';
import {
  Appointment,
  Medicine,
  MedicineBatch,
  Patient,
  PatientCommunicationPreferences,
  PatientConsentRecord,
  VaccinationRecord,
  VaccineCatalogueItem,
} from '../../src/types/clinic';

describe('Phase 41: Vaccination & Immunization Management', () => {
  const CURRENT_DATE = '2026-12-09';

  const patientActive: Patient = {
    id: 'pat-vac-1',
    patientId: 'SC-2026-4101',
    name: 'Kabir Verma',
    phone: '9876543210',
    age: 28,
    gender: 'Male',
    bloodGroup: 'O+',
    registrationDate: '2026-01-10',
    lastVisit: '2026-12-01',
    allergies: ['None'],
    address: 'Bengaluru',
    emergencyContact: { name: 'Neha Verma', relationship: 'Spouse', phone: '9876543299' },
    status: 'Active',
  };

  const patientSecond: Patient = {
    ...patientActive,
    id: 'pat-vac-2',
    patientId: 'SC-2026-4102',
    name: 'Ananya Sen',
    phone: '9811122233',
  };

  const patientArchived: Patient = {
    ...patientActive,
    id: 'pat-vac-arch',
    patientId: 'SC-2026-4199',
    name: 'Archived Patient',
    status: 'Archived',
  };

  const doctorActor = {
    uid: 'staff-doctor-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const adminActor = {
    uid: 'staff-admin-1',
    name: 'Dr. Admin',
    role: 'Admin' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const receptionistActor = {
    uid: 'staff-recep-1',
    name: 'Anita Desk',
    role: 'Receptionist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const pharmacistActor = {
    uid: 'staff-pharm-1',
    name: 'Vikram Pharma',
    role: 'Pharmacist' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const accountantActor = {
    uid: 'staff-acct-1',
    name: 'Suresh Accounts',
    role: 'Accountant' as const,
    status: 'active' as const,
    branchId: 'branch-main',
  };

  const branchNorthRecep = {
    ...receptionistActor,
    uid: 'staff-recep-north',
    branchId: 'branch-north',
    branchIds: ['branch-north'],
  };

  const approvedCatalogueItem: VaccineCatalogueItem = {
    id: 'vcat-hep-b',
    name: 'Recombinant Hepatitis B Vaccine',
    description: 'Adult 20 mcg/mL recombinant Hepatitis B surface antigen series.',
    manufacturer: 'Serum Institute of India',
    targetDisease: 'Hepatitis B',
    totalDosesInSeries: 3,
    recommendedIntervalDays: 30,
    minAgeDays: 6570,
    eligibilityNotes: 'Screen for yeast hypersensitivity.',
    storageTemperatureGuidance: '2°C to 8°C (Do not freeze)',
    routeOfAdministration: 'Intramuscular',
    standardSite: 'Left Deltoid',
    vaccineChargePaise: 45000,
    administrationChargePaise: 15000,
    billingAmountPaise: 60000,
    linkedMedicineId: 'med-vac-hepb',
    active: true,
    doctorApproved: true,
    reviewedByDoctorUid: doctorActor.uid,
    reviewedByDoctorName: doctorActor.name,
    reviewedAt: '2026-12-01T10:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
  };

  const vaccineMedicine: Medicine = {
    id: 'med-vac-hepb',
    name: 'Hep-B Engerix Vial',
    genericName: 'Hepatitis B Surface Antigen',
    category: 'Vaccines',
    manufacturer: 'Serum Institute of India',
    batchNumber: 'HBV-2026-A1',
    expiryDate: '2027-06-30',
    mrp: 500,
    sellingPrice: 450,
    purchasePrice: 300,
    stock: 25,
    unit: 'Injection',
    reorderLevel: 5,
    rackLocation: 'Cold-Chain Fridge R1',
    prescriptionRequired: true,
    taxPercent: 0,
  };

  const batchFefoEarliest: MedicineBatch = {
    id: 'batch-hbv-early',
    medicineId: 'med-vac-hepb',
    medicineName: 'Hep-B Engerix Vial',
    batchNumber: 'HBV-EARLY-01',
    expiryDate: '2027-02-15',
    mrp: 500,
    sellingPrice: 450,
    purchasePrice: 300,
    stock: 10,
    unit: 'Injection',
    rackLocation: 'Cold-Chain Fridge R1',
    receivedDate: '2026-10-01',
    branchId: 'branch-main',
  };

  const batchFefoLater: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-later',
    batchNumber: 'HBV-LATER-02',
    expiryDate: '2027-11-30',
    stock: 15,
  };

  const batchExpired: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-expired',
    batchNumber: 'HBV-EXP-00',
    expiryDate: '2026-11-01',
    stock: 5,
  };

  const batchRecalled: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-recalled',
    batchNumber: 'HBV-REC-99',
    expiryDate: '2027-09-01',
    stock: 8,
    recalled: true,
    recallReason: 'Manufacturer cold-chain excursion recall',
  };

  const batchQuarantined: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-quarantined',
    batchNumber: 'HBV-QUAR-88',
    expiryDate: '2027-08-01',
    stock: 4,
    quarantined: true,
  };

  const batchZeroStock: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-zero',
    batchNumber: 'HBV-ZERO-00',
    expiryDate: '2027-05-01',
    stock: 0,
  };

  const batchNorthBranch: MedicineBatch = {
    ...batchFefoEarliest,
    id: 'batch-hbv-north',
    batchNumber: 'HBV-NORTH-01',
    expiryDate: '2027-03-01',
    stock: 6,
    branchId: 'branch-north',
  };

  function prepareConsentedCheckedRecord(base: VaccinationRecord): VaccinationRecord {
    let rec = recordVaccinationConsentChange({
      record: base,
      actor: receptionistActor,
      action: 'Granted',
      acknowledgedBy: base.patientName,
      relationship: 'Self',
      notes: 'Signed clinic immunization consent form.',
      nowIso: '2026-12-09T09:00:00Z',
    });
    for (const checkId of ['vchk-1', 'vchk-2', 'vchk-3', 'vchk-4']) {
      rec = updateVaccinationChecklistItem({
        record: rec,
        actor: doctorActor,
        itemId: checkId,
        verified: true,
        notes: 'Verified prior to vaccination',
      });
    }
    return rec;
  }

  // 1. Vaccine catalogue validation + Doctor-only approval
  it('1. validates vaccine catalogue entries and enforces Doctor/Admin clinical approval', () => {
    const validated = validateVaccineCatalogueItem({
      name: '  Seasonal Quadrivalent Influenza Vaccine  ',
      manufacturer: '  Sanofi Pasteur  ',
      targetDisease: '  Influenza  ',
      totalDosesInSeries: 1,
      recommendedIntervalDays: 365,
      routeOfAdministration: 'Intramuscular',
      standardSite: 'Left Deltoid',
      vaccineChargePaise: 120000,
      administrationChargePaise: 20000,
      billingAmountPaise: 0, // computed from split charges
    });

    expect(validated.name).toBe('Seasonal Quadrivalent Influenza Vaccine');
    expect(validated.manufacturer).toBe('Sanofi Pasteur');
    expect(validated.vaccineChargePaise).toBe(120000);
    expect(validated.administrationChargePaise).toBe(20000);
    expect(validated.billingAmountPaise).toBe(140000);

    // Invalid dose count
    expect(() =>
      validateVaccineCatalogueItem({
        name: 'Flu Shot',
        manufacturer: 'Sanofi',
        targetDisease: 'Influenza',
        totalDosesInSeries: 0,
        routeOfAdministration: 'Intramuscular',
        standardSite: 'Left Deltoid',
        billingAmountPaise: 50000,
      })
    ).toThrowError(/Total doses in series must be an integer/i);

    // Negative charges rejected
    expect(() =>
      validateVaccineCatalogueItem({
        name: 'Flu Shot',
        manufacturer: 'Sanofi',
        targetDisease: 'Influenza',
        totalDosesInSeries: 1,
        routeOfAdministration: 'Intramuscular',
        standardSite: 'Left Deltoid',
        vaccineChargePaise: -100,
        administrationChargePaise: 100,
        billingAmountPaise: 0,
      })
    ).toThrowError(/cannot be negative/i);

    // Doctor/Admin approval governance
    const unapprovedDraft: VaccineCatalogueItem = {
      ...approvedCatalogueItem,
      id: 'vcat-unapproved',
      doctorApproved: false,
      reviewedByDoctorUid: undefined,
      reviewedByDoctorName: undefined,
    };

    expect(() =>
      approveVaccineCatalogueItem({ item: unapprovedDraft, doctorActor: receptionistActor })
    ).toThrowError(/reviewed and approved by an active Doctor/i);

    expect(() =>
      approveVaccineCatalogueItem({ item: unapprovedDraft, doctorActor: pharmacistActor })
    ).toThrowError(/reviewed and approved by an active Doctor/i);

    const approved = approveVaccineCatalogueItem({
      item: unapprovedDraft,
      doctorActor,
      nowIso: '2026-12-09T08:00:00Z',
    });
    expect(approved.doctorApproved).toBe(true);
    expect(approved.reviewedByDoctorUid).toBe(doctorActor.uid);
    expect(approved.reviewedAt).toBe('2026-12-09T08:00:00Z');
  });

  // 2. Duplicate active dose prevention
  it('2. blocks duplicate active doses for same patient/vaccine/doseNumber and allows re-scheduling Cancelled or Missed doses', () => {
    const { record: dose1 } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0001',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-10T10:00',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      existingRecords: [],
    });

    // Duplicate active Dose 1 rejected
    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0002',
        patient: patientActive,
        catalogueItem: approvedCatalogueItem,
        doseNumber: 1,
        scheduledDateTime: '2026-12-11T10:00',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        existingRecords: [dose1],
      })
    ).toThrowError(/Duplicate Dose Alert/i);

    // Cancel Dose 1 -> re-scheduling Dose 1 is now permitted
    const cancelledDose1 = updateVaccinationStatusHelper({
      record: dose1,
      actor: receptionistActor,
      nextStatus: 'Cancelled',
      reason: 'Patient requested postponement due to mild fever',
    });
    expect(cancelledDose1.status).toBe('Cancelled');
    expect(cancelledDose1.releasedToPatient).toBe(false);

    const { record: rescheduledDose1 } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0003',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-14T10:00',
      existingRecords: [cancelledDose1],
    });
    expect(rescheduledDose1.doseNumber).toBe(1);
    expect(rescheduledDose1.status).toBe('Scheduled');
  });

  // 3. Same-patient & same-doctor time-collision, OPD overlap, and idempotent retry
  it('3. prevents same-patient, same-doctor, and OPD appointment time collisions while supporting idempotent retries', () => {
    const { record: firstVac, wasIdempotentHit: hit1 } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0010',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-12T10:30',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      idempotencyKey: 'sched-vac-100',
      existingRecords: [],
    });
    expect(hit1).toBe(false);

    // Idempotent retry returns exact existing record without throwing collision
    const { record: retryVac, wasIdempotentHit: hit2 } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0099',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-12T10:30',
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      idempotencyKey: 'sched-vac-100',
      existingRecords: [firstVac],
    });
    expect(hit2).toBe(true);
    expect(retryVac.id).toBe(firstVac.id);
    expect(retryVac.vaccinationNumber).toBe('VAC-2026-0010');

    // Same patient different vaccine at exact same time -> patient collision
    const otherVaccine: VaccineCatalogueItem = {
      ...approvedCatalogueItem,
      id: 'vcat-tetanus',
      name: 'Tetanus Toxoid',
    };
    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0011',
        patient: patientActive,
        catalogueItem: otherVaccine,
        doseNumber: 1,
        scheduledDateTime: '2026-12-12T10:30',
        doctorId: 'doc-2',
        doctorName: 'Dr. Priya Nair',
        existingRecords: [firstVac],
      })
    ).toThrowError(/Scheduling Conflict: Patient already has a vaccination/i);

    // Different patient, same doctor & time -> doctor collision
    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0012',
        patient: patientSecond,
        catalogueItem: approvedCatalogueItem,
        doseNumber: 1,
        scheduledDateTime: '2026-12-12T10:30',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        existingRecords: [firstVac],
      })
    ).toThrowError(/Doctor Schedule Conflict/i);

    // OPD appointment overlap for same doctor
    const opdAppointment: Appointment = {
      id: 'apt-opd-1',
      tokenNumber: 1,
      patientId: patientSecond.id,
      patientName: patientSecond.name,
      patientPhone: patientSecond.phone,
      doctorId: 'doc-1',
      doctorName: 'Dr. Rajesh Sharma',
      department: 'General Internal Medicine',
      date: '2026-12-12',
      time: '11:00',
      type: 'Consultation',
      status: 'Scheduled',
      symptoms: 'Cough',
      fee: 500,
    };

    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0013',
        patient: patientActive,
        catalogueItem: otherVaccine,
        doseNumber: 1,
        scheduledDateTime: '2026-12-12T11:00',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        existingRecords: [firstVac],
        existingAppointments: [opdAppointment],
      })
    ).toThrowError(/OPD appointment/i);

    // Reschedule conflict guard also prevents overlapping doctor slot
    expect(() =>
      rescheduleVaccinationRecordHelper({
        record: { ...firstVac, id: 'vac-other-rec', patientId: patientSecond.id },
        actor: receptionistActor,
        newScheduledDateTime: '2026-12-12T10:30',
        doctorId: 'doc-1',
        doctorName: 'Dr. Rajesh Sharma',
        existingRecords: [firstVac],
      })
    ).toThrowError(/Doctor Schedule Conflict/i);
  });

  // 4. Inactive vaccine, unapproved catalogue, archived patient & branch isolation
  it('4. rejects inactive/unapproved vaccines, archived patients, and cross-branch unauthorized scheduling', () => {
    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0020',
        patient: patientArchived,
        catalogueItem: approvedCatalogueItem,
        doseNumber: 1,
        scheduledDateTime: '2026-12-15T10:00',
        existingRecords: [],
      })
    ).toThrowError(/archived patient/i);

    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0021',
        patient: patientActive,
        catalogueItem: { ...approvedCatalogueItem, active: false },
        doseNumber: 1,
        scheduledDateTime: '2026-12-15T10:00',
        existingRecords: [],
      })
    ).toThrowError(/currently inactive/i);

    expect(() =>
      buildVaccinationScheduleRecord({
        actor: receptionistActor,
        vaccinationNumber: 'VAC-2026-0022',
        patient: patientActive,
        catalogueItem: { ...approvedCatalogueItem, doctorApproved: false },
        doseNumber: 1,
        scheduledDateTime: '2026-12-15T10:00',
        existingRecords: [],
      })
    ).toThrowError(/Clinical Approval Required/i);

    expect(canAccessVaccinationBranch(branchNorthRecep, 'branch-main')).toBe(false);
    expect(() =>
      buildVaccinationScheduleRecord({
        actor: branchNorthRecep,
        vaccinationNumber: 'VAC-2026-0023',
        patient: patientActive,
        catalogueItem: approvedCatalogueItem,
        doseNumber: 1,
        scheduledDateTime: '2026-12-15T10:00',
        branchId: 'branch-main',
        existingRecords: [],
      })
    ).toThrowError(/Branch Access Denied/i);
  });

  // 5. Batch availability checks (FEFO, expired, recalled, quarantined, zero stock, branch)
  it('5. enforces FEFO sorting and blocks expired, recalled, quarantined, empty, and cross-branch batches', () => {
    expect(validateVaccineBatchAvailability(batchExpired, CURRENT_DATE, 'branch-main').isValid).toBe(false);
    expect(validateVaccineBatchAvailability(batchRecalled, CURRENT_DATE, 'branch-main').errorMessage).toMatch(/Recall Alert/i);
    expect(validateVaccineBatchAvailability(batchQuarantined, CURRENT_DATE, 'branch-main').errorMessage).toMatch(/Quarantine Alert/i);
    expect(validateVaccineBatchAvailability(batchZeroStock, CURRENT_DATE, 'branch-main').errorMessage).toMatch(/0 available doses/i);
    expect(validateVaccineBatchAvailability(batchNorthBranch, CURRENT_DATE, 'branch-main').errorMessage).toMatch(/Branch Mismatch/i);
    expect(validateVaccineBatchAvailability(batchFefoEarliest, CURRENT_DATE, 'branch-main').isValid).toBe(true);

    const { eligible, blocked } = findEligibleVaccineBatches({
      batches: [
        batchFefoLater,
        batchExpired,
        batchRecalled,
        batchFefoEarliest,
        batchQuarantined,
        batchZeroStock,
        batchNorthBranch,
      ],
      medicines: [vaccineMedicine],
      catalogueItem: approvedCatalogueItem,
      branchId: 'branch-main',
      currentDateStr: CURRENT_DATE,
    });

    expect(eligible.map((b) => b.id)).toEqual(['batch-hbv-early', 'batch-hbv-later']);
    expect(blocked.length).toBe(5);
  });

  // 6. Consent Grant & Withdrawal + safety checklist gating
  it('6. tracks informed consent grant/withdrawal history and blocks administration without active consent or completed checklist', () => {
    const { record: base } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0030',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-12T14:00',
      existingRecords: [],
    });

    // Cannot manually check vchk-5 before consent is recorded
    expect(() =>
      updateVaccinationChecklistItem({
        record: base,
        actor: doctorActor,
        itemId: 'vchk-5',
        verified: true,
      })
    ).toThrowError(/informed consent is recorded and active/i);

    // Administration blocked when consent is missing
    expect(() =>
      validateAndRecordAdministration({
        record: base,
        actor: doctorActor,
        doctorAuthorizer: doctorActor,
        batch: batchFefoEarliest,
        administrationSite: 'Left Deltoid',
        screeningObservations: 'Afebrile, vitals stable',
        currentDateStr: CURRENT_DATE,
      })
    ).toThrowError(/Consent Error/i);

    // Grant consent -> vchk-5 auto-verified and consentHistory recorded
    const granted = recordVaccinationConsentChange({
      record: base,
      actor: receptionistActor,
      action: 'Granted',
      acknowledgedBy: 'Kabir Verma',
      relationship: 'Self',
      notes: 'Verbal and signed form completed',
      nowIso: '2026-12-12T13:45:00Z',
    });
    expect(granted.consentObtained).toBe(true);
    expect(granted.consentWithdrawn).toBe(false);
    expect(granted.consentHistory?.length).toBe(1);
    expect(granted.safetyChecklist.find((c) => c.id === 'vchk-5')?.verified).toBe(true);

    // Remaining checklist items still unverified -> blocked
    expect(() =>
      validateAndRecordAdministration({
        record: granted,
        actor: doctorActor,
        doctorAuthorizer: doctorActor,
        batch: batchFefoEarliest,
        administrationSite: 'Left Deltoid',
        screeningObservations: 'Afebrile, vitals stable',
        currentDateStr: CURRENT_DATE,
      })
    ).toThrowError(/Safety Checklist Incomplete/i);

    // Withdraw consent -> vchk-5 flips back to false & blocks administration
    const withdrawn = recordVaccinationConsentChange({
      record: granted,
      actor: receptionistActor,
      action: 'Withdrawn',
      acknowledgedBy: 'Kabir Verma',
      relationship: 'Self',
      notes: 'Patient withdrew consent before injection',
      nowIso: '2026-12-12T13:55:00Z',
    });
    expect(withdrawn.consentObtained).toBe(false);
    expect(withdrawn.consentWithdrawn).toBe(true);
    expect(withdrawn.consentHistory?.length).toBe(2);
    expect(withdrawn.safetyChecklist.find((c) => c.id === 'vchk-5')?.verified).toBe(false);

    expect(() =>
      validateAndRecordAdministration({
        record: withdrawn,
        actor: doctorActor,
        doctorAuthorizer: doctorActor,
        batch: batchFefoEarliest,
        administrationSite: 'Left Deltoid',
        screeningObservations: 'Afebrile, vitals stable',
        currentDateStr: CURRENT_DATE,
      })
    ).toThrowError(/Consent Error/i);
  });

  // 7. Role boundaries, clinical authorization & Doctor-only next-dose recommendation
  it('7. enforces role boundaries on administration authorization and Doctor-only next-dose recommendations', () => {
    expect(isVaccinationDoctor(doctorActor)).toBe(true);
    expect(isVaccinationDoctor(pharmacistActor)).toBe(false);
    expect(canManageVaccineCatalogue(adminActor)).toBe(true);
    expect(canManageVaccineCatalogue(receptionistActor)).toBe(false);
    expect(canScheduleVaccination(receptionistActor)).toBe(true);
    expect(canAuthorizeVaccination(doctorActor)).toBe(true);
    expect(canAuthorizeVaccination(pharmacistActor)).toBe(false);
    expect(canAdministerVaccination(pharmacistActor)).toBe(true);
    expect(canAdministerVaccination(receptionistActor)).toBe(false);
    expect(canViewVaccinationClinicalDetails(accountantActor)).toBe(false);

    const { record: base } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0040',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-12T15:00',
      existingRecords: [],
    });
    const ready = prepareConsentedCheckedRecord(base);

    // Receptionist cannot administer
    expect(() =>
      validateAndRecordAdministration({
        record: ready,
        actor: receptionistActor,
        doctorAuthorizer: doctorActor,
        batch: batchFefoEarliest,
        administrationSite: 'Left Deltoid',
        screeningObservations: 'No acute illness',
        currentDateStr: CURRENT_DATE,
      })
    ).toThrowError(/Unauthorized: Staff lacks permission to administer/i);

    // Pharmacist administering MUST be authorized by a Doctor/Admin
    expect(() =>
      validateAndRecordAdministration({
        record: ready,
        actor: pharmacistActor,
        doctorAuthorizer: receptionistActor,
        batch: batchFefoEarliest,
        administrationSite: 'Left Deltoid',
        screeningObservations: 'No acute illness',
        currentDateStr: CURRENT_DATE,
      })
    ).toThrowError(/Authorization Error: Clinical vaccination must be authorized by an active Doctor/i);

    // Pharmacist + Doctor authorizer succeeds
    const administered = validateAndRecordAdministration({
      record: ready,
      actor: pharmacistActor,
      doctorAuthorizer: doctorActor,
      batch: batchFefoEarliest,
      administrationSite: 'Left Deltoid',
      doseVolumeMl: '1.0 mL',
      screeningObservations: 'Afebrile, zero prior allergy reactions',
      clinicalNotes: '15 min post-dose observation uneventful',
      currentDateStr: CURRENT_DATE,
    });
    expect(administered.status).toBe('Administered');
    expect(administered.authorizedByDoctorUid).toBe(doctorActor.uid);
    expect(administered.administeredByRole).toBe('Pharmacist');

    // Only Doctor/Admin may recommend next dose
    expect(() =>
      recommendNextVaccineDose({
        record: administered,
        doctorActor: pharmacistActor,
        recommendedDate: '2027-01-11',
      })
    ).toThrowError(/Only an active Doctor or Admin can recommend/i);

    const withNextDose = recommendNextVaccineDose({
      record: administered,
      doctorActor,
      recommendedDate: '2027-01-11',
      notes: 'Return for Dose 2 in 30 days',
    });
    expect(withNextDose.nextDoseRecommended).toBe(true);
    expect(withNextDose.nextDoseNumber).toBe(2);
    expect(withNextDose.nextDoseRecommendedDate).toBe('2027-01-11');
  });

  // 8. Atomic stock deduction & stock movement log
  it('8. deducts batch and medicine inventory by 1 dose and emits Vaccination StockMovementRecord', () => {
    const { record: base } = buildVaccinationScheduleRecord({
      actor: doctorActor,
      vaccinationNumber: 'VAC-2026-0050',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-12T16:00',
      existingRecords: [],
    });
    const ready = prepareConsentedCheckedRecord(base);
    const administered = validateAndRecordAdministration({
      record: ready,
      actor: doctorActor,
      doctorAuthorizer: doctorActor,
      batch: batchFefoEarliest,
      administrationSite: 'Left Deltoid',
      screeningObservations: 'Vitals stable, cleared',
      currentDateStr: CURRENT_DATE,
    });

    const { updatedBatch, updatedMedicine, stockMovement } = buildVaccinationStockDeduction({
      record: administered,
      batch: batchFefoEarliest,
      medicine: vaccineMedicine,
      actor: doctorActor,
      nowIso: '2026-12-12T16:05:00Z',
    });

    expect(updatedBatch.stock).toBe(9);
    expect(updatedMedicine?.stock).toBe(24);
    expect(stockMovement.movementType).toBe('Vaccination');
    expect(stockMovement.delta).toBe(-1);
    expect(stockMovement.referenceType).toBe('vaccination');
    expect(stockMovement.referenceId).toBe(administered.id);
    expect(stockMovement.actorUid).toBe(doctorActor.uid);

    // Rejects zero-stock deduction
    expect(() =>
      buildVaccinationStockDeduction({
        record: administered,
        batch: batchZeroStock,
        medicine: vaccineMedicine,
        actor: doctorActor,
      })
    ).toThrowError(/insufficient stock/i);
  });

  // 9. Independence from OPD appointments
  it('9. keeps vaccination status independent of OPD appointment lifecycle', () => {
    const { record } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0060',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-16T10:00',
      linkedAppointmentId: 'apt-opd-linked-1',
      existingRecords: [],
    });

    expect(record.linkedAppointmentId).toBe('apt-opd-linked-1');
    expect(record.status).toBe('Scheduled');
    // Confirming or checking into OPD appointment never automatically flips vaccination to Administered
    const confirmed = updateVaccinationStatusHelper({
      record,
      actor: receptionistActor,
      nextStatus: 'Confirmed',
    });
    expect(confirmed.status).toBe('Confirmed');
    expect(confirmed.administeredAt).toBeUndefined();
    expect(confirmed.batchId).toBeUndefined();
  });

  // 10. Integer-paise billing payload & double-billing guard
  it('10. builds accurate split-charge billing payload in paise and blocks duplicate or cancelled billing', () => {
    const { record } = buildVaccinationScheduleRecord({
      actor: receptionistActor,
      vaccinationNumber: 'VAC-2026-0070',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-16T11:30',
      existingRecords: [],
    });

    const billing = buildVaccinationBillingPayload({
      record,
      catalogueItem: approvedCatalogueItem,
    });
    expect(billing.idempotencyKey).toBe(`vac-bill-${record.id}`);
    expect(billing.vaccineChargeInr).toBe(450);
    expect(billing.administrationChargeInr).toBe(150);
    expect(billing.totalAmountInr).toBe(600);
    expect(billing.totalAmountPaise).toBe(60000);

    // Duplicate billing blocked
    expect(() =>
      buildVaccinationBillingPayload({
        record: {
          ...record,
          billingStatus: 'Billed',
          billedInvoiceId: 'inv-vac-1',
          billedInvoiceNumber: 'INV-2026-9901',
        },
        catalogueItem: approvedCatalogueItem,
      })
    ).toThrowError(/Duplicate Billing Blocked/i);

    // Cancelled record cannot be billed
    expect(() =>
      buildVaccinationBillingPayload({
        record: { ...record, status: 'Cancelled' },
      })
    ).toThrowError(/cancelled vaccination record/i);
  });

  // 11. Audited amendment trail
  it('11. records audited clinical amendments and rejects missing or short reasons', () => {
    const { record } = buildVaccinationScheduleRecord({
      actor: doctorActor,
      vaccinationNumber: 'VAC-2026-0080',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-16T12:00',
      existingRecords: [],
    });

    expect(() =>
      amendVaccinationRecord({
        record,
        actor: doctorActor,
        reason: 'fix',
      })
    ).toThrowError(/at least 5 characters/i);

    const amended = amendVaccinationRecord({
      record,
      actor: doctorActor,
      reason: 'Updated clinical notes after late allergy disclosure',
      clinicalNotes: 'Monitor 30 minutes due to mild seasonal rhinitis',
    });

    expect(amended.amendmentHistory?.length).toBe(1);
    expect(amended.amendmentHistory?.[0].amendedByUid).toBe(doctorActor.uid);
    expect(amended.amendmentHistory?.[0].previousStatus).toBe('Scheduled');
    expect(amended.clinicalNotes).toBe('Monitor 30 minutes due to mild seasonal rhinitis');
  });

  // 12. Notification preference & consent gating
  it('12. gates vaccination notifications via patient preferences and communication consent', () => {
    expect(mapNotificationTypeToCategory('vaccination_scheduled').commCategory).toBe(
      'appointment_reminder'
    );
    expect(mapNotificationTypeToCategory('vaccination_next_dose_recommended').commCategory).toBe(
      'follow_up_reminder'
    );

    const basePrefs: PatientCommunicationPreferences = {
      patientUid: 'pat-uid-1',
      patientDocId: patientActive.id,
      appointmentReminders: true,
      followUpReminders: true,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: false,
      accountSecurity: true,
      updatedAt: '2026-12-01T00:00:00Z',
      updatedByUid: 'pat-uid-1',
      updatedByRole: 'Patient',
    };

    const grantedConsent: PatientConsentRecord = {
      id: 'con-1',
      patientUid: 'pat-uid-1',
      patientDocId: patientActive.id,
      patientName: patientActive.name,
      purpose: 'appointment_followup_reminders',
      channel: 'In-App Portal',
      status: 'Granted',
      grantedAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      responsibleUid: 'pat-uid-1',
      responsibleName: patientActive.name,
      responsibleActorType: 'Patient',
    };

    // Allowed when enabled + granted
    const allowedScheduled = evaluatePatientCommunicationEligibility({
      type: 'vaccination_scheduled',
      preferences: basePrefs,
      consents: [grantedConsent],
      patientUid: 'pat-uid-1',
    });
    expect(allowedScheduled.allowed).toBe(true);
    expect(allowedScheduled.deliveryStatus).toBe('In-App Created');

    // Suppressed when patient opted out of followUpReminders
    const suppressedByPref = evaluatePatientCommunicationEligibility({
      type: 'vaccination_next_dose_recommended',
      preferences: { ...basePrefs, followUpReminders: false },
      consents: [grantedConsent],
      patientUid: 'pat-uid-1',
    });
    expect(suppressedByPref.allowed).toBe(false);
    expect(suppressedByPref.deliveryStatus).toBe('Suppressed (Preference Disabled)');

    // Suppressed when consent is explicitly Withdrawn
    const suppressedByConsent = evaluatePatientCommunicationEligibility({
      type: 'vaccination_administered',
      preferences: basePrefs,
      consents: [{ ...grantedConsent, status: 'Withdrawn', withdrawnAt: '2026-12-05T00:00:00Z' }],
      patientUid: 'pat-uid-1',
    });
    expect(suppressedByConsent.allowed).toBe(false);
    expect(suppressedByConsent.deliveryStatus).toBe('Suppressed (No Consent)');
  });

  // 13. Patient Portal isolation & clinical redaction
  it('13. isolates vaccinations per patient and redacts staff-only screening, audit, and idempotency fields', () => {
    const { record: r1 } = buildVaccinationScheduleRecord({
      actor: doctorActor,
      vaccinationNumber: 'VAC-2026-0091',
      patient: patientActive,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-18T10:00',
      idempotencyKey: 'secret-idem-1',
      existingRecords: [],
    });
    const r1WithNotes: VaccinationRecord = {
      ...r1,
      screeningObservations: 'Staff private observation: anxious prior to needle',
      clinicalNotes: 'Internal staff clinical handover note',
      consentNotes: 'Admin verified physical ID',
      amendmentHistory: [
        {
          amendedAt: '2026-12-18T10:05:00Z',
          amendedByUid: doctorActor.uid,
          amendedByName: doctorActor.name,
          amendedByRole: 'Doctor',
          reason: 'Internal audit log entry',
          previousStatus: 'Scheduled',
        },
      ],
    };

    const { record: rOtherPatient } = buildVaccinationScheduleRecord({
      actor: doctorActor,
      vaccinationNumber: 'VAC-2026-0092',
      patient: patientSecond,
      catalogueItem: approvedCatalogueItem,
      doseNumber: 1,
      scheduledDateTime: '2026-12-18T11:00',
      existingRecords: [r1WithNotes],
    });

    const rCancelled: VaccinationRecord = {
      ...r1,
      id: 'vac-cancelled-hidden',
      doseNumber: 2,
      status: 'Cancelled',
      releasedToPatient: false,
    };

    const visibleToPatient1 = filterVaccinationsForPatient(
      [r1WithNotes, rOtherPatient, rCancelled],
      patientActive.patientId,
      patientActive.id
    );

    expect(visibleToPatient1.length).toBe(1);
    expect(visibleToPatient1[0].id).toBe(r1WithNotes.id);
    expect(visibleToPatient1[0].screeningObservations).toBeUndefined();
    expect(visibleToPatient1[0].clinicalNotes).toBeUndefined();
    expect(visibleToPatient1[0].consentNotes).toBeUndefined();
    expect(visibleToPatient1[0].amendmentHistory).toBeUndefined();
    expect(visibleToPatient1[0].idempotencyKey).toBeUndefined();
  });
});
