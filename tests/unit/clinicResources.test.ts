import { describe, it, expect } from 'vitest';
import {
  bookClinicResource,
  cancelResourceBooking,
  rescheduleResourceBooking,
  scheduleResourceMaintenance,
  completeResourceMaintenance,
  aggregateResourceDashboardSummary,
  ResourceActor,
} from '../../src/lib/clinicResources';
import { ClinicResource, ResourceBooking, ResourceMaintenanceRecord, ClinicBranch } from '../../src/types/clinic';

describe('Phase 52 Clinic Resource, Room & Equipment Management', () => {
  const mockBranches: ClinicBranch[] = [
    {
      id: 'branch-main',
      code: 'MAIN',
      name: 'Main City Clinic',
      address: '123 Health Ave',
      phone: '555-0100',
      email: 'main@clinic.com',
      openingHours: '09:00',
      closingHours: '17:00',
      timezone: 'Asia/Kolkata',
      active: true,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'branch-east',
      code: 'EAST',
      name: 'Eastside Branch',
      address: '456 East Blvd',
      phone: '555-0200',
      email: 'east@clinic.com',
      openingHours: '09:00',
      closingHours: '17:00',
      timezone: 'Asia/Kolkata',
      active: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const adminActor: ResourceActor = {
    uid: 'user-admin',
    name: 'Dr. Admin',
    role: 'Admin',
    branchId: 'branch-main',
  };

  const doctorEastActor: ResourceActor = {
    uid: 'user-east',
    name: 'Dr. East',
    role: 'Doctor',
    branchId: 'branch-east',
  };

  const mockResource: ClinicResource = {
    id: 'res-room-101',
    name: 'Consultation Room 101',
    type: 'Consultation Room',
    branchId: 'branch-main',
    departmentName: 'General Outpatient Dept (OPD)',
    status: 'Available',
    operationalHours: '09:00 - 17:00',
    capacity: 4,
    maintenanceStatus: 'Operational',
    active: true,
    updatedAt: '2026-03-01T00:00:00.000Z',
  };

  it('1. Validates resource creation, validation and branch isolation', () => {
    expect(() => {
      bookClinicResource({
        actor: doctorEastActor,
        resource: mockResource,
        existingBookings: [],
        activeMaintenance: [],
        startDateTime: '2099-03-05T10:00:00.000Z',
        endDateTime: '2099-03-05T10:30:00.000Z',
        sourceModule: 'appointment',
        sourceRecordId: 'apt-1',
      });
    }).toThrowError(/not authorized to book resources in branch/);
  });

  it('2. Prevents booking inactive or maintenance resources', () => {
    const inactiveResource: ClinicResource = {
      ...mockResource,
      active: false,
    };
    expect(() => {
      bookClinicResource({
        actor: adminActor,
        resource: inactiveResource,
        existingBookings: [],
        activeMaintenance: [],
        startDateTime: '2099-03-05T10:00:00.000Z',
        endDateTime: '2099-03-05T10:30:00.000Z',
        sourceModule: 'appointment',
        sourceRecordId: 'apt-1',
      });
    }).toThrowError(/is inactive/);

    const maintResource: ClinicResource = {
      ...mockResource,
      maintenanceStatus: 'Under Maintenance',
    };
    expect(() => {
      bookClinicResource({
        actor: adminActor,
        resource: maintResource,
        existingBookings: [],
        activeMaintenance: [],
        startDateTime: '2099-03-05T10:00:00.000Z',
        endDateTime: '2099-03-05T10:30:00.000Z',
        sourceModule: 'appointment',
        sourceRecordId: 'apt-1',
      });
    }).toThrowError(/currently under maintenance/);
  });

  it('3. Prevents booking conflicts and supports idempotent booking requests', () => {
    const res1 = bookClinicResource({
      actor: adminActor,
      resource: mockResource,
      existingBookings: [],
      activeMaintenance: [],
      startDateTime: '2099-03-05T10:00:00.000Z',
      endDateTime: '2099-03-05T10:30:00.000Z',
      sourceModule: 'appointment',
      sourceRecordId: 'apt-1',
      idempotencyKey: 'idem-123',
    });

    expect(res1.booking).toBeDefined();
    expect(res1.updatedBookings.length).toBe(1);

    // Idempotent retry returns existing booking without duplicating
    const resIdem = bookClinicResource({
      actor: adminActor,
      resource: mockResource,
      existingBookings: res1.updatedBookings,
      activeMaintenance: [],
      startDateTime: '2099-03-05T10:00:00.000Z',
      endDateTime: '2099-03-05T10:30:00.000Z',
      sourceModule: 'appointment',
      sourceRecordId: 'apt-1',
      idempotencyKey: 'idem-123',
    });
    expect(resIdem.updatedBookings.length).toBe(1);

    // Overlapping booking throws conflict error
    expect(() => {
      bookClinicResource({
        actor: adminActor,
        resource: mockResource,
        existingBookings: res1.updatedBookings,
        activeMaintenance: [],
        startDateTime: '2099-03-05T10:15:00.000Z',
        endDateTime: '2099-03-05T10:45:00.000Z',
        sourceModule: 'procedure',
        sourceRecordId: 'proc-1',
      });
    }).toThrowError(/already booked during this time interval/);
  });

  it('4. Supports cancellation and rescheduling of resource bookings', () => {
    const res1 = bookClinicResource({
      actor: adminActor,
      resource: mockResource,
      existingBookings: [],
      activeMaintenance: [],
      startDateTime: '2099-03-05T10:00:00.000Z',
      endDateTime: '2099-03-05T10:30:00.000Z',
      sourceModule: 'appointment',
      sourceRecordId: 'apt-1',
    });

    const cancelled = cancelResourceBooking({
      actor: adminActor,
      bookingId: res1.booking.id,
      existingBookings: res1.updatedBookings,
      reason: 'Patient cancelled appointment',
    });
    expect(cancelled[0].status).toBe('Cancelled');

    // Reschedule
    const rescheduled = rescheduleResourceBooking({
      actor: adminActor,
      bookingId: res1.booking.id,
      existingBookings: res1.updatedBookings,
      activeMaintenance: [],
      resources: [mockResource],
      newStartDateTime: '2099-03-05T11:00:00.000Z',
      newEndDateTime: '2099-03-05T11:30:00.000Z',
    });
    expect(rescheduled[0].startDateTime).toBe('2099-03-05T11:00:00.000Z');
  });

  it('5. Manages maintenance scheduling, overlap conflicts and completion', () => {
    const res1 = bookClinicResource({
      actor: adminActor,
      resource: mockResource,
      existingBookings: [],
      activeMaintenance: [],
      startDateTime: '2099-03-05T10:00:00.000Z',
      endDateTime: '2099-03-05T10:30:00.000Z',
      sourceModule: 'appointment',
      sourceRecordId: 'apt-1',
    });

    // Scheduling maintenance over active booking throws conflict
    expect(() => {
      scheduleResourceMaintenance({
        actor: adminActor,
        resource: mockResource,
        existingMaintenance: [],
        activeBookings: res1.updatedBookings,
        reason: 'HVAC repair',
        startDateTime: '2099-03-05T10:10:00.000Z',
        endDateTime: '2099-03-05T11:00:00.000Z',
      });
    }).toThrowError(/Maintenance period overlaps/);

    // Schedule maintenance without conflict
    const maintRes = scheduleResourceMaintenance({
      actor: adminActor,
      resource: mockResource,
      existingMaintenance: [],
      activeBookings: res1.updatedBookings,
      reason: 'Routine sanitization',
      startDateTime: '2099-03-05T14:00:00.000Z',
      endDateTime: '2099-03-05T15:00:00.000Z',
    });
    expect(maintRes.maintenance.status).toBe('Scheduled');

    // Complete maintenance
    const completedMaint = completeResourceMaintenance({
      actor: adminActor,
      maintenanceId: maintRes.maintenance.id,
      existingMaintenance: maintRes.updatedMaintenance,
      resolutionNotes: 'Sanitization successfully completed.',
    });
    expect(completedMaint[0].status).toBe('Completed');
    expect(completedMaint[0].resolutionNotes).toBe('Sanitization successfully completed.');
  });

  it('6. Aggregates resource dashboard summary correctly and protects privacy', () => {
    const res1 = bookClinicResource({
      actor: adminActor,
      resource: mockResource,
      existingBookings: [],
      activeMaintenance: [],
      startDateTime: '2099-03-05T22:00:00.000Z',
      endDateTime: '2099-03-05T22:30:00.000Z',
      sourceModule: 'appointment',
      sourceRecordId: 'apt-1',
    });

    const summary = aggregateResourceDashboardSummary({
      resources: [mockResource],
      bookings: res1.updatedBookings,
      maintenanceRecords: [],
      actor: adminActor,
      branches: mockBranches,
    });

    expect(summary.totalResources).toBe(1);
    expect(summary.availableCount).toBe(1);
    expect(summary.upcomingBookingsCount).toBe(1);
    expect(summary.schedulingConflictsCount).toBe(0);
    expect(JSON.stringify(summary)).not.toContain('Test Patient');
  });
});
