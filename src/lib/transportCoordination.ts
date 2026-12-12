import {
  EmergencyUrgencyLevel,
  MedicalTransferChecklistItem,
  MedicalTransferRecord,
  MobilityRequirement,
  PatientCommunicationPreferences,
  StaffRole,
  TransferStatus,
  TransportAnalyticsSummary,
  TransportAssignmentHistoryEntry,
  TransportAuditRecord,
  TransportDocumentLink,
  TransportLifecycleStatus,
  TransportPriority,
  TransportProviderCategory,
  TransportProviderRecord,
  TransportPurpose,
  TransportRequestRecord,
  TransportStatusHistoryEntry,
  VehicleStatus,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';

export interface TransportActorContext {
  uid: string;
  name: string;
  role: StaffRole | 'Patient';
  branchId?: string;
  branchIds?: string[];
  status?: string;
  transportStaffAuthorized?: boolean;
  isPatientSession?: boolean;
  patientRecordId?: string;
}

export const EMERGENCY_PROTOCOL_NOTICE =
  "Follow the clinic's approved emergency response protocol immediately. Do not delay emergency patient care for application data entry. This module does not replace local emergency services (e.g., 108 / 112) or emergency telephone calls, and performs no automatic ambulance dispatch, emergency dialing, or clinical triage.";

export const NO_LIVE_TRACKING_NOTICE =
  'Vehicle and driver availability statuses are manually maintained by authorized clinic staff. No live GPS, telemetry, or real-time vehicle tracking integration is configured.';

export const IN_APP_COMMUNICATION_NOTICE =
  'Transport status updates are delivered via the in-app SmartCare Notification Center and Patient Portal only. No external SMS or WhatsApp gateway is configured.';

export const TRANSPORT_LIFECYCLE_STATUSES: TransportLifecycleStatus[] = [
  'Requested',
  'Under Review',
  'Approved',
  'Assigned',
  'Ready for Pickup',
  'Patient Picked Up',
  'In Transit',
  'Arrived',
  'Handover Pending',
  'Completed',
  'Cancelled',
  'Failed',
];

export const TRANSFER_STATUSES: TransferStatus[] = [
  'Initiated',
  'Checklist Pending',
  'Authorized by Doctor',
  'In Transit',
  'Arrived at Receiving Facility',
  'Acknowledged by Receiver',
  'Completed',
  'Cancelled',
  'Failed',
];

export const ALLOWED_TRANSPORT_TRANSITIONS: Record<
  TransportLifecycleStatus,
  TransportLifecycleStatus[]
> = {
  Requested: ['Under Review', 'Approved', 'Cancelled'],
  'Under Review': ['Approved', 'Cancelled', 'Failed'],
  Approved: ['Assigned', 'Cancelled'],
  Assigned: ['Ready for Pickup', 'Approved', 'Cancelled', 'Failed'],
  'Ready for Pickup': ['Patient Picked Up', 'Cancelled', 'Failed'],
  'Patient Picked Up': ['In Transit', 'Arrived', 'Failed'],
  'In Transit': ['Arrived', 'Failed'],
  Arrived: ['Handover Pending', 'Completed', 'Failed'],
  'Handover Pending': ['Completed', 'Failed'],
  Completed: [],
  Cancelled: [],
  Failed: [],
};

export const ALLOWED_TRANSFER_TRANSITIONS: Record<TransferStatus, TransferStatus[]> = {
  Initiated: ['Checklist Pending', 'Authorized by Doctor', 'Cancelled'],
  'Checklist Pending': ['Authorized by Doctor', 'Cancelled'],
  'Authorized by Doctor': ['In Transit', 'Cancelled', 'Failed'],
  'In Transit': ['Arrived at Receiving Facility', 'Failed'],
  'Arrived at Receiving Facility': ['Acknowledged by Receiver', 'Completed', 'Failed'],
  'Acknowledged by Receiver': ['Completed'],
  Completed: [],
  Cancelled: [],
  Failed: [],
};

export const TRANSPORT_PROVIDER_CATEGORIES: TransportProviderCategory[] = [
  'Clinic Owned Ambulance',
  'BLS Ambulance',
  'ALS Ambulance',
  'Patient Transport Van',
  'Wheelchair Accessible Vehicle',
  'External Partner',
];

export const TRANSPORT_PURPOSES: TransportPurpose[] = [
  'Outpatient Visit',
  'Discharge Home',
  'Inter-Facility Transfer',
  'Emergency Transfer',
  'Dialysis / Therapy',
  'Specialist Consultation',
  'Other',
];

export const MOBILITY_REQUIREMENTS: MobilityRequirement[] = [
  'Walking',
  'Wheelchair Required',
  'Stretcher Required',
  'Bariatric Stretcher',
  'Oxygen Support Required',
];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatTransportCode(existingCount: number, year?: string): string {
  const safeYear = year || new Date().getFullYear().toString();
  return `TRQ-${safeYear}-${String(existingCount + 1).padStart(4, '0')}`;
}

export function formatProviderCode(existingCount: number, year?: string): string {
  const safeYear = year || new Date().getFullYear().toString();
  return `TRP-${safeYear}-${String(existingCount + 1).padStart(4, '0')}`;
}

export function formatTransferCode(existingCount: number, year?: string): string {
  const safeYear = year || new Date().getFullYear().toString();
  return `MTR-${safeYear}-${String(existingCount + 1).padStart(4, '0')}`;
}

export function formatPaiseToInr(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = Math.floor(Math.abs(safe) / 100);
  const rem = Math.abs(safe) % 100;
  const sign = safe < 0 ? '-' : '';
  return `${sign}₹${rupees.toLocaleString('en-IN')}.${String(rem).padStart(2, '0')}`;
}

export function isValidIntegerPaise(value: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100_000_000;
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) return 0;
  return Math.round(rupees * 100);
}

export function isTransportTerminalStatus(status: TransportLifecycleStatus): boolean {
  return status === 'Completed' || status === 'Cancelled' || status === 'Failed';
}

export function isTransferTerminalStatus(status: TransferStatus): boolean {
  return status === 'Completed' || status === 'Cancelled' || status === 'Failed';
}

// ============================================================================
// 1. Role-Based Access Control, Branch Isolation & Field-Level Masking
// ============================================================================

export function isTransportStaffOnlyActor(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession || actor.role === 'Patient') return false;
  return Boolean(
    actor.transportStaffAuthorized &&
      actor.role !== 'Admin' &&
      actor.role !== 'Doctor' &&
      actor.role !== 'Receptionist' &&
      actor.role !== 'Accountant'
  );
}

function isActorActive(actor: TransportActorContext | null | undefined): boolean {
  if (!actor) return false;
  if (!actor.status) return true;
  return actor.status.toLowerCase() === 'active';
}

export function canActorAccessTransportModule(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || !actor.uid) return false;
  if (!isActorActive(actor)) return false;
  if (actor.isPatientSession || actor.role === 'Patient') return false;
  if (
    actor.role === 'Admin' ||
    actor.role === 'Doctor' ||
    actor.role === 'Receptionist' ||
    actor.role === 'Accountant'
  ) {
    return true;
  }
  return Boolean(actor.transportStaffAuthorized);
}

export function canActorManageTransportProviders(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  return actor.role === 'Admin' && isActorActive(actor);
}

export function canActorCreateTransportRequest(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (!isActorActive(actor)) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Receptionist';
}

export function canActorApproveOrAssignTransport(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (!isActorActive(actor)) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor' || actor.role === 'Receptionist';
}

export function canActorConfirmEmergencyEscalation(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (!isActorActive(actor)) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorAuthorizeMedicalTransfer(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (!isActorActive(actor)) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorManageTransportBilling(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  if (!isActorActive(actor)) return false;
  return actor.role === 'Admin' || actor.role === 'Accountant';
}

export function canActorViewClinicalTransportNotes(
  actor: TransportActorContext | null | undefined
): boolean {
  if (!actor || actor.isPatientSession) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canActorAccessTransportBranch(
  actor: TransportActorContext | null | undefined,
  branchId?: string
): boolean {
  if (!actor || !actor.uid) return false;
  if (actor.role === 'Admin') return true;
  if (actor.isPatientSession || actor.role === 'Patient') return true;
  return canStaffAccessBranch(
    {
      role: actor.role as StaffRole,
      branchId: actor.branchId,
      branchIds: actor.branchIds,
    },
    resolveRecordBranchId(branchId)
  );
}

export function sanitizeTransportRequestForActor(
  req: TransportRequestRecord,
  actor: TransportActorContext | null | undefined
): TransportRequestRecord {
  if (!actor) return req;

  if (actor.role === 'Admin' || actor.role === 'Doctor') {
    return req;
  }

  if (actor.role === 'Accountant') {
    return {
      ...req,
      specialHandlingNotes: undefined,
      attendantInfo: undefined,
      handoverNotes: undefined,
      documentRefs: [],
      pickupLocation: '[Restricted — Billing View]',
      destinationLocation: '[Restricted — Billing View]',
    };
  }

  if (actor.role === 'Receptionist') {
    const isClinicalTransfer =
      req.emergencyLinked ||
      req.purpose === 'Inter-Facility Transfer' ||
      req.purpose === 'Emergency Transfer';
    return {
      ...req,
      specialHandlingNotes: isClinicalTransfer
        ? '[Clinical handling instructions restricted to authorized clinicians]'
        : req.specialHandlingNotes,
    };
  }

  // Transport Staff (driver/attendant) — assigned trip operational fields only
  if (isTransportStaffOnlyActor(actor)) {
    return {
      ...req,
      specialHandlingNotes: req.specialHandlingNotes
        ? '[Clinical details masked — confirm verbal handling protocol with assigned clinician]'
        : undefined,
      documentRefs: [],
      estimatedCostPaise: 0,
      finalCostPaise: 0,
      invoiceId: undefined,
      invoiceNumber: undefined,
    };
  }

  // Patient Portal sanitized view
  return {
    ...req,
    specialHandlingNotes: undefined,
    handoverNotes: undefined,
    documentRefs: [],
    assignmentHistory: [],
    statusHistory: req.statusHistory.map((h) => ({
      ...h,
      notes: undefined,
    })),
  };
}

export function filterTransportRequestsForActor(
  requests: TransportRequestRecord[],
  actor: TransportActorContext | null | undefined
): TransportRequestRecord[] {
  if (!actor) return [];

  if (actor.isPatientSession || actor.role === 'Patient') {
    return filterTransportRequestsForPatientPortal(
      requests,
      actor.uid,
      actor.patientRecordId
    );
  }

  if (!canActorAccessTransportModule(actor)) return [];

  return requests
    .filter((r) => canActorAccessTransportBranch(actor, r.branchId))
    .filter((r) => {
      if (actor.role === 'Accountant') {
        return r.chargeable || r.finalCostPaise > 0 || r.estimatedCostPaise > 0 || Boolean(r.invoiceId);
      }
      if (isTransportStaffOnlyActor(actor)) {
        return r.assignedDriverUid === actor.uid;
      }
      return true;
    })
    .map((r) => sanitizeTransportRequestForActor(r, actor));
}

export function filterTransportRequestsForPatientPortal(
  requests: TransportRequestRecord[],
  patientUid?: string,
  patientRecordId?: string
): TransportRequestRecord[] {
  if (!patientUid && !patientRecordId) return [];
  const patientActor: TransportActorContext = {
    uid: patientUid || patientRecordId || 'patient',
    name: 'Patient',
    role: 'Patient',
    isPatientSession: true,
    patientRecordId,
  };
  return requests
    .filter((r) => r.patientPortalVisible !== false)
    .filter(
      (r) =>
        (patientUid && r.patientUid === patientUid) ||
        (patientRecordId &&
          (r.patientId === patientRecordId || r.patientCode === patientRecordId))
    )
    .map((r) => sanitizeTransportRequestForActor(r, patientActor));
}

export function filterTransportProvidersForActor(
  providers: TransportProviderRecord[],
  actor: TransportActorContext | null | undefined
): TransportProviderRecord[] {
  if (!actor || !canActorAccessTransportModule(actor)) return [];
  if (actor.role === 'Admin') return providers;
  if (actor.role === 'Accountant') return []; // Accountant does not manage or browse vehicle operational directory
  if (isTransportStaffOnlyActor(actor)) {
    return providers.filter((p) => p.driverUid === actor.uid);
  }
  return providers.filter(
    (p) =>
      canActorAccessTransportBranch(actor, p.branchId) ||
      (p.branchIds || []).some((b) => canActorAccessTransportBranch(actor, b))
  );
}

export function sanitizeMedicalTransferForActor(
  transfer: MedicalTransferRecord,
  actor: TransportActorContext | null | undefined
): MedicalTransferRecord {
  if (!actor) return transfer;
  if (actor.role === 'Admin' || actor.role === 'Doctor') {
    return transfer;
  }
  // Receptionist sees operational transfer coordination without confidential clinical rationale
  return {
    ...transfer,
    transferReason: '[Clinical transfer reason restricted to authorized doctors and administrators]',
    sharedDocumentRefs: transfer.patientConsentVerified ? transfer.sharedDocumentRefs : [],
  };
}

export function filterMedicalTransfersForActor(
  transfers: MedicalTransferRecord[],
  actor: TransportActorContext | null | undefined
): MedicalTransferRecord[] {
  if (!actor || actor.isPatientSession || actor.role === 'Patient') return [];
  if (actor.role === 'Pharmacist' || actor.role === 'Accountant') return [];
  if (isTransportStaffOnlyActor(actor)) return [];
  if (!canActorAccessTransportModule(actor)) return [];

  return transfers
    .filter((t) => canActorAccessTransportBranch(actor, t.sendingBranchId))
    .map((t) => sanitizeMedicalTransferForActor(t, actor));
}

// ============================================================================
// 2. Provider Directory Creation & Validation
// ============================================================================

export function createTransportProviderRecord(params: {
  actor: TransportActorContext;
  name: string;
  category: TransportProviderCategory;
  isClinicOwned: boolean;
  vehicleNumberOrRef: string;
  branchId: string;
  branchIds?: string[];
  driverUid?: string;
  driverName?: string;
  driverPhone?: string;
  capacityDetails: string;
  hasOxygenSupport: boolean;
  hasWheelchairLift: boolean;
  hasStretcher: boolean;
  maintenanceStatus?: TransportProviderRecord['maintenanceStatus'];
  maintenanceNotes?: string;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  existingCount: number;
  nowIso?: string;
}): { record?: TransportProviderRecord; audit?: TransportAuditRecord; error?: string } {
  const { actor } = params;
  if (!canActorManageTransportProviders(actor)) {
    return { error: 'Only Clinic Administrators may configure ambulance and transport providers.' };
  }
  if (!params.name || params.name.trim().length < 3) {
    return { error: 'Provider or vehicle name must be at least 3 characters.' };
  }
  if (!params.vehicleNumberOrRef || params.vehicleNumberOrRef.trim().length < 3) {
    return { error: 'Vehicle identification reference is required.' };
  }
  if (!params.branchId) {
    return { error: 'Primary branch assignment is required.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const providerCode = formatProviderCode(params.existingCount, nowIso.slice(0, 4));
  const branchIds = Array.from(new Set([params.branchId, ...(params.branchIds || [])]));
  const maintenanceStatus = params.maintenanceStatus || 'Operational';
  const isServiceable = maintenanceStatus === 'Operational' || maintenanceStatus === 'Scheduled Service';
  const status: VehicleStatus = isServiceable ? 'Available' : 'In Maintenance';

  const record: TransportProviderRecord = {
    id: makeId('trp'),
    providerCode,
    name: params.name.trim(),
    category: params.category,
    isClinicOwned: params.isClinicOwned,
    vehicleNumberOrRef: params.vehicleNumberOrRef.trim(),
    status,
    isServiceable,
    branchId: params.branchId,
    branchIds,
    driverUid: params.driverUid?.trim() || undefined,
    driverName: params.driverName?.trim() || undefined,
    driverPhone: params.driverPhone?.trim() || undefined,
    capacityDetails: params.capacityDetails.trim() || '1 Patient + 1 Attendant',
    hasOxygenSupport: Boolean(params.hasOxygenSupport),
    hasWheelchairLift: Boolean(params.hasWheelchairLift),
    hasStretcher: Boolean(params.hasStretcher),
    maintenanceStatus,
    maintenanceNotes: params.maintenanceNotes?.trim() || undefined,
    contactPerson: params.contactPerson?.trim() || undefined,
    contactPhone: params.contactPhone?.trim() || undefined,
    notes: params.notes?.trim() || undefined,
    trackingDisclosure:
      'Manual availability status only — no live GPS or real-time vehicle tracking configured.',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_provider',
    entityId: record.id,
    referenceCode: record.providerCode,
    branchId: record.branchId,
    action: 'PROVIDER_CREATED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Registered ${record.isClinicOwned ? 'clinic-owned' : 'external'} transport resource ${record.providerCode} (${record.category}).`,
  };

  return { record, audit };
}

// ============================================================================
// 3. Transport Request Creation & Lifecycle Management
// ============================================================================

export function createTransportRequestRecord(params: {
  actor: TransportActorContext;
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  branchId: string;
  department?: string;
  pickupLocation: string;
  destinationLocation: string;
  scheduledDateTime: string;
  purpose: TransportPurpose;
  priority: TransportPriority;
  mobilityRequirement: MobilityRequirement;
  requiresWheelchair?: boolean;
  requiresStretcher?: boolean;
  requiresOxygen?: boolean;
  attendantInfo?: string;
  specialHandlingNotes?: string;
  chargeable: boolean;
  estimatedCostPaise: number;
  emergencyLinked?: boolean;
  emergencyUrgencyLevel?: EmergencyUrgencyLevel;
  emergencyIncidentId?: string;
  appointmentId?: string;
  referralId?: string;
  patientPortalVisible?: boolean;
  existingCount: number;
  nowIso?: string;
}): { record?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { actor } = params;
  if (!canActorCreateTransportRequest(actor)) {
    return { error: 'Unauthorized role: only Admin, Doctor, or Receptionist can create transport requests.' };
  }
  if (!canActorAccessTransportBranch(actor, params.branchId)) {
    return { error: 'Branch isolation error: cannot create transport request for another branch.' };
  }
  if (!params.patientId || !params.patientName.trim()) {
    return { error: 'Valid patient reference is required.' };
  }
  if (!params.pickupLocation || params.pickupLocation.trim().length < 3) {
    return { error: 'Pickup location is required (min 3 characters).' };
  }
  if (!params.destinationLocation || params.destinationLocation.trim().length < 3) {
    return { error: 'Destination location is required (min 3 characters).' };
  }
  if (!params.scheduledDateTime || Number.isNaN(new Date(params.scheduledDateTime).getTime())) {
    return { error: 'Valid requested transport date and time is required.' };
  }
  if (params.chargeable && !isValidIntegerPaise(params.estimatedCostPaise)) {
    return { error: 'Estimated transport charge must be a non-negative integer in paise.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const transportCode = formatTransportCode(params.existingCount, nowIso.slice(0, 4));
  const safeEstimatedPaise = params.chargeable ? params.estimatedCostPaise : 0;

  const initialHistory: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    newStatus: 'Requested',
    action: 'REQUEST_CREATED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Transport request logged (${params.priority} priority, ${params.purpose}). Manual review and assignment required.`,
  };

  const record: TransportRequestRecord = {
    id: makeId('treq'),
    transportCode,
    patientId: params.patientId,
    patientUid: params.patientUid,
    patientCode: params.patientCode,
    patientName: params.patientName.trim(),
    branchId: params.branchId,
    department: params.department?.trim() || undefined,
    requesterUid: actor.uid,
    requesterName: actor.name,
    requesterRole: actor.role,
    pickupLocation: params.pickupLocation.trim(),
    destinationLocation: params.destinationLocation.trim(),
    scheduledDateTime: params.scheduledDateTime,
    purpose: params.purpose,
    priority: params.priority,
    mobilityRequirement: params.mobilityRequirement,
    requiresWheelchair:
      params.requiresWheelchair ?? params.mobilityRequirement === 'Wheelchair Required',
    requiresStretcher:
      params.requiresStretcher ??
      (params.mobilityRequirement === 'Stretcher Required' ||
        params.mobilityRequirement === 'Bariatric Stretcher'),
    requiresOxygen:
      params.requiresOxygen ?? params.mobilityRequirement === 'Oxygen Support Required',
    attendantInfo: params.attendantInfo?.trim() || undefined,
    specialHandlingNotes: params.specialHandlingNotes?.trim() || undefined,
    assignmentHistory: [],
    chargeable: params.chargeable,
    billingStatus: params.chargeable ? 'Estimated' : 'Not Chargeable',
    estimatedCostPaise: safeEstimatedPaise,
    finalCostPaise: 0,
    billingLocked: false,
    status: 'Requested',
    statusHistory: [initialHistory],
    emergencyLinked: Boolean(params.emergencyLinked || params.priority === 'Emergency'),
    emergencyUrgencyLevel: params.emergencyUrgencyLevel,
    emergencyEscalationConfirmed: false,
    emergencyIncidentId: params.emergencyIncidentId,
    appointmentId: params.appointmentId,
    referralId: params.referralId,
    patientPortalVisible: params.patientPortalVisible !== false,
    documentRefs: [],
    completedLocked: false,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: record.id,
    referenceCode: record.transportCode,
    branchId: record.branchId,
    action: 'TRANSPORT_REQUEST_CREATED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Created ${record.priority} transport request ${record.transportCode} (${record.purpose}).`,
  };

  return { record, audit };
}

export function validateTransportStatusTransition(
  currentStatus: TransportLifecycleStatus,
  nextStatus: TransportLifecycleStatus
): { allowed: boolean; error?: string } {
  if (isTransportTerminalStatus(currentStatus)) {
    return {
      allowed: false,
      error: `Transport request is in terminal status "${currentStatus}" and cannot be modified.`,
    };
  }
  const permitted = ALLOWED_TRANSPORT_TRANSITIONS[currentStatus] || [];
  if (!permitted.includes(nextStatus)) {
    return {
      allowed: false,
      error: `Invalid lifecycle transition from "${currentStatus}" to "${nextStatus}". Permitted next states: ${permitted.join(', ') || 'None'}.`,
    };
  }
  return { allowed: true };
}

export function transitionTransportRequestStatus(params: {
  request: TransportRequestRecord;
  nextStatus: TransportLifecycleStatus;
  actor: TransportActorContext;
  reason?: string;
  notes?: string;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, nextStatus, actor } = params;

  if (!canActorAccessTransportModule(actor)) {
    return { error: 'Unauthorized role cannot update transport status.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot modify transport request from another branch.' };
  }
  if (actor.role === 'Accountant') {
    return { error: 'Accountant role is limited to transport billing and cannot modify transport dispatch lifecycle.' };
  }

  // Transport Staff (assigned driver) may only advance their own assigned trip through pickup/transit/arrival
  if (isTransportStaffOnlyActor(actor)) {
    if (request.assignedDriverUid !== actor.uid) {
      return { error: 'Transport staff may only update trips explicitly assigned to them.' };
    }
    const driverAllowed: TransportLifecycleStatus[] = [
      'Ready for Pickup',
      'Patient Picked Up',
      'In Transit',
      'Arrived',
      'Handover Pending',
    ];
    if (!driverAllowed.includes(nextStatus)) {
      return { error: `Transport staff cannot transition request to "${nextStatus}".` };
    }
  } else if (!canActorApproveOrAssignTransport(actor)) {
    return { error: 'Unauthorized role for transport lifecycle transition.' };
  }

  if (request.completedLocked || isTransportTerminalStatus(request.status)) {
    return {
      error: `Transport request ${request.transportCode} is locked in terminal state "${request.status}" and cannot be silently modified.`,
    };
  }

  const transitionCheck = validateTransportStatusTransition(request.status, nextStatus);
  if (!transitionCheck.allowed) {
    return { error: transitionCheck.error };
  }

  if (nextStatus === 'Assigned' && !request.assignedProviderId) {
    return { error: 'Manual provider assignment is required before transitioning to "Assigned".' };
  }

  if ((nextStatus === 'Cancelled' || nextStatus === 'Failed') && (!params.reason || params.reason.trim().length < 5)) {
    return { error: `A documented reason (min 5 characters) is mandatory when marking transport as ${nextStatus}.` };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: nextStatus,
    action: `STATUS_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    reason: params.reason?.trim() || undefined,
    notes: params.notes?.trim() || undefined,
  };

  const updated: TransportRequestRecord = {
    ...request,
    status: nextStatus,
    assignmentApprovedByUid:
      nextStatus === 'Approved' ? actor.uid : request.assignmentApprovedByUid,
    assignmentApprovedByName:
      nextStatus === 'Approved' ? actor.name : request.assignmentApprovedByName,
    cancellationOrFailureReason:
      nextStatus === 'Cancelled' || nextStatus === 'Failed'
        ? params.reason?.trim()
        : request.cancellationOrFailureReason,
    completedLocked: nextStatus === 'Completed' ? true : request.completedLocked,
    statusHistory: [...request.statusHistory, entry],
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: entry.action,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Transitioned ${request.transportCode} from ${request.status} to ${nextStatus}.`,
    reason: params.reason?.trim() || undefined,
  };

  return { updated, audit };
}

// ============================================================================
// 4. Manual Assignment, Conflict Detection, Rescheduling & Replacement
// ============================================================================

export interface TransportAssignmentValidationResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  conflictType?: 'vehicle_overlap' | 'driver_overlap' | 'branch_mismatch' | 'unserviceable' | 'equipment_mismatch';
  conflictingRequestCode?: string;
}

export function validateTransportAssignment(
  request: TransportRequestRecord,
  provider: TransportProviderRecord,
  existingRequests: TransportRequestRecord[],
  conflictWindowMinutes = 90
): TransportAssignmentValidationResult {
  const warnings: string[] = [];

  if (request.completedLocked || isTransportTerminalStatus(request.status)) {
    return {
      valid: false,
      error: `Cannot assign a vehicle to a ${request.status} transport request.`,
      warnings,
    };
  }

  if (!provider.isServiceable || provider.status === 'In Maintenance' || provider.status === 'Out of Service') {
    return {
      valid: false,
      conflictType: 'unserviceable',
      error: `Transport resource "${provider.name}" is marked "${provider.status}" (${provider.maintenanceStatus}) and cannot be assigned.`,
      warnings,
    };
  }

  // Branch compatibility check
  const servesBranch =
    provider.branchId === request.branchId ||
    (provider.branchIds || []).includes(request.branchId);
  if (!servesBranch) {
    return {
      valid: false,
      conflictType: 'branch_mismatch',
      error: `Branch restriction: "${provider.name}" is not assigned to branch ${request.branchId}.`,
      warnings,
    };
  }

  // Equipment suitability checks
  if (request.requiresStretcher && !provider.hasStretcher) {
    return {
      valid: false,
      conflictType: 'equipment_mismatch',
      error: `Equipment mismatch: request ${request.transportCode} requires a stretcher, but "${provider.name}" is not stretcher-equipped.`,
      warnings,
    };
  }
  if (request.requiresOxygen && !provider.hasOxygenSupport) {
    return {
      valid: false,
      conflictType: 'equipment_mismatch',
      error: `Equipment mismatch: request ${request.transportCode} requires oxygen support, but "${provider.name}" does not have oxygen support.`,
      warnings,
    };
  }
  if (request.requiresWheelchair && !provider.hasWheelchairLift) {
    warnings.push(
      `Accessibility warning: "${provider.name}" does not have a powered wheelchair lift; confirm manual wheelchair boarding support.`
    );
  }
  if (provider.status === 'Dispatched') {
    warnings.push(
      `Manual status note: "${provider.name}" is currently marked Dispatched; verify completion before pickup.`
    );
  }

  const reqTime = new Date(request.scheduledDateTime).getTime();
  const windowMs = conflictWindowMinutes * 60 * 1000;

  // Hard overlap guard on same vehicle OR same assigned driver
  for (const other of existingRequests) {
    if (other.id === request.id) continue;
    if (isTransportTerminalStatus(other.status)) continue;
    if (!other.assignedProviderId && !other.assignedDriverUid && !other.assignedDriverName) continue;

    const otherTime = new Date(other.scheduledDateTime).getTime();
    if (Number.isNaN(reqTime) || Number.isNaN(otherTime)) continue;

    const diffMs = Math.abs(reqTime - otherTime);
    if (diffMs < windowMs) {
      if (other.assignedProviderId === provider.id) {
        return {
          valid: false,
          conflictType: 'vehicle_overlap',
          conflictingRequestCode: other.transportCode,
          error: `Overlapping vehicle assignment prevented: "${provider.name}" (${provider.vehicleNumberOrRef}) is already assigned to ${other.transportCode} within ${conflictWindowMinutes} minutes.`,
          warnings,
        };
      }
      const sameDriverUid =
        Boolean(provider.driverUid && other.assignedDriverUid && provider.driverUid === other.assignedDriverUid);
      const sameDriverName =
        Boolean(
          provider.driverName &&
            other.assignedDriverName &&
            provider.driverName.trim().toLowerCase() === other.assignedDriverName.trim().toLowerCase()
        );
      if (sameDriverUid || sameDriverName) {
        return {
          valid: false,
          conflictType: 'driver_overlap',
          conflictingRequestCode: other.transportCode,
          error: `Overlapping driver assignment prevented: driver "${provider.driverName || provider.driverUid}" is already scheduled on ${other.transportCode} within ${conflictWindowMinutes} minutes.`,
          warnings,
        };
      }
    }
  }

  return { valid: true, warnings };
}

export function assignTransportProviderToRequest(params: {
  request: TransportRequestRecord;
  provider: TransportProviderRecord;
  existingRequests: TransportRequestRecord[];
  actor: TransportActorContext;
  reason?: string;
  nowIso?: string;
}): {
  updated?: TransportRequestRecord;
  audit?: TransportAuditRecord;
  warnings?: string[];
  error?: string;
} {
  const { request, provider, existingRequests, actor } = params;
  if (!canActorApproveOrAssignTransport(actor)) {
    return { error: 'Unauthorized role: only Admin, Doctor, or Receptionist can manually assign transport.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot assign transport for another branch.' };
  }

  const isReplacement = Boolean(request.assignedProviderId && request.assignedProviderId !== provider.id);
  const assignableStatuses: TransportLifecycleStatus[] = ['Approved', 'Assigned', 'Ready for Pickup'];
  if (!assignableStatuses.includes(request.status)) {
    return {
      error: `Transport request must be Approved (or Assigned/Ready for Pickup for replacement) before manual assignment (current: ${request.status}).`,
    };
  }
  if (isReplacement && (!params.reason || params.reason.trim().length < 5)) {
    return { error: 'Replacement assignment requires a documented reason (min 5 characters).' };
  }

  const check = validateTransportAssignment(request, provider, existingRequests);
  if (!check.valid) {
    return { error: check.error, warnings: check.warnings };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const assignmentEntry: TransportAssignmentHistoryEntry = {
    id: makeId('tasgn'),
    timestamp: nowIso,
    providerId: provider.id,
    providerName: provider.name,
    vehicleNumberOrRef: provider.vehicleNumberOrRef,
    driverUid: provider.driverUid,
    driverName: provider.driverName,
    driverPhone: provider.driverPhone,
    assignedByUid: actor.uid,
    assignedByName: actor.name,
    assignedByRole: actor.role as StaffRole,
    isReplacement,
    reason: params.reason?.trim() || undefined,
    conflictWarningAcknowledged: check.warnings.length > 0 ? check.warnings.join(' | ') : undefined,
  };

  const historyEntry: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: 'Assigned',
    action: isReplacement ? 'REPLACEMENT_ASSIGNED' : 'PROVIDER_ASSIGNED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    reason: params.reason?.trim() || undefined,
    notes: `${isReplacement ? 'Replaced' : 'Manually assigned'} vehicle ${provider.providerCode} (${provider.vehicleNumberOrRef}).`,
  };

  const updated: TransportRequestRecord = {
    ...request,
    assignedProviderId: provider.id,
    assignedProviderName: provider.name,
    assignedVehicleRef: provider.vehicleNumberOrRef,
    assignedDriverUid: provider.driverUid,
    assignedDriverName: provider.driverName,
    assignedDriverPhone: provider.driverPhone,
    status: 'Assigned',
    assignmentHistory: [...(request.assignmentHistory || []), assignmentEntry],
    statusHistory: [...request.statusHistory, historyEntry],
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: isReplacement ? 'TRANSPORT_REPLACEMENT_ASSIGNED' : 'TRANSPORT_PROVIDER_ASSIGNED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `${isReplacement ? 'Replaced' : 'Assigned'} ${provider.providerCode} to ${request.transportCode}.`,
    reason: params.reason?.trim() || undefined,
  };

  return { updated, audit, warnings: check.warnings };
}

export function rescheduleTransportRequest(params: {
  request: TransportRequestRecord;
  newScheduledDateTime: string;
  reason: string;
  providers: TransportProviderRecord[];
  existingRequests: TransportRequestRecord[];
  actor: TransportActorContext;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, newScheduledDateTime, reason, actor } = params;
  if (!canActorApproveOrAssignTransport(actor)) {
    return { error: 'Unauthorized role cannot reschedule transport requests.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot reschedule transport for another branch.' };
  }
  if (request.completedLocked || isTransportTerminalStatus(request.status)) {
    return { error: `Cannot reschedule transport request in terminal status "${request.status}".` };
  }
  if (
    request.status === 'Patient Picked Up' ||
    request.status === 'In Transit' ||
    request.status === 'Arrived' ||
    request.status === 'Handover Pending'
  ) {
    return { error: `Cannot reschedule transport once patient pickup has occurred (current: ${request.status}).` };
  }
  if (!newScheduledDateTime || Number.isNaN(new Date(newScheduledDateTime).getTime())) {
    return { error: 'Valid new scheduled date and time is required.' };
  }
  if (!reason || reason.trim().length < 5) {
    return { error: 'Rescheduling reason is required (min 5 characters).' };
  }

  // If already assigned, verify no overlap at the new time
  if (request.assignedProviderId) {
    const prov = params.providers.find((p) => p.id === request.assignedProviderId);
    if (prov) {
      const check = validateTransportAssignment(
        { ...request, scheduledDateTime: newScheduledDateTime },
        prov,
        params.existingRequests
      );
      if (!check.valid) {
        return { error: `Reschedule conflict: ${check.error}` };
      }
    }
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: request.status,
    action: 'TRANSPORT_RESCHEDULED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    reason: reason.trim(),
    notes: `Rescheduled from ${request.scheduledDateTime} to ${newScheduledDateTime}.`,
  };

  const updated: TransportRequestRecord = {
    ...request,
    scheduledDateTime: newScheduledDateTime,
    statusHistory: [...request.statusHistory, entry],
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: 'TRANSPORT_RESCHEDULED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Rescheduled ${request.transportCode} to ${newScheduledDateTime}.`,
    reason: reason.trim(),
  };

  return { updated, audit };
}

export function confirmEmergencyTransportEscalation(params: {
  request: TransportRequestRecord;
  urgencyLevel: EmergencyUrgencyLevel;
  emergencyIncidentId?: string;
  actor: TransportActorContext;
  confirmationNotes: string;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, actor } = params;
  if (!canActorConfirmEmergencyEscalation(actor)) {
    return { error: 'Only an authorized Doctor or Clinic Administrator can confirm emergency transport escalation.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot confirm escalation for another branch.' };
  }
  if (request.completedLocked || isTransportTerminalStatus(request.status)) {
    return { error: `Cannot escalate transport request in terminal status "${request.status}".` };
  }
  if (!params.confirmationNotes || params.confirmationNotes.trim().length < 5) {
    return { error: 'Human confirmation notes (min 5 characters) are required for emergency escalation.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const nextStatus: TransportLifecycleStatus =
    request.status === 'Requested' || request.status === 'Under Review'
      ? 'Approved'
      : request.status;

  const entry: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: nextStatus,
    action: 'EMERGENCY_ESCALATION_CONFIRMED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    reason: params.confirmationNotes.trim(),
    notes: `Human-confirmed emergency escalation (${params.urgencyLevel}). Clinic emergency protocol active.`,
  };

  const updated: TransportRequestRecord = {
    ...request,
    priority: 'Emergency',
    emergencyLinked: true,
    emergencyUrgencyLevel: params.urgencyLevel,
    emergencyEscalationConfirmed: true,
    emergencyEscalationConfirmedByUid: actor.uid,
    emergencyEscalationConfirmedByName: actor.name,
    emergencyEscalationConfirmedAt: nowIso,
    emergencyIncidentId: params.emergencyIncidentId || request.emergencyIncidentId,
    status: nextStatus,
    statusHistory: [...request.statusHistory, entry],
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: 'EMERGENCY_ESCALATION_CONFIRMED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Human-confirmed emergency transport escalation for ${request.transportCode} (${params.urgencyLevel}).`,
    reason: params.confirmationNotes.trim(),
  };

  return { updated, audit };
}

export function recordTransportHandoverAcknowledgement(params: {
  request: TransportRequestRecord;
  actor: TransportActorContext;
  handoverNotes: string;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, actor } = params;
  if (!canActorApproveOrAssignTransport(actor)) {
    return { error: 'Only Admin, Doctor, or Receptionist may record transport handover acknowledgement.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot acknowledge handover for another branch.' };
  }
  if (request.status !== 'Arrived' && request.status !== 'Handover Pending') {
    return {
      error: `Handover acknowledgement requires transport status "Arrived" or "Handover Pending" (current: ${request.status}).`,
    };
  }
  if (!params.handoverNotes || params.handoverNotes.trim().length < 5) {
    return { error: 'Handover acknowledgement notes (min 5 characters) are required.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const entry: TransportStatusHistoryEntry = {
    id: makeId('trh'),
    timestamp: nowIso,
    previousStatus: request.status,
    newStatus: 'Completed',
    action: 'HANDOVER_ACKNOWLEDGED_AND_COMPLETED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    notes: params.handoverNotes.trim(),
  };

  const updated: TransportRequestRecord = {
    ...request,
    status: 'Completed',
    completedLocked: true,
    handoverAcknowledgedByUid: actor.uid,
    handoverAcknowledgedByName: actor.name,
    handoverAcknowledgedAt: nowIso,
    handoverNotes: params.handoverNotes.trim(),
    statusHistory: [...request.statusHistory, entry],
    updatedAt: nowIso,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_request',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: 'TRANSPORT_HANDOVER_COMPLETED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Handover acknowledged and transport ${request.transportCode} locked as Completed.`,
  };

  return { updated, audit };
}

// ============================================================================
// 5. Inter-Facility Medical Transfers & Consent-Aware Document Sharing
// ============================================================================

export function createDefaultTransferChecklist(): MedicalTransferChecklistItem[] {
  return [
    { id: 'chk_summary', itemText: 'Authorized clinical transfer summary prepared', completed: false, requiresConsent: true },
    { id: 'chk_consent', itemText: 'Patient / attendant informed transfer consent signed', completed: false, requiresConsent: true },
    { id: 'chk_meds', itemText: 'Current medication & allergy alert excerpt verified', completed: false, requiresConsent: true },
    { id: 'chk_diagnostics', itemText: 'Essential lab / imaging report copies selected (least-privilege)', completed: false, requiresConsent: true },
    { id: 'chk_receiver', itemText: 'Receiving facility bed / clinician handover contact confirmed', completed: false, requiresConsent: false },
  ];
}

export function createMedicalTransferRecord(params: {
  actor: TransportActorContext;
  patientId: string;
  patientUid?: string;
  patientCode: string;
  patientName: string;
  sendingBranchId: string;
  sendingClinicName: string;
  receivingFacilityName: string;
  receivingFacilityContact?: string;
  transferReason: string;
  doctorAuthorizationReference?: string;
  referralId?: string;
  emergencyIncidentId?: string;
  transportRequestId?: string;
  patientConsentVerified?: boolean;
  consentRecordId?: string;
  existingCount: number;
  nowIso?: string;
}): { record?: MedicalTransferRecord; audit?: TransportAuditRecord; error?: string } {
  const { actor } = params;
  if (!canActorAuthorizeMedicalTransfer(actor)) {
    return { error: 'Only an authorized Doctor or Clinic Administrator can initiate and clinically authorize an inter-facility transfer.' };
  }
  if (!canActorAccessTransportBranch(actor, params.sendingBranchId)) {
    return { error: 'Branch isolation error: cannot create medical transfer for another branch.' };
  }
  if (!params.receivingFacilityName || params.receivingFacilityName.trim().length < 3) {
    return { error: 'Receiving facility name is required.' };
  }
  if (!params.transferReason || params.transferReason.trim().length < 10) {
    return { error: 'Clinical transfer reason must be documented (min 10 characters).' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const transferCode = formatTransferCode(params.existingCount, nowIso.slice(0, 4));
  const consentVerified = Boolean(params.patientConsentVerified);

  const initialAudit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'medical_transfer',
    entityId: '',
    referenceCode: transferCode,
    branchId: params.sendingBranchId,
    action: 'TRANSFER_INITIATED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Initiated inter-facility transfer ${transferCode} to ${params.receivingFacilityName.trim()} with clinical authorization.`,
  };

  const id = makeId('mtr');
  initialAudit.entityId = id;

  const record: MedicalTransferRecord = {
    id,
    transferCode,
    patientId: params.patientId,
    patientUid: params.patientUid,
    patientCode: params.patientCode,
    patientName: params.patientName.trim(),
    sendingBranchId: params.sendingBranchId,
    sendingClinicName: params.sendingClinicName.trim() || 'SmartCare Clinic',
    receivingFacilityName: params.receivingFacilityName.trim(),
    receivingFacilityContact: params.receivingFacilityContact?.trim() || undefined,
    transferReason: params.transferReason.trim(),
    doctorAuthorizationUid: actor.uid,
    doctorAuthorizationName: actor.name,
    doctorAuthorizationReference:
      params.doctorAuthorizationReference?.trim() || `AUTH-${transferCode}`,
    doctorAuthorizationDate: nowIso,
    patientConsentVerified: consentVerified,
    consentRecordId: params.consentRecordId,
    consentVerifiedByName: consentVerified ? actor.name : undefined,
    consentVerifiedAt: consentVerified ? nowIso : undefined,
    referralId: params.referralId,
    emergencyIncidentId: params.emergencyIncidentId,
    transportRequestId: params.transportRequestId,
    transferChecklist: createDefaultTransferChecklist().map((item) =>
      item.id === 'chk_consent' && consentVerified
        ? { ...item, completed: true, verifiedByUid: actor.uid, verifiedByName: actor.name, verifiedAt: nowIso }
        : item
    ),
    sharedDocumentRefs: [],
    status: consentVerified ? 'Authorized by Doctor' : 'Checklist Pending',
    completedLocked: false,
    history: [initialAudit],
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { record, audit: initialAudit };
}

export function attachConsentAwareTransferDocument(params: {
  transfer: MedicalTransferRecord;
  documentId: string;
  documentName: string;
  category: string;
  consentVerified: boolean;
  actor: TransportActorContext;
  nowIso?: string;
}): { updated?: MedicalTransferRecord; audit?: TransportAuditRecord; error?: string } {
  const { transfer, actor } = params;
  if (!canActorAuthorizeMedicalTransfer(actor)) {
    return { error: 'Only Doctors or Administrators may attach clinical documents to a transfer packet.' };
  }
  if (transfer.completedLocked || isTransferTerminalStatus(transfer.status)) {
    return { error: `Completed/terminal transfer ${transfer.transferCode} is immutable and cannot be edited.` };
  }
  if (!transfer.patientConsentVerified || !params.consentVerified) {
    return {
      error:
        'Patient consent verification is mandatory before attaching private documents to an inter-facility transfer packet. Full patient records are never auto-shared.',
    };
  }
  if (transfer.sharedDocumentRefs.some((d) => d.documentId === params.documentId)) {
    return { error: 'Document is already linked to this transfer packet.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const docLink: TransportDocumentLink = {
    id: makeId('tdoc'),
    documentId: params.documentId,
    documentName: params.documentName,
    category: params.category,
    consentVerified: true,
    sharedAt: nowIso,
    sharedByUid: actor.uid,
    sharedByName: actor.name,
  };

  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'medical_transfer',
    entityId: transfer.id,
    referenceCode: transfer.transferCode,
    branchId: transfer.sendingBranchId,
    action: 'TRANSFER_DOCUMENT_LINKED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Linked consent-verified private document (${params.category}) to transfer ${transfer.transferCode}.`,
  };

  const updated: MedicalTransferRecord = {
    ...transfer,
    sharedDocumentRefs: [...transfer.sharedDocumentRefs, docLink],
    history: [...transfer.history, audit],
    updatedAt: nowIso,
  };

  return { updated, audit };
}

export function transitionMedicalTransferStatus(params: {
  transfer: MedicalTransferRecord;
  nextStatus: TransferStatus;
  actor: TransportActorContext;
  receiverAcknowledgementName?: string;
  notes?: string;
  reason?: string;
  nowIso?: string;
}): { updated?: MedicalTransferRecord; audit?: TransportAuditRecord; error?: string } {
  const { transfer, nextStatus, actor } = params;

  if (!canActorAuthorizeMedicalTransfer(actor)) {
    return { error: 'Only Doctors or Administrators may update inter-facility medical transfer status.' };
  }
  if (!canActorAccessTransportBranch(actor, transfer.sendingBranchId)) {
    return { error: 'Branch isolation error: cannot modify transfer from another branch.' };
  }
  if (transfer.completedLocked || isTransferTerminalStatus(transfer.status)) {
    return {
      error: `Transfer ${transfer.transferCode} is locked in terminal status "${transfer.status}" and cannot be silently modified.`,
    };
  }

  const permitted = ALLOWED_TRANSFER_TRANSITIONS[transfer.status] || [];
  if (!permitted.includes(nextStatus)) {
    return {
      error: `Invalid transfer status transition from "${transfer.status}" to "${nextStatus}".`,
    };
  }

  if ((nextStatus === 'Cancelled' || nextStatus === 'Failed') && (!params.reason || params.reason.trim().length < 5)) {
    return { error: `A mandatory reason (min 5 characters) is required to mark transfer as ${nextStatus}.` };
  }

  if (nextStatus === 'Acknowledged by Receiver' && (!params.receiverAcknowledgementName || params.receiverAcknowledgementName.trim().length < 3)) {
    return { error: 'Receiving facility clinician/coordinator name is required to record handover acknowledgement.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'medical_transfer',
    entityId: transfer.id,
    referenceCode: transfer.transferCode,
    branchId: transfer.sendingBranchId,
    action: `TRANSFER_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Transitioned medical transfer ${transfer.transferCode} from ${transfer.status} to ${nextStatus}.`,
    reason: params.reason?.trim() || params.notes?.trim() || undefined,
  };

  const updated: MedicalTransferRecord = {
    ...transfer,
    status: nextStatus,
    departureConfirmedAt: nextStatus === 'In Transit' ? nowIso : transfer.departureConfirmedAt,
    departureConfirmedByUid: nextStatus === 'In Transit' ? actor.uid : transfer.departureConfirmedByUid,
    departureConfirmedByName: nextStatus === 'In Transit' ? actor.name : transfer.departureConfirmedByName,
    arrivalConfirmedAt:
      nextStatus === 'Arrived at Receiving Facility' ? nowIso : transfer.arrivalConfirmedAt,
    arrivalConfirmedByUid:
      nextStatus === 'Arrived at Receiving Facility' ? actor.uid : transfer.arrivalConfirmedByUid,
    arrivalConfirmedByName:
      nextStatus === 'Arrived at Receiving Facility' ? actor.name : transfer.arrivalConfirmedByName,
    receiverAcknowledgementName:
      nextStatus === 'Acknowledged by Receiver'
        ? params.receiverAcknowledgementName?.trim()
        : transfer.receiverAcknowledgementName,
    receiverAcknowledgementAt:
      nextStatus === 'Acknowledged by Receiver' ? nowIso : transfer.receiverAcknowledgementAt,
    receiverAcknowledgementNotes:
      nextStatus === 'Acknowledged by Receiver' || nextStatus === 'Completed'
        ? params.notes?.trim() || transfer.receiverAcknowledgementNotes
        : transfer.receiverAcknowledgementNotes,
    cancellationOrFailureReason:
      nextStatus === 'Cancelled' || nextStatus === 'Failed'
        ? params.reason?.trim()
        : transfer.cancellationOrFailureReason,
    completedLocked: nextStatus === 'Completed' ? true : transfer.completedLocked,
    history: [...transfer.history, audit],
    updatedAt: nowIso,
  };

  return { updated, audit };
}

// ============================================================================
// 6. Transport Billing Integration (Integer-Paise & Duplicate Guard)
// ============================================================================

export function finalizeTransportCharge(params: {
  request: TransportRequestRecord;
  finalCostPaise: number;
  actor: TransportActorContext;
  notes?: string;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, finalCostPaise, actor } = params;
  if (!canActorManageTransportBilling(actor)) {
    return { error: 'Only Admin or Accountant can finalize chargeable transport fees.' };
  }
  if (!canActorAccessTransportBranch(actor, request.branchId)) {
    return { error: 'Branch isolation error: cannot finalize transport billing for another branch.' };
  }
  if (!request.chargeable) {
    return { error: 'Transport request is marked non-chargeable.' };
  }
  if (request.billingLocked || request.invoiceId || request.billingStatus === 'Invoiced') {
    return { error: 'Transport charge is already invoiced and locked against duplicate billing.' };
  }
  if (!isValidIntegerPaise(finalCostPaise) || finalCostPaise <= 0) {
    return { error: 'Final transport charge must be a positive integer amount in paise.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_billing',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: 'TRANSPORT_CHARGE_FINALIZED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Finalized transport fee for ${request.transportCode} at ${formatPaiseToInr(finalCostPaise)} (estimated: ${formatPaiseToInr(request.estimatedCostPaise)}).`,
    reason: params.notes?.trim() || undefined,
  };

  const updated: TransportRequestRecord = {
    ...request,
    finalCostPaise,
    billingStatus: 'Finalized',
    updatedAt: nowIso,
  };

  return { updated, audit };
}

export function buildTransportBillingLink(params: {
  request: TransportRequestRecord;
  invoiceId: string;
  invoiceNumber: string;
  actor: TransportActorContext;
  nowIso?: string;
}): { updated?: TransportRequestRecord; audit?: TransportAuditRecord; error?: string } {
  const { request, invoiceId, invoiceNumber, actor } = params;
  if (!canActorManageTransportBilling(actor)) {
    return { error: 'Only Admin or Accountant can link transport charges to clinic invoices.' };
  }
  if (!request.chargeable) {
    return { error: 'Cannot link non-chargeable transport request to billing.' };
  }
  if (request.billingLocked || request.invoiceId || request.billingStatus === 'Invoiced') {
    return {
      error: `Duplicate billing prevented: transport ${request.transportCode} is already linked to invoice ${request.invoiceNumber || request.invoiceId}.`,
    };
  }
  const billablePaise = request.finalCostPaise > 0 ? request.finalCostPaise : request.estimatedCostPaise;
  if (!isValidIntegerPaise(billablePaise) || billablePaise <= 0) {
    return { error: 'Positive integer-paise transport charge is required before invoicing.' };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const audit: TransportAuditRecord = {
    id: makeId('traud'),
    timestamp: nowIso,
    entityType: 'transport_billing',
    entityId: request.id,
    referenceCode: request.transportCode,
    branchId: request.branchId,
    action: 'TRANSPORT_LINKED_TO_INVOICE',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    summary: `Linked finalized transport charge (${formatPaiseToInr(billablePaise)}) for ${request.transportCode} to invoice ${invoiceNumber}. No automatic payment collected.`,
  };

  const updated: TransportRequestRecord = {
    ...request,
    finalCostPaise: billablePaise,
    billingStatus: 'Invoiced',
    invoiceId,
    invoiceNumber,
    billingLocked: true,
    updatedAt: nowIso,
  };

  return { updated, audit };
}

// ============================================================================
// 7. Consent-Aware Patient Communication Eligibility
// ============================================================================

export function canNotifyPatientAboutTransport(
  prefs?: PatientCommunicationPreferences | null
): { allowed: boolean; channel: 'in_app_portal' | 'none'; reason?: string } {
  if (!prefs) {
    return { allowed: true, channel: 'in_app_portal' };
  }
  if (!prefs.appointmentReminders && !prefs.followUpReminders) {
    return {
      allowed: false,
      channel: 'none',
      reason: 'Patient communication preferences opted out of in-app appointment and transport reminders.',
    };
  }
  return { allowed: true, channel: 'in_app_portal' };
}

// ============================================================================
// 8. Role & Branch Scoped Analytics + Zero-PII CSV Export
// ============================================================================

export function calculateTransportAnalytics(
  requests: TransportRequestRecord[],
  providers: TransportProviderRecord[],
  nowIso?: string
): TransportAnalyticsSummary {
  const statusCounts: Record<TransportLifecycleStatus, number> = {
    Requested: 0,
    'Under Review': 0,
    Approved: 0,
    Assigned: 0,
    'Ready for Pickup': 0,
    'Patient Picked Up': 0,
    'In Transit': 0,
    Arrived: 0,
    'Handover Pending': 0,
    Completed: 0,
    Cancelled: 0,
    Failed: 0,
  };

  const priorityCounts: Record<TransportPriority, number> = {
    Routine: 0,
    Urgent: 0,
    Emergency: 0,
  };

  let pendingRequestsCount = 0;
  let approvedAndAssignedCount = 0;
  let upcomingScheduledCount = 0;
  let emergencyTransfersCount = 0;
  let completedTransfersCount = 0;
  let cancelledOrFailedCount = 0;
  let totalEstimatedTransportPaise = 0;
  let totalFinalizedTransportPaise = 0;
  let totalBilledTransportPaise = 0;
  let unbilledFinalizedCount = 0;

  const nowMs = nowIso ? new Date(nowIso).getTime() : Date.now();
  const branchMap = new Map<
    string,
    {
      branchId: string;
      requestsCount: number;
      pendingCount: number;
      completedCount: number;
      cancelledCount: number;
      emergencyCount: number;
      billedPaise: number;
    }
  >();

  for (const req of requests) {
    statusCounts[req.status] = (statusCounts[req.status] || 0) + 1;
    priorityCounts[req.priority] = (priorityCounts[req.priority] || 0) + 1;

    if (req.status === 'Requested' || req.status === 'Under Review') {
      pendingRequestsCount++;
    }
    if (req.status === 'Approved' || req.status === 'Assigned' || req.status === 'Ready for Pickup') {
      approvedAndAssignedCount++;
    }
    if (!isTransportTerminalStatus(req.status)) {
      const schedMs = new Date(req.scheduledDateTime).getTime();
      if (!Number.isNaN(schedMs) && schedMs >= nowMs) {
        upcomingScheduledCount++;
      }
    }
    if (req.emergencyLinked || req.priority === 'Emergency') {
      emergencyTransfersCount++;
    }
    if (req.status === 'Completed') {
      completedTransfersCount++;
    }
    if (req.status === 'Cancelled' || req.status === 'Failed') {
      cancelledOrFailedCount++;
    }

    if (req.chargeable) {
      totalEstimatedTransportPaise += req.estimatedCostPaise || 0;
      if (req.billingStatus === 'Finalized' || req.billingStatus === 'Invoiced') {
        totalFinalizedTransportPaise += req.finalCostPaise || 0;
      }
      if (req.billingStatus === 'Finalized' && !req.invoiceId) {
        unbilledFinalizedCount++;
      }
      if (req.billingStatus === 'Invoiced' && req.invoiceId) {
        totalBilledTransportPaise += req.finalCostPaise || 0;
      }
    }

    const bId = resolveRecordBranchId(req.branchId);
    const bEntry = branchMap.get(bId) || {
      branchId: bId,
      requestsCount: 0,
      pendingCount: 0,
      completedCount: 0,
      cancelledCount: 0,
      emergencyCount: 0,
      billedPaise: 0,
    };
    bEntry.requestsCount++;
    if (req.status === 'Requested' || req.status === 'Under Review') bEntry.pendingCount++;
    if (req.status === 'Completed') bEntry.completedCount++;
    if (req.status === 'Cancelled' || req.status === 'Failed') bEntry.cancelledCount++;
    if (req.emergencyLinked || req.priority === 'Emergency') bEntry.emergencyCount++;
    if (req.billingStatus === 'Invoiced' && req.invoiceId) {
      bEntry.billedPaise += req.finalCostPaise || 0;
    }
    branchMap.set(bId, bEntry);
  }

  const availableProviders = providers.filter(
    (p) => p.status === 'Available' && p.isServiceable
  ).length;
  const inMaintenanceProviders = providers.filter(
    (p) => !p.isServiceable || p.status === 'In Maintenance' || p.status === 'Out of Service'
  ).length;

  return {
    totalProviders: providers.length,
    availableProviders,
    inMaintenanceProviders,
    totalRequests: requests.length,
    pendingRequestsCount,
    approvedAndAssignedCount,
    upcomingScheduledCount,
    statusCounts,
    priorityCounts,
    emergencyTransfersCount,
    completedTransfersCount,
    cancelledOrFailedCount,
    totalEstimatedTransportPaise,
    totalFinalizedTransportPaise,
    totalBilledTransportPaise,
    unbilledFinalizedCount,
    branchBreakdown: Array.from(branchMap.values()),
  };
}

export function exportTransportZeroPiiCsv(requests: TransportRequestRecord[]): string {
  const headers = [
    'Transport Code',
    'Branch ID',
    'Scheduled Date',
    'Purpose',
    'Priority',
    'Mobility Requirement',
    'Status',
    'Emergency Linked',
    'Assigned Vehicle Ref',
    'Chargeable',
    'Billing Status',
    'Estimated INR',
    'Final INR',
    'Invoice Linked',
  ];

  const escapeCsv = (val: string | number | boolean | undefined | null): string => {
    if (val === undefined || val === null) return '""';
    return `"${String(val).replace(/"/g, '""')}"`;
  };

  const rows = requests.map((r) => [
    escapeCsv(r.transportCode),
    escapeCsv(r.branchId),
    escapeCsv((r.scheduledDateTime || '').slice(0, 10)),
    escapeCsv(r.purpose),
    escapeCsv(r.priority),
    escapeCsv(r.mobilityRequirement),
    escapeCsv(r.status),
    escapeCsv(r.emergencyLinked ? 'Yes' : 'No'),
    escapeCsv(r.assignedVehicleRef || 'Unassigned'),
    escapeCsv(r.chargeable ? 'Yes' : 'No'),
    escapeCsv(r.billingStatus),
    escapeCsv(((r.estimatedCostPaise || 0) / 100).toFixed(2)),
    escapeCsv(((r.finalCostPaise || 0) / 100).toFixed(2)),
    escapeCsv(r.invoiceNumber || (r.invoiceId ? 'Linked' : 'No')),
  ].join(','));

  return [headers.join(','), ...rows].join('\n');
}

// ============================================================================
// 9. Fictional Seed Data (Strictly Fictional Patients, Providers & Transfers)
// ============================================================================

export const INITIAL_TRANSPORT_PROVIDERS: TransportProviderRecord[] = [
  {
    id: 'trp-001',
    providerCode: 'TRP-2026-0001',
    name: 'SmartCare ALS Ambulance #1 (Fictional)',
    category: 'ALS Ambulance',
    isClinicOwned: true,
    vehicleNumberOrRef: 'SC-AMB-1001',
    status: 'Available',
    isServiceable: true,
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-north'],
    driverUid: 'staff-drv-01',
    driverName: 'Ramesh Verma (Fictional)',
    driverPhone: '+91 90000 10001',
    capacityDetails: '1 Stretcher Patient + 2 Attendants + Paramedic',
    hasOxygenSupport: true,
    hasWheelchairLift: true,
    hasStretcher: true,
    maintenanceStatus: 'Operational',
    lastMaintenanceDate: '2026-11-15',
    maintenanceNotes: 'Routine oxygen manifold and stretcher lock inspection completed.',
    contactPerson: 'Clinic Transport Desk',
    contactPhone: 'Ext. 401',
    notes: 'Equipped for ALS inter-facility transfers and oxygen-assisted mobility.',
    trackingDisclosure:
      'Manual availability status only — no live GPS or real-time vehicle tracking configured.',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'trp-002',
    providerCode: 'TRP-2026-0002',
    name: 'SmartCare BLS Clinic Van #2 (Fictional)',
    category: 'BLS Ambulance',
    isClinicOwned: true,
    vehicleNumberOrRef: 'SC-BLS-2002',
    status: 'Available',
    isServiceable: true,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
    driverUid: 'staff-drv-02',
    driverName: 'Suresh Nair (Fictional)',
    driverPhone: '+91 90000 10002',
    capacityDetails: '1 Stretcher / Wheelchair Patient + 2 Attendants',
    hasOxygenSupport: false,
    hasWheelchairLift: true,
    hasStretcher: true,
    maintenanceStatus: 'Operational',
    lastMaintenanceDate: '2026-11-28',
    contactPerson: 'Clinic Transport Desk',
    contactPhone: 'Ext. 402',
    notes: 'Routine discharge home and dialysis conveyance.',
    trackingDisclosure:
      'Manual availability status only — no live GPS or real-time vehicle tracking configured.',
    createdAt: '2026-11-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  },
  {
    id: 'trp-003',
    providerCode: 'TRP-2026-0003',
    name: 'North Mobility Partner Wheelchair Cab (Fictional)',
    category: 'Wheelchair Accessible Vehicle',
    isClinicOwned: false,
    vehicleNumberOrRef: 'EXT-WAV-3003',
    status: 'Available',
    isServiceable: true,
    branchId: 'branch-north',
    branchIds: ['branch-north'],
    driverUid: 'staff-drv-03',
    driverName: 'Anil Rao (Fictional)',
    driverPhone: '+91 90000 10003',
    capacityDetails: '1 Wheelchair Patient + 1 Attendant',
    hasOxygenSupport: false,
    hasWheelchairLift: true,
    hasStretcher: false,
    maintenanceStatus: 'Operational',
    contactPerson: 'North Mobility Dispatch (Partner)',
    contactPhone: '+91 90000 10099',
    notes: 'External accessible transport partner for scheduled non-emergency clinic visits.',
    trackingDisclosure:
      'Manual availability status only — no live GPS or real-time vehicle tracking configured.',
    createdAt: '2026-11-05T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  },
];

export const INITIAL_TRANSPORT_REQUESTS: TransportRequestRecord[] = [
  {
    id: 'treq-001',
    transportCode: 'TRQ-2026-0001',
    patientId: 'pat-1',
    patientUid: 'patient-uid-001',
    patientCode: 'SC-2026-1001',
    patientName: 'Rajesh Kumar',
    branchId: 'branch-main',
    department: 'Cardiology',
    requesterUid: 'user-01',
    requesterName: 'Dr. Rajesh Sharma',
    requesterRole: 'Doctor',
    pickupLocation: 'SmartCare Clinic Main Branch — Bay 2',
    destinationLocation: 'City Heart Institute (Fictional), Sector 14',
    scheduledDateTime: '2026-12-12T10:30',
    purpose: 'Inter-Facility Transfer',
    priority: 'Emergency',
    mobilityRequirement: 'Oxygen Support Required',
    requiresWheelchair: false,
    requiresStretcher: true,
    requiresOxygen: true,
    attendantInfo: 'Spouse accompanying; clinic nurse handover briefing completed',
    specialHandlingNotes:
      'Restricted clinical note: maintain continuous pulse oximetry and head-end elevation during transfer.',
    assignedProviderId: 'trp-001',
    assignedProviderName: 'SmartCare ALS Ambulance #1 (Fictional)',
    assignedVehicleRef: 'SC-AMB-1001',
    assignedDriverUid: 'staff-drv-01',
    assignedDriverName: 'Ramesh Verma (Fictional)',
    assignedDriverPhone: '+91 90000 10001',
    assignmentApprovedByUid: 'user-01',
    assignmentApprovedByName: 'Dr. Rajesh Sharma',
    assignmentHistory: [
      {
        id: 'tasgn-seed-001',
        timestamp: '2026-12-12T09:50:00.000Z',
        providerId: 'trp-001',
        providerName: 'SmartCare ALS Ambulance #1 (Fictional)',
        vehicleNumberOrRef: 'SC-AMB-1001',
        driverUid: 'staff-drv-01',
        driverName: 'Ramesh Verma (Fictional)',
        driverPhone: '+91 90000 10001',
        assignedByUid: 'user-01',
        assignedByName: 'Dr. Rajesh Sharma',
        assignedByRole: 'Doctor',
        isReplacement: false,
      },
    ],
    chargeable: true,
    billingStatus: 'Finalized',
    estimatedCostPaise: 250000,
    finalCostPaise: 250000,
    billingLocked: false,
    status: 'In Transit',
    statusHistory: [
      {
        id: 'trh-seed-001',
        timestamp: '2026-12-12T09:40:00.000Z',
        newStatus: 'Requested',
        action: 'REQUEST_CREATED',
        actorUid: 'user-01',
        actorName: 'Dr. Rajesh Sharma',
        actorRole: 'Doctor',
        notes: 'Inter-facility emergency transfer logged.',
      },
      {
        id: 'trh-seed-002',
        timestamp: '2026-12-12T09:45:00.000Z',
        previousStatus: 'Requested',
        newStatus: 'Approved',
        action: 'EMERGENCY_ESCALATION_CONFIRMED',
        actorUid: 'user-01',
        actorName: 'Dr. Rajesh Sharma',
        actorRole: 'Doctor',
        notes: 'Human-confirmed emergency escalation; clinic protocol followed.',
      },
      {
        id: 'trh-seed-003',
        timestamp: '2026-12-12T09:50:00.000Z',
        previousStatus: 'Approved',
        newStatus: 'Assigned',
        action: 'PROVIDER_ASSIGNED',
        actorUid: 'user-01',
        actorName: 'Dr. Rajesh Sharma',
        actorRole: 'Doctor',
        notes: 'Manually assigned TRP-2026-0001.',
      },
      {
        id: 'trh-seed-004',
        timestamp: '2026-12-12T10:05:00.000Z',
        previousStatus: 'Assigned',
        newStatus: 'Ready for Pickup',
        action: 'STATUS_READY_FOR_PICKUP',
        actorUid: 'staff-drv-01',
        actorName: 'Ramesh Verma (Fictional)',
        actorRole: 'Receptionist',
      },
      {
        id: 'trh-seed-005',
        timestamp: '2026-12-12T10:15:00.000Z',
        previousStatus: 'Ready for Pickup',
        newStatus: 'Patient Picked Up',
        action: 'STATUS_PATIENT_PICKED_UP',
        actorUid: 'staff-drv-01',
        actorName: 'Ramesh Verma (Fictional)',
        actorRole: 'Receptionist',
      },
      {
        id: 'trh-seed-006',
        timestamp: '2026-12-12T10:20:00.000Z',
        previousStatus: 'Patient Picked Up',
        newStatus: 'In Transit',
        action: 'STATUS_IN_TRANSIT',
        actorUid: 'staff-drv-01',
        actorName: 'Ramesh Verma (Fictional)',
        actorRole: 'Receptionist',
      },
    ],
    emergencyLinked: true,
    emergencyUrgencyLevel: 'Time-Critical Transfer',
    emergencyEscalationConfirmed: true,
    emergencyEscalationConfirmedByUid: 'user-01',
    emergencyEscalationConfirmedByName: 'Dr. Rajesh Sharma',
    emergencyEscalationConfirmedAt: '2026-12-12T09:45:00.000Z',
    medicalTransferId: 'mtr-001',
    patientPortalVisible: true,
    documentRefs: [],
    completedLocked: false,
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-12-12T09:40:00.000Z',
    updatedAt: '2026-12-12T10:20:00.000Z',
  },
  {
    id: 'treq-002',
    transportCode: 'TRQ-2026-0002',
    patientId: 'pat-2',
    patientUid: 'patient-uid-002',
    patientCode: 'SC-2026-1002',
    patientName: 'Priya Sharma',
    branchId: 'branch-north',
    department: 'Orthopedics',
    requesterUid: 'user-03',
    requesterName: 'Kavita Menon',
    requesterRole: 'Receptionist',
    pickupLocation: '42 Sunshine Apartments (Fictional), North Zone',
    destinationLocation: 'SmartCare Clinic North Branch',
    scheduledDateTime: '2026-12-14T09:30',
    purpose: 'Outpatient Visit',
    priority: 'Routine',
    mobilityRequirement: 'Wheelchair Required',
    requiresWheelchair: true,
    requiresStretcher: false,
    requiresOxygen: false,
    attendantInfo: 'Family attendant accompanying',
    specialHandlingNotes: 'Operational mobility note: wheelchair ramp boarding at residence gate.',
    chargeable: true,
    billingStatus: 'Estimated',
    estimatedCostPaise: 85000,
    finalCostPaise: 0,
    billingLocked: false,
    status: 'Approved',
    assignmentHistory: [],
    statusHistory: [
      {
        id: 'trh-seed-007',
        timestamp: '2026-12-11T14:00:00.000Z',
        newStatus: 'Requested',
        action: 'REQUEST_CREATED',
        actorUid: 'user-03',
        actorName: 'Kavita Menon',
        actorRole: 'Receptionist',
      },
      {
        id: 'trh-seed-008',
        timestamp: '2026-12-11T14:20:00.000Z',
        previousStatus: 'Requested',
        newStatus: 'Approved',
        action: 'STATUS_APPROVED',
        actorUid: 'user-03',
        actorName: 'Kavita Menon',
        actorRole: 'Receptionist',
        notes: 'Approved for manual wheelchair cab assignment.',
      },
    ],
    emergencyLinked: false,
    patientPortalVisible: true,
    documentRefs: [],
    completedLocked: false,
    createdByUid: 'user-03',
    createdByName: 'Kavita Menon',
    createdAt: '2026-12-11T14:00:00.000Z',
    updatedAt: '2026-12-11T14:20:00.000Z',
  },
];

export const INITIAL_MEDICAL_TRANSFERS: MedicalTransferRecord[] = [
  {
    id: 'mtr-001',
    transferCode: 'MTR-2026-0001',
    patientId: 'pat-1',
    patientUid: 'patient-uid-001',
    patientCode: 'SC-2026-1001',
    patientName: 'Rajesh Kumar',
    sendingBranchId: 'branch-main',
    sendingClinicName: 'SmartCare Clinic Main Branch',
    receivingFacilityName: 'City Heart Institute (Fictional), Sector 14',
    receivingFacilityContact: '+91 11 4000 5000',
    transferReason:
      'Higher-tier interventional cardiology evaluation authorized by attending physician.',
    doctorAuthorizationUid: 'user-01',
    doctorAuthorizationName: 'Dr. Rajesh Sharma',
    doctorAuthorizationReference: 'DOC-AUTH-2026-0001',
    doctorAuthorizationDate: '2026-12-12T09:42:00.000Z',
    patientConsentVerified: true,
    consentRecordId: 'consent-seed-001',
    consentVerifiedByName: 'Dr. Rajesh Sharma',
    consentVerifiedAt: '2026-12-12T09:42:00.000Z',
    transportRequestId: 'treq-001',
    transferChecklist: [
      {
        id: 'chk_summary',
        itemText: 'Authorized clinical transfer summary prepared',
        completed: true,
        requiresConsent: true,
        verifiedByUid: 'user-01',
        verifiedByName: 'Dr. Rajesh Sharma',
        verifiedAt: '2026-12-12T09:42:00.000Z',
      },
      {
        id: 'chk_consent',
        itemText: 'Patient / attendant informed transfer consent signed',
        completed: true,
        requiresConsent: true,
        verifiedByUid: 'user-01',
        verifiedByName: 'Dr. Rajesh Sharma',
        verifiedAt: '2026-12-12T09:42:00.000Z',
      },
      {
        id: 'chk_meds',
        itemText: 'Current medication & allergy alert excerpt verified',
        completed: true,
        requiresConsent: true,
        verifiedByUid: 'user-01',
        verifiedByName: 'Dr. Rajesh Sharma',
        verifiedAt: '2026-12-12T09:44:00.000Z',
      },
      {
        id: 'chk_receiver',
        itemText: 'Receiving facility bed / clinician handover contact confirmed',
        completed: true,
        requiresConsent: false,
        verifiedByUid: 'user-01',
        verifiedByName: 'Dr. Rajesh Sharma',
        verifiedAt: '2026-12-12T09:45:00.000Z',
      },
    ],
    sharedDocumentRefs: [],
    departureConfirmedAt: '2026-12-12T10:20:00.000Z',
    departureConfirmedByUid: 'user-01',
    departureConfirmedByName: 'Dr. Rajesh Sharma',
    status: 'In Transit',
    completedLocked: false,
    history: [
      {
        id: 'traud-seed-001',
        timestamp: '2026-12-12T09:42:00.000Z',
        entityType: 'medical_transfer',
        entityId: 'mtr-001',
        referenceCode: 'MTR-2026-0001',
        branchId: 'branch-main',
        action: 'TRANSFER_INITIATED',
        actorUid: 'user-01',
        actorName: 'Dr. Rajesh Sharma',
        actorRole: 'Doctor',
        summary: 'Inter-facility transfer MTR-2026-0001 authorized with verified patient consent.',
      },
      {
        id: 'traud-seed-002',
        timestamp: '2026-12-12T10:20:00.000Z',
        entityType: 'medical_transfer',
        entityId: 'mtr-001',
        referenceCode: 'MTR-2026-0001',
        branchId: 'branch-main',
        action: 'TRANSFER_IN_TRANSIT',
        actorUid: 'user-01',
        actorName: 'Dr. Rajesh Sharma',
        actorRole: 'Doctor',
        summary: 'Confirmed departure of transfer MTR-2026-0001.',
      },
    ],
    createdByUid: 'user-01',
    createdByName: 'Dr. Rajesh Sharma',
    createdAt: '2026-12-12T09:42:00.000Z',
    updatedAt: '2026-12-12T10:20:00.000Z',
  },
];

export const INITIAL_TRANSPORT_AUDITS: TransportAuditRecord[] = [
  ...INITIAL_MEDICAL_TRANSFERS[0].history,
];
