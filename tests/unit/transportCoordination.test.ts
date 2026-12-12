import { describe, it, expect } from 'vitest';
import {
  ALLOWED_TRANSPORT_TRANSITIONS,
  EMERGENCY_PROTOCOL_NOTICE,
  IN_APP_COMMUNICATION_NOTICE,
  INITIAL_MEDICAL_TRANSFERS,
  INITIAL_TRANSPORT_PROVIDERS,
  INITIAL_TRANSPORT_REQUESTS,
  NO_LIVE_TRACKING_NOTICE,
  TRANSPORT_LIFECYCLE_STATUSES,
  TransportActorContext,
  assignTransportProviderToRequest,
  attachConsentAwareTransferDocument,
  buildTransportBillingLink,
  calculateTransportAnalytics,
  canActorAccessTransportModule,
  canNotifyPatientAboutTransport,
  confirmEmergencyTransportEscalation,
  createMedicalTransferRecord,
  createTransportProviderRecord,
  createTransportRequestRecord,
  exportTransportZeroPiiCsv,
  filterMedicalTransfersForActor,
  filterTransportRequestsForActor,
  filterTransportRequestsForPatientPortal,
  finalizeTransportCharge,
  formatPaiseToInr,
  isValidIntegerPaise,
  recordTransportHandoverAcknowledgement,
  rescheduleTransportRequest,
  rupeesToPaise,
  sanitizeTransportRequestForActor,
  transitionMedicalTransferStatus,
  transitionTransportRequestStatus,
  validateTransportAssignment,
} from '../../src/lib/transportCoordination';
import { createTransportNotification } from '../../src/lib/notifications';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';

const ADMIN: TransportActorContext = {
  uid: 'usr-admin-test',
  name: 'Dr. Admin Demo',
  role: 'Admin',
  branchId: 'branch-main',
  branchIds: ['branch-main', 'branch-north'],
  status: 'active',
};

const DOCTOR_MAIN: TransportActorContext = {
  uid: 'usr-doc-main',
  name: 'Dr. Priya Nair (Demo)',
  role: 'Doctor',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const RECEPTION_MAIN: TransportActorContext = {
  uid: 'usr-recep-main',
  name: 'Kavita FrontDesk (Demo)',
  role: 'Receptionist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

const RECEPTION_NORTH: TransportActorContext = {
  uid: 'usr-recep-north',
  name: 'Rohan NorthDesk (Demo)',
  role: 'Receptionist',
  branchId: 'branch-north',
  branchIds: ['branch-north'],
  status: 'active',
};

const PHARMACIST_REGULAR: TransportActorContext = {
  uid: 'usr-pharm-1',
  name: 'Amit Pharma (Demo)',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
  transportStaffAuthorized: false,
};

const TRANSPORT_STAFF_ONLY: TransportActorContext = {
  uid: 'usr-driver-01',
  name: 'Ramesh Kumar (Driver Demo)',
  role: 'Pharmacist',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
  transportStaffAuthorized: true,
};

const ACCOUNTANT_MAIN: TransportActorContext = {
  uid: 'usr-acct-main',
  name: 'Meera Accounts (Demo)',
  role: 'Accountant',
  branchId: 'branch-main',
  branchIds: ['branch-main'],
  status: 'active',
};

describe('Phase 92 — Patient Transport, Ambulance & Medical Transfer Coordination', () => {
  // 1. Transport request creation & validation
  it('1. creates valid transport request and rejects missing route, invalid schedule, or float/negative paise', () => {
    const res = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-demo-01',
      patientCode: 'PAT-2026-0001',
      patientName: 'Aarav Sharma (Demo)',
      patientUid: 'uid-pat-01',
      branchId: 'branch-main',
      pickupLocation: 'SmartCare Main Branch OPD',
      destinationLocation: 'City Diagnostic Center',
      scheduledDateTime: '2026-12-20T10:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Wheelchair Required',
      requiresWheelchair: true,
      specialHandlingNotes: 'Confidential clinical handling note',
      chargeable: true,
      estimatedCostPaise: 150000,
      existingCount: 10,
    });

    expect(res.error).toBeUndefined();
    expect(res.record).toBeDefined();
    expect(res.record!.transportCode).toMatch(/^TRQ-\d{4}-0011$/);
    expect(res.record!.status).toBe('Requested');
    expect(res.record!.estimatedCostPaise).toBe(150000);
    expect(res.record!.billingStatus).toBe('Estimated');
    expect(res.record!.statusHistory).toHaveLength(1);
    expect(res.audit).toBeDefined();

    const missingPickup = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-demo-01',
      patientCode: 'PAT-2026-0001',
      patientName: 'Aarav Sharma (Demo)',
      branchId: 'branch-main',
      pickupLocation: '   ',
      destinationLocation: 'City Hospital',
      scheduledDateTime: '2026-12-20T10:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 11,
    });
    expect(missingPickup.error).toMatch(/pickup/i);

    const invalidDate = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-demo-01',
      patientCode: 'PAT-2026-0001',
      patientName: 'Aarav Sharma (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic',
      destinationLocation: 'Hospital',
      scheduledDateTime: 'invalid-date',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 11,
    });
    expect(invalidDate.error).toMatch(/date|time|schedule/i);

    const floatPaise = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-demo-01',
      patientCode: 'PAT-2026-0001',
      patientName: 'Aarav Sharma (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic',
      destinationLocation: 'Hospital',
      scheduledDateTime: '2026-12-20T10:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: true,
      estimatedCostPaise: 125.5,
      existingCount: 11,
    });
    expect(floatPaise.error).toMatch(/paise|integer/i);
  });

  // 2. Role & branch isolation
  it('2. enforces least-privilege RBAC, branch isolation, Pharmacist denial, Transport Staff assigned-only, and Accountant field masking', () => {
    expect(canActorAccessTransportModule(PHARMACIST_REGULAR)).toBe(false);
    expect(canActorAccessTransportModule(TRANSPORT_STAFF_ONLY)).toBe(true);
    expect(canActorAccessTransportModule(ACCOUNTANT_MAIN)).toBe(true);

    const mainReq = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-1',
      patientCode: 'PAT-2026-0001',
      patientName: 'Aarav Sharma (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Main OPD',
      destinationLocation: 'Metro Hospital',
      scheduledDateTime: '2026-12-21T09:00:00.000Z',
      purpose: 'Inter-Facility Transfer',
      priority: 'Urgent',
      mobilityRequirement: 'Stretcher Required',
      requiresStretcher: true,
      specialHandlingNotes: 'Keep head elevated 30 degrees (private clinical note)',
      chargeable: true,
      estimatedCostPaise: 250000,
      existingCount: 20,
    }).record!;
    mainReq.assignedDriverUid = TRANSPORT_STAFF_ONLY.uid;

    const northReq = createTransportRequestRecord({
      actor: RECEPTION_NORTH,
      patientId: 'pat-2',
      patientCode: 'PAT-2026-0002',
      patientName: 'Meera Joshi (Demo)',
      branchId: 'branch-north',
      pickupLocation: 'North OPD',
      destinationLocation: 'North Imaging',
      scheduledDateTime: '2026-12-21T11:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: true,
      estimatedCostPaise: 80000,
      existingCount: 21,
    }).record!;

    expect(filterTransportRequestsForActor([mainReq, northReq], PHARMACIST_REGULAR)).toHaveLength(0);
    expect(filterTransportRequestsForActor([mainReq, northReq], RECEPTION_MAIN).map((r) => r.id)).toEqual([
      mainReq.id,
    ]);
    expect(filterTransportRequestsForActor([mainReq, northReq], RECEPTION_NORTH).map((r) => r.id)).toEqual([
      northReq.id,
    ]);
    expect(
      filterTransportRequestsForActor([mainReq, northReq], TRANSPORT_STAFF_ONLY).map((r) => r.id)
    ).toEqual([mainReq.id]);

    const acctView = sanitizeTransportRequestForActor(mainReq, ACCOUNTANT_MAIN);
    expect(acctView.pickupLocation).toBe('[Restricted — Billing View]');
    expect(acctView.destinationLocation).toBe('[Restricted — Billing View]');
    expect(acctView.specialHandlingNotes).toBeUndefined();
    expect(acctView.attendantInfo).toBeUndefined();
    expect(acctView.documentRefs).toEqual([]);
    expect(acctView.estimatedCostPaise).toBe(250000);

    expect(filterMedicalTransfersForActor(INITIAL_MEDICAL_TRANSFERS, PHARMACIST_REGULAR)).toHaveLength(0);
    expect(filterMedicalTransfersForActor(INITIAL_MEDICAL_TRANSFERS, ACCOUNTANT_MAIN)).toHaveLength(0);
  });

  // 3. Vehicle & driver assignment conflicts
  it('3. blocks vehicle overlap, driver overlap, branch mismatch, unserviceable vehicle, and missing oxygen/stretcher equipment', () => {
    const alsUnit = createTransportProviderRecord({
      actor: ADMIN,
      name: 'SmartCare ALS Unit Test',
      category: 'ALS Ambulance',
      isClinicOwned: true,
      vehicleNumberOrRef: 'DL-01-TEST-101',
      branchId: 'branch-main',
      driverUid: 'drv-shared-1',
      driverName: 'Suresh Driver (Demo)',
      capacityDetails: '1 Stretcher',
      hasOxygenSupport: true,
      hasWheelchairLift: true,
      hasStretcher: true,
      existingCount: 5,
    }).record!;

    const secondUnitSameDriver = createTransportProviderRecord({
      actor: ADMIN,
      name: 'SmartCare Van Test',
      category: 'Patient Transport Van',
      isClinicOwned: true,
      vehicleNumberOrRef: 'DL-01-TEST-102',
      branchId: 'branch-main',
      driverUid: 'drv-shared-1',
      driverName: 'Suresh Driver (Demo)',
      capacityDetails: '1 Wheelchair',
      hasOxygenSupport: false,
      hasWheelchairLift: false,
      hasStretcher: false,
      existingCount: 6,
    }).record!;

    const northUnit = createTransportProviderRecord({
      actor: ADMIN,
      name: 'North Branch Unit',
      category: 'BLS Ambulance',
      isClinicOwned: true,
      vehicleNumberOrRef: 'DL-02-NORTH-01',
      branchId: 'branch-north',
      driverUid: 'drv-north-1',
      driverName: 'Vikram Driver (Demo)',
      capacityDetails: '1 Stretcher',
      hasOxygenSupport: true,
      hasWheelchairLift: true,
      hasStretcher: true,
      existingCount: 7,
    }).record!;

    const reqA = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-a',
      patientCode: 'PAT-2026-0030',
      patientName: 'Patient A (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic A',
      destinationLocation: 'Hospital A',
      scheduledDateTime: '2026-12-22T10:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Stretcher Required',
      requiresStretcher: true,
      requiresOxygen: true,
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 30,
    }).record!;
    const approvedA = transitionTransportRequestStatus({
      request: reqA,
      nextStatus: 'Approved',
      actor: RECEPTION_MAIN,
    }).updated!;
    const assignedA = assignTransportProviderToRequest({
      request: approvedA,
      provider: alsUnit,
      existingRequests: [approvedA],
      actor: RECEPTION_MAIN,
    }).updated!;

    const reqB = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-b',
      patientCode: 'PAT-2026-0031',
      patientName: 'Patient B (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic B',
      destinationLocation: 'Hospital B',
      scheduledDateTime: '2026-12-22T10:30:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 31,
    }).record!;
    const approvedB = transitionTransportRequestStatus({
      request: reqB,
      nextStatus: 'Approved',
      actor: RECEPTION_MAIN,
    }).updated!;

    const vehicleConflict = validateTransportAssignment(approvedB, alsUnit, [assignedA, approvedB]);
    expect(vehicleConflict.valid).toBe(false);
    expect(vehicleConflict.conflictType).toBe('vehicle_overlap');

    const driverConflict = validateTransportAssignment(approvedB, secondUnitSameDriver, [
      assignedA,
      approvedB,
    ]);
    expect(driverConflict.valid).toBe(false);
    expect(driverConflict.conflictType).toBe('driver_overlap');

    const branchMismatch = validateTransportAssignment(approvedB, northUnit, [approvedB]);
    expect(branchMismatch.valid).toBe(false);
    expect(branchMismatch.conflictType).toBe('branch_mismatch');

    const equipMismatch = validateTransportAssignment(approvedA, secondUnitSameDriver, [approvedA]);
    expect(equipMismatch.valid).toBe(false);
    expect(equipMismatch.conflictType).toBe('equipment_mismatch');

    const maintUnit = { ...alsUnit, isServiceable: false, status: 'In Maintenance' as const };
    const maintCheck = validateTransportAssignment(approvedB, maintUnit, [approvedB]);
    expect(maintCheck.valid).toBe(false);
    expect(maintCheck.conflictType).toBe('unserviceable');
  });

  // 4. Rescheduling, cancellation & replacement assignment
  it('4. enforces mandatory reasons for rescheduling, cancellation, and replacement vehicle assignment', () => {
    const prov1 = INITIAL_TRANSPORT_PROVIDERS[0];
    const prov2 = {
      ...INITIAL_TRANSPORT_PROVIDERS[0],
      id: 'trp-alt-02',
      providerCode: 'TRP-2026-0099',
      name: 'SmartCare Backup BLS',
      vehicleNumberOrRef: 'DL-01-BK-0099',
      driverUid: 'drv-alt-99',
      driverName: 'Deepak Backup (Demo)',
      status: 'Available' as const,
      isServiceable: true,
      maintenanceStatus: 'Operational' as const,
    };

    let req = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-resch',
      patientCode: 'PAT-2026-0040',
      patientName: 'Sunita Rao (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic Gate',
      destinationLocation: 'Home',
      scheduledDateTime: '2026-12-23T09:00:00.000Z',
      purpose: 'Discharge Home',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 40,
    }).record!;
    req = transitionTransportRequestStatus({
      request: req,
      nextStatus: 'Approved',
      actor: RECEPTION_MAIN,
    }).updated!;
    req = assignTransportProviderToRequest({
      request: req,
      provider: prov1,
      existingRequests: [req],
      actor: RECEPTION_MAIN,
    }).updated!;

    // Replacement without reason returns error
    const badReplace = assignTransportProviderToRequest({
      request: req,
      provider: prov2,
      existingRequests: [req],
      actor: RECEPTION_MAIN,
      reason: '',
    });
    expect(badReplace.error).toMatch(/reason/i);

    const replaced = assignTransportProviderToRequest({
      request: req,
      provider: prov2,
      existingRequests: [req],
      actor: RECEPTION_MAIN,
      reason: 'Primary vehicle needed for scheduled calibration',
    }).updated!;
    expect(replaced.assignedProviderId).toBe(prov2.id);
    expect(replaced.assignmentHistory).toHaveLength(2);
    expect(replaced.assignmentHistory[1].isReplacement).toBe(true);

    // Reschedule without reason returns error
    const badReschedule = rescheduleTransportRequest({
      request: replaced,
      newScheduledDateTime: '2026-12-23T14:00:00.000Z',
      reason: '  ',
      providers: [prov1, prov2],
      existingRequests: [replaced],
      actor: RECEPTION_MAIN,
    });
    expect(badReschedule.error).toMatch(/reason/i);

    const rescheduled = rescheduleTransportRequest({
      request: replaced,
      newScheduledDateTime: '2026-12-23T14:00:00.000Z',
      reason: 'Discharge paperwork extended by 3 hours',
      providers: [prov1, prov2],
      existingRequests: [replaced],
      actor: RECEPTION_MAIN,
    }).updated!;
    expect(rescheduled.scheduledDateTime).toBe('2026-12-23T14:00:00.000Z');

    // Cancel without reason returns error; cancel with reason succeeds
    const badCancel = transitionTransportRequestStatus({
      request: rescheduled,
      nextStatus: 'Cancelled',
      actor: RECEPTION_MAIN,
    });
    expect(badCancel.error).toMatch(/reason/i);

    const cancelled = transitionTransportRequestStatus({
      request: rescheduled,
      nextStatus: 'Cancelled',
      reason: 'Family arranged private vehicle',
      actor: RECEPTION_MAIN,
    }).updated!;
    expect(cancelled.status).toBe('Cancelled');
    expect(cancelled.cancellationOrFailureReason).toContain('Family arranged');
  });

  // 5. Emergency escalation authorization
  it('5. restricts human-confirmed emergency transport escalation to Doctor and Admin only', () => {
    const req = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-emg',
      patientCode: 'PAT-2026-0050',
      patientName: 'Vikash Verma (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic Stabilization Bay',
      destinationLocation: 'City Trauma Center',
      scheduledDateTime: '2026-12-24T08:00:00.000Z',
      purpose: 'Emergency Transfer',
      priority: 'Urgent',
      mobilityRequirement: 'Stretcher Required',
      requiresStretcher: true,
      requiresOxygen: true,
      chargeable: false,
      estimatedCostPaise: 0,
      existingCount: 50,
    }).record!;

    const denied = confirmEmergencyTransportEscalation({
      request: req,
      urgencyLevel: 'Immediate Life-Threatening',
      confirmationNotes: 'Escalating now',
      actor: RECEPTION_MAIN,
    });
    expect(denied.error).toMatch(/doctor|admin/i);

    const escalated = confirmEmergencyTransportEscalation({
      request: req,
      urgencyLevel: 'Immediate Life-Threatening',
      emergencyIncidentId: 'emg-demo-01',
      confirmationNotes: 'Spoken with receiving ER doctor; clinic emergency protocol active.',
      actor: DOCTOR_MAIN,
    }).updated!;
    expect(escalated.emergencyLinked).toBe(true);
    expect(escalated.priority).toBe('Emergency');
    expect(escalated.emergencyEscalationConfirmed).toBe(true);
    expect(escalated.emergencyIncidentId).toBe('emg-demo-01');
  });

  // 6, 7 & 12. 12-state lifecycle, handover acknowledgement & completed immutability
  it('6, 7 & 12. enforces 12-state lifecycle, handover acknowledgement, and completed record immutability', () => {
    expect(TRANSPORT_LIFECYCLE_STATUSES).toHaveLength(12);
    expect(ALLOWED_TRANSPORT_TRANSITIONS.Completed).toEqual([]);

    let req = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-life',
      patientCode: 'PAT-2026-0060',
      patientName: 'Ritu Verma (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic OPD',
      destinationLocation: 'Home',
      scheduledDateTime: '2026-12-25T10:00:00.000Z',
      purpose: 'Discharge Home',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: true,
      estimatedCostPaise: 90000,
      existingCount: 60,
    }).record!;

    const badJump = transitionTransportRequestStatus({
      request: req,
      nextStatus: 'In Transit',
      actor: RECEPTION_MAIN,
    });
    expect(badJump.error).toMatch(/cannot transition|invalid/i);

    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Under Review', actor: RECEPTION_MAIN }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Approved', actor: RECEPTION_MAIN }).updated!;
    req = assignTransportProviderToRequest({
      request: req,
      provider: INITIAL_TRANSPORT_PROVIDERS[0],
      existingRequests: [req],
      actor: RECEPTION_MAIN,
    }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Ready for Pickup', actor: RECEPTION_MAIN }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Patient Picked Up', actor: RECEPTION_MAIN }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'In Transit', actor: RECEPTION_MAIN }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Arrived', actor: RECEPTION_MAIN }).updated!;
    req = transitionTransportRequestStatus({ request: req, nextStatus: 'Handover Pending', actor: RECEPTION_MAIN }).updated!;

    const completed = recordTransportHandoverAcknowledgement({
      request: req,
      handoverNotes: 'Safely handed over to spouse at residence entrance.',
      actor: RECEPTION_MAIN,
    }).updated!;
    expect(completed.status).toBe('Completed');
    expect(completed.completedLocked).toBe(true);
    expect(completed.handoverAcknowledgedByUid).toBe(RECEPTION_MAIN.uid);

    const tamperTransition = transitionTransportRequestStatus({
      request: completed,
      nextStatus: 'Cancelled',
      reason: 'Attempted tamper',
      actor: ADMIN,
    });
    expect(tamperTransition.error).toMatch(/locked|completed|cannot/i);

    const tamperReschedule = rescheduleTransportRequest({
      request: completed,
      newScheduledDateTime: '2026-12-26T10:00:00.000Z',
      reason: 'Attempted reschedule after completion',
      providers: INITIAL_TRANSPORT_PROVIDERS,
      existingRequests: [completed],
      actor: ADMIN,
    });
    expect(tamperReschedule.error).toMatch(/completed|locked|cannot/i);
  });

  // 8. Patient Portal ownership & field sanitization
  it('8. scopes Patient Portal transport records to own patient only and strips restricted clinical notes', () => {
    const reqOwn = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-own-1',
      patientCode: 'PAT-2026-1001',
      patientName: 'Ananya Sen (Demo)',
      patientUid: 'uid-pat-own',
      branchId: 'branch-main',
      pickupLocation: 'Residence',
      destinationLocation: 'SmartCare Main',
      scheduledDateTime: '2026-12-26T09:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Wheelchair Required',
      requiresWheelchair: true,
      specialHandlingNotes: 'INTERNAL CLINICAL NOTE — MUST NOT APPEAR ON PORTAL',
      chargeable: false,
      estimatedCostPaise: 0,
      patientPortalVisible: true,
      existingCount: 70,
    }).record!;

    const reqOther = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-other-2',
      patientCode: 'PAT-2026-1002',
      patientName: 'Other Patient (Demo)',
      patientUid: 'uid-pat-other',
      branchId: 'branch-main',
      pickupLocation: 'Other Address',
      destinationLocation: 'SmartCare Main',
      scheduledDateTime: '2026-12-26T11:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      chargeable: false,
      estimatedCostPaise: 0,
      patientPortalVisible: true,
      existingCount: 71,
    }).record!;

    const portalVisible = filterTransportRequestsForPatientPortal(
      [reqOwn, reqOther],
      'uid-pat-own',
      'pat-own-1'
    );

    expect(portalVisible).toHaveLength(1);
    expect(portalVisible[0].id).toBe(reqOwn.id);
    expect(portalVisible[0].specialHandlingNotes).toBeUndefined();
  });

  // 9 & 12b. Inter-facility transfer consent gate, document privacy, and completed lock
  it('9 & 12b. blocks attaching private transfer documents without verified consent and locks Completed transfers', () => {
    let transfer = createMedicalTransferRecord({
      actor: DOCTOR_MAIN,
      patientId: 'pat-trf-1',
      patientCode: 'PAT-2026-2001',
      patientName: 'Rajesh Khanna (Demo)',
      sendingBranchId: 'branch-main',
      sendingClinicName: 'SmartCare Main Clinic',
      receivingFacilityName: 'Metro Tertiary Hospital',
      transferReason: 'Advanced cardiac telemetry required',
      doctorAuthorizationReference: 'DR-AUTH-2026-99',
      patientConsentVerified: false,
      existingCount: 5,
    }).record!;

    const deniedDoc = attachConsentAwareTransferDocument({
      transfer,
      documentId: 'doc-ecg-01',
      documentName: '12-Lead ECG Summary (Demo)',
      category: 'Lab Report',
      consentVerified: false,
      actor: DOCTOR_MAIN,
    });
    expect(deniedDoc.error).toMatch(/consent/i);

    transfer = { ...transfer, patientConsentVerified: true };
    transfer = attachConsentAwareTransferDocument({
      transfer,
      documentId: 'doc-ecg-01',
      documentName: '12-Lead ECG Summary (Demo)',
      category: 'Lab Report',
      consentVerified: true,
      actor: DOCTOR_MAIN,
    }).updated!;
    expect(transfer.sharedDocumentRefs).toHaveLength(1);

    transfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'Authorized by Doctor',
      actor: DOCTOR_MAIN,
    }).updated!;

    const recepDeniedTransfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'In Transit',
      actor: RECEPTION_MAIN,
    });
    expect(recepDeniedTransfer.error).toMatch(/doctor|admin/i);

    transfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'In Transit',
      actor: DOCTOR_MAIN,
    }).updated!;
    transfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'Arrived at Receiving Facility',
      actor: DOCTOR_MAIN,
    }).updated!;
    transfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'Acknowledged by Receiver',
      receiverAcknowledgementName: 'Dr. Kavita Rao (Metro ER)',
      actor: DOCTOR_MAIN,
    }).updated!;
    transfer = transitionMedicalTransferStatus({
      transfer,
      nextStatus: 'Completed',
      actor: DOCTOR_MAIN,
    }).updated!;
    expect(transfer.completedLocked).toBe(true);

    const lockedAttach = attachConsentAwareTransferDocument({
      transfer,
      documentId: 'doc-extra',
      documentName: 'Extra Doc',
      category: 'Clinical Note',
      consentVerified: true,
      actor: ADMIN,
    });
    expect(lockedAttach.error).toMatch(/completed|locked/i);
  });

  // 10 & 11. Duplicate billing prevention, integer-paise math & analytics totals
  it('10 & 11. prevents duplicate transport invoice billing and computes exact integer-paise totals', () => {
    expect(rupeesToPaise(1250.5)).toBe(125050);
    expect(isValidIntegerPaise(125050)).toBe(true);
    expect(isValidIntegerPaise(-10)).toBe(false);
    expect(isValidIntegerPaise(12.3)).toBe(false);
    expect(formatPaiseToInr(125050)).toBe('₹1,250.50');

    const req = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-bill',
      patientCode: 'PAT-2026-0080',
      patientName: 'Suresh Nair (Demo)',
      branchId: 'branch-main',
      pickupLocation: 'Clinic',
      destinationLocation: 'Home',
      scheduledDateTime: '2026-12-27T10:00:00.000Z',
      purpose: 'Discharge Home',
      priority: 'Routine',
      mobilityRequirement: 'Wheelchair Required',
      chargeable: true,
      estimatedCostPaise: 120000,
      existingCount: 80,
    }).record!;

    const recepDenied = finalizeTransportCharge({
      request: req,
      finalCostPaise: 135000,
      actor: RECEPTION_MAIN,
    });
    expect(recepDenied.error).toMatch(/accountant|admin/i);

    const finalized = finalizeTransportCharge({
      request: req,
      finalCostPaise: 135000,
      notes: 'Verified 15 km tariff',
      actor: ACCOUNTANT_MAIN,
    }).updated!;
    expect(finalized.finalCostPaise).toBe(135000);
    expect(finalized.billingStatus).toBe('Finalized');

    const billed = buildTransportBillingLink({
      request: finalized,
      invoiceId: 'inv-demo-9201',
      invoiceNumber: 'INV-2026-9201',
      actor: ACCOUNTANT_MAIN,
    }).updated!;
    expect(billed.billingStatus).toBe('Invoiced');
    expect(billed.invoiceId).toBe('inv-demo-9201');
    expect(billed.billingLocked).toBe(true);

    const dupBill = buildTransportBillingLink({
      request: billed,
      invoiceId: 'inv-demo-9202',
      invoiceNumber: 'INV-2026-9202',
      actor: ADMIN,
    });
    expect(dupBill.error).toMatch(/already|duplicate|invoiced/i);

    const analytics = calculateTransportAnalytics(
      [billed, ...INITIAL_TRANSPORT_REQUESTS],
      INITIAL_TRANSPORT_PROVIDERS
    );
    expect(analytics.totalBilledTransportPaise).toBeGreaterThanOrEqual(135000);
    expect(analytics.totalProviders).toBe(INITIAL_TRANSPORT_PROVIDERS.length);
  });

  // 13. Notification privacy & consent-aware delivery
  it('13. produces privacy-safe in-app transport notifications excluding Pharmacist and respects patient opt-out', () => {
    const notif = createTransportNotification({
      type: 'transport_assigned',
      recordId: 'trq-99',
      referenceCode: 'TRQ-2026-0099',
      branchId: 'branch-main',
      scheduledSlot: '2026-12-27T10:00:00.000Z',
      recipientPatientId: 'pat-01',
    });

    expect(notif.category).toBe('patient_transport');
    expect(notif.recipientRoles).not.toContain('Pharmacist');
    expect(notif.recipientRoles).toContain('Admin');
    expect(notif.message).not.toMatch(/diagnosis|hiv|cancer|psych/i);

    const optedOut = canNotifyPatientAboutTransport({
      patientUid: 'uid-pat-01',
      patientDocId: 'pat-01',
      appointmentReminders: false,
      followUpReminders: false,
      prescriptionReady: true,
      billingAndPayment: true,
      generalAnnouncements: false,
      accountSecurity: true,
      updatedAt: '2026-12-01T00:00:00.000Z',
      updatedByUid: 'uid-pat-01',
      updatedByRole: 'Patient',
    });
    expect(optedOut.allowed).toBe(false);
    expect(optedOut.channel).toBe('none');

    const defaultAllowed = canNotifyPatientAboutTransport(undefined);
    expect(defaultAllowed.allowed).toBe(true);
    expect(defaultAllowed.channel).toBe('in_app_portal');
  });

  // 14. Zero-PII CSV export, mandatory safety disclosures, and EN/HI localization key parity
  it('14. exports Zero-PII CSV without patient names/clinical notes, keeps mandatory safety notices, and maintains EN/HI key parity', () => {
    const sample = createTransportRequestRecord({
      actor: RECEPTION_MAIN,
      patientId: 'pat-pii-1',
      patientCode: 'PAT-2026-7777',
      patientName: 'Secret Patient Fullname',
      branchId: 'branch-main',
      pickupLocation: '123 Private Home Street',
      destinationLocation: 'SmartCare Clinic',
      scheduledDateTime: '2026-12-28T09:00:00.000Z',
      purpose: 'Outpatient Visit',
      priority: 'Routine',
      mobilityRequirement: 'Walking',
      specialHandlingNotes: 'SENSITIVE_CLINICAL_HANDLING_TEXT',
      chargeable: true,
      estimatedCostPaise: 50000,
      existingCount: 90,
    }).record!;

    const csv = exportTransportZeroPiiCsv([sample]);
    expect(csv).toContain(sample.transportCode);
    expect(csv).not.toContain('Secret Patient Fullname');
    expect(csv).not.toContain('123 Private Home Street');
    expect(csv).not.toContain('SENSITIVE_CLINICAL_HANDLING_TEXT');

    expect(EMERGENCY_PROTOCOL_NOTICE).toMatch(/emergency/i);
    expect(NO_LIVE_TRACKING_NOTICE).toMatch(/no live gps/i);
    expect(IN_APP_COMMUNICATION_NOTICE).toMatch(/in-app/i);

    expect(Object.keys(en.patientTransport).sort()).toEqual(
      Object.keys(hi.patientTransport).sort()
    );
    expect(en.nav.patientTransport).toBeTruthy();
    expect(hi.nav.patientTransport).toBeTruthy();
  });
});
