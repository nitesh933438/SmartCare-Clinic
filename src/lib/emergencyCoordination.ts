import {
  EmergencyResponseEventRecord,
  EmergencyResponseTeamMember,
  EmergencyResponseTimelineEntry,
  EmergencyPostIncidentReviewRecord,
  EmergencyReviewRecommendation,
  EmergencyEventCategory,
  EmergencyEventSeverity,
  EmergencyEventStatus,
  EmergencyEscalationLevel,
  EmergencyTeamRole,
  EmergencyTeamMemberStatus,
  EmergencyTimelineEntryType,
  StaffRole,
  StaffMember,
  EmergencyCartRecord,
  ClinicBranch,
} from '../types/clinic';
import { canStaffAccessBranch, DEFAULT_BRANCH_ID } from './branchIsolation';

export interface EmergencyActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
  department?: string;
  emergencyAuthorized?: boolean;
  safetyOfficerAuthorized?: boolean;
}

export const EMERGENCY_COORDINATION_DISCLOSURES = {
  noAiDiagnosisNotice:
    'Clinical Decision Notice: The system does not automatically assign emergency clinical severity, diagnose patients, or prescribe resuscitation therapies using AI. All classifications and clinical interventions require qualified healthcare staff evaluation.',
  humanResourceAllocationNotice:
    'Resource Governance Mandate: Crash carts, medical devices, ambulances, and staff allocations are advisory and require explicit human clinician authorization. No automated dispensing or vehicle dispatch occurs.',
  immutableTimelineNotice:
    'Auditable Timeline Guarantee: Historical emergency event entries are append-only. No silent edits or deletions are permitted; amendments are recorded as auditable correction entries.',
  zeroPiiOperationalMetricsNotice:
    'Operational Privacy Protection: Event summaries and CSV exports include operational timestamps, severity categories, and resource references only. Patient names and clinical details are strictly omitted from general coordination exports.',
};

export function isCoordinationActorActive(actor?: EmergencyActorContext | null): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  if (actor.status && actor.status !== 'active') return false;
  return true;
}

export function canActorAccessCoordinationBranch(actor?: EmergencyActorContext | null, branchId?: string): boolean {
  if (!actor) return false;
  if (actor.role === 'Admin') return true;
  const targetBranch = branchId || DEFAULT_BRANCH_ID;
  return canStaffAccessBranch(actor, targetBranch);
}

export function assertNoPatientPiiInCoordinationText(text: string, fieldLabel: string): string {
  if (!text) return '';
  const piiRegex = /\b(\+?[0-9]{10,13}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|ssn|aadhaar|mrn-[0-9]+)\b/i;
  if (piiRegex.test(text)) {
    throw new Error(`Privacy Protection: Explicit personal contact identifiers detected in ${fieldLabel}.`);
  }
  return text.trim();
}

// Role-Based Access Controls
export function canActorViewEmergencyEvents(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  // Patient and Accountant have no access to clinical emergency coordination
  return ['Admin', 'Doctor', 'Receptionist', 'Pharmacist'].includes(actor.role);
}

export function canActorRegisterEmergencyEvents(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  // Admin, Doctor, Receptionist can register code events
  return ['Admin', 'Doctor', 'Receptionist'].includes(actor.role);
}

export function canActorAcknowledgeEmergencyEvents(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  // Receptionist, Doctor, Admin can acknowledge
  return ['Admin', 'Doctor', 'Receptionist'].includes(actor.role);
}

export function canActorCoordinateEmergencyEvents(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  // Only Admin and Doctor can coordinate team roles, escalate clinical levels, and declare stabilization
  return ['Admin', 'Doctor'].includes(actor.role);
}

export function canActorDocumentEmergencyTimeline(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  return ['Admin', 'Doctor'].includes(actor.role);
}

export function canActorReviewEmergencyPostIncident(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  return ['Admin', 'Doctor'].includes(actor.role);
}

export function canActorExportEmergencyCoordination(actor?: EmergencyActorContext | null): boolean {
  if (!actor || !isCoordinationActorActive(actor)) return false;
  return ['Admin', 'Doctor'].includes(actor.role);
}

// Event Registration
export function registerEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  category: EmergencyEventCategory;
  severity: EmergencyEventSeverity;
  branchId: string;
  department: string;
  location: string;
  summary: string;
  isPatientRelated: boolean;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  linkedCrashCartId?: string;
  linkedCrashCartCode?: string;
  linkedEquipmentIds?: string[];
  linkedTransportRequestId?: string;
  existingEvents: EmergencyResponseEventRecord[];
}): { event: EmergencyResponseEventRecord; initialTimeline: EmergencyResponseTimelineEntry } {
  if (!canActorRegisterEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: You do not have permission to register emergency code events.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.branchId)) {
    throw new Error('Unauthorized: Staff cannot register an emergency outside their assigned branch.');
  }
  if (!params.location || params.location.trim().length === 0) {
    throw new Error('Validation Error: Specific emergency location (e.g. Room, Bed, Bay) is required.');
  }
  if (!params.department || params.department.trim().length === 0) {
    throw new Error('Validation Error: Department is required for emergency dispatch.');
  }

  const cleanSummary = assertNoPatientPiiInCoordinationText(params.summary, 'Event Summary');
  const cleanLocation = params.location.trim();
  const nowIso = new Date().toISOString();

  // Duplicate Prevention: Check if active event in the exact same branch and location exists within 15 minutes
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const duplicate = params.existingEvents.find(
    (e) =>
      e.branchId === params.branchId &&
      e.location.toLowerCase() === cleanLocation.toLowerCase() &&
      ['Reported', 'Acknowledged', 'Active'].includes(e.status) &&
      e.createdAt >= fifteenMinutesAgo
  );
  if (duplicate) {
    throw new Error(
      `Duplicate Prevented: An active emergency event (${duplicate.eventCode}) is already in progress at location "${cleanLocation}".`
    );
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingEvents.length + 1).padStart(4, '0');
  const eventCode = `CODE-${year}-${sequence}`;
  const eventId = `emrg_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;

  const eventRecord: EmergencyResponseEventRecord = {
    id: eventId,
    eventCode,
    category: params.category,
    severity: params.severity,
    branchId: params.branchId,
    department: params.department,
    location: cleanLocation,
    eventDateTime: nowIso,
    status: 'Reported',
    escalationLevel: 'Level 1 - Department Internal',
    coordinatorUid: params.actor.uid,
    coordinatorName: params.actor.name,
    coordinatorRole: params.actor.role,
    summary: cleanSummary,
    isPatientRelated: Boolean(params.isPatientRelated),
    patientId: params.isPatientRelated ? params.patientId : undefined,
    patientName: params.isPatientRelated ? params.patientName : undefined,
    patientPhone: params.isPatientRelated ? params.patientPhone : undefined,
    linkedCrashCartId: params.linkedCrashCartId,
    linkedCrashCartCode: params.linkedCrashCartCode,
    linkedEquipmentIds: params.linkedEquipmentIds || [],
    linkedTransportRequestId: params.linkedTransportRequestId,
    responseTeam: [
      {
        id: `tm_${Date.now()}_1`,
        staffUid: params.actor.uid,
        staffName: params.actor.name,
        staffRole: params.actor.role,
        assignedRole: params.actor.role === 'Doctor' ? 'Team Lead' : 'Support Staff',
        status: 'On Scene',
        onSceneAt: nowIso,
        notes: 'Initial Reporter / Coordinator',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const initialTimeline: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_1`,
    eventId,
    eventCode,
    branchId: params.branchId,
    entryType: 'Reported',
    description: `Emergency ${params.category} (${params.severity}) reported at ${cleanLocation} by ${params.actor.name}.`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: eventRecord, initialTimeline };
}

// Acknowledge Event
export function acknowledgeEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  acknowledgmentNotes?: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorAcknowledgeEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: You do not have permission to acknowledge emergency events.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot acknowledge an emergency outside their assigned branch.');
  }
  if (params.event.status !== 'Reported') {
    throw new Error(`Invalid Transition: Event is already in status "${params.event.status}".`);
  }

  const nowIso = new Date().toISOString();
  const cleanNotes = params.acknowledgmentNotes
    ? assertNoPatientPiiInCoordinationText(params.acknowledgmentNotes, 'Acknowledgment Notes')
    : 'Emergency alarm received and acknowledged by coordination desk.';

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    status: 'Acknowledged',
    acknowledgedAt: nowIso,
    acknowledgedByUid: params.actor.uid,
    acknowledgedByName: params.actor.name,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Acknowledged',
    description: `${params.actor.name} (${params.actor.role}) acknowledged event. ${cleanNotes}`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Assign Team Member
export function assignResponseTeamMember(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  memberUid: string;
  memberName: string;
  memberRole: string;
  assignedRole: EmergencyTeamRole;
  notes?: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorCoordinateEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: Only designated coordinators or physicians can assign response team members.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot coordinate team members outside their assigned branch.');
  }
  if (['Stabilized', 'Transferred', 'Closed'].includes(params.event.status)) {
    throw new Error(`Cannot assign response team members to an event in status "${params.event.status}".`);
  }

  const existingMember = params.event.responseTeam.find((m) => m.staffUid === params.memberUid);
  if (existingMember && existingMember.status !== 'Stood Down') {
    throw new Error(`Team Member Already Assigned: ${params.memberName} is already active on this team.`);
  }

  const nowIso = new Date().toISOString();
  const newMember: EmergencyResponseTeamMember = {
    id: `tm_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    staffUid: params.memberUid,
    staffName: params.memberName,
    staffRole: params.memberRole,
    assignedRole: params.assignedRole,
    status: 'Pending',
    notes: params.notes,
  };

  const updatedTeam = existingMember
    ? params.event.responseTeam.map((m) => (m.staffUid === params.memberUid ? newMember : m))
    : [...params.event.responseTeam, newMember];

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    status: params.event.status === 'Reported' || params.event.status === 'Acknowledged' ? 'Active' : params.event.status,
    responseTeam: updatedTeam,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Team Assigned',
    description: `Assigned ${params.memberName} (${params.memberRole}) as "${params.assignedRole}".`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Update Team Member Status
export function updateTeamMemberStatus(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  memberUid: string;
  newStatus: EmergencyTeamMemberStatus;
  notes?: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot update emergency status outside their assigned branch.');
  }
  const member = params.event.responseTeam.find((m) => m.staffUid === params.memberUid);
  if (!member) {
    throw new Error('Team member not found in event roster.');
  }

  // Self-update allowed for team members acknowledging arrival, or coordinator
  const isSelf = params.actor.uid === params.memberUid;
  const isCoordinator = canActorCoordinateEmergencyEvents(params.actor);
  if (!isSelf && !isCoordinator) {
    throw new Error('Unauthorized: Only the team member themselves or an authorized coordinator can update status.');
  }

  const nowIso = new Date().toISOString();
  const updatedTeam = params.event.responseTeam.map((m) => {
    if (m.staffUid === params.memberUid) {
      return {
        ...m,
        status: params.newStatus,
        acknowledgedAt: params.newStatus === 'Acknowledged' ? nowIso : m.acknowledgedAt,
        onSceneAt: params.newStatus === 'On Scene' ? nowIso : m.onSceneAt,
        stoodDownAt: params.newStatus === 'Stood Down' ? nowIso : m.stoodDownAt,
        notes: params.notes || m.notes,
      };
    }
    return m;
  });

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    responseTeam: updatedTeam,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Team Assigned',
    description: `Team member ${member.staffName} (${member.assignedRole}) transitioned to "${params.newStatus}".`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Append Timeline Entry (Immutable)
export function appendEmergencyTimelineEntry(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  entryType: EmergencyTimelineEntryType;
  description: string;
  metadata?: Record<string, any>;
  isCorrection?: boolean;
  refEntryId?: string;
}): EmergencyResponseTimelineEntry {
  if (!canActorDocumentEmergencyTimeline(params.actor)) {
    throw new Error('Unauthorized: Only clinical coordinators and doctors can append emergency timeline entries.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot document timeline entries outside their assigned branch.');
  }
  if (!params.description || params.description.trim().length === 0) {
    throw new Error('Validation Error: Timeline description is required.');
  }

  const cleanDescription = assertNoPatientPiiInCoordinationText(params.description, 'Timeline Entry');
  const nowIso = new Date().toISOString();

  if (params.isCorrection && !params.refEntryId) {
    throw new Error('Audit Constraint: Correction entries must reference the historical entry ID being amended.');
  }

  return {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: params.entryType,
    description: params.isCorrection ? `[CORRECTION to ${params.refEntryId}]: ${cleanDescription}` : cleanDescription,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    metadata: params.metadata,
    isCorrection: params.isCorrection,
    refEntryId: params.refEntryId,
    createdAt: nowIso,
  };
}

// Escalate Event
export function escalateEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  newLevel: EmergencyEscalationLevel;
  reason: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorCoordinateEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: Only authorized coordinators or doctors can escalate emergency levels.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot escalate an event outside their assigned branch.');
  }
  const cleanReason = assertNoPatientPiiInCoordinationText(params.reason, 'Escalation Reason');
  const nowIso = new Date().toISOString();

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    escalationLevel: params.newLevel,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Escalation',
    description: `Escalated from "${params.event.escalationLevel}" to "${params.newLevel}". Reason: ${cleanReason}`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Stabilize Event
export function stabilizeEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  notes?: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorCoordinateEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: Only physicians or senior clinical coordinators can confirm patient/scene stabilization.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot stabilize an event outside their assigned branch.');
  }
  if (params.event.status === 'Closed' || params.event.status === 'Stabilized') {
    throw new Error(`Cannot stabilize event currently in status "${params.event.status}".`);
  }

  const cleanNotes = params.notes
    ? assertNoPatientPiiInCoordinationText(params.notes, 'Stabilization Notes')
    : 'Clinical/Scene stabilization confirmed by team lead.';
  const nowIso = new Date().toISOString();

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    status: 'Stabilized',
    stabilizedAt: nowIso,
    stabilizedByUid: params.actor.uid,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Stabilization',
    description: `Stabilization confirmed by ${params.actor.name}. ${cleanNotes}`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Transfer Event
export function transferEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  destinationFacility: string;
  linkedTransportRequestId?: string;
  transferNotes?: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorCoordinateEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: Only authorized coordinators can record medical transport transfers.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot transfer an event outside their assigned branch.');
  }
  if (!params.destinationFacility || params.destinationFacility.trim().length === 0) {
    throw new Error('Validation Error: Destination medical facility name is required for transfer.');
  }

  const cleanDest = params.destinationFacility.trim();
  const cleanNotes = params.transferNotes
    ? assertNoPatientPiiInCoordinationText(params.transferNotes, 'Transfer Notes')
    : 'External hospital emergency transfer handover initiated.';
  const nowIso = new Date().toISOString();

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    status: 'Transferred',
    transferredAt: nowIso,
    transferredToLocation: cleanDest,
    transferredByUid: params.actor.uid,
    linkedTransportRequestId: params.linkedTransportRequestId || params.event.linkedTransportRequestId,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Transfer Initiated',
    description: `Emergency transfer initiated to "${cleanDest}". ${cleanNotes}${
      params.linkedTransportRequestId ? ` (Linked Transport Req: ${params.linkedTransportRequestId})` : ''
    }`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Close Event
export function closeEmergencyResponseEvent(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  closureNotes: string;
}): { event: EmergencyResponseEventRecord; timelineEntry: EmergencyResponseTimelineEntry } {
  if (!canActorCoordinateEmergencyEvents(params.actor)) {
    throw new Error('Unauthorized: Only authorized clinical coordinators or administrators can close emergency events.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot close an event outside their assigned branch.');
  }
  if (!params.closureNotes || params.closureNotes.trim().length === 0) {
    throw new Error('Validation Error: Structured closure notes are required.');
  }

  const cleanClosureNotes = assertNoPatientPiiInCoordinationText(params.closureNotes, 'Closure Notes');
  const nowIso = new Date().toISOString();

  const updatedEvent: EmergencyResponseEventRecord = {
    ...params.event,
    status: 'Closed',
    closedAt: nowIso,
    closedByUid: params.actor.uid,
    closedByName: params.actor.name,
    closureNotes: cleanClosureNotes,
    updatedAt: nowIso,
  };

  const timelineEntry: EmergencyResponseTimelineEntry = {
    id: `tl_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    entryType: 'Closure',
    description: `Emergency event closed by ${params.actor.name}. Notes: ${cleanClosureNotes}`,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    timestamp: nowIso,
    createdAt: nowIso,
  };

  return { event: updatedEvent, timelineEntry };
}

// Post-Incident Review Workflow
export function createPostIncidentReviewDraft(params: {
  actor: EmergencyActorContext;
  event: EmergencyResponseEventRecord;
  eventSummary: string;
  timelineReviewNotes: string;
  resourceAvailabilityNotes: string;
  communicationCoordinationNotes: string;
  contributingOperationalFactors: string;
  lessonsLearned: string;
  recommendations: Array<{
    recommendation: string;
    actionType: EmergencyReviewRecommendation['actionType'];
    assignedOwnerUid: string;
    assignedOwnerName: string;
    dueDate: string;
  }>;
  existingReviews: EmergencyPostIncidentReviewRecord[];
}): EmergencyPostIncidentReviewRecord {
  if (!canActorReviewEmergencyPostIncident(params.actor)) {
    throw new Error('Unauthorized: Only physicians and administrators can initiate a post-incident review.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.event.branchId)) {
    throw new Error('Unauthorized: Staff cannot review an event outside their assigned branch.');
  }

  const existingReview = params.existingReviews.find((r) => r.eventId === params.event.id);
  if (existingReview) {
    throw new Error(`Review Already Exists: A post-incident review (${existingReview.reviewCode}) has already been logged.`);
  }

  const year = new Date().getFullYear();
  const sequence = String(params.existingReviews.length + 1).padStart(4, '0');
  const reviewCode = `PIR-${year}-${sequence}`;
  const nowIso = new Date().toISOString();

  const cleanRecommendations: EmergencyReviewRecommendation[] = params.recommendations.map((r, idx) => ({
    id: `rec_${Date.now()}_${idx + 1}`,
    recommendation: assertNoPatientPiiInCoordinationText(r.recommendation, 'Recommendation'),
    actionType: r.actionType,
    assignedOwnerUid: r.assignedOwnerUid,
    assignedOwnerName: r.assignedOwnerName,
    dueDate: r.dueDate,
    status: 'Pending',
  }));

  return {
    id: `pir_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`,
    reviewCode,
    eventId: params.event.id,
    eventCode: params.event.eventCode,
    branchId: params.event.branchId,
    status: 'Draft',
    eventSummary: assertNoPatientPiiInCoordinationText(params.eventSummary, 'Event Summary'),
    timelineReviewNotes: assertNoPatientPiiInCoordinationText(params.timelineReviewNotes, 'Timeline Review'),
    resourceAvailabilityNotes: assertNoPatientPiiInCoordinationText(params.resourceAvailabilityNotes, 'Resource Notes'),
    communicationCoordinationNotes: assertNoPatientPiiInCoordinationText(params.communicationCoordinationNotes, 'Communication Notes'),
    contributingOperationalFactors: assertNoPatientPiiInCoordinationText(params.contributingOperationalFactors, 'Contributing Factors'),
    lessonsLearned: assertNoPatientPiiInCoordinationText(params.lessonsLearned, 'Lessons Learned'),
    recommendations: cleanRecommendations,
    leadReviewerUid: params.actor.uid,
    leadReviewerName: params.actor.name,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function submitPostIncidentReview(params: {
  actor: EmergencyActorContext;
  review: EmergencyPostIncidentReviewRecord;
}): EmergencyPostIncidentReviewRecord {
  if (!canActorReviewEmergencyPostIncident(params.actor)) {
    throw new Error('Unauthorized: Only physicians and administrators can submit a post-incident review.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.review.branchId)) {
    throw new Error('Unauthorized: Staff cannot submit a review outside their assigned branch.');
  }
  if (params.review.status !== 'Draft') {
    throw new Error(`Invalid Status: Only draft reviews can be submitted (Current: ${params.review.status}).`);
  }

  const nowIso = new Date().toISOString();
  return {
    ...params.review,
    status: 'Submitted',
    submittedAt: nowIso,
    updatedAt: nowIso,
  };
}

export function approvePostIncidentReview(params: {
  actor: EmergencyActorContext;
  review: EmergencyPostIncidentReviewRecord;
  approvalNotes?: string;
}): EmergencyPostIncidentReviewRecord {
  if (!canActorReviewEmergencyPostIncident(params.actor)) {
    throw new Error('Unauthorized: Only physicians and administrators can approve a post-incident review.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.review.branchId)) {
    throw new Error('Unauthorized: Staff cannot approve a review outside their assigned branch.');
  }
  if (params.review.status !== 'Submitted' && params.review.status !== 'Under Review') {
    throw new Error(`Invalid Status: Only submitted reviews can be approved (Current: ${params.review.status}).`);
  }

  const nowIso = new Date().toISOString();
  return {
    ...params.review,
    status: 'Approved',
    approvedByUid: params.actor.uid,
    approvedByName: params.actor.name,
    approvedAt: nowIso,
    approvalNotes: params.approvalNotes ? assertNoPatientPiiInCoordinationText(params.approvalNotes, 'Approval Notes') : undefined,
    updatedAt: nowIso,
  };
}

export function verifyAndClosePostIncidentReview(params: {
  actor: EmergencyActorContext;
  review: EmergencyPostIncidentReviewRecord;
  closureNotes: string;
}): EmergencyPostIncidentReviewRecord {
  if (!canActorReviewEmergencyPostIncident(params.actor)) {
    throw new Error('Unauthorized: Only physicians and administrators can close a post-incident review.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.review.branchId)) {
    throw new Error('Unauthorized: Staff cannot close a review outside their assigned branch.');
  }
  if (params.review.status !== 'Approved') {
    throw new Error('Precondition Unmet: Post-incident review must be approved before final verification and closure.');
  }

  const nowIso = new Date().toISOString();
  return {
    ...params.review,
    status: 'Closed',
    verifiedByUid: params.actor.uid,
    verifiedByName: params.actor.name,
    verifiedAt: nowIso,
    closureNotes: assertNoPatientPiiInCoordinationText(params.closureNotes, 'Closure Notes'),
    updatedAt: nowIso,
  };
}

export function updateReviewRecommendationStatus(params: {
  actor: EmergencyActorContext;
  review: EmergencyPostIncidentReviewRecord;
  recommendationId: string;
  status: EmergencyReviewRecommendation['status'];
  notes?: string;
}): EmergencyPostIncidentReviewRecord {
  if (!canActorReviewEmergencyPostIncident(params.actor)) {
    throw new Error('Unauthorized: Only clinical leaders or owners can update recommendation status.');
  }
  if (!canActorAccessCoordinationBranch(params.actor, params.review.branchId)) {
    throw new Error('Unauthorized: Staff cannot update recommendations outside their assigned branch.');
  }

  const nowIso = new Date().toISOString();
  const updatedRecs = params.review.recommendations.map((r) => {
    if (r.id === params.recommendationId) {
      return {
        ...r,
        status: params.status,
        verifiedAt: params.status === 'Verified' ? nowIso : r.verifiedAt,
        notes: params.notes ? assertNoPatientPiiInCoordinationText(params.notes, 'Recommendation Notes') : r.notes,
      };
    }
    return r;
  });

  return {
    ...params.review,
    recommendations: updatedRecs,
    updatedAt: nowIso,
  };
}

// Read-Only Resource Coordination Helpers
export function evaluateResourceReadiness(params: {
  branchId: string;
  crashCarts: EmergencyCartRecord[];
  allStaff: StaffMember[];
}) {
  const branchCarts = params.crashCarts.filter((c) => c.branchId === params.branchId);
  const sealedReadyCarts = branchCarts.filter((c) => c.status === 'Sealed' && !c.sealBrokenRequiresInspection);
  const deficientCarts = branchCarts.filter(
    (c) => c.status === 'Replenishment Required' || c.status === 'Out of Service' || c.sealBrokenRequiresInspection
  );

  const availableStaff = params.allStaff.filter((s) => {
    const active = s.employmentStatus === 'Active' || s.status === 'active';
    const inBranch = s.branchId === params.branchId || (s.branchIds && s.branchIds.includes(params.branchId));
    return active && inBranch;
  });

  return {
    totalBranchCarts: branchCarts.length,
    sealedReadyCartsCount: sealedReadyCarts.length,
    deficientCartsCount: deficientCarts.length,
    readyCarts: sealedReadyCarts,
    deficientCarts,
    availableStaffCount: availableStaff.length,
    availableStaff,
  };
}

// Dashboard Summaries & Metrics
export function computeEmergencyCoordinationDashboardMetrics(
  events: EmergencyResponseEventRecord[],
  reviews: EmergencyPostIncidentReviewRecord[]
) {
  const totalEvents = events.length;
  const activeEvents = events.filter((e) => ['Reported', 'Acknowledged', 'Active'].includes(e.status)).length;
  const awaitingAcknowledgment = events.filter((e) => e.status === 'Reported').length;
  const stabilizedEvents = events.filter((e) => e.status === 'Stabilized').length;
  const transferredEvents = events.filter((e) => e.status === 'Transferred').length;
  const closedEvents = events.filter((e) => e.status === 'Closed').length;

  const codeBlueCount = events.filter((e) => e.category.startsWith('Code Blue')).length;
  const codeRedCount = events.filter((e) => e.category.startsWith('Code Red')).length;
  const criticalCount = events.filter((e) => e.severity === 'Critical').length;

  const pendingReviewsCount = events.filter((e) => {
    if (e.status !== 'Closed' && e.status !== 'Stabilized' && e.status !== 'Transferred') return false;
    const hasApprovedOrClosedReview = reviews.some((r) => r.eventId === e.id && (r.status === 'Approved' || r.status === 'Closed'));
    return !hasApprovedOrClosedReview;
  }).length;

  // Overdue recommendations
  const nowIso = new Date().toISOString();
  let overdueRecommendationsCount = 0;
  reviews.forEach((r) => {
    r.recommendations.forEach((rec) => {
      if (['Pending', 'In Progress'].includes(rec.status) && rec.dueDate < nowIso.substring(0, 10)) {
        overdueRecommendationsCount++;
      }
    });
  });

  return {
    totalEvents,
    activeEvents,
    awaitingAcknowledgment,
    stabilizedEvents,
    transferredEvents,
    closedEvents,
    codeBlueCount,
    codeRedCount,
    criticalCount,
    pendingReviewsCount,
    overdueRecommendationsCount,
  };
}

// Zero-PII Compliance CSV Export
export function exportEmergencyCoordinationCsv(
  events: EmergencyResponseEventRecord[],
  reviews: EmergencyPostIncidentReviewRecord[]
): string {
  const headers = [
    'EventCode',
    'Category',
    'Severity',
    'BranchId',
    'Department',
    'Location',
    'Status',
    'EscalationLevel',
    'CoordinatorRole',
    'EventDateTime',
    'TeamSize',
    'HasLinkedCart',
    'HasLinkedTransport',
    'ReviewStatus',
    'ClosedAt',
  ];

  const rows = events.map((e) => {
    const review = reviews.find((r) => r.eventId === e.id);
    return [
      e.eventCode,
      `"${e.category.replace(/"/g, '""')}"`,
      e.severity,
      e.branchId,
      `"${e.department.replace(/"/g, '""')}"`,
      `"${e.location.replace(/"/g, '""')}"`,
      e.status,
      `"${e.escalationLevel.replace(/"/g, '""')}"`,
      e.coordinatorRole,
      e.eventDateTime,
      e.responseTeam.length,
      e.linkedCrashCartCode ? e.linkedCrashCartCode : 'No',
      e.linkedTransportRequestId ? 'Yes' : 'No',
      review ? review.status : 'Not Initiated',
      e.closedAt || 'Active',
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
