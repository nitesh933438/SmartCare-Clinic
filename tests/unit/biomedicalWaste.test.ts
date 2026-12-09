import { describe, it, expect } from 'vitest';
import {
  WasteActorContext,
  createWasteCategoryConfig,
  updateWasteCategoryConfig,
  createWasteCollectionRecord,
  verifyWasteCollectionRecord,
  createWasteStorageLocation,
  transferCollectionToTemporaryStorage,
  adjustTemporaryStorageQuantity,
  isStoredCollectionOverdue,
  createWasteAgencyVendor,
  createWasteHandoverRecord,
  confirmWasteDisposal,
  flagHandoverException,
  createWasteComplianceChecklist,
  assertChecklistMutable,
  reportWasteComplianceException,
  assignWasteCorrectiveAction,
  resolveWasteComplianceException,
  closeWasteComplianceException,
  buildZeroPiiAgencySummary,
  computeWasteDashboardMetrics,
  validateSecureWasteDocumentKeys,
} from '../../src/lib/biomedicalWaste';
import {
  WasteCategoryConfig,
  WasteCollectionRecord,
  WasteStorageLocation,
  WasteAgencyVendor,
  WasteHandoverRecord,
  WasteDisposalRecord,
  WasteComplianceExceptionRecord,
} from '../../src/types/clinic';

// Fictional test actors only
const adminActor: WasteActorContext = {
  uid: 'uid-admin-test',
  name: 'Test Admin',
  role: 'Admin',
  status: 'active',
  branchId: 'branch-main',
};

const doctorMain: WasteActorContext = {
  uid: 'uid-doc-main',
  name: 'Dr. Test Main',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const doctorNorth: WasteActorContext = {
  uid: 'uid-doc-north',
  name: 'Dr. Test North',
  role: 'Doctor',
  status: 'active',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
};

const receptionistMain: WasteActorContext = {
  uid: 'uid-rec-main',
  name: 'Test Receptionist',
  role: 'Receptionist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const pharmacistMain: WasteActorContext = {
  uid: 'uid-pharm-main',
  name: 'Test Pharmacist',
  role: 'Pharmacist',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

const accountantMain: WasteActorContext = {
  uid: 'uid-acc-main',
  name: 'Test Accountant',
  role: 'Accountant',
  status: 'active',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
};

function makeTestCategories(): WasteCategoryConfig[] {
  const general = createWasteCategoryConfig({
    actor: adminActor,
    name: 'General Clinic Paper & Packaging',
    categoryType: 'General Non-Hazardous Waste',
    description: 'Non-contaminated clinic paper and packaging material.',
    segregationInstructions: 'Place in clinic-configured non-hazardous bin.',
    containerLabel: 'Clinic Bin G-1',
    defaultUnit: 'kg',
    maxStorageHours: 72,
    existingCategories: [],
    nowIso: '2026-06-01T08:00:00.000Z',
  });
  const infectious = createWasteCategoryConfig({
    actor: adminActor,
    name: 'Clinical Infectious Dressings',
    categoryType: 'Biomedical Infectious Waste',
    description: 'Used clinical swabs and dressing material from OPD.',
    segregationInstructions: 'Seal inside leak-resistant clinic-configured container.',
    containerLabel: 'Clinic Bin INF-1',
    defaultUnit: 'kg',
    maxStorageHours: 48,
    existingCategories: [general],
    nowIso: '2026-06-01T08:05:00.000Z',
  });
  const pharma = createWasteCategoryConfig({
    actor: adminActor,
    name: 'Expired Pharmacy Stock',
    categoryType: 'Pharmaceutical Waste',
    description: 'Expired or damaged non-usable medicine stock.',
    segregationInstructions: 'Quarantine and seal inside labeled pharmacy waste container.',
    containerLabel: 'Clinic Bin PH-1',
    defaultUnit: 'boxes',
    maxStorageHours: 96,
    existingCategories: [general, infectious],
    nowIso: '2026-06-01T08:10:00.000Z',
  });
  return [general, infectious, pharma];
}

function makeTestAgency(categories: WasteCategoryConfig[]): WasteAgencyVendor {
  return createWasteAgencyVendor({
    actor: adminActor,
    name: 'Fictional EcoDisposal Services',
    authorizationReference: 'AUTH-TEST-9001',
    contactPerson: 'Test Coordinator',
    phone: '+91-90000-00001',
    email: 'ops@example.invalid',
    address: 'Plot 99, Fictional Industrial Zone',
    branchIds: ['branch-main'],
    acceptedCategoryIds: categories.map((c) => c.id),
    serviceFeePaisePerPickup: 150000,
    existingAgencies: [],
    nowIso: '2026-06-01T09:00:00.000Z',
  });
}

describe('Phase 61 — Biomedical Waste Management & Disposal Tracking', () => {
  // 1. Waste category configuration and permissions
  it('1. enforces Admin-only category configuration and supports editable clinic instructions', () => {
    const categories = makeTestCategories();
    expect(categories[0].categoryCode).toBe('WCAT-001');
    expect(categories[1].categoryCode).toBe('WCAT-002');

    // Non-admin blocked from creating or updating categories
    expect(() =>
      createWasteCategoryConfig({
        actor: doctorMain,
        name: 'Unauthorized Category',
        categoryType: 'Sharps Waste',
        description: 'Should be blocked for Doctor.',
        segregationInstructions: 'Should fail role check.',
        defaultUnit: 'containers',
        maxStorageHours: 48,
        existingCategories: categories,
      })
    ).toThrow(/Permission denied/i);

    expect(() =>
      updateWasteCategoryConfig({
        actor: receptionistMain,
        existing: categories[0],
        updates: { active: false },
      })
    ).toThrow(/Permission denied/i);

    // Admin can edit instructions & active status cleanly
    const updated = updateWasteCategoryConfig({
      actor: adminActor,
      existing: categories[0],
      updates: {
        segregationInstructions: 'Updated internal clinic segregation note.',
        active: false,
      },
    });
    expect(updated.active).toBe(false);
    expect(updated.segregationInstructions).toContain('Updated internal');
  });

  // 2. Collection record creation and role restrictions
  it('2. creates collection records and enforces role-based category permissions', () => {
    const [general, infectious, pharma] = makeTestCategories();

    // Receptionist allowed general non-hazardous waste, blocked from infectious & pharma
    const recCol = createWasteCollectionRecord({
      actor: receptionistMain,
      branchId: 'branch-main',
      department: 'Front Desk',
      room: 'Reception Counter',
      collectionDate: '2026-06-02',
      collectionTime: '10:00',
      category: general,
      quantity: 2.5,
      unit: 'kg',
      existingCollections: [],
      nowIso: '2026-06-02T10:00:00.000Z',
    });
    expect(recCol.collectionCode).toBe('WCOL-2026-0001');
    expect(recCol.status).toBe('Recorded');

    expect(() =>
      createWasteCollectionRecord({
        actor: receptionistMain,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Procedure Room 1',
        collectionDate: '2026-06-02',
        collectionTime: '10:15',
        category: infectious,
        quantity: 1.2,
        unit: 'kg',
        existingCollections: [recCol],
      })
    ).toThrow(/Permission denied/i);

    // Pharmacist allowed pharmaceutical waste, blocked from infectious waste
    const phCol = createWasteCollectionRecord({
      actor: pharmacistMain,
      branchId: 'branch-main',
      department: 'Pharmacy',
      room: 'Dispensing Store',
      collectionDate: '2026-06-02',
      collectionTime: '11:00',
      category: pharma,
      quantity: 3,
      unit: 'boxes',
      existingCollections: [recCol],
      nowIso: '2026-06-02T11:00:00.000Z',
    });
    expect(phCol.collectionCode).toBe('WCOL-2026-0002');

    expect(() =>
      createWasteCollectionRecord({
        actor: pharmacistMain,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Dressing Room',
        collectionDate: '2026-06-02',
        collectionTime: '11:15',
        category: infectious,
        quantity: 1,
        unit: 'kg',
        existingCollections: [recCol, phCol],
      })
    ).toThrow(/Permission denied/i);

    // Accountant is read-only and blocked from creating any waste collection
    expect(() =>
      createWasteCollectionRecord({
        actor: accountantMain,
        branchId: 'branch-main',
        department: 'Accounts',
        room: 'Office 1',
        collectionDate: '2026-06-02',
        collectionTime: '11:30',
        category: general,
        quantity: 1,
        unit: 'kg',
        existingCollections: [],
      })
    ).toThrow(/Permission denied/i);
  });

  // 3. Quantity and unit validation
  it('3. rejects zero, negative, NaN quantities and invalid measurement units', () => {
    const [, infectious] = makeTestCategories();

    for (const badQty of [0, -2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        createWasteCollectionRecord({
          actor: doctorMain,
          branchId: 'branch-main',
          department: 'OPD',
          room: 'Room 2',
          collectionDate: '2026-06-02',
          collectionTime: '12:00',
          category: infectious,
          quantity: badQty,
          unit: 'kg',
          existingCollections: [],
        })
      ).toThrow(/positive number/i);
    }

    expect(() =>
      createWasteCollectionRecord({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Room 2',
        collectionDate: '2026-06-02',
        collectionTime: '12:00',
        category: infectious,
        quantity: 2,
        unit: 'tons' as any,
        existingCollections: [],
      })
    ).toThrow(/Invalid waste quantity unit/i);
  });

  // 4. Duplicate submission prevention & idempotency
  it('4. prevents duplicate collection submissions and returns idempotent match on retry', () => {
    const [, infectious] = makeTestCategories();

    const first = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Procedure Room 1',
      collectionDate: '2026-06-03',
      collectionTime: '09:30',
      category: infectious,
      quantity: 3.2,
      unit: 'kg',
      idempotencyKey: 'idem-col-001',
      existingCollections: [],
      nowIso: '2026-06-03T09:30:00.000Z',
    });

    // Idempotent retry returns exact existing record
    const retry = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Procedure Room 1',
      collectionDate: '2026-06-03',
      collectionTime: '09:30',
      category: infectious,
      quantity: 3.2,
      unit: 'kg',
      idempotencyKey: 'idem-col-001',
      existingCollections: [first],
    });
    expect(retry.id).toBe(first.id);

    // Duplicate without matching idempotencyKey is blocked
    expect(() =>
      createWasteCollectionRecord({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Procedure Room 1',
        collectionDate: '2026-06-03',
        collectionTime: '09:30',
        category: infectious,
        quantity: 3.2,
        unit: 'kg',
        existingCollections: [first],
      })
    ).toThrow(/Duplicate waste collection entry blocked/i);
  });

  // 5. Branch isolation checks
  it('5. enforces strict branch isolation across collections, storage, handovers, and exceptions', () => {
    const [, infectious] = makeTestCategories();

    // North-branch doctor cannot create a collection in branch-main
    expect(() =>
      createWasteCollectionRecord({
        actor: doctorNorth,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Room 1',
        collectionDate: '2026-06-03',
        collectionTime: '10:00',
        category: infectious,
        quantity: 1.5,
        unit: 'kg',
        existingCollections: [],
      })
    ).toThrow(/Branch isolation violation/i);

    // Main-branch collection cannot be verified by North-branch doctor
    const mainCol = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Room 1',
      collectionDate: '2026-06-03',
      collectionTime: '10:00',
      category: infectious,
      quantity: 1.5,
      unit: 'kg',
      existingCollections: [],
    });
    expect(() =>
      verifyWasteCollectionRecord({
        actor: doctorNorth,
        existing: mainCol,
      })
    ).toThrow(/Branch isolation violation/i);

    // Cross-branch storage transfer blocked
    const northStorage = createWasteStorageLocation({
      actor: adminActor,
      name: 'North Holding Room',
      branchId: 'branch-north',
      department: 'Facilities',
      roomOrArea: 'North Utility',
      maxHoldingHours: 48,
      existingLocations: [],
    });
    expect(() =>
      transferCollectionToTemporaryStorage({
        actor: adminActor,
        collection: mainCol,
        storageLocation: northStorage,
      })
    ).toThrow(/Branch mismatch/i);
  });

  // 6. Temporary storage tracking and overdue storage alerts
  it('6. tracks temporary storage, flags overdue holding, blocks unauthorized edits, and never marks stored waste disposed', () => {
    const [, infectious] = makeTestCategories();
    const storage = createWasteStorageLocation({
      actor: adminActor,
      name: 'Main Holding Bay',
      branchId: 'branch-main',
      department: 'Facilities',
      roomOrArea: 'Ground Utility',
      maxHoldingHours: 48,
      existingLocations: [],
      nowIso: '2026-06-01T08:00:00.000Z',
    });

    const col = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Procedure Room 1',
      collectionDate: '2026-06-01',
      collectionTime: '09:00',
      category: infectious,
      quantity: 4.5,
      unit: 'kg',
      existingCollections: [],
      nowIso: '2026-06-01T09:00:00.000Z',
    });

    const { updatedCollection, updatedStorageLocation } = transferCollectionToTemporaryStorage({
      actor: doctorMain,
      collection: col,
      storageLocation: storage,
      nowIso: '2026-06-01T10:00:00.000Z',
    });

    // Must be 'In Temporary Storage' — NEVER 'Disposal Confirmed'
    expect(updatedCollection.status).toBe('In Temporary Storage');
    expect(updatedCollection.status).not.toBe('Disposal Confirmed');
    expect(updatedStorageLocation.categoryStock[infectious.id].quantity).toBe(4.5);

    // Within 48h -> not overdue; after 50h -> overdue
    expect(
      isStoredCollectionOverdue({
        collection: updatedCollection,
        storageLocation: updatedStorageLocation,
        category: infectious,
        nowIso: '2026-06-02T10:00:00.000Z',
      })
    ).toBe(false);
    expect(
      isStoredCollectionOverdue({
        collection: updatedCollection,
        storageLocation: updatedStorageLocation,
        category: infectious,
        nowIso: '2026-06-03T12:01:00.000Z',
      })
    ).toBe(true);

    // Unauthorized direct quantity edit blocked for non-Admin
    expect(() =>
      adjustTemporaryStorageQuantity({
        actor: doctorMain,
        storageLocation: updatedStorageLocation,
        category: infectious,
        deltaQuantity: -1,
        unit: 'kg',
        reason: 'Recounted weight',
      })
    ).toThrow(/Permission denied/i);

    // Admin audited adjustment succeeds
    const adjusted = adjustTemporaryStorageQuantity({
      actor: adminActor,
      storageLocation: updatedStorageLocation,
      category: infectious,
      deltaQuantity: -0.5,
      unit: 'kg',
      reason: 'Scale calibration correction after audit',
      nowIso: '2026-06-01T12:00:00.000Z',
    });
    expect(adjusted.categoryStock[infectious.id].quantity).toBe(4);
  });

  // 7. Handover and disposal confirmation lifecycle + private storage key validation
  it('7. enforces secure handover and verified disposal lifecycle with private document keys only', () => {
    const categories = makeTestCategories();
    const infectious = categories[1];
    const agency = makeTestAgency(categories);
    const storage = createWasteStorageLocation({
      actor: adminActor,
      name: 'Main Holding Bay',
      branchId: 'branch-main',
      department: 'Facilities',
      roomOrArea: 'Ground Utility',
      maxHoldingHours: 48,
      existingLocations: [],
    });

    // Reject public URLs and path traversal in private document keys
    expect(() =>
      validateSecureWasteDocumentKeys(['https://public.example.com/manifest.pdf'], {
        required: true,
      })
    ).toThrow(/Insecure document link rejected/i);
    expect(() =>
      validateSecureWasteDocumentKeys(['private/../../etc/passwd'], { required: true })
    ).toThrow(/Invalid private document storage key/i);

    const col = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Room 1',
      collectionDate: '2026-06-04',
      collectionTime: '09:00',
      category: infectious,
      quantity: 3.0,
      unit: 'kg',
      existingCollections: [],
      nowIso: '2026-06-04T09:00:00.000Z',
    });
    const verified = verifyWasteCollectionRecord({
      actor: doctorMain,
      existing: col,
      nowIso: '2026-06-04T09:15:00.000Z',
    });
    const stored = transferCollectionToTemporaryStorage({
      actor: doctorMain,
      collection: verified,
      storageLocation: storage,
      nowIso: '2026-06-04T09:30:00.000Z',
    });

    const { handover, updatedCollections, updatedStorageLocations } = createWasteHandoverRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      agency,
      collections: [stored.updatedCollection],
      storageLocations: [stored.updatedStorageLocation],
      handoverDate: '2026-06-04',
      handoverTime: '16:00',
      receivingPersonName: 'Agency Driver Test',
      manifestReferenceNumber: 'MAN-2026-041',
      documentStorageKeys: ['private/waste-manifests/man-2026-041.pdf'],
      serviceChargePaise: 150000,
      existingHandovers: [],
      nowIso: '2026-06-04T16:00:00.000Z',
    });

    // Handover leaves disposal pending (status strictly 'Handed Over')
    expect(handover.status).toBe('Handed Over');
    expect(updatedCollections[0].status).toBe('Handed Over');
    expect(updatedStorageLocations[0].categoryStock[infectious.id].quantity).toBe(0);

    // Missing disposal documentation rejected (never fabricate confirmation)
    expect(() =>
      confirmWasteDisposal({
        actor: adminActor,
        handover,
        linkedCollections: updatedCollections,
        disposalDate: '2026-06-05',
        disposalMethodReference: 'Autoclave Treatment Batch #77',
        certificateOrManifestRef: 'DISP-CERT-77',
        documentStorageKeys: [],
        existingDisposals: [],
      })
    ).toThrow(/At least one private document storage reference is required/i);

    // Valid disposal confirmation succeeds and links handover + collection
    const confirmed = confirmWasteDisposal({
      actor: adminActor,
      handover,
      linkedCollections: updatedCollections,
      disposalDate: '2026-06-05',
      disposalMethodReference: 'Autoclave Treatment Batch #77',
      certificateOrManifestRef: 'DISP-CERT-77',
      documentStorageKeys: ['private/waste-disposals/disp-cert-77.pdf'],
      disposalFeePaise: 25000,
      existingDisposals: [],
      nowIso: '2026-06-05T11:00:00.000Z',
    });

    expect(confirmed.disposal.disposalCode).toBe('WDSP-2026-0001');
    expect(confirmed.updatedHandover.status).toBe('Disposal Confirmed');
    expect(confirmed.updatedCollections[0].status).toBe('Disposal Confirmed');
  });

  // 8. Chain-of-custody history preservation
  it('8. preserves append-only chain-of-custody history across every lifecycle stage', () => {
    const categories = makeTestCategories();
    const infectious = categories[1];
    const agency = makeTestAgency(categories);
    const storage = createWasteStorageLocation({
      actor: adminActor,
      name: 'Main Holding Bay',
      branchId: 'branch-main',
      department: 'Facilities',
      roomOrArea: 'Ground Utility',
      maxHoldingHours: 48,
      existingLocations: [],
    });

    const c1 = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Room 3',
      collectionDate: '2026-06-06',
      collectionTime: '08:30',
      category: infectious,
      quantity: 2.0,
      unit: 'kg',
      existingCollections: [],
      nowIso: '2026-06-06T08:30:00.000Z',
    });
    const c2 = verifyWasteCollectionRecord({
      actor: doctorMain,
      existing: c1,
      nowIso: '2026-06-06T08:45:00.000Z',
    });
    const c3 = transferCollectionToTemporaryStorage({
      actor: doctorMain,
      collection: c2,
      storageLocation: storage,
      nowIso: '2026-06-06T09:00:00.000Z',
    });
    const hoRes = createWasteHandoverRecord({
      actor: adminActor,
      branchId: 'branch-main',
      agency,
      collections: [c3.updatedCollection],
      storageLocations: [c3.updatedStorageLocation],
      handoverDate: '2026-06-06',
      handoverTime: '17:00',
      receivingPersonName: 'Driver Test',
      manifestReferenceNumber: 'MAN-2026-088',
      documentStorageKeys: ['private/waste-manifests/man-2026-088.pdf'],
      existingHandovers: [],
      nowIso: '2026-06-06T17:00:00.000Z',
    });
    const dispRes = confirmWasteDisposal({
      actor: adminActor,
      handover: hoRes.handover,
      linkedCollections: hoRes.updatedCollections,
      disposalDate: '2026-06-07',
      disposalMethodReference: 'Facility Incineration Lot #14',
      certificateOrManifestRef: 'CERT-LOT-14',
      documentStorageKeys: ['private/waste-disposals/cert-lot-14.pdf'],
      existingDisposals: [],
      nowIso: '2026-06-07T10:00:00.000Z',
    });

    const stages = dispRes.updatedCollections[0].custodyHistory.map((h) => h.status);
    expect(stages).toEqual([
      'Recorded',
      'Verified',
      'In Temporary Storage',
      'Handed Over',
      'Disposal Confirmed',
    ]);
    expect(dispRes.updatedHandover.chainOfCustody.map((h) => h.status)).toEqual([
      'Handed Over',
      'Disposal Confirmed',
    ]);
  });

  // 9. Unauthorized disposal confirmation blocked
  it('9. blocks unauthorized roles from approving handovers or confirming disposal', () => {
    const categories = makeTestCategories();
    const infectious = categories[1];
    const agency = makeTestAgency(categories);

    const col = verifyWasteCollectionRecord({
      actor: doctorMain,
      existing: createWasteCollectionRecord({
        actor: doctorMain,
        branchId: 'branch-main',
        department: 'OPD',
        room: 'Room 1',
        collectionDate: '2026-06-08',
        collectionTime: '09:00',
        category: infectious,
        quantity: 2,
        unit: 'kg',
        existingCollections: [],
      }),
    });

    // Receptionist, Pharmacist, Accountant cannot approve handover
    for (const unauthorized of [receptionistMain, pharmacistMain, accountantMain]) {
      expect(() =>
        createWasteHandoverRecord({
          actor: unauthorized,
          branchId: 'branch-main',
          agency,
          collections: [col],
          handoverDate: '2026-06-08',
          handoverTime: '15:00',
          receivingPersonName: 'Driver X',
          manifestReferenceNumber: 'MAN-UNAUTH',
          documentStorageKeys: ['private/waste-manifests/unauth.pdf'],
          existingHandovers: [],
        })
      ).toThrow(/Permission denied/i);
    }

    const { handover, updatedCollections } = createWasteHandoverRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      agency,
      collections: [col],
      handoverDate: '2026-06-08',
      handoverTime: '15:00',
      receivingPersonName: 'Driver X',
      manifestReferenceNumber: 'MAN-AUTH-01',
      documentStorageKeys: ['private/waste-manifests/auth-01.pdf'],
      existingHandovers: [],
    });

    // Receptionist, Pharmacist, Accountant cannot confirm disposal
    for (const unauthorized of [receptionistMain, pharmacistMain, accountantMain]) {
      expect(() =>
        confirmWasteDisposal({
          actor: unauthorized,
          handover,
          linkedCollections: updatedCollections,
          disposalDate: '2026-06-09',
          disposalMethodReference: 'Autoclave Batch',
          certificateOrManifestRef: 'CERT-999',
          documentStorageKeys: ['private/waste-disposals/cert-999.pdf'],
          existingDisposals: [],
        })
      ).toThrow(/Permission denied/i);
    }

    // Flagging exception on handover transitions both handover and collection to Exception
    const flagged = flagHandoverException({
      actor: doctorMain,
      handover,
      linkedCollections: updatedCollections,
      reason: 'Missing signed vendor receipt page 2',
    });
    expect(flagged.updatedHandover.status).toBe('Exception');
    expect(flagged.updatedCollections[0].status).toBe('Exception');
  });

  // 10. Exception and corrective action workflow
  it('10. executes complete exception -> corrective action -> resolution -> verified closure workflow', () => {
    const reported = reportWasteComplianceException({
      actor: receptionistMain,
      branchId: 'branch-main',
      department: 'OPD',
      exceptionType: 'Segregation Mistake',
      severity: 'High',
      description: 'General packaging found inside clinical infectious waste container in Room 2.',
      existingExceptions: [],
      nowIso: '2026-06-10T09:00:00.000Z',
    });
    expect(reported.exceptionCode).toBe('WEX-2026-0001');
    expect(reported.status).toBe('Open');

    const assigned = assignWasteCorrectiveAction({
      actor: doctorMain,
      existing: reported,
      assigneeUid: pharmacistMain.uid,
      assigneeName: pharmacistMain.name,
      assigneeRole: pharmacistMain.role,
      correctiveActionPlan: 'Re-label container signage and brief shift staff before evening OPD.',
      targetResolutionDate: '2026-06-11',
      nowIso: '2026-06-10T10:00:00.000Z',
    });
    expect(assigned.status).toBe('Corrective Action Assigned');

    // Assigned staff member can resolve with private evidence storage key
    const resolved = resolveWasteComplianceException({
      actor: pharmacistMain,
      existing: assigned,
      resolutionNotes: 'Container signage replaced and shift briefing completed.',
      resolutionEvidenceKeys: ['private/waste-evidence/signage-check-01.jpg'],
      nowIso: '2026-06-10T15:00:00.000Z',
    });
    expect(resolved.status).toBe('Resolved');

    // Receptionist cannot close exception; Admin/Doctor can
    expect(() =>
      closeWasteComplianceException({
        actor: receptionistMain,
        existing: resolved,
      })
    ).toThrow(/Permission denied/i);

    const closed = closeWasteComplianceException({
      actor: adminActor,
      existing: resolved,
      closureNote: 'Verified corrected signage during walk-through.',
      nowIso: '2026-06-10T17:00:00.000Z',
    });
    expect(closed.status).toBe('Closed');
    expect(closed.history.map((h) => h.status)).toEqual([
      'Open',
      'Corrective Action Assigned',
      'Resolved',
      'Closed',
    ]);
  });

  // 11. Audit and compliance history immutability
  it('11. enforces immutability on completed checklists and closed compliance exceptions', () => {
    const checklist = createWasteComplianceChecklist({
      actor: doctorMain,
      title: 'Weekly Internal Clinic Segregation Inspection',
      branchId: 'branch-main',
      department: 'OPD',
      inspectionDate: '2026-06-11',
      items: [
        { id: 'i1', label: 'All configured bins sealed and labeled', required: true, checked: true },
      ],
      completeNow: true,
      existingChecklists: [],
    });
    expect(checklist.immutableSnapshot).toBe(true);
    expect(checklist.internalOperationalOnlyNotice).toBe(true);
    expect(() => assertChecklistMutable(checklist)).toThrow(/immutable/i);

    const ex = reportWasteComplianceException({
      actor: adminActor,
      branchId: 'branch-main',
      department: 'Laboratory',
      exceptionType: 'Missing Document',
      severity: 'Medium',
      description: 'Manifest copy pending upload after afternoon pickup.',
      existingExceptions: [],
    });
    const resolved = resolveWasteComplianceException({
      actor: adminActor,
      existing: ex,
      resolutionNotes: 'Scanned manifest uploaded to private clinic storage.',
      resolutionEvidenceKeys: ['private/waste-manifests/scan-01.pdf'],
    });
    const closed = closeWasteComplianceException({
      actor: adminActor,
      existing: resolved,
    });

    // Any subsequent mutation on closed exception must be rejected
    expect(() =>
      assignWasteCorrectiveAction({
        actor: adminActor,
        existing: closed,
        assigneeUid: doctorMain.uid,
        assigneeName: doctorMain.name,
        assigneeRole: 'Doctor',
        correctiveActionPlan: 'Attempted overwrite',
        targetResolutionDate: '2026-06-15',
      })
    ).toThrow(/immutable/i);

    expect(() =>
      resolveWasteComplianceException({
        actor: adminActor,
        existing: closed,
        resolutionNotes: 'Attempted post-closure edit',
      })
    ).toThrow(/immutable/i);
  });

  // 12. Dashboard aggregation without patient PII exposure
  it('12. computes accurate branch-scoped dashboard metrics and zero-PII agency summaries', () => {
    const categories = makeTestCategories();
    const [general, infectious] = categories;
    const agency = makeTestAgency(categories);
    const storageMain = createWasteStorageLocation({
      actor: adminActor,
      name: 'Main Holding Bay',
      branchId: 'branch-main',
      department: 'Facilities',
      roomOrArea: 'Utility A',
      maxHoldingHours: 24,
      existingLocations: [],
    });

    const col1 = createWasteCollectionRecord({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      room: 'Room 1',
      collectionDate: '2026-06-01',
      collectionTime: '08:00',
      category: infectious,
      quantity: 4,
      unit: 'kg',
      existingCollections: [],
      nowIso: '2026-06-01T08:00:00.000Z',
    });
    const stored1 = transferCollectionToTemporaryStorage({
      actor: doctorMain,
      collection: col1,
      storageLocation: storageMain,
      nowIso: '2026-06-01T08:30:00.000Z',
    });

    const col2 = verifyWasteCollectionRecord({
      actor: doctorMain,
      existing: createWasteCollectionRecord({
        actor: receptionistMain,
        branchId: 'branch-main',
        department: 'Reception',
        room: 'Desk 1',
        collectionDate: '2026-06-01',
        collectionTime: '09:00',
        category: general,
        quantity: 6,
        unit: 'kg',
        existingCollections: [stored1.updatedCollection],
        nowIso: '2026-06-01T09:00:00.000Z',
      }),
    });

    const ho = createWasteHandoverRecord({
      actor: adminActor,
      branchId: 'branch-main',
      agency,
      collections: [col2],
      handoverDate: '2026-06-01',
      handoverTime: '17:00',
      receivingPersonName: 'Driver Test',
      manifestReferenceNumber: 'MAN-DASH-01',
      documentStorageKeys: ['private/waste-manifests/dash-01.pdf'],
      serviceChargePaise: 150000,
      existingHandovers: [],
      nowIso: '2026-06-01T17:00:00.000Z',
    });

    const disp = confirmWasteDisposal({
      actor: adminActor,
      handover: ho.handover,
      linkedCollections: ho.updatedCollections,
      disposalDate: '2026-06-02',
      disposalMethodReference: 'Authorized Disposal Unit',
      certificateOrManifestRef: 'CERT-DASH-01',
      documentStorageKeys: ['private/waste-disposals/dash-01.pdf'],
      disposalFeePaise: 50000,
      existingDisposals: [],
      nowIso: '2026-06-02T10:00:00.000Z',
    });

    const openEx: WasteComplianceExceptionRecord = reportWasteComplianceException({
      actor: doctorMain,
      branchId: 'branch-main',
      department: 'OPD',
      exceptionType: 'Overdue Temporary Storage',
      severity: 'High',
      description: 'Infectious waste exceeded 24h holding limit.',
      existingExceptions: [],
      nowIso: '2026-06-03T10:00:00.000Z',
    });

    const metrics = computeWasteDashboardMetrics({
      categories,
      collections: [stored1.updatedCollection, disp.updatedCollections[0]],
      storageLocations: [stored1.updatedStorageLocation],
      handovers: [disp.updatedHandover],
      disposals: [disp.disposal],
      exceptions: [openEx],
      branchFilter: 'branch-main',
      nowIso: '2026-06-03T10:00:00.000Z',
    });

    expect(metrics.totalCollectionsCount).toBe(2);
    expect(metrics.pendingHandoversCount).toBe(1);
    expect(metrics.disposalConfirmationsCount).toBe(1);
    expect(metrics.overdueStorageAlertsCount).toBe(1);
    expect(metrics.openExceptionsCount).toBe(1);
    expect(metrics.totalWasteServiceCostPaise).toBe(200000);

    const agencySummary = buildZeroPiiAgencySummary({
      agency,
      handovers: [disp.updatedHandover],
      disposals: [disp.disposal],
    });
    expect(agencySummary.confirmedDisposalsCount).toBe(1);
    expect(agencySummary.totalServiceChargesPaise).toBe(200000);

    // Explicitly verify zero patient PII keys in metrics and agency summary
    const serialized = JSON.stringify({ metrics, agencySummary });
    expect(serialized).not.toMatch(/patientId|patientName|diagnosis|prescription|aadhaar|dob/i);
  });
});
