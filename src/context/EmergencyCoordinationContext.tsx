import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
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
} from '../types/clinic';
import {
  EmergencyActorContext,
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
  canActorAcknowledgeEmergencyEvents,
  canActorCoordinateEmergencyEvents,
  canActorDocumentEmergencyTimeline,
  canActorReviewEmergencyPostIncident,
  canActorExportEmergencyCoordination,
} from '../lib/emergencyCoordination';
import {
  INITIAL_EMERGENCY_EVENTS,
  INITIAL_EMERGENCY_TIMELINES,
  INITIAL_EMERGENCY_REVIEWS,
  INITIAL_EMERGENCY_CARTS,
} from '../data/mockData';
import { createEmergencyCoordinationNotification } from '../lib/notifications';
import {
  saveEmergencyResponseEventToFirestore,
  fetchEmergencyResponseEventsFromFirestore,
  saveEmergencyTimelineEntryToFirestore,
  fetchEmergencyTimelineEntriesFromFirestore,
  saveEmergencyPostIncidentReviewToFirestore,
  fetchEmergencyPostIncidentReviewsFromFirestore,
} from '../lib/firestore';

export interface EmergencyCoordinationContextType {
  emergencyEvents: EmergencyResponseEventRecord[];
  emergencyTimelines: EmergencyResponseTimelineEntry[];
  emergencyReviews: EmergencyPostIncidentReviewRecord[];
  activeActor: EmergencyActorContext | null;
  dashboardMetrics: ReturnType<typeof computeEmergencyCoordinationDashboardMetrics>;
  resourceReadiness: ReturnType<typeof evaluateResourceReadiness>;
  permissions: {
    canView: boolean;
    canRegister: boolean;
    canAcknowledge: boolean;
    canCoordinate: boolean;
    canDocument: boolean;
    canReview: boolean;
    canExport: boolean;
  };
  registerEmergencyEventAction: (params: {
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
  }) => Promise<EmergencyResponseEventRecord>;
  acknowledgeEmergencyEventAction: (params: {
    eventId: string;
    acknowledgmentNotes?: string;
  }) => Promise<EmergencyResponseEventRecord>;
  assignResponseTeamMemberAction: (params: {
    eventId: string;
    memberUid: string;
    memberName: string;
    memberRole: string;
    assignedRole: EmergencyTeamRole;
    notes?: string;
  }) => Promise<EmergencyResponseEventRecord>;
  updateTeamMemberStatusAction: (params: {
    eventId: string;
    memberUid: string;
    newStatus: EmergencyTeamMemberStatus;
    notes?: string;
  }) => Promise<EmergencyResponseEventRecord>;
  appendEmergencyTimelineEntryAction: (params: {
    eventId: string;
    entryType: EmergencyTimelineEntryType;
    description: string;
    metadata?: Record<string, any>;
    isCorrection?: boolean;
    refEntryId?: string;
  }) => Promise<EmergencyResponseTimelineEntry>;
  escalateEmergencyEventAction: (params: {
    eventId: string;
    newLevel: EmergencyEscalationLevel;
    reason: string;
  }) => Promise<EmergencyResponseEventRecord>;
  stabilizeEmergencyEventAction: (params: {
    eventId: string;
    notes?: string;
  }) => Promise<EmergencyResponseEventRecord>;
  transferEmergencyEventAction: (params: {
    eventId: string;
    destinationFacility: string;
    linkedTransportRequestId?: string;
    transferNotes?: string;
  }) => Promise<EmergencyResponseEventRecord>;
  closeEmergencyEventAction: (params: {
    eventId: string;
    closureNotes: string;
  }) => Promise<EmergencyResponseEventRecord>;
  createPostIncidentReviewAction: (params: {
    eventId: string;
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
  }) => Promise<EmergencyPostIncidentReviewRecord>;
  submitPostIncidentReviewAction: (params: {
    reviewId: string;
  }) => Promise<EmergencyPostIncidentReviewRecord>;
  approvePostIncidentReviewAction: (params: {
    reviewId: string;
    approvalNotes?: string;
  }) => Promise<EmergencyPostIncidentReviewRecord>;
  verifyAndClosePostIncidentReviewAction: (params: {
    reviewId: string;
    closureNotes: string;
  }) => Promise<EmergencyPostIncidentReviewRecord>;
  updateReviewRecommendationStatusAction: (params: {
    reviewId: string;
    recommendationId: string;
    status: EmergencyReviewRecommendation['status'];
    notes?: string;
  }) => Promise<EmergencyPostIncidentReviewRecord>;
  exportEmergencyCoordinationZeroPiiCsvAction: (branchFilter?: string) => Promise<string>;
}

const EmergencyCoordinationContext = createContext<EmergencyCoordinationContextType | undefined>(undefined);

export const EmergencyCoordinationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    firebaseUser,
    isAuthenticated,
    isAuthorized,
    isPatientSession,
    isDemoMode,
    isAuthLoading,
  } = useAuth();
  const { staff, activeBranchId, createNotification, logAuditEvent } = useData();

  const [emergencyEvents, setEmergencyEvents] = useState<EmergencyResponseEventRecord[]>([]);
  const [emergencyTimelines, setEmergencyTimelines] = useState<EmergencyResponseTimelineEntry[]>([]);
  const [emergencyReviews, setEmergencyReviews] = useState<EmergencyPostIncidentReviewRecord[]>([]);

  const canPersistToFirestore = Boolean(
    firebaseUser && !isDemoMode && !isPatientSession && isAuthorized
  );

  // Build active actor
  const activeActor: EmergencyActorContext | null = useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    const matched = staff.find(
      (s) => s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: currentUser.uid || currentUser.id || 'system-staff',
      name: currentUser.name || matched?.name || 'Staff User',
      role: (currentUser.role || matched?.role || 'Doctor') as StaffRole,
      status: (currentUser.status || matched?.status || 'active') as any,
      branchId: activeBranchId && activeBranchId !== 'ALL' && activeBranchId !== 'all' ? activeBranchId : matched?.branchId || 'branch-main',
      branchIds: matched?.branchIds || ['branch-main'],
      department: matched?.department || 'Emergency',
    };
  }, [currentUser, isPatientSession, staff, activeBranchId]);

  // Auth-gated load from Firestore (never queries when unauthenticated, patient, or demo)
  useEffect(() => {
    if (isAuthLoading) return;
    if (!isAuthenticated || isPatientSession || !isAuthorized) {
      setEmergencyEvents([]);
      setEmergencyTimelines([]);
      setEmergencyReviews([]);
      return;
    }
    if (isDemoMode || !firebaseUser) {
      setEmergencyEvents(INITIAL_EMERGENCY_EVENTS);
      setEmergencyTimelines(INITIAL_EMERGENCY_TIMELINES);
      setEmergencyReviews(INITIAL_EMERGENCY_REVIEWS);
      return;
    }

    let mounted = true;
    const branchQueryArg =
      activeActor && activeActor.role !== 'Admin' && activeActor.branchId
        ? { branchId: activeActor.branchId }
        : undefined;

    Promise.all([
      fetchEmergencyResponseEventsFromFirestore(branchQueryArg).catch(() => []),
      fetchEmergencyTimelineEntriesFromFirestore().catch(() => []),
      fetchEmergencyPostIncidentReviewsFromFirestore().catch(() => []),
    ])
      .then(([events, timelines, reviews]) => {
        if (!mounted) return;
        setEmergencyEvents(events);
        setEmergencyTimelines(timelines);
        setEmergencyReviews(reviews);
      })
      .catch((err) => {
        console.warn('Initial emergency coordination Firestore fetch fallback:', err);
      });
    return () => {
      mounted = false;
    };
  }, [
    isAuthLoading,
    isAuthenticated,
    isAuthorized,
    isPatientSession,
    isDemoMode,
    firebaseUser,
    activeActor?.role,
    activeActor?.branchId,
  ]);

  const permissions = useMemo(() => ({
    canView: canActorViewEmergencyEvents(activeActor),
    canRegister: canActorRegisterEmergencyEvents(activeActor),
    canAcknowledge: canActorAcknowledgeEmergencyEvents(activeActor),
    canCoordinate: canActorCoordinateEmergencyEvents(activeActor),
    canDocument: canActorDocumentEmergencyTimeline(activeActor),
    canReview: canActorReviewEmergencyPostIncident(activeActor),
    canExport: canActorExportEmergencyCoordination(activeActor),
  }), [activeActor]);

  // Dashboard metrics
  const dashboardMetrics = useMemo(() => {
    return computeEmergencyCoordinationDashboardMetrics(emergencyEvents, emergencyReviews);
  }, [emergencyEvents, emergencyReviews]);

  // Resource readiness
  const resourceReadiness = useMemo(() => {
    const branch = activeBranchId && activeBranchId !== 'ALL' && activeBranchId !== 'all' ? activeBranchId : 'branch-main';
    return evaluateResourceReadiness({
      branchId: branch,
      crashCarts: INITIAL_EMERGENCY_CARTS,
      allStaff: staff,
    });
  }, [activeBranchId, staff]);

  // Actions
  const registerEmergencyEventAction = useCallback(async (params: {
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
  }) => {
    if (!activeActor) throw new Error('Authentication Required: Please log in to report emergency code events.');
    const { event, initialTimeline } = registerEmergencyResponseEvent({
      actor: activeActor,
      ...params,
      existingEvents: emergencyEvents,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(initialTimeline);
    }

    setEmergencyEvents((prev) => [event, ...prev]);
    setEmergencyTimelines((prev) => [initialTimeline, ...prev]);

    // Notification
    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_event_reported',
          recordId: event.id,
          eventCode: event.eventCode,
          category: event.category,
          location: event.location,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    if (logAuditEvent) {
      logAuditEvent('Emergency Response', `Reported emergency code ${event.eventCode} at ${event.location}`, 'success', {
        eventCode: event.eventCode,
        category: event.category,
        severity: event.severity,
      });
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, logAuditEvent, canPersistToFirestore]);

  const acknowledgeEmergencyEventAction = useCallback(async (params: {
    eventId: string;
    acknowledgmentNotes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = acknowledgeEmergencyResponseEvent({
      actor: activeActor,
      event: existing,
      acknowledgmentNotes: params.acknowledgmentNotes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_event_acknowledged',
          recordId: event.id,
          eventCode: event.eventCode,
          details: params.acknowledgmentNotes,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const assignResponseTeamMemberAction = useCallback(async (params: {
    eventId: string;
    memberUid: string;
    memberName: string;
    memberRole: string;
    assignedRole: EmergencyTeamRole;
    notes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = assignResponseTeamMember({
      actor: activeActor,
      event: existing,
      memberUid: params.memberUid,
      memberName: params.memberName,
      memberRole: params.memberRole,
      assignedRole: params.assignedRole,
      notes: params.notes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_team_dispatched',
          recordId: event.id,
          eventCode: event.eventCode,
          location: event.location,
          details: `Assigned: ${params.memberName} (${params.assignedRole})`,
          recipientUid: params.memberUid,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const updateTeamMemberStatusAction = useCallback(async (params: {
    eventId: string;
    memberUid: string;
    newStatus: EmergencyTeamMemberStatus;
    notes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = updateTeamMemberStatus({
      actor: activeActor,
      event: existing,
      memberUid: params.memberUid,
      newStatus: params.newStatus,
      notes: params.notes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    return event;
  }, [activeActor, emergencyEvents, canPersistToFirestore]);

  const appendEmergencyTimelineEntryAction = useCallback(async (params: {
    eventId: string;
    entryType: EmergencyTimelineEntryType;
    description: string;
    metadata?: Record<string, any>;
    isCorrection?: boolean;
    refEntryId?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const timelineEntry = appendEmergencyTimelineEntry({
      actor: activeActor,
      event: existing,
      entryType: params.entryType,
      description: params.description,
      metadata: params.metadata,
      isCorrection: params.isCorrection,
      refEntryId: params.refEntryId,
    });

    if (canPersistToFirestore) {
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    return timelineEntry;
  }, [activeActor, emergencyEvents, canPersistToFirestore]);

  const escalateEmergencyEventAction = useCallback(async (params: {
    eventId: string;
    newLevel: EmergencyEscalationLevel;
    reason: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = escalateEmergencyResponseEvent({
      actor: activeActor,
      event: existing,
      newLevel: params.newLevel,
      reason: params.reason,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_escalated',
          recordId: event.id,
          eventCode: event.eventCode,
          details: `Escalated to ${params.newLevel}: ${params.reason}`,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const stabilizeEmergencyEventAction = useCallback(async (params: {
    eventId: string;
    notes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = stabilizeEmergencyResponseEvent({
      actor: activeActor,
      event: existing,
      notes: params.notes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_stabilized',
          recordId: event.id,
          eventCode: event.eventCode,
          details: params.notes,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const transferEmergencyEventAction = useCallback(async (params: {
    eventId: string;
    destinationFacility: string;
    linkedTransportRequestId?: string;
    transferNotes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = transferEmergencyResponseEvent({
      actor: activeActor,
      event: existing,
      destinationFacility: params.destinationFacility,
      linkedTransportRequestId: params.linkedTransportRequestId,
      transferNotes: params.transferNotes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_transferred',
          recordId: event.id,
          eventCode: event.eventCode,
          details: `Transferred to ${params.destinationFacility}`,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const closeEmergencyEventAction = useCallback(async (params: {
    eventId: string;
    closureNotes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyEvents.find((e) => e.id === params.eventId);
    if (!existing) throw new Error('Emergency event not found.');

    const { event, timelineEntry } = closeEmergencyResponseEvent({
      actor: activeActor,
      event: existing,
      closureNotes: params.closureNotes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyResponseEventToFirestore(event);
      await saveEmergencyTimelineEntryToFirestore(timelineEntry);
    }

    setEmergencyEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    setEmergencyTimelines((prev) => [timelineEntry, ...prev]);

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_event_closed',
          recordId: event.id,
          eventCode: event.eventCode,
          details: params.closureNotes,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return event;
  }, [activeActor, emergencyEvents, createNotification, canPersistToFirestore]);

  const createPostIncidentReviewAction = useCallback(async (params: {
    eventId: string;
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
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const event = emergencyEvents.find((e) => e.id === params.eventId);
    if (!event) throw new Error('Emergency event not found.');

    const review = createPostIncidentReviewDraft({
      actor: activeActor,
      event,
      eventSummary: params.eventSummary,
      timelineReviewNotes: params.timelineReviewNotes,
      resourceAvailabilityNotes: params.resourceAvailabilityNotes,
      communicationCoordinationNotes: params.communicationCoordinationNotes,
      contributingOperationalFactors: params.contributingOperationalFactors,
      lessonsLearned: params.lessonsLearned,
      recommendations: params.recommendations,
      existingReviews: emergencyReviews,
    });

    if (canPersistToFirestore) {
      await saveEmergencyPostIncidentReviewToFirestore(review);
    }
    setEmergencyReviews((prev) => [review, ...prev]);

    return review;
  }, [activeActor, emergencyEvents, emergencyReviews, canPersistToFirestore]);

  const submitPostIncidentReviewAction = useCallback(async (params: { reviewId: string }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyReviews.find((r) => r.id === params.reviewId);
    if (!existing) throw new Error('Review not found.');

    const updated = submitPostIncidentReview({
      actor: activeActor,
      review: existing,
    });

    if (canPersistToFirestore) {
      await saveEmergencyPostIncidentReviewToFirestore(updated);
    }
    setEmergencyReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_review_submitted',
          recordId: updated.id,
          eventCode: updated.eventCode,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return updated;
  }, [activeActor, emergencyReviews, createNotification, canPersistToFirestore]);

  const approvePostIncidentReviewAction = useCallback(async (params: {
    reviewId: string;
    approvalNotes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyReviews.find((r) => r.id === params.reviewId);
    if (!existing) throw new Error('Review not found.');

    const updated = approvePostIncidentReview({
      actor: activeActor,
      review: existing,
      approvalNotes: params.approvalNotes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyPostIncidentReviewToFirestore(updated);
    }
    setEmergencyReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    if (createNotification) {
      createNotification(
        createEmergencyCoordinationNotification({
          type: 'emergency_review_approved',
          recordId: updated.id,
          eventCode: updated.eventCode,
          details: params.approvalNotes,
          createdByUid: activeActor.uid,
        })
      ).catch(() => {});
    }

    return updated;
  }, [activeActor, emergencyReviews, createNotification, canPersistToFirestore]);

  const verifyAndClosePostIncidentReviewAction = useCallback(async (params: {
    reviewId: string;
    closureNotes: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyReviews.find((r) => r.id === params.reviewId);
    if (!existing) throw new Error('Review not found.');

    const updated = verifyAndClosePostIncidentReview({
      actor: activeActor,
      review: existing,
      closureNotes: params.closureNotes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyPostIncidentReviewToFirestore(updated);
    }
    setEmergencyReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    return updated;
  }, [activeActor, emergencyReviews, canPersistToFirestore]);

  const updateReviewRecommendationStatusAction = useCallback(async (params: {
    reviewId: string;
    recommendationId: string;
    status: EmergencyReviewRecommendation['status'];
    notes?: string;
  }) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const existing = emergencyReviews.find((r) => r.id === params.reviewId);
    if (!existing) throw new Error('Review not found.');

    const updated = updateReviewRecommendationStatus({
      actor: activeActor,
      review: existing,
      recommendationId: params.recommendationId,
      status: params.status,
      notes: params.notes,
    });

    if (canPersistToFirestore) {
      await saveEmergencyPostIncidentReviewToFirestore(updated);
    }
    setEmergencyReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));

    return updated;
  }, [activeActor, emergencyReviews, canPersistToFirestore]);

  const exportEmergencyCoordinationZeroPiiCsvAction = useCallback(async (branchFilter?: string) => {
    if (!activeActor) throw new Error('Authentication Required.');
    const filteredEvents = branchFilter && branchFilter !== 'ALL' && branchFilter !== 'all'
      ? emergencyEvents.filter((e) => e.branchId === branchFilter)
      : emergencyEvents;

    return exportEmergencyCoordinationCsv(filteredEvents, emergencyReviews);
  }, [activeActor, emergencyEvents, emergencyReviews]);

  const value: EmergencyCoordinationContextType = {
    emergencyEvents,
    emergencyTimelines,
    emergencyReviews,
    activeActor,
    dashboardMetrics,
    resourceReadiness,
    permissions,
    registerEmergencyEventAction,
    acknowledgeEmergencyEventAction,
    assignResponseTeamMemberAction,
    updateTeamMemberStatusAction,
    appendEmergencyTimelineEntryAction,
    escalateEmergencyEventAction,
    stabilizeEmergencyEventAction,
    transferEmergencyEventAction,
    closeEmergencyEventAction,
    createPostIncidentReviewAction,
    submitPostIncidentReviewAction,
    approvePostIncidentReviewAction,
    verifyAndClosePostIncidentReviewAction,
    updateReviewRecommendationStatusAction,
    exportEmergencyCoordinationZeroPiiCsvAction,
  };

  return (
    <EmergencyCoordinationContext.Provider value={value}>
      {children}
    </EmergencyCoordinationContext.Provider>
  );
};

export const useEmergencyCoordination = (): EmergencyCoordinationContextType => {
  const context = useContext(EmergencyCoordinationContext);
  if (!context) {
    throw new Error('useEmergencyCoordination must be used within an EmergencyCoordinationProvider');
  }
  return context;
};
