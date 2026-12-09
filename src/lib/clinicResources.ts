import {
  ClinicResource,
  ClinicResourceType,
  ClinicResourceStatus,
  ResourceBooking,
  ResourceMaintenanceRecord,
  ClinicBranch,
  StaffRole,
} from '../types/clinic';

export interface ResourceActor {
  uid: string;
  name: string;
  role: StaffRole;
  branchId?: string;
  branchIds?: string[];
}

export const CLINICAL_RESOURCE_TYPES: ClinicResourceType[] = [
  'Consultation Room',
  'Procedure Room',
  'Diagnostic Room',
  'Laboratory Room',
  'Radiology Room',
  'Shared Equipment',
];

export function canManageResources(actor: ResourceActor | null | undefined): boolean {
  if (!actor || !actor.role) return false;
  return actor.role === 'Admin' || actor.role === 'Doctor';
}

export function canAccessResourceBranch(actor: ResourceActor | null | undefined, branchId: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.branchId === branchId) return true;
  if (actor.branchIds && actor.branchIds.includes(branchId)) return true;
  return false;
}

export function isResourceTimeOverlapping(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const aStart = new Date(startA).getTime();
  const aEnd = new Date(endA).getTime();
  const bStart = new Date(startB).getTime();
  const bEnd = new Date(endB).getTime();
  if (isNaN(aStart) || isNaN(aEnd) || isNaN(bStart) || isNaN(bEnd)) return false;
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd);
}

export function bookClinicResource(params: {
  actor: ResourceActor;
  resource: ClinicResource;
  existingBookings: ResourceBooking[];
  activeMaintenance: ResourceMaintenanceRecord[];
  startDateTime: string;
  endDateTime: string;
  sourceModule: ResourceBooking['sourceModule'];
  sourceRecordId: string;
  sourceRecordReference?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): { booking: ResourceBooking; updatedBookings: ResourceBooking[] } {
  const { actor, resource, existingBookings, activeMaintenance, startDateTime, endDateTime, sourceModule, sourceRecordId, sourceRecordReference, idempotencyKey } = params;

  if (!canAccessResourceBranch(actor, resource.branchId)) {
    throw new Error(`Staff member is not authorized to book resources in branch ${resource.branchId}.`);
  }
  if (!resource.active || resource.status === 'Inactive') {
    throw new Error(`Resource "${resource.name}" is inactive and cannot be booked.`);
  }
  if (resource.maintenanceStatus === 'Under Maintenance' || resource.status === 'Maintenance') {
    throw new Error(`Resource "${resource.name}" is currently under maintenance and cannot be booked.`);
  }

  // Check idempotency
  if (idempotencyKey) {
    const existingIdempotent = existingBookings.find((b) => b.idempotencyKey === idempotencyKey);
    if (existingIdempotent) {
      return { booking: existingIdempotent, updatedBookings: existingBookings };
    }
  }

  // Validate start < end
  const sTime = new Date(startDateTime).getTime();
  const eTime = new Date(endDateTime).getTime();
  if (isNaN(sTime) || isNaN(eTime) || sTime >= eTime) {
    throw new Error('Invalid resource booking time interval. Start time must precede end time.');
  }

  // Check maintenance overlap
  const overlappingMaintenance = activeMaintenance.find(
    (m) =>
      m.resourceId === resource.id &&
      m.status !== 'Completed' &&
      m.status !== 'Cancelled' &&
      isResourceTimeOverlapping(startDateTime, endDateTime, m.startDateTime, m.endDateTime)
  );
  if (overlappingMaintenance) {
    throw new Error(`Cannot book resource "${resource.name}"; interval overlaps scheduled maintenance (${overlappingMaintenance.reason}).`);
  }

  // Check booking conflicts on same resource
  const overlappingBooking = existingBookings.find(
    (b) =>
      b.resourceId === resource.id &&
      b.status === 'Booked' &&
      isResourceTimeOverlapping(startDateTime, endDateTime, b.startDateTime, b.endDateTime)
  );
  if (overlappingBooking) {
    throw new Error(`Resource "${resource.name}" is already booked during this time interval.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const newBooking: ResourceBooking = {
    id: `rbk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    resourceId: resource.id,
    resourceName: resource.name,
    branchId: resource.branchId,
    sourceModule,
    sourceRecordId,
    ...(sourceRecordReference ? { sourceRecordReference } : {}),
    startDateTime,
    endDateTime,
    status: 'Booked',
    bookedByUid: actor.uid,
    bookedByName: actor.name,
    createdAt: nowIso,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  };

  return {
    booking: newBooking,
    updatedBookings: [newBooking, ...existingBookings],
  };
}

export function cancelResourceBooking(params: {
  actor: ResourceActor;
  bookingId: string;
  existingBookings: ResourceBooking[];
  reason?: string;
}): ResourceBooking[] {
  const { actor, bookingId } = params;
  return params.existingBookings.map((b) => {
    if (b.id === bookingId) {
      if (!canAccessResourceBranch(actor, b.branchId)) {
        throw new Error('Unauthorized branch access for cancelling resource booking.');
      }
      return {
        ...b,
        status: 'Cancelled' as const,
      };
    }
    return b;
  });
}

export function rescheduleResourceBooking(params: {
  actor: ResourceActor;
  bookingId: string;
  existingBookings: ResourceBooking[];
  activeMaintenance: ResourceMaintenanceRecord[];
  resources: ClinicResource[];
  newStartDateTime: string;
  newEndDateTime: string;
}): ResourceBooking[] {
  const { actor, bookingId, existingBookings, activeMaintenance, resources, newStartDateTime, newEndDateTime } = params;
  const targetBooking = existingBookings.find((b) => b.id === bookingId);
  if (!targetBooking) {
    throw new Error(`Resource booking ID ${bookingId} not found.`);
  }
  if (!canAccessResourceBranch(actor, targetBooking.branchId)) {
    throw new Error('Unauthorized branch access for rescheduling resource booking.');
  }

  const resource = resources.find((r) => r.id === targetBooking.resourceId);
  if (!resource) {
    throw new Error('Assigned clinic resource not found for rescheduling.');
  }

  // Check conflicts excluding current booking
  const otherBookings = existingBookings.filter((b) => b.id !== bookingId && b.status === 'Booked');
  const resResult = bookClinicResource({
    actor,
    resource,
    existingBookings: otherBookings,
    activeMaintenance,
    startDateTime: newStartDateTime,
    endDateTime: newEndDateTime,
    sourceModule: targetBooking.sourceModule,
    sourceRecordId: targetBooking.sourceRecordId,
    sourceRecordReference: targetBooking.sourceRecordReference,
  });

  return existingBookings.map((b) => (b.id === bookingId ? { ...resResult.booking, id: b.id, status: 'Booked' as const } : b));
}

export function scheduleResourceMaintenance(params: {
  actor: ResourceActor;
  resource: ClinicResource;
  existingMaintenance: ResourceMaintenanceRecord[];
  activeBookings: ResourceBooking[];
  reason: string;
  startDateTime: string;
  endDateTime: string;
  allowConflictOverride?: boolean;
}): { maintenance: ResourceMaintenanceRecord; updatedMaintenance: ResourceMaintenanceRecord[]; conflicts: ResourceBooking[] } {
  const { actor, resource, existingMaintenance, activeBookings, reason, startDateTime, endDateTime, allowConflictOverride = false } = params;

  if (!canManageResources(actor)) {
    throw new Error('Only administrators or doctors may schedule resource maintenance.');
  }
  if (!canAccessResourceBranch(actor, resource.branchId)) {
    throw new Error('Unauthorized branch access for scheduling maintenance.');
  }

  const sTime = new Date(startDateTime).getTime();
  const eTime = new Date(endDateTime).getTime();
  if (isNaN(sTime) || isNaN(eTime) || sTime >= eTime) {
    throw new Error('Invalid maintenance time interval.');
  }

  const conflicts = activeBookings.filter(
    (b) =>
      b.resourceId === resource.id &&
      b.status === 'Booked' &&
      isResourceTimeOverlapping(startDateTime, endDateTime, b.startDateTime, b.endDateTime)
  );

  if (conflicts.length > 0 && !allowConflictOverride) {
    throw new Error(`Maintenance period overlaps ${conflicts.length} active booking(s). Authorized resolution required.`);
  }

  const nowIso = new Date().toISOString();
  const record: ResourceMaintenanceRecord = {
    id: `maint-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    resourceId: resource.id,
    resourceName: resource.name,
    branchId: resource.branchId,
    reason,
    startDateTime,
    endDateTime,
    responsibleStaffUid: actor.uid,
    responsibleStaffName: actor.name,
    status: 'Scheduled',
    createdAt: nowIso,
  };

  return {
    maintenance: record,
    updatedMaintenance: [record, ...existingMaintenance],
    conflicts,
  };
}

export function completeResourceMaintenance(params: {
  actor: ResourceActor;
  maintenanceId: string;
  existingMaintenance: ResourceMaintenanceRecord[];
  resolutionNotes: string;
}): ResourceMaintenanceRecord[] {
  const { actor, maintenanceId, existingMaintenance, resolutionNotes } = params;
  if (!canManageResources(actor)) {
    throw new Error('Only administrators or doctors may complete maintenance.');
  }
  const now = new Date().toISOString();
  return existingMaintenance.map((m) => {
    if (m.id === maintenanceId) {
      if (!canAccessResourceBranch(actor, m.branchId)) {
        throw new Error('Unauthorized branch access for completing maintenance.');
      }
      return {
        ...m,
        status: 'Completed' as const,
        resolutionNotes,
        resolvedByUid: actor.uid,
        resolvedByName: actor.name,
      };
    }
    return m;
  });
}

export function aggregateResourceDashboardSummary(params: {
  resources: ClinicResource[];
  bookings: ResourceBooking[];
  maintenanceRecords: ResourceMaintenanceRecord[];
  actor: ResourceActor | null | undefined;
  branches: ClinicBranch[];
}): {
  totalResources: number;
  availableCount: number;
  occupiedCount: number;
  maintenanceCount: number;
  upcomingBookingsCount: number;
  schedulingConflictsCount: number;
  byBranch: Array<{ branchId: string; branchName: string; total: number; available: number; maintenance: number }>;
} {
  const { resources, bookings, maintenanceRecords, actor, branches } = params;
  const scopedResources = resources.filter((r) => canAccessResourceBranch(actor, r.branchId));

  let availableCount = 0;
  let occupiedCount = 0;
  let maintenanceCount = 0;
  let upcomingBookingsCount = 0;
  let schedulingConflictsCount = 0;

  const nowMs = Date.now();
  const branchMap = new Map<string, { branchId: string; branchName: string; total: number; available: number; maintenance: number }>();

  for (const b of branches) {
    branchMap.set(b.id, { branchId: b.id, branchName: b.name, total: 0, totalAvailable: 0, available: 0, maintenance: 0 } as any);
  }

  for (const r of scopedResources) {
    const branchObj = branches.find((b) => b.id === r.branchId);
    const bEntry = branchMap.get(r.branchId) || {
      branchId: r.branchId,
      branchName: branchObj?.name || r.branchId,
      total: 0,
      available: 0,
      maintenance: 0,
    };
    bEntry.total += 1;

    if (!r.active || r.status === 'Inactive') {
      // Inactive
    } else if (r.maintenanceStatus === 'Under Maintenance' || r.status === 'Maintenance') {
      maintenanceCount += 1;
      bEntry.maintenance += 1;
    } else if (r.status === 'Occupied') {
      occupiedCount += 1;
    } else {
      availableCount += 1;
      bEntry.available += 1;
    }
    branchMap.set(r.branchId, bEntry);
  }

  for (const bk of bookings) {
    if (bk.status !== 'Booked') continue;
    const endMs = new Date(bk.endDateTime).getTime();
    const startMs = new Date(bk.startDateTime).getTime();
    if (endMs > nowMs) {
      upcomingBookingsCount += 1;
    }
  }

  // Detect scheduling conflicts (overlapping bookings on same resource)
  const bookingMap = new Map<string, ResourceBooking[]>();
  for (const bk of bookings) {
    if (bk.status !== 'Booked') continue;
    const list = bookingMap.get(bk.resourceId) || [];
    list.push(bk);
    bookingMap.set(bk.resourceId, list);
  }

  for (const [, list] of bookingMap.entries()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (isResourceTimeOverlapping(list[i].startDateTime, list[i].endDateTime, list[j].startDateTime, list[j].endDateTime)) {
          schedulingConflictsCount += 1;
        }
      }
    }
  }

  return {
    totalResources: scopedResources.length,
    availableCount,
    occupiedCount,
    maintenanceCount,
    upcomingBookingsCount,
    schedulingConflictsCount,
    byBranch: Array.from(branchMap.values()),
  };
}
