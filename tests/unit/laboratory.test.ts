/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  amendVerifiedDiagnosticResult,
  buildDiagnosticOrderRecord,
  buildOrUpdateDiagnosticResultRecord,
  buildSampleCollectionRecord,
  canActorCancelDiagnosticOrder,
  canActorCollectSample,
  canActorCreateClinicalDiagnosticOrder,
  canActorProcessLabResults,
  canActorVerifyDiagnosticResult,
  computeAbnormalFlag,
  computeDiagnosticOrderTotalsPaise,
  filterReleasedLabResultsForPatient,
  generateSampleBarcode,
  LabActorContext,
  normalizeParameterConfig,
  redactDiagnosticResultForRole,
  validateDiagnosticOrderForBilling,
  validateDiagnosticTestInput,
  verifyDiagnosticResultByDoctor,
} from '../../src/lib/laboratory';
import {
  Consultation,
  DiagnosticTestCatalogItem,
  DiagnosticTestPackage,
  Invoice,
  Patient,
} from '../../src/types/clinic';

describe('Phase 34 — Laboratory & Diagnostic Test Management', () => {
  const doctorActor: LabActorContext = {
    uid: 'doc-uid-1',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    status: 'active',
    department: 'General Internal Medicine',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const receptionActor: LabActorContext = {
    uid: 'rec-uid-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    department: 'Front Desk',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: false,
  };

  const labTechActor: LabActorContext = {
    uid: 'lab-uid-1',
    name: 'Kiran Lab',
    role: 'Receptionist',
    status: 'active',
    department: 'Diagnostics & Lab',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: true,
  };

  const pharmaLabActor: LabActorContext = {
    uid: 'pharma-uid-1',
    name: 'Vikram Pharma',
    role: 'Pharmacist',
    status: 'active',
    department: 'Pharmacy',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: true,
  };

  const accountantActor: LabActorContext = {
    uid: 'acct-uid-1',
    name: 'Suresh Accounts',
    role: 'Accountant',
    status: 'active',
    department: 'Finance',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const adminActor: LabActorContext = {
    uid: 'adm-uid-1',
    name: 'Dr. Admin',
    role: 'Admin',
    status: 'active',
    department: 'Administration',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const activePatient: Patient = {
    id: 'pat-1',
    patientId: 'SC-2026-1001',
    name: 'Rohan Mehta',
    phone: '9876543210',
    age: 34,
    gender: 'Male',
    status: 'Active',
    bloodGroup: 'O+',
    address: '123 Main Rd, Bengaluru',
    registrationDate: '2026-01-01',
    lastVisit: '2026-06-01',
    allergies: [],
    chronicConditions: [],
    emergencyContact: { name: 'Meera Mehta', phone: '9876543219', relationship: 'Spouse' },
  };

  const archivedPatient: Patient = {
    ...activePatient,
    id: 'pat-arch',
    patientId: 'SC-2026-9999',
    status: 'Archived',
  };

  const consultation: Consultation = {
    id: 'cons-1',
    patientId: 'pat-1',
    patientName: 'Rohan Mehta',
    doctorId: 'doc-1',
    doctorName: 'Dr. Rajesh Sharma',
    date: '2026-06-15',
    vitals: {
      bloodPressure: '120/80',
      pulse: 74,
      temperature: 98.4,
      weight: 72,
      spo2: 99,
    },
    chiefComplaints: 'Fatigue and mild fever',
    diagnosis: 'Viral Fever - Workup',
    prescriptions: [],
    clinicalNotes: 'Order baseline hematology & sugar screening.',
    followUpDays: 5,
    prescriptionStatus: 'Approved',
    branchId: 'branch-main',
  };

  const sampleTestUnconfigured: DiagnosticTestCatalogItem = {
    id: 'test-cbc',
    testCode: 'CBC01',
    name: 'Complete Blood Count (CBC)',
    category: 'Hematology',
    description: 'Automated blood panel',
    sampleType: 'Blood',
    preparationInstructions: 'No fasting required.',
    turnaroundHours: 4,
    price: 450,
    taxPercent: 0,
    active: true,
    branchIds: ['branch-main', 'branch-north'],
    parameters: [
      {
        parameterId: 'param_hb',
        name: 'Hemoglobin',
        unit: 'g/dL',
        referenceRangeConfigured: false,
      },
      {
        parameterId: 'param_wbc',
        name: 'WBC Count',
        unit: 'cells/mcL',
        referenceRangeConfigured: true,
        refMin: 4000,
        refMax: 11000,
        configuredByUid: doctorActor.uid,
        configuredByName: doctorActor.name,
        configuredAt: '2026-06-01T09:00:00Z',
      },
    ],
    createdAt: '2026-06-01T09:00:00Z',
    updatedAt: '2026-06-01T09:00:00Z',
  };

  const sampleTestTaxed: DiagnosticTestCatalogItem = {
    id: 'test-fbs',
    testCode: 'FBS01',
    name: 'Fasting Blood Glucose',
    category: 'Biochemistry',
    description: 'Fasting venous plasma glucose',
    sampleType: 'Blood',
    preparationInstructions: '8-10 hours overnight fasting.',
    turnaroundHours: 2,
    price: 200,
    taxPercent: 5,
    active: true,
    branchIds: ['branch-main'],
    parameters: [
      {
        parameterId: 'param_fbs',
        name: 'Fasting Glucose',
        unit: 'mg/dL',
        referenceRangeConfigured: false,
      },
    ],
    createdAt: '2026-06-01T09:00:00Z',
    updatedAt: '2026-06-01T09:00:00Z',
  };

  const samplePackage: DiagnosticTestPackage = {
    id: 'pkg-fever',
    packageCode: 'FEVPKG',
    name: 'Basic Fever Screening Panel',
    description: 'CBC + Fasting Glucose',
    testIds: ['test-cbc', 'test-fbs'],
    packagePrice: 550,
    taxPercent: 5,
    active: true,
    branchIds: ['branch-main'],
    createdAt: '2026-06-01T09:00:00Z',
    updatedAt: '2026-06-01T09:00:00Z',
  };

  it('1. Never invents reference ranges and validates explicit range entry', () => {
    const unconfigured = normalizeParameterConfig({
      parameterId: 'p1',
      name: 'Serum Ferritin',
      unit: 'ng/mL',
      referenceRangeConfigured: false,
      refMin: 20, // even if passed, stripped when referenceRangeConfigured is false
      refMax: 300,
    });
    expect(unconfigured.referenceRangeConfigured).toBe(false);
    expect(unconfigured.refMin).toBeUndefined();
    expect(unconfigured.refMax).toBeUndefined();

    expect(() =>
      normalizeParameterConfig({
        parameterId: 'p2',
        name: 'Potassium',
        referenceRangeConfigured: true,
      })
    ).toThrow(/must enter refMin, refMax, or reference text explicitly/i);

    expect(() =>
      normalizeParameterConfig({
        parameterId: 'p3',
        name: 'Sodium',
        referenceRangeConfigured: true,
        refMin: 150,
        refMax: 130,
      })
    ).toThrow(/minimum.*cannot exceed maximum/i);

    const validated = validateDiagnosticTestInput(
      {
        testCode: 'crp01',
        name: 'C-Reactive Protein',
        category: 'Immunology',
        description: 'Quantitative CRP',
        sampleType: 'Blood',
        preparationInstructions: 'None',
        turnaroundHours: 6,
        price: 500,
        taxPercent: 5,
        active: true,
        branchIds: ['branch-main'],
        parameters: [{ parameterId: 'crp', name: 'CRP', unit: 'mg/L', referenceRangeConfigured: false }],
      },
      [sampleTestUnconfigured],
      adminActor
    );
    expect(validated.testCode).toBe('CRP01');
    expect(validated.parameters[0].referenceRangeConfigured).toBe(false);
  });

  it('2. Strictly enforces Doctor-only clinical test ordering and rejects Receptionist/Lab/Accountant', () => {
    expect(canActorCreateClinicalDiagnosticOrder(doctorActor).allowed).toBe(true);
    expect(canActorCreateClinicalDiagnosticOrder(receptionActor).allowed).toBe(false);
    expect(canActorCreateClinicalDiagnosticOrder(labTechActor).allowed).toBe(false);
    expect(canActorCreateClinicalDiagnosticOrder(pharmaLabActor).allowed).toBe(false);
    expect(canActorCreateClinicalDiagnosticOrder(accountantActor).allowed).toBe(false);

    expect(() =>
      buildDiagnosticOrderRecord({
        actor: receptionActor,
        patient: activePatient,
        consultation,
        testsCatalog: [sampleTestUnconfigured],
        packagesCatalog: [],
        selectedTestIds: ['test-cbc'],
        clinicalReason: 'Fever follow-up',
        priority: 'Routine',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        orderNumber: 'LAB-2026-0001',
      })
    ).toThrow(/Only an active Doctor/i);

    expect(() =>
      buildDiagnosticOrderRecord({
        actor: doctorActor,
        patient: archivedPatient,
        consultation: { ...consultation, patientId: 'pat-arch' },
        testsCatalog: [sampleTestUnconfigured],
        packagesCatalog: [],
        selectedTestIds: ['test-cbc'],
        clinicalReason: 'Fever follow-up',
        priority: 'Routine',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-main',
        orderNumber: 'LAB-2026-0001',
      })
    ).toThrow(/archived or missing patient/i);

    // Cross-branch requires explicit authorization
    expect(() =>
      buildDiagnosticOrderRecord({
        actor: doctorActor,
        patient: activePatient,
        consultation,
        testsCatalog: [sampleTestUnconfigured],
        packagesCatalog: [],
        selectedTestIds: ['test-cbc'],
        clinicalReason: 'North branch lab testing',
        priority: 'Urgent',
        orderingBranchId: 'branch-main',
        performingBranchId: 'branch-north',
        crossBranchAuthorized: false,
        orderNumber: 'LAB-2026-0001',
      })
    ).toThrow(/explicit cross-branch authorization/i);

    const validOrder = buildDiagnosticOrderRecord({
      actor: doctorActor,
      patient: activePatient,
      consultation,
      testsCatalog: [sampleTestUnconfigured, sampleTestTaxed],
      packagesCatalog: [samplePackage],
      selectedTestIds: [],
      selectedPackageIds: ['pkg-fever'],
      clinicalReason: 'Persistent fever investigation',
      priority: 'STAT',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      orderNumber: 'LAB-2026-0001',
    });

    expect(validOrder.status).toBe('Sample Pending');
    expect(validOrder.billingStatus).toBe('Unbilled');
    expect(validOrder.tests).toHaveLength(2);
    expect(canActorCancelDiagnosticOrder(receptionActor).allowed).toBe(false);
    expect(canActorCancelDiagnosticOrder(doctorActor).allowed).toBe(true);
    expect(canActorCancelDiagnosticOrder(adminActor).allowed).toBe(true);
  });

  it('3. Generates unique sample barcodes, blocks duplicate active collection, and allows recollection after rejection', () => {
    const order = buildDiagnosticOrderRecord({
      actor: doctorActor,
      patient: activePatient,
      consultation,
      testsCatalog: [sampleTestUnconfigured],
      packagesCatalog: [],
      selectedTestIds: ['test-cbc'],
      clinicalReason: 'Routine hematology',
      priority: 'Routine',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      orderNumber: 'LAB-2026-0010',
    });

    expect(canActorCollectSample(accountantActor).allowed).toBe(false);
    expect(canActorCollectSample(receptionActor).allowed).toBe(true);

    const barcode = generateSampleBarcode('SMP-26-0001', order.orderNumber);
    expect(barcode).toMatch(/^SC-LAB-/);

    const firstSample = buildSampleCollectionRecord({
      actor: labTechActor,
      order,
      sampleType: 'Blood',
      existingSamples: [],
      sampleCode: 'SMP-26-0001',
      collectionStatus: 'Collected',
      notes: 'Collected in EDTA vacutainer',
    });

    expect(firstSample.barcodeValue).toBe(barcode);
    expect(firstSample.trackingHistory).toHaveLength(1);

    // Duplicate Blood sample for same order blocked while active
    expect(() =>
      buildSampleCollectionRecord({
        actor: labTechActor,
        order,
        sampleType: 'Blood',
        existingSamples: [firstSample],
        sampleCode: 'SMP-26-0002',
        collectionStatus: 'Collected',
      })
    ).toThrow(/Duplicate sample collection blocked/i);

    // Recollection allowed if prior sample was marked Rejected
    const rejectedFirst = { ...firstSample, collectionStatus: 'Rejected' as const };
    const recollection = buildSampleCollectionRecord({
      actor: labTechActor,
      order,
      sampleType: 'Blood',
      existingSamples: [rejectedFirst],
      sampleCode: 'SMP-26-0003',
      collectionStatus: 'Collected',
      notes: 'Fresh draw after hemolysis rejection',
    });
    expect(recollection.sampleId).toBe('SMP-26-0003');
  });

  it('4. Computes threshold abnormal flags ONLY when reference ranges are configured and prevents lab self-verification', () => {
    // Unconfigured parameter always stays Unspecified — zero invented ranges!
    expect(computeAbnormalFlag('11.2', sampleTestUnconfigured.parameters[0])).toEqual({
      abnormalFlag: 'Unspecified',
      numericValue: 11.2,
    });

    // Explicitly configured parameter flags Low / Normal / High purely by numeric bounds
    expect(computeAbnormalFlag('3200', sampleTestUnconfigured.parameters[1]).abnormalFlag).toBe('Low');
    expect(computeAbnormalFlag('7500', sampleTestUnconfigured.parameters[1]).abnormalFlag).toBe('Normal');
    expect(computeAbnormalFlag('14800', sampleTestUnconfigured.parameters[1]).abnormalFlag).toBe('High');

    const order = buildDiagnosticOrderRecord({
      actor: doctorActor,
      patient: activePatient,
      consultation,
      testsCatalog: [sampleTestUnconfigured],
      packagesCatalog: [],
      selectedTestIds: ['test-cbc'],
      clinicalReason: 'CBC check',
      priority: 'Urgent',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      orderNumber: 'LAB-2026-0020',
    });
    const sample = buildSampleCollectionRecord({
      actor: labTechActor,
      order,
      sampleType: 'Blood',
      existingSamples: [],
      sampleCode: 'SMP-26-0020',
      collectionStatus: 'Collected',
    });

    expect(canActorProcessLabResults(receptionActor).allowed).toBe(false);
    expect(canActorProcessLabResults(labTechActor).allowed).toBe(true);

    const draftResult = buildOrUpdateDiagnosticResultRecord({
      actor: labTechActor,
      order,
      sample,
      testsCatalog: [sampleTestUnconfigured],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: 'test-cbc',
          testCode: 'CBC01',
          testName: 'Complete Blood Count (CBC)',
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '13.5',
          unit: 'g/dL',
        },
        {
          testId: 'test-cbc',
          testCode: 'CBC01',
          testName: 'Complete Blood Count (CBC)',
          parameterId: 'param_wbc',
          parameterName: 'WBC Count',
          value: '12400',
          unit: 'cells/mcL',
        },
      ],
      internalLabNotes: 'Analyzer calibrated; repeat smear clean.',
      reportSummaryNotes: 'CBC completed on automated analyzer.',
      reportNumber: 'RPT-LAB-2026-0020',
    });

    expect(draftResult.verificationStatus).toBe('Unverified');
    expect(draftResult.releasedToPatient).toBe(false);
    expect(draftResult.entries[0].abnormalFlag).toBe('Unspecified');
    expect(draftResult.entries[1].abnormalFlag).toBe('High');

    // Lab tech & Admin & Pharmacist CANNOT verify laboratory results
    expect(canActorVerifyDiagnosticResult(labTechActor, draftResult).allowed).toBe(false);
    expect(canActorVerifyDiagnosticResult(pharmaLabActor, draftResult).allowed).toBe(false);
    expect(canActorVerifyDiagnosticResult(adminActor, draftResult).allowed).toBe(false);
    expect(() =>
      verifyDiagnosticResultByDoctor({
        actor: labTechActor,
        result: draftResult,
        releaseToPatient: true,
      })
    ).toThrow(/Only a licensed Doctor/i);

    // Doctor verifies but initially withholds from Patient Portal
    const verifiedHeld = verifyDiagnosticResultByDoctor({
      actor: doctorActor,
      result: draftResult,
      releaseToPatient: false,
    });
    expect(verifiedHeld.verificationStatus).toBe('Verified');
    expect(verifiedHeld.releasedToPatient).toBe(false);
    expect(filterReleasedLabResultsForPatient([verifiedHeld], 'pat-1')).toHaveLength(0);

    // Lab staff cannot overwrite verified results
    expect(() =>
      buildOrUpdateDiagnosticResultRecord({
        actor: labTechActor,
        order,
        sample,
        testsCatalog: [sampleTestUnconfigured],
        existingResult: verifiedHeld,
        processingStatus: 'Completed',
        rawEntries: [],
        reportNumber: verifiedHeld.reportNumber,
      })
    ).toThrow(/Verified diagnostic results are locked/i);

    // Doctor releases & later amends with full revision trail
    const verifiedReleased = verifyDiagnosticResultByDoctor({
      actor: doctorActor,
      result: draftResult,
      releaseToPatient: true,
    });
    const portalVisible = filterReleasedLabResultsForPatient([verifiedReleased], 'pat-1');
    expect(portalVisible).toHaveLength(1);
    expect(portalVisible[0].internalLabNotes).toBeUndefined();
    expect(portalVisible[0].enteredByUid).toBeUndefined();
    expect(portalVisible[0].assignedLabStaffUid).toBeUndefined();

    // Accountant & non-lab Receptionist redaction check
    expect(redactDiagnosticResultForRole(verifiedReleased, accountantActor)).toBeNull();
    const recepRedacted = redactDiagnosticResultForRole(verifiedReleased, receptionActor);
    expect(recepRedacted?.entries).toEqual([]);
    expect(recepRedacted?.internalLabNotes).toBeUndefined();

    // Revision-preserving amendment
    const amended = amendVerifiedDiagnosticResult({
      actor: doctorActor,
      result: verifiedReleased,
      testsCatalog: [sampleTestUnconfigured],
      updatedEntries: [
        {
          testId: 'test-cbc',
          testCode: 'CBC01',
          testName: 'Complete Blood Count (CBC)',
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '13.8',
          unit: 'g/dL',
        },
      ],
      reason: 'Manual differential slide confirmation',
      reverifyImmediately: true,
    });
    expect(amended.revisionNumber).toBe(2);
    expect(amended.revisionHistory).toHaveLength(1);
    expect(amended.revisionHistory[0].reason).toBe('Manual differential slide confirmation');
    expect(amended.revisionHistory[0].previousEntries).toHaveLength(2);
  });

  it('5. Computes exact integer-paise diagnostic billing totals and blocks duplicate or wrong-branch billing', () => {
    const order = buildDiagnosticOrderRecord({
      actor: doctorActor,
      patient: activePatient,
      consultation,
      testsCatalog: [sampleTestUnconfigured, sampleTestTaxed],
      packagesCatalog: [],
      selectedTestIds: ['test-cbc', 'test-fbs'],
      clinicalReason: 'CBC + FBS panel',
      priority: 'Routine',
      orderingBranchId: 'branch-main',
      performingBranchId: 'branch-main',
      orderNumber: 'LAB-2026-0030',
    });

    const totals = computeDiagnosticOrderTotalsPaise(order);
    expect(totals.subtotalPaise).toBe(65000);
    expect(totals.taxPaise).toBe(1000); // 5% of Rs.200 = Rs.10.00
    expect(totals.grandTotalPaise).toBe(66000);
    expect(totals.grandTotal).toBe(660);

    // Wrong branch billing blocked without Admin cross-branch override
    const wrongBranchCheck = validateDiagnosticOrderForBilling({
      order,
      existingInvoices: [],
      billingBranchId: 'branch-north',
      allowCrossBranch: false,
    });
    expect(wrongBranchCheck.valid).toBe(false);
    expect(wrongBranchCheck.reason).toMatch(/Branch billing mismatch/i);

    const existingInv: Invoice = {
      id: 'inv-diag-1',
      invoiceNumber: 'INV-DIAG-001',
      date: '2026-06-15',
      time: '10:30 AM',
      type: 'diagnostic_only',
      patientId: activePatient.id,
      patientName: activePatient.name,
      patientPhone: activePatient.phone,
      doctorName: doctorActor.name,
      consultationFee: 0,
      serviceCategory: 'Diagnostic/Service Charges',
      serviceDescription: totals.description,
      serviceFee: totals.subtotal,
      items: [],
      subtotal: totals.subtotal,
      discountAmount: 0,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      paidAmount: totals.grandTotal,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      status: 'Active',
      billedBy: receptionActor.name,
      diagnosticOrderId: order.id,
      branchId: 'branch-main',
    };

    const dupCheck = validateDiagnosticOrderForBilling({
      order,
      existingInvoices: [existingInv],
      billingBranchId: 'branch-main',
    });
    expect(dupCheck.valid).toBe(false);
    expect(dupCheck.reason).toMatch(/Duplicate billing blocked/i);

    // Cancelled invoice releases order for fresh billing
    const cancelledCheck = validateDiagnosticOrderForBilling({
      order: { ...order, billingStatus: 'Unbilled', billedInvoiceId: undefined },
      existingInvoices: [{ ...existingInv, status: 'Cancelled', paymentStatus: 'Cancelled' }],
      billingBranchId: 'branch-main',
    });
    expect(cancelledCheck.valid).toBe(true);
  });
});
