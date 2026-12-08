/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  acknowledgeCriticalResultAlert,
  amendVerifiedDiagnosticResult,
  assertNotModifyingOwnLabPermissions,
  buildCriticalResultAlert,
  buildDiagnosticOrderRecord,
  buildDiagnosticQcRecord,
  buildOrUpdateDiagnosticResultRecord,
  buildSampleCollectionRecord,
  canActorAcknowledgeCriticalResult,
  canActorCancelDiagnosticOrder,
  canActorCollectSample,
  canActorConfigureLabQc,
  canActorCreateClinicalDiagnosticOrder,
  canActorProcessLabResults,
  canActorReviewLabQc,
  canActorVerifyDiagnosticResult,
  checkActiveQcSafetyForOrder,
  computeAbnormalFlag,
  computeDiagnosticOrderTotalsPaise,
  evaluateAndEscalateCriticalAlert,
  evaluateConfiguredCriticalRules,
  evaluateQcMeasurement,
  filterReleasedLabResultsForPatient,
  generateSampleBarcode,
  LabActorContext,
  normalizeParameterConfig,
  normalizeQcConfigInput,
  redactDiagnosticResultForRole,
  reviewDiagnosticQcRecord,
  validateDiagnosticOrderForBilling,
  validateDiagnosticTestInput,
  validateSampleForOrderProcessing,
  verifyDiagnosticResultByDoctor,
} from '../../src/lib/laboratory';
import {
  buildNotificationDedupKey,
  createSafeNotification,
  shouldSuppressDuplicateNotification,
} from '../../src/lib/notifications';
import { createAuditLogRecord } from '../../src/lib/auditLogger';
import {
  Consultation,
  CriticalEscalationPolicy,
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

describe('Phase 35 — Laboratory Quality Control, Critical Results & Diagnostic Safety', () => {
  const doctorMain: LabActorContext = {
    uid: 'doc-35-main',
    name: 'Dr. Rajesh Sharma',
    role: 'Doctor',
    status: 'active',
    department: 'General Internal Medicine',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const doctorNorth: LabActorContext = {
    uid: 'doc-35-north',
    name: 'Dr. Priya Nair',
    role: 'Doctor',
    status: 'active',
    department: 'Pediatrics',
    branchId: 'branch-north',
    branchIds: ['branch-north'],
  };

  const labTechMain: LabActorContext = {
    uid: 'lab-35-main',
    name: 'Kiran LabTech',
    role: 'Pharmacist',
    status: 'active',
    department: 'Diagnostics & Lab',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: true,
  };

  const supervisorLabOrAdmin: LabActorContext = {
    uid: 'adm-35-1',
    name: 'Dr. Clinic Director',
    role: 'Admin',
    status: 'active',
    department: 'Administration',
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
  };

  const receptionNoLab: LabActorContext = {
    uid: 'rec-35-1',
    name: 'Anita Desk',
    role: 'Receptionist',
    status: 'active',
    department: 'Front Desk',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    labAuthorized: false,
  };

  const accountantNoAccess: LabActorContext = {
    uid: 'acct-35-1',
    name: 'Suresh Accounts',
    role: 'Accountant',
    status: 'active',
    department: 'Finance',
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const patientA: Patient = {
    id: 'pat-35-a',
    patientId: 'SC-2026-2001',
    name: 'Aarav Sen',
    phone: '9800011122',
    age: 42,
    gender: 'Male',
    status: 'Active',
    bloodGroup: 'A+',
    address: 'Bengaluru',
    registrationDate: '2026-01-10',
    lastVisit: '2026-06-15',
    allergies: [],
    chronicConditions: [],
    emergencyContact: { name: 'Riya Sen', phone: '9800011123', relationship: 'Spouse' },
  };

  const patientB: Patient = {
    ...patientA,
    id: 'pat-35-b',
    patientId: 'SC-2026-2002',
    name: 'Neha Rao',
  };

  const consultationA: Consultation = {
    id: 'cons-35-a',
    patientId: patientA.id,
    patientName: patientA.name,
    doctorId: 'doc-1',
    doctorName: doctorMain.name,
    date: '2026-06-20',
    vitals: { bloodPressure: '122/78', pulse: 76, temperature: 98.6, weight: 70, spo2: 99 },
    chiefComplaints: 'Weakness',
    diagnosis: 'Workup',
    prescriptions: [],
    clinicalNotes: 'Check CBC',
    followUpDays: 3,
    prescriptionStatus: 'Approved',
    branchId: 'branch-main',
  };

  const catalogBloodTest: DiagnosticTestCatalogItem = {
    id: 'test-cbc-35',
    testCode: 'CBC35',
    name: 'Complete Blood Count',
    category: 'Hematology',
    description: 'Blood count panel',
    sampleType: 'Blood',
    preparationInstructions: 'None',
    turnaroundHours: 4,
    price: 500,
    taxPercent: 0,
    active: true,
    branchIds: ['branch-main', 'branch-north'],
    parameters: [
      {
        parameterId: 'param_hb',
        name: 'Hemoglobin',
        unit: 'g/dL',
        referenceRangeConfigured: false,
        criticalRuleConfigured: true,
        criticalMin: 7.0,
        configuredByUid: doctorMain.uid,
        configuredByName: doctorMain.name,
        configuredAt: '2026-06-01T08:00:00Z',
      },
      {
        parameterId: 'param_plt',
        name: 'Platelet Count',
        unit: 'cells/mcL',
        referenceRangeConfigured: false,
        criticalRuleConfigured: false,
      },
    ],
    createdAt: '2026-06-01T08:00:00Z',
    updatedAt: '2026-06-01T08:00:00Z',
  };

  const orderA = buildDiagnosticOrderRecord({
    actor: doctorMain,
    patient: patientA,
    consultation: consultationA,
    testsCatalog: [catalogBloodTest],
    packagesCatalog: [],
    selectedTestIds: [catalogBloodTest.id],
    clinicalReason: 'Evaluate hemoglobin',
    priority: 'Urgent',
    orderingBranchId: 'branch-main',
    performingBranchId: 'branch-main',
    orderNumber: 'LAB-2026-3501',
    id: 'ord-35-a',
  });

  const orderB = buildDiagnosticOrderRecord({
    actor: doctorMain,
    patient: patientB,
    consultation: { ...consultationA, id: 'cons-35-b', patientId: patientB.id, patientName: patientB.name },
    testsCatalog: [catalogBloodTest],
    packagesCatalog: [],
    selectedTestIds: [catalogBloodTest.id],
    clinicalReason: 'Pre-op CBC',
    priority: 'Routine',
    orderingBranchId: 'branch-main',
    performingBranchId: 'branch-main',
    orderNumber: 'LAB-2026-3502',
    id: 'ord-35-b',
  });

  const validSampleA = buildSampleCollectionRecord({
    actor: labTechMain,
    order: orderA,
    sampleType: 'Blood',
    existingSamples: [],
    sampleCode: 'SMP-35-0001',
    collectionStatus: 'Collected',
    expiresAt: '2099-01-01T00:00:00Z',
    id: 'smp-35-a1',
  });

  const validSampleB = buildSampleCollectionRecord({
    actor: labTechMain,
    order: orderB,
    sampleType: 'Blood',
    existingSamples: [],
    sampleCode: 'SMP-35-0002',
    collectionStatus: 'Collected',
    id: 'smp-35-b1',
  });

  it('35.1 Blocks wrong sample/order association and patient-order identity mismatches', () => {
    const orderMismatch = validateSampleForOrderProcessing({
      actor: labTechMain,
      order: orderA,
      sample: validSampleB,
    });
    expect(orderMismatch.valid).toBe(false);
    expect(orderMismatch.code).toBe('sample_order_mismatch');

    const patientTamperedSample = {
      ...validSampleA,
      patientId: patientB.id,
      patientName: patientB.name,
    };
    const patientMismatch = validateSampleForOrderProcessing({
      actor: labTechMain,
      order: orderA,
      sample: patientTamperedSample,
    });
    expect(patientMismatch.valid).toBe(false);
    expect(patientMismatch.code).toBe('patient_order_mismatch');

    expect(() =>
      buildOrUpdateDiagnosticResultRecord({
        actor: labTechMain,
        order: orderA,
        sample: validSampleB,
        testsCatalog: [catalogBloodTest],
        processingStatus: 'Completed',
        rawEntries: [
          {
            testId: catalogBloodTest.id,
            testCode: catalogBloodTest.testCode,
            testName: catalogBloodTest.name,
            parameterId: 'param_hb',
            parameterName: 'Hemoglobin',
            value: '12.1',
          },
        ],
        reportNumber: 'RPT-35-MISMATCH',
      })
    ).toThrow(/Sample mismatch blocked/i);
  });

  it('35.2 Rejects invalid sample types vs test catalog and requires documented recollection', () => {
    expect(() =>
      buildSampleCollectionRecord({
        actor: labTechMain,
        order: orderA,
        sampleType: 'Urine',
        existingSamples: [],
        sampleCode: 'SMP-35-WRONG-TYPE',
        collectionStatus: 'Collected',
      })
    ).toThrow(/Invalid sample type "Urine"/i);

    const legacyWrongTypeSample = { ...validSampleA, sampleType: 'Urine' as const };
    const res = validateSampleForOrderProcessing({
      actor: labTechMain,
      order: orderA,
      sample: legacyWrongTypeSample,
    });
    expect(res.valid).toBe(false);
    expect(res.code).toBe('invalid_sample_type');
    expect(res.requiresRecollection).toBe(true);
  });

  it('35.3 Blocks duplicate sample processing, expired samples, and tracks documented recollection', () => {
    const expiredSample = {
      ...validSampleA,
      expiresAt: '2020-01-01T00:00:00Z',
    };
    const expiredCheck = validateSampleForOrderProcessing({
      actor: labTechMain,
      order: orderA,
      sample: expiredSample,
      nowIso: '2026-06-20T12:00:00Z',
    });
    expect(expiredCheck.valid).toBe(false);
    expect(expiredCheck.code).toBe('sample_expired');
    expect(expiredCheck.requiresRecollection).toBe(true);

    const existingActiveResult = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '12.8',
        },
      ],
      reportNumber: 'RPT-35-001',
      id: 'res-35-1',
    });

    const secondSampleSameOrder = { ...validSampleA, id: 'smp-35-a2', sampleId: 'SMP-35-0001B' };
    const dupProc = validateSampleForOrderProcessing({
      actor: labTechMain,
      order: orderA,
      sample: secondSampleSameOrder,
      existingResultsForOrder: [existingActiveResult],
    });
    expect(dupProc.valid).toBe(false);
    expect(dupProc.code).toBe('duplicate_sample_processing');

    const rejectedSample = {
      ...validSampleA,
      collectionStatus: 'Recollection Required' as const,
      rejectionReason: 'Hemolyzed specimen',
    };
    const recollected = buildSampleCollectionRecord({
      actor: labTechMain,
      order: orderA,
      sampleType: 'Blood',
      existingSamples: [rejectedSample],
      sampleCode: 'SMP-35-RECOL',
      collectionStatus: 'Collected',
      recollectionOfSampleId: rejectedSample.id,
      notes: 'Recollected cleanly after hemolysis rejection',
    });
    expect(recollected.recollectionOfSampleId).toBe(rejectedSample.id);
    expect(recollected.trackingHistory[0].notes).toMatch(/Recollected/i);
  });

  it('35.4 Handles QC limits without inventing thresholds, enforces QC failure documentation, segregation of duties, and safety holds', () => {
    const unconfiguredQc = normalizeQcConfigInput(
      {
        controlTestName: 'CBC Internal Unconfigured Control',
        diagnosticTestId: catalogBloodTest.id,
        diagnosticTestCode: catalogBloodTest.testCode,
        diagnosticTestName: catalogBloodTest.name,
        unit: 'g/dL',
        qcLimitsConfigured: false,
        active: true,
        branchIds: ['branch-main'],
      },
      supervisorLabOrAdmin
    );
    expect(unconfiguredQc.qcLimitsConfigured).toBe(false);
    expect(unconfiguredQc.minLimit).toBeUndefined();
    expect(evaluateQcMeasurement('14.0', unconfiguredQc).suggestedStatus).toBe('Pending Review');

    const configuredQc = normalizeQcConfigInput(
      {
        controlTestName: 'CBC Tri-Level Level 2',
        diagnosticTestId: catalogBloodTest.id,
        diagnosticTestCode: catalogBloodTest.testCode,
        diagnosticTestName: catalogBloodTest.name,
        unit: 'g/dL',
        qcLimitsConfigured: true,
        minLimit: 11.5,
        maxLimit: 13.5,
        active: true,
        branchIds: ['branch-main'],
      },
      supervisorLabOrAdmin
    );

    // Failed QC run requires failure reason + corrective action
    expect(() =>
      buildDiagnosticQcRecord({
        actor: labTechMain,
        config: configuredQc,
        qcNumber: 'QC-35-01',
        branchId: 'branch-main',
        qcResult: '15.2',
      })
    ).toThrow(/QC failure reason and documented corrective action are mandatory/i);

    const failedQc = buildDiagnosticQcRecord({
      actor: labTechMain,
      config: configuredQc,
      qcNumber: 'QC-35-01',
      branchId: 'branch-main',
      qcResult: '15.2',
      failureReason: 'Control +2SD above clinic limit',
      correctiveAction: 'Recalibrated analyzer and quarantined reagent lot',
      blocksTestProcessing: true,
    });
    expect(failedQc.reviewStatus).toBe('Failed');
    expect(failedQc.qcHistory).toHaveLength(1);

    // Segregation of duties: technician who recorded QC cannot clear their own QC failure
    expect(canActorReviewLabQc(labTechMain, failedQc).allowed).toBe(false);
    expect(() =>
      reviewDiagnosticQcRecord({
        actor: labTechMain,
        record: failedQc,
        newStatus: 'Cleared',
      })
    ).toThrow(/Segregation of duties/i);

    // Active QC hold blocks test result processing on branch-main
    const qcSafety = checkActiveQcSafetyForOrder({
      order: orderA,
      qcRecords: [failedQc],
      performingBranchId: 'branch-main',
    });
    expect(qcSafety.blocked).toBe(true);
    expect(() =>
      buildOrUpdateDiagnosticResultRecord({
        actor: labTechMain,
        order: orderA,
        sample: validSampleA,
        testsCatalog: [catalogBloodTest],
        qcRecords: [failedQc],
        processingStatus: 'Completed',
        rawEntries: [
          {
            testId: catalogBloodTest.id,
            testCode: catalogBloodTest.testCode,
            testName: catalogBloodTest.name,
            parameterId: 'param_hb',
            parameterName: 'Hemoglobin',
            value: '13.0',
          },
        ],
        reportNumber: 'RPT-35-BLOCKED',
      })
    ).toThrow(/QC Safety Hold/i);

    // Supervisor clears failed QC with corrective review -> processing unblocked & history preserved
    const clearedQc = reviewDiagnosticQcRecord({
      actor: supervisorLabOrAdmin,
      record: failedQc,
      newStatus: 'Cleared',
      correctiveAction: 'Calibration verified; repeat QC within configured range',
      blocksTestProcessing: false,
    });
    expect(clearedQc.qcHistory).toHaveLength(2);
    expect(
      checkActiveQcSafetyForOrder({
        order: orderA,
        qcRecords: [clearedQc],
        performingBranchId: 'branch-main',
      }).blocked
    ).toBe(false);
  });

  it('35.5 Enforces critical result authorization using only configured rules or authorized assessment (no invented thresholds or auto-diagnosis)', () => {
    const baseResult = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '6.2',
          unit: 'g/dL',
        },
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_plt',
          parameterName: 'Platelet Count',
          value: '12000',
          unit: 'cells/mcL',
        },
      ],
      reportNumber: 'RPT-35-CRIT',
      id: 'res-35-crit',
    });

    // Only Hemoglobin triggers configured rule; Platelets (criticalRuleConfigured: false) is NEVER guessed
    const ruleEval = evaluateConfiguredCriticalRules(baseResult.entries, [catalogBloodTest]);
    expect(ruleEval.triggered).toBe(true);
    expect(ruleEval.matchedParameters).toHaveLength(1);
    expect(ruleEval.matchedParameters[0]).toMatch(/Hemoglobin <= 7/);

    // Accountant & non-lab Receptionist cannot raise critical alerts
    expect(() =>
      buildCriticalResultAlert({
        actor: accountantNoAccess,
        result: baseResult,
        order: orderA,
        alertNumber: 'CRIT-01',
        criticalBasis: 'Authorized Professional Assessment',
        clinicalJustification: 'Attempt by unauthorized role',
      })
    ).toThrow(/Only Admin or lab-authorized personnel/i);

    expect(() =>
      buildCriticalResultAlert({
        actor: labTechMain,
        result: baseResult,
        order: orderA,
        alertNumber: 'CRIT-01',
        criticalBasis: 'Configured Clinical Rule',
        clinicalJustification: 'Configured rule matched without summary',
      })
    ).toThrow(/Configured Clinical Rule basis requires an explicit clinic-configured rule match/i);

    const alert = buildCriticalResultAlert({
      actor: labTechMain,
      result: baseResult,
      order: orderA,
      alertNumber: 'CRIT-01',
      criticalBasis: 'Configured Clinical Rule',
      configuredRuleSummary: ruleEval.ruleSummary,
      clinicalJustification: `Rule matched: ${ruleEval.ruleSummary}`,
      nowIso: '2026-06-20T10:00:00Z',
    });
    expect(alert.status).toBe('Pending Acknowledgement');
    expect(alert.alertHistory.map((h) => h.event)).toEqual(['Created', 'Notified']);
  });

  it('35.6 Requires Doctor-only critical acknowledgement with timestamp and preserves alert history', () => {
    const result = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '6.5',
        },
      ],
      reportNumber: 'RPT-35-ACK',
      id: 'res-35-ack',
    });

    const alert = buildCriticalResultAlert({
      actor: labTechMain,
      result,
      order: orderA,
      alertNumber: 'CRIT-ACK-1',
      criticalBasis: 'Authorized Professional Assessment',
      clinicalJustification: 'Lab specialist verified repeat analyzer run at 6.5 g/dL',
      nowIso: '2026-06-20T10:00:00Z',
    });

    // Non-doctors (Admin, Lab Tech, Receptionist) cannot acknowledge on behalf of Doctor
    expect(canActorAcknowledgeCriticalResult(supervisorLabOrAdmin, alert).allowed).toBe(false);
    expect(canActorAcknowledgeCriticalResult(labTechMain, alert).allowed).toBe(false);
    expect(canActorAcknowledgeCriticalResult(receptionNoLab, alert).allowed).toBe(false);

    const acked = acknowledgeCriticalResultAlert({
      actor: doctorMain,
      alert,
      acknowledgementNotes: 'Reviewed directly with attending care team.',
      nowIso: '2026-06-20T10:12:00Z',
    });
    expect(acked.status).toBe('Acknowledged');
    expect(acked.acknowledgedByUid).toBe(doctorMain.uid);
    expect(acked.acknowledgedAt).toBe('2026-06-20T10:12:00Z');
    expect(acked.alertHistory).toHaveLength(3);
    expect(acked.alertHistory[2].event).toBe('Acknowledged');

    // Duplicate acknowledgement rejected
    expect(() =>
      acknowledgeCriticalResultAlert({ actor: doctorMain, alert: acked })
    ).toThrow(/already been acknowledged/i);
  });

  it('35.7 Enforces configured escalation window & supervisor policy before escalating pending critical alerts', () => {
    const policy: CriticalEscalationPolicy = {
      enabled: true,
      escalationWindowMinutes: 30,
      escalationSupervisorUid: supervisorLabOrAdmin.uid,
      escalationSupervisorName: supervisorLabOrAdmin.name,
      escalationSupervisorRole: 'Admin',
      configuredByUid: supervisorLabOrAdmin.uid,
      configuredByName: supervisorLabOrAdmin.name,
      configuredAt: '2026-06-01T08:00:00Z',
      updatedAt: '2026-06-01T08:00:00Z',
    };

    const result = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '6.1',
        },
      ],
      reportNumber: 'RPT-35-ESC',
      id: 'res-35-esc',
    });

    const alert = buildCriticalResultAlert({
      actor: labTechMain,
      result,
      order: orderA,
      alertNumber: 'CRIT-ESC-1',
      criticalBasis: 'Authorized Professional Assessment',
      clinicalJustification: 'Repeat confirmation low hemoglobin',
      policy,
      nowIso: '2026-06-20T10:00:00Z',
    });

    // Disabled policy rejected
    expect(() =>
      evaluateAndEscalateCriticalAlert({
        actor: supervisorLabOrAdmin,
        alert,
        policy: { ...policy, enabled: false },
        nowIso: '2026-06-20T10:45:00Z',
      })
    ).toThrow(/not configured or disabled/i);

    // Before 30-min configured window has elapsed, automatic escalation is blocked
    expect(() =>
      evaluateAndEscalateCriticalAlert({
        actor: supervisorLabOrAdmin,
        alert,
        policy,
        nowIso: '2026-06-20T10:15:00Z',
      })
    ).toThrow(/Escalation window.*has not elapsed/i);

    // After configured window elapses, escalates cleanly to configured supervisor
    const escalated = evaluateAndEscalateCriticalAlert({
      actor: supervisorLabOrAdmin,
      alert,
      policy,
      nowIso: '2026-06-20T10:35:00Z',
    });
    expect(escalated.status).toBe('Escalated');
    expect(escalated.escalatedToUid).toBe(supervisorLabOrAdmin.uid);
    expect(escalated.escalatedAt).toBe('2026-06-20T10:35:00Z');
    expect(escalated.alertHistory[2].event).toBe('Escalated');
  });

  it('35.8 Preserves original verification, revision history, and holds amended reports from Patient Portal until re-verified', () => {
    const draft = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '13.1',
          unit: 'g/dL',
        },
      ],
      internalLabNotes: 'QC level 1 verified prior to run.',
      reportSummaryNotes: 'Automated run completed.',
      reportNumber: 'RPT-35-AMEND',
      id: 'res-35-amend',
    });

    const verified = verifyDiagnosticResultByDoctor({
      actor: doctorMain,
      result: draft,
      releaseToPatient: true,
    });
    expect(verified.originalVerifiedAt).toBeTruthy();

    // Missing or too-short amendment reason blocked
    expect(() =>
      amendVerifiedDiagnosticResult({
        actor: doctorMain,
        result: verified,
        testsCatalog: [catalogBloodTest],
        updatedEntries: [],
        reason: 'fix',
      })
    ).toThrow(/minimum 5 characters/i);

    // Amend without immediate re-verification withdraws patient portal release cleanly
    const amendedPending = amendVerifiedDiagnosticResult({
      actor: doctorMain,
      result: verified,
      testsCatalog: [catalogBloodTest],
      updatedEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '13.4',
          unit: 'g/dL',
        },
      ],
      reason: 'Repeat analyzer calibration adjustment verified',
      reverifyImmediately: false,
    });
    expect(amendedPending.verificationStatus).toBe('Amended');
    expect(amendedPending.releasedToPatient).toBe(false);
    expect(amendedPending.originalVerifiedByName).toBe(doctorMain.name);
    expect(amendedPending.revisionNumber).toBe(2);
    expect(amendedPending.revisionHistory).toHaveLength(1);
    expect(amendedPending.revisionHistory[0].previousVerificationStatus).toBe('Verified');
    expect(filterReleasedLabResultsForPatient([amendedPending], patientA.id)).toHaveLength(0);

    // Re-verification & release keeps full revision trail and matches latest values
    const reverified = verifyDiagnosticResultByDoctor({
      actor: doctorMain,
      result: amendedPending,
      releaseToPatient: true,
    });
    const portalReports = filterReleasedLabResultsForPatient([reverified], patientA.id);
    expect(portalReports).toHaveLength(1);
    expect(portalReports[0].entries[0].value).toBe('13.4');
    expect(portalReports[0].internalLabNotes).toBeUndefined();
  });

  it('35.9 Restricts Patient Portal output to verified-released own reports and strips internal/QC/staff fields', () => {
    const draft = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '14.2',
        },
      ],
      internalLabNotes: 'Internal QC deviation note — staff only',
      reportNumber: 'RPT-35-PORTAL',
      id: 'res-35-portal',
    });

    // Unverified excluded
    expect(filterReleasedLabResultsForPatient([draft], patientA.id)).toHaveLength(0);

    const verifiedUnreleased = verifyDiagnosticResultByDoctor({
      actor: doctorMain,
      result: draft,
      releaseToPatient: false,
    });
    expect(filterReleasedLabResultsForPatient([verifiedUnreleased], patientA.id)).toHaveLength(0);

    const verifiedReleased = verifyDiagnosticResultByDoctor({
      actor: doctorMain,
      result: { ...verifiedUnreleased, criticalFlaggedByUid: labTechMain.uid },
      releaseToPatient: true,
    });
    // Cross-patient denied
    expect(filterReleasedLabResultsForPatient([verifiedReleased], patientB.id)).toHaveLength(0);

    // Own patient sees report without internal notes or staff UIDs
    const visible = filterReleasedLabResultsForPatient([verifiedReleased], patientA.id);
    expect(visible).toHaveLength(1);
    expect(visible[0].internalLabNotes).toBeUndefined();
    expect(visible[0].enteredByUid).toBeUndefined();
    expect(visible[0].assignedLabStaffUid).toBeUndefined();
    expect(visible[0].criticalFlaggedByUid).toBeUndefined();
  });

  it('35.10 Enforces branch-level permissions and blocks self-modification of lab permissions', () => {
    expect(() =>
      assertNotModifyingOwnLabPermissions(labTechMain.uid, labTechMain.uid, 'kiran@smartcare.test', 'kiran@smartcare.test')
    ).toThrow(/cannot modify their own permissions or lab authorization/i);

    expect(() =>
      assertNotModifyingOwnLabPermissions('u1', 'u2', 'User@Clinic.com', 'user@clinic.com')
    ).toThrow(/cannot modify their own permissions/i);

    expect(canActorConfigureLabQc(receptionNoLab).allowed).toBe(false);
    expect(canActorConfigureLabQc(accountantNoAccess).allowed).toBe(false);

    // North-branch doctor cannot verify or amend Main-branch result
    const mainResult = buildOrUpdateDiagnosticResultRecord({
      actor: labTechMain,
      order: orderA,
      sample: validSampleA,
      testsCatalog: [catalogBloodTest],
      processingStatus: 'Completed',
      rawEntries: [
        {
          testId: catalogBloodTest.id,
          testCode: catalogBloodTest.testCode,
          testName: catalogBloodTest.name,
          parameterId: 'param_hb',
          parameterName: 'Hemoglobin',
          value: '13.5',
        },
      ],
      reportNumber: 'RPT-35-BR',
      id: 'res-35-br',
    });

    expect(() =>
      verifyDiagnosticResultByDoctor({ actor: doctorNorth, result: mainResult, releaseToPatient: true })
    ).toThrow(/branch access/i);

    const northOrder = buildDiagnosticOrderRecord({
      actor: doctorNorth,
      patient: patientA,
      consultation: { ...consultationA, branchId: 'branch-north' },
      testsCatalog: [catalogBloodTest],
      packagesCatalog: [],
      selectedTestIds: [catalogBloodTest.id],
      clinicalReason: 'North branch CBC',
      priority: 'Routine',
      orderingBranchId: 'branch-north',
      performingBranchId: 'branch-north',
      orderNumber: 'LAB-2026-NORTH',
      id: 'ord-35-north',
    });

    const qcNorthConfig = normalizeQcConfigInput(
      {
        controlTestName: 'North Hematology QC',
        diagnosticTestId: catalogBloodTest.id,
        diagnosticTestCode: catalogBloodTest.testCode,
        diagnosticTestName: catalogBloodTest.name,
        qcLimitsConfigured: false,
        active: true,
        branchIds: ['branch-north'],
      },
      supervisorLabOrAdmin
    );

    expect(() =>
      buildDiagnosticQcRecord({
        actor: labTechMain,
        config: qcNorthConfig,
        qcNumber: 'QC-N-1',
        branchId: 'branch-north',
        qcResult: '12.5',
      })
    ).toThrow(/not authorized to record QC for branch/i);

    expect(() =>
      buildCriticalResultAlert({
        actor: doctorNorth,
        result: mainResult,
        order: orderA,
        alertNumber: 'CRIT-BR-FAIL',
        criticalBasis: 'Authorized Professional Assessment',
        clinicalJustification: 'Cross-branch unauthorized alert',
      })
    ).toThrow(/lacks branch permission/i);

    expect(northOrder.performingBranchId).toBe('branch-north');
  });

  it('35.11 Deduplicates Phase 35 laboratory safety notifications and redacts sensitive clinical phrasing', () => {
    const first = createSafeNotification({
      id: 'notif-qc-1',
      recipientRoles: ['Admin', 'Doctor'],
      title: 'QC Safety Hold · QC-35-01',
      message: 'QC run QC-35-01 for CBC35 failed at branch-main; processing held.',
      type: 'lab_qc_failure',
      category: 'laboratory',
      relatedRecordId: 'qc-35-01',
      actionModule: 'laboratory',
      priority: 'high',
      dedupKey: buildNotificationDedupKey({
        type: 'lab_qc_failure',
        recipientRoles: ['Admin', 'Doctor'],
        relatedRecordId: 'qc-35-01',
        title: 'QC Safety Hold · QC-35-01',
      }),
    });

    const duplicateCandidate = createSafeNotification({
      id: 'notif-qc-2',
      recipientRoles: ['Admin', 'Doctor'],
      title: 'QC Safety Hold · QC-35-01',
      message: 'Duplicate alert within dedup window.',
      type: 'lab_qc_failure',
      category: 'laboratory',
      relatedRecordId: 'qc-35-01',
      actionModule: 'laboratory',
      priority: 'high',
      dedupKey: first.dedupKey,
    });

    expect(shouldSuppressDuplicateNotification([first], duplicateCandidate, 60)).toBeTruthy();

    const critNotif = createSafeNotification({
      recipientRoles: ['Doctor', 'Admin'],
      title: 'Critical Result · RPT-35-CRIT',
      message: 'Lab result for diagnosis details flagged critical.',
      type: 'lab_critical_result',
      category: 'laboratory',
      relatedRecordId: 'crit-1',
    });
    expect(critNotif.message).not.toMatch(/\bdiagnosis\b/i);
    expect(critNotif.message).toMatch(/\[redacted clinical term\]/);
  });

  it('35.12 Generates sanitized append-only audit events for QC, sample safety, critical ack, and amendments', () => {
    const audit = createAuditLogRecord({
      actorUid: doctorMain.uid,
      staffId: 'SC-EMP-002',
      userName: doctorMain.name,
      userRole: 'Doctor',
      action: 'lab_critical_acknowledged',
      module: 'Laboratory',
      targetId: 'crit-35-1',
      result: 'Success',
      metadata: {
        alertNumber: 'CRIT-01',
        clinicalNotes: 'Should be stripped by audit sanitizer',
        orderNumber: 'LAB-2026-3501',
      },
      details: 'Doctor acknowledged critical laboratory notification CRIT-01.',
    });

    expect(audit.action).toBe('LAB_CRITICAL_ACKNOWLEDGED');
    expect(audit.metadata?.alertNumber).toBe('CRIT-01');
    expect(audit.metadata?.clinicalNotes).toBeUndefined();
  });
});

