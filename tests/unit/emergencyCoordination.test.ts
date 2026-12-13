import { describe, it, expect } from 'vitest';
import {
  registerEmergencyResponseEvent,
  acknowledgeEmergencyResponseEvent,
  assignResponseTeamMember,
  updateTeamMemberStatus,
  appendEmergencyTimelineEntry,
  escalateEmergencyResponseEvent,
  stabilizeEmergencyResponseEvent,
  transferEmergencyResponseEvent,
  closeEmergencyResponseEvent,
  createPostIncidentReviewDraft,
  submitPostIncidentReview,
  approvePostIncidentReview,
  verifyAndClosePostIncidentReview,
  updateReviewRecommendationStatus,
  evaluateResourceReadiness,
  computeEmergencyCoordinationDashboardMetrics,
  exportEmergencyCoordinationCsv,
  canActorViewEmergencyEvents,
  canActorRegisterEmergencyEvents,
  canActorCoordinateEmergencyEvents,
} from '../../src/lib/emergencyCoordination';
import {
  EmergencyResponseEventRecord,
  EmergencyResponseTimelineEntry,
  EmergencyPostIncidentReviewRecord,
  EmergencyCartRecord,
  StaffMember,
} from '../../src/types/clinic';

describe('Phase 96 — Emergency Response Coordination, Code Events & Post-Incident Review Management', () => {
  const adminActor = {
    uid: 'user-admin',
    name: 'Clinic Administrator',
    role: 'Admin' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main', 'branch-west'],
  };

  const doctorActor = {
    uid: 'user-doc-1',
    name: 'Dr. Sunita Patel',
    role: 'Doctor' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const receptionistActor = {
    uid: 'user-rec-1',
    name: 'Rohan Sharma',
    role: 'Receptionist' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const pharmacistActor = {
    uid: 'user-pharm-1',
    name: 'Kavita Rao',
    role: 'Pharmacist' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const accountantActor = {
    uid: 'user-acc-1',
    name: 'Mahesh Gupta',
    role: 'Accountant' as const,
    branchId: 'branch-main',
    branchIds: ['branch-main'],
  };

  const patientActor = {
    uid: 'user-pat-1',
    name: 'Aarav Kumar',
    role: 'Patient' as const,
  };

  const existingEvents: EmergencyResponseEventRecord[] = [];

  it('verifies role-based access permissions for emergency coordination', () => {
    expect(canActorViewEmergencyEvents(adminActor)).toBe(true);
    expect(canActorViewEmergencyEvents(doctorActor)).toBe(true);
    expect(canActorViewEmergencyEvents(receptionistActor)).toBe(true);
    expect(canActorViewEmergencyEvents(pharmacistActor)).toBe(true);
    expect(canActorViewEmergencyEvents(accountantActor)).toBe(false);
    expect(canActorViewEmergencyEvents(patientActor)).toBe(false);

    expect(canActorRegisterEmergencyEvents(receptionistActor)).toBe(true);
    expect(canActorRegisterEmergencyEvents(doctorActor)).toBe(true);
    expect(canActorRegisterEmergencyEvents(pharmacistActor)).toBe(false);

    expect(canActorCoordinateEmergencyEvents(doctorActor)).toBe(true);
    expect(canActorCoordinateEmergencyEvents(receptionistActor)).toBe(false);
    expect(canActorCoordinateEmergencyEvents(pharmacistActor)).toBe(false);
  });

  it('registers an emergency response event and prevents duplicate active alarms in the same location', () => {
    const { event, initialTimeline } = registerEmergencyResponseEvent({
      actor: receptionistActor,
      category: 'Code Blue - Cardiac/Respiratory Arrest',
      severity: 'Critical',
      branchId: 'branch-main',
      department: 'Emergency & Triage',
      location: 'Resuscitation Bay 1',
      summary: 'Adult collapsed in triage area; CPR initiated by staff.',
      isPatientRelated: true,
      patientId: 'pat-1001',
      patientName: 'Ramesh Verma',
      patientPhone: '9876543210',
      existingEvents,
    });

    expect(event.eventCode).toMatch(/^CODE-2026-\d{4}$/);
    expect(event.status).toBe('Reported');
    expect(event.severity).toBe('Critical');
    expect(event.responseTeam).toHaveLength(1);
    expect(initialTimeline.entryType).toBe('Reported');

    existingEvents.push(event);

    // Attempt to register duplicate event at the same branch & location within 15 mins
    expect(() =>
      registerEmergencyResponseEvent({
        actor: doctorActor,
        category: 'Code Blue - Cardiac/Respiratory Arrest',
        severity: 'Critical',
        branchId: 'branch-main',
        department: 'Emergency & Triage',
        location: 'Resuscitation Bay 1',
        summary: 'Duplicate call for same incident',
        isPatientRelated: false,
        existingEvents,
      })
    ).toThrow(/Duplicate Prevented/);
  });

  it('acknowledges an emergency event and assigns response team members with clinical roles', () => {
    const currentEvent = existingEvents[0];
    const { event: acknowledgedEvent, timelineEntry: ackEntry } = acknowledgeEmergencyResponseEvent({
      actor: doctorActor,
      event: currentEvent,
      acknowledgmentNotes: 'Physician on scene taking lead.',
    });

    expect(acknowledgedEvent.status).toBe('Acknowledged');
    expect(acknowledgedEvent.acknowledgedByName).toBe('Dr. Sunita Patel');
    expect(ackEntry.entryType).toBe('Acknowledged');

    // Assign a compressor / CPR nurse
    const { event: teamEvent, timelineEntry: teamEntry } = assignResponseTeamMember({
      actor: doctorActor,
      event: acknowledgedEvent,
      memberUid: 'staff-nurse-1',
      memberName: 'Sister Mary',
      memberRole: 'Nurse',
      assignedRole: 'Compressor / CPR',
      notes: 'Assigned to continuous chest compression cycles.',
    });

    expect(teamEvent.status).toBe('Active');
    expect(teamEvent.responseTeam).toHaveLength(2);
    expect(teamEntry.entryType).toBe('Team Assigned');

    // Update status to on scene
    const { event: updatedStatusEvent } = updateTeamMemberStatus({
      actor: doctorActor,
      event: teamEvent,
      memberUid: 'staff-nurse-1',
      newStatus: 'On Scene',
    });

    const nurse = updatedStatusEvent.responseTeam.find((m) => m.staffUid === 'staff-nurse-1');
    expect(nurse?.status).toBe('On Scene');
    expect(nurse?.onSceneAt).toBeDefined();
  });

  it('escalates emergency response level and enforces immutable timeline with correction audits', () => {
    const currentEvent = existingEvents[0];

    const { event: escalatedEvent, timelineEntry: escEntry } = escalateEmergencyResponseEvent({
      actor: doctorActor,
      event: currentEvent,
      newLevel: 'Level 2 - Branch-wide Team',
      reason: 'Prolonged ventricular fibrillation; additional advanced airway team needed.',
    });

    expect(escalatedEvent.escalationLevel).toBe('Level 2 - Branch-wide Team');
    expect(escEntry.entryType).toBe('Escalation');

    // Document clinical action in timeline
    const actionEntry = appendEmergencyTimelineEntry({
      actor: doctorActor,
      event: escalatedEvent,
      entryType: 'Clinical Action',
      description: 'First defibrillator shock 200J delivered; resume CPR.',
    });
    expect(actionEntry.entryType).toBe('Clinical Action');

    // Corrections must reference historical entry
    expect(() =>
      appendEmergencyTimelineEntry({
        actor: doctorActor,
        event: escalatedEvent,
        entryType: 'Correction Note',
        description: 'Correction text without ref',
        isCorrection: true,
      })
    ).toThrow(/Audit Constraint/);

    const correctionEntry = appendEmergencyTimelineEntry({
      actor: doctorActor,
      event: escalatedEvent,
      entryType: 'Correction Note',
      description: 'Defibrillator shock energy was actually 150J biphasic.',
      isCorrection: true,
      refEntryId: actionEntry.id,
    });
    expect(correctionEntry.description).toContain(`[CORRECTION to ${actionEntry.id}]`);
  });

  it('stabilizes, transfers, and closes the emergency event', () => {
    const currentEvent = existingEvents[0];

    const { event: stabilizedEvent } = stabilizeEmergencyResponseEvent({
      actor: doctorActor,
      event: currentEvent,
      notes: 'ROSC achieved; blood pressure 110/70, sinus rhythm restored.',
    });
    expect(stabilizedEvent.status).toBe('Stabilized');
    expect(stabilizedEvent.stabilizedAt).toBeDefined();

    const { event: transferredEvent } = transferEmergencyResponseEvent({
      actor: doctorActor,
      event: stabilizedEvent,
      destinationFacility: 'Apex Multi-Specialty Heart Institute',
      linkedTransportRequestId: 'trans-req-901',
      transferNotes: 'Critical care ambulance transport team departed with patient.',
    });
    expect(transferredEvent.status).toBe('Transferred');
    expect(transferredEvent.transferredToLocation).toBe('Apex Multi-Specialty Heart Institute');

    const { event: closedEvent } = closeEmergencyResponseEvent({
      actor: adminActor,
      event: transferredEvent,
      closureNotes: 'Handover complete at tertiary center; equipment sanitized and restocked.',
    });
    expect(closedEvent.status).toBe('Closed');
    expect(closedEvent.closedAt).toBeDefined();
  });

  it('creates, submits, approves, and verifies a post-incident review (PIR)', () => {
    const currentEvent = existingEvents[0];
    const existingReviews: EmergencyPostIncidentReviewRecord[] = [];

    const draft = createPostIncidentReviewDraft({
      actor: doctorActor,
      event: currentEvent,
      eventSummary: 'Rapid response to sudden cardiac arrest in waiting area. Successful ROSC and transfer.',
      timelineReviewNotes: 'First shock delivered at 3 minutes; compression fraction 88%.',
      resourceAvailabilityNotes: 'Main ER Crash Cart was fully stocked and sealed. Defibrillator pads available.',
      communicationCoordinationNotes: 'Paging alert system alerted team within 45 seconds.',
      contributingOperationalFactors: 'Triage crowding slightly delayed cart transit to room.',
      lessonsLearned: 'Keep dedicated crash cart transit lane clear at all times.',
      recommendations: [
        {
          recommendation: 'Mark yellow emergency transit lane in waiting hall floor.',
          actionType: 'Facility Adjustment',
          assignedOwnerUid: 'user-admin',
          assignedOwnerName: 'Clinic Administrator',
          dueDate: '2026-12-31',
        },
      ],
      existingReviews,
    });

    expect(draft.reviewCode).toMatch(/^PIR-2026-\d{4}$/);
    expect(draft.status).toBe('Draft');
    expect(draft.recommendations).toHaveLength(1);
    existingReviews.push(draft);

    const submitted = submitPostIncidentReview({
      actor: doctorActor,
      review: draft,
    });
    expect(submitted.status).toBe('Submitted');

    const approved = approvePostIncidentReview({
      actor: adminActor,
      review: submitted,
      approvalNotes: 'Clinical governance approved; facility team notified for floor marking.',
    });
    expect(approved.status).toBe('Approved');
    expect(approved.approvedByName).toBe('Clinic Administrator');

    // Update recommendation status
    const recUpdated = updateReviewRecommendationStatus({
      actor: adminActor,
      review: approved,
      recommendationId: approved.recommendations[0].id,
      status: 'Implemented',
      notes: 'Floor marking completed over weekend.',
    });
    expect(recUpdated.recommendations[0].status).toBe('Implemented');

    const closed = verifyAndClosePostIncidentReview({
      actor: doctorActor,
      review: approved,
      closureNotes: 'All corrective recommendations implemented and audited.',
    });
    expect(closed.status).toBe('Closed');
    expect(closed.verifiedByName).toBe('Dr. Sunita Patel');
  });

  it('evaluates resource readiness and generates privacy-safe compliance CSV export', () => {
    const dummyCarts: EmergencyCartRecord[] = [
      {
        id: 'c1',
        cartCode: 'CART-1',
        cartName: 'ER Cart',
        cartType: 'Adult Emergency',
        branchId: 'branch-main',
        department: 'ER',
        physicalLocation: 'Bay 1',
        status: 'Sealed',
        sealBrokenRequiresInspection: false,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: 'c2',
        cartCode: 'CART-2',
        cartName: 'OPD Cart',
        cartType: 'Paediatric',
        branchId: 'branch-main',
        department: 'OPD',
        physicalLocation: 'Bay 2',
        status: 'Replenishment Required',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ];

    const dummyStaff: StaffMember[] = [
      {
        id: 's1',
        employeeId: 'EMP-1',
        name: 'Dr. Sunita',
        role: 'Doctor',
        branchId: 'branch-main',
        status: 'active',
      },
    ];

    const readiness = evaluateResourceReadiness({
      branchId: 'branch-main',
      crashCarts: dummyCarts,
      allStaff: dummyStaff,
    });

    expect(readiness.totalBranchCarts).toBe(2);
    expect(readiness.sealedReadyCartsCount).toBe(1);
    expect(readiness.deficientCartsCount).toBe(1);
    expect(readiness.availableStaffCount).toBe(1);

    const metrics = computeEmergencyCoordinationDashboardMetrics(existingEvents, []);
    expect(metrics.totalEvents).toBe(1);
    expect(metrics.codeBlueCount).toBe(1);
    expect(metrics.criticalCount).toBe(1);

    const csv = exportEmergencyCoordinationCsv(existingEvents, []);
    expect(csv).toContain('EventCode,Category,Severity,BranchId');
    expect(csv).toContain('CODE-2026-0001');
    // Ensure no patient phone or name leaked in CSV
    expect(csv).not.toContain('9876543210');
    expect(csv).not.toContain('Ramesh Verma');
  });
});
