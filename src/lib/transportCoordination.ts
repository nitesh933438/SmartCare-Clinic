import {
  TransportProviderRecord,
  TransportRequestRecord,
  MedicalTransferRecord,
  TransportLifecycleStatus,
  TransportPriority,
  TransportPurpose,
  TransportProviderCategory,
  StaffRole
} from '../types/clinic';

export interface TransportState {
  providers: TransportProviderRecord[];
  requests: TransportRequestRecord[];
  transfers: MedicalTransferRecord[];
}

export const INITIAL_TRANSPORT_PROVIDERS: TransportProviderRecord[] = [
  {
    id: 'TRV-001',
    name: 'Main Clinic Advanced Life Support Ambulance #1',
    category: 'Advanced Life Support (ALS) Ambulance',
    isClinicOwned: true,
    branchId: 'branch-main',
    vehicleNumber: 'KA-01-AB-1234',
    driverName: 'Ramesh Kumar',
    driverContact: '+91 98765 43210',
    availabilityStatus: 'Available',
    capacity: '1 Patient + 2 Attendants + Medical Crew',
    hasWheelchairLift: true,
    hasStretcher: true,
    hasOxygenSupport: true,
    isServiceable: true,
    contactDetails: 'Dispatch Desk: ext 401',
    notes: 'Equipped with defibrillator, ventilator and emergency oxygen.',
    createdAt: '2026-01-01T08:00:00Z',
    updatedAt: '2026-01-01T08:00:00Z'
  },
  {
    id: 'TRV-002',
    name: 'City Care BLS Transport Van #2',
    category: 'Basic Life Support (BLS) Ambulance',
    isClinicOwned: true,
    branchId: 'branch-main',
    vehicleNumber: 'KA-01-XY-5678',
    driverName: 'Suresh Gowda',
    driverContact: '+91 98765 43211',
    availabilityStatus: 'Available',
    capacity: '1 Patient + 3 Passengers',
    hasWheelchairLift: true,
    hasStretcher: true,
    hasOxygenSupport: false,
    isServiceable: true,
    contactDetails: 'Dispatch Desk: ext 402',
    notes: 'Suitable for routine transfers and wheelchair-bound patients.',
    createdAt: '2026-01-01T08:00:00Z',
    updatedAt: '2026-01-01T08:00:00Z'
  },
  {
    id: 'TRV-003',
    name: 'Metro Wheelchair Accessible Cab',
    category: 'Wheelchair Accessible Vehicle',
    isClinicOwned: false,
    branchId: 'branch-north',
    vehicleNumber: 'KA-05-M-9988',
    driverName: 'Anil Sharma',
    driverContact: '+91 97111 22334',
    availabilityStatus: 'Available',
    capacity: '1 Wheelchair Patient + Attendant',
    hasWheelchairLift: true,
    hasStretcher: false,
    hasOxygenSupport: false,
    isServiceable: true,
    contactDetails: 'Partner Vendor: Metro Mobility Services',
    notes: 'External partner for non-emergency patient conveyance.',
    createdAt: '2026-01-01T08:00:00Z',
    updatedAt: '2026-01-01T08:00:00Z'
  }
];

export const INITIAL_TRANSPORT_REQUESTS: TransportRequestRecord[] = [
  {
    id: 'TREQ-2026-001',
    requestNumber: 'TREQ-2026-001',
    patientId: 'PAT-1001',
    patientName: 'Aarav Sharma',
    patientPhone: '+91 98111 22334',
    requesterUid: 'doc-1',
    requesterName: 'Dr. Priya Nair',
    requesterRole: 'Doctor',
    branchId: 'branch-main',
    department: 'Emergency / Cardiology',
    pickupLocation: 'SmartCare Clinic Main Branch, Room 104',
    destinationLocation: 'Apex Cardiac Center, Ring Road',
    requestedDateTime: '2026-03-20T10:30:00Z',
    purpose: 'Inter-Facility Transfer',
    priority: 'Emergency',
    mobilityRequirement: 'Stretcher Bound',
    needsWheelchair: true,
    needsStretcher: true,
    accompanyingAttendantInfo: 'Spouse (Sunita Sharma) + ICU Nurse on board',
    specialHandlingNotes: 'Continuous cardiac telemetry monitoring required during transit.',
    assignedProviderId: 'TRV-001',
    assignedProviderName: 'Main Clinic Advanced Life Support Ambulance #1',
    assignedDriverName: 'Ramesh Kumar',
    assignedDriverContact: '+91 98765 43210',
    status: 'In Transit',
    statusHistory: [
      {
        timestamp: '2026-03-20T09:45:00Z',
        newStatus: 'Requested',
        actorName: 'Dr. Priya Nair',
        notes: 'Emergency cardiac transfer requested.'
      },
      {
        timestamp: '2026-03-20T09:50:00Z',
        newStatus: 'Approved',
        actorName: 'Dr. Anand Verma',
        notes: 'Approved by Medical Director.'
      },
      {
        timestamp: '2026-03-20T09:55:00Z',
        newStatus: 'Assigned',
        actorName: 'Dispatch Desk',
        notes: 'Assigned to ALS Ambulance #1 (TRV-001).'
      },
      {
        timestamp: '2026-03-20T10:10:00Z',
        newStatus: 'Patient Picked Up',
        actorName: 'Ramesh Kumar',
        notes: 'Patient loaded onto stretcher with ICU nurse.'
      },
      {
        timestamp: '2026-03-20T10:20:00Z',
        newStatus: 'In Transit',
        actorName: 'Ramesh Kumar',
        notes: 'En route to Apex Cardiac Center.'
      }
    ],
    billingLinked: true,
    invoiceId: 'INV-2026-001',
    estimatedChargePaise: 250000, // ₹2,500
    finalChargePaise: 250000,
    isChargeable: true,
    createdAt: '2026-03-20T09:45:00Z',
    updatedAt: '2026-03-20T10:20:00Z'
  },
  {
    id: 'TREQ-2026-002',
    requestNumber: 'TREQ-2026-002',
    patientId: 'PAT-1002',
    patientName: 'Meera Patel',
    patientPhone: '+91 98222 33445',
    requesterUid: 'rec-1',
    requesterName: 'Anita Roy',
    requesterRole: 'Receptionist',
    branchId: 'branch-north',
    department: 'Orthopedics',
    pickupLocation: '42, Sunshine Apartments, North District',
    destinationLocation: 'SmartCare Clinic North Branch',
    requestedDateTime: '2026-03-21T09:00:00Z',
    purpose: 'Routine Clinic Visit',
    priority: 'Routine',
    mobilityRequirement: 'Wheelchair Assistance',
    needsWheelchair: true,
    needsStretcher: false,
    accompanyingAttendantInfo: 'Daughter (Ritu Patel)',
    specialHandlingNotes: 'Patient has knee immobility following post-op surgery.',
    assignedProviderId: 'TRV-003',
    assignedProviderName: 'Metro Wheelchair Accessible Cab',
    assignedDriverName: 'Anil Sharma',
    assignedDriverContact: '+91 97111 22334',
    status: 'Approved',
    statusHistory: [
      {
        timestamp: '2026-03-20T14:00:00Z',
        newStatus: 'Requested',
        actorName: 'Anita Roy',
        notes: 'Patient requested wheelchair cab for follow-up.'
      },
      {
        timestamp: '2026-03-20T14:30:00Z',
        newStatus: 'Approved',
        actorName: 'Branch Manager',
        notes: 'Approved for routine transport.'
      }
    ],
    billingLinked: false,
    estimatedChargePaise: 80000, // ₹800
    finalChargePaise: 80000,
    isChargeable: true,
    createdAt: '2026-03-20T14:00:00Z',
    updatedAt: '2026-03-20T14:30:00Z'
  }
];

export const INITIAL_MEDICAL_TRANSFERS: MedicalTransferRecord[] = [
  {
    id: 'XFER-2026-001',
    transferReference: 'XFER-2026-001',
    patientId: 'PAT-1001',
    patientName: 'Aarav Sharma',
    sendingBranchId: 'branch-main',
    sendingClinicName: 'SmartCare Clinic Main Branch',
    receivingFacilityName: 'Apex Cardiac Center, Ring Road',
    receivingFacilityContact: '+91 11 2345 6789',
    transferReason: 'Acute ST-elevation myocardial infarction requiring emergent coronary angiography.',
    doctorAuthorizationReference: 'DOC-AUTH-8821 (Dr. Priya Nair, MD Cardiology)',
    documentChecklist: {
      transferSummaryAttached: true,
      labReportsAttached: true,
      imagingAttached: true,
      consentFormSigned: true,
      insuranceDetailsAttached: true
    },
    referralLinkId: 'REF-2026-104',
    departureTimestamp: '2026-03-20T10:20:00Z',
    arrivalTimestamp: '',
    receivingFacilityAcknowledgement: 'Pending Arrival',
    transferStatus: 'In Progress',
    immutableHistory: [
      {
        timestamp: '2026-03-20T09:40:00Z',
        status: 'Initiated',
        actorName: 'Dr. Priya Nair',
        notes: 'Inter-facility transfer initiated.'
      },
      {
        timestamp: '2026-03-20T10:20:00Z',
        status: 'Departed',
        actorName: 'Ramesh Kumar',
        notes: 'Ambulance departed with patient.'
      }
    ],
    createdAt: '2026-03-20T09:40:00Z',
    updatedAt: '2026-03-20T10:20:00Z'
  }
];

export function calculateTransportAnalytics(requests: TransportRequestRecord[], providers: TransportProviderRecord[]) {
  const statusCounts: Record<TransportLifecycleStatus, number> = {
    'Requested': 0,
    'Under Review': 0,
    'Approved': 0,
    'Assigned': 0,
    'Ready for Pickup': 0,
    'Patient Picked Up': 0,
    'In Transit': 0,
    'Arrived': 0,
    'Handover Pending': 0,
    'Completed': 0,
    'Cancelled': 0,
    'Failed': 0
  };

  const priorityCounts: Record<TransportPriority, number> = {
    'Routine': 0,
    'Urgent': 0,
    'Emergency': 0
  };

  let totalBilledTransportPaise = 0;

  requests.forEach(req => {
    if (statusCounts[req.status] !== undefined) {
      statusCounts[req.status]++;
    }
    if (priorityCounts[req.priority] !== undefined) {
      priorityCounts[req.priority]++;
    }
    if (req.isChargeable && req.finalChargePaise) {
      totalBilledTransportPaise += req.finalChargePaise;
    }
  });

  const availableProvidersCount = providers.filter(p => p.availabilityStatus === 'Available' && p.isServiceable).length;

  return {
    totalRequests: requests.length,
    statusCounts,
    priorityCounts,
    totalBilledTransportPaise,
    availableProvidersCount,
    totalProvidersCount: providers.length
  };
}

export function validateTransportAssignment(
  request: TransportRequestRecord,
  provider: TransportProviderRecord,
  existingRequests: TransportRequestRecord[]
): { valid: boolean; warning?: string; error?: string } {
  if (!provider.isServiceable) {
    return { valid: false, error: 'Selected transport vehicle/provider is currently out of service or under maintenance.' };
  }
  if (provider.availabilityStatus !== 'Available') {
    return { valid: false, error: `Selected provider is currently marked as "${provider.availabilityStatus}".` };
  }

  // Check for time overlap conflict on the same provider
  const requestedTime = new Date(request.requestedDateTime).getTime();
  const CONFLICT_WINDOW_MS = 90 * 60 * 1000; // 90 minutes window

  const overlapping = existingRequests.find(r => {
    if (r.id === request.id) return false;
    if (r.assignedProviderId !== provider.id) return false;
    if (r.status === 'Completed' || r.status === 'Cancelled' || r.status === 'Failed') return false;
    const existingTime = new Date(r.requestedDateTime).getTime();
    return Math.abs(requestedTime - existingTime) < CONFLICT_WINDOW_MS;
  });

  if (overlapping) {
    return {
      valid: true,
      warning: `Conflict Warning: Provider ${provider.name} has another active/scheduled trip (${overlapping.requestNumber}) within 90 minutes. Please confirm driver availability before assignment.`
    };
  }

  return { valid: true };
}
