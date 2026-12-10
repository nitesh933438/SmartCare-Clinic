/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  SecurityEventRecord,
  SecurityEventType,
  SecurityEventSeverity,
  SecurityEventOutcome,
  SuspiciousActivityRule,
  SuspiciousActivityRuleType,
  SuspiciousActivityDetection,
  SuspiciousDetectionStatus,
  SecurityIncidentRecord,
  SecurityIncidentCategory,
  SecurityIncidentSeverity,
  SecurityIncidentStatus,
  SecurityIncidentStatusEntry,
  SecurityIncidentNote,
  StaffAccessReviewCycleRecord,
  StaffAccessReviewItem,
  StaffAccessReviewStatus,
  SecurityOperationsDashboardSummary,
  StaffMember,
  StaffRole,
  UserProfile,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';

export interface SecurityActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  status?: string;
  branchId?: string;
  branchIds?: string[];
  itAuthorized?: boolean;
}

export const CLINICAL_PII_PATTERNS: RegExp[] = [
  /\bpatient\s*(?:id|name|phone|record|visit|mrn)?\b/i,
  /\bdiagnosis\b/i,
  /\bchief\s*complaint\b/i,
  /\bmrn\b/i,
  /\bprescription\b/i,
  /\bhypertension\b/i,
  /\bdiabetes\b/i,
  /\baadhaar\b/i,
  /\bpan\s*card\b/i,
  /\bssn\b/i,
  /\bsc-\d{4}-\d{3,}/i,
];

export const SECRET_PATTERNS: RegExp[] = [
  /\bpassword\b/i,
  /\bpasswd\b/i,
  /\bsecret[_\s-]*key\b/i,
  /\bprivate[_\s-]*key\b/i,
  /\bbearer\s+[a-z0-9._-]{12,}/i,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\bsk-[0-9A-Za-z]{16,}/,
  // Full IPv4 address matching (e.g. 192.168.1.1)
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
];

export const DEFAULT_SUSPICIOUS_RULES: SuspiciousActivityRule[] = [
  {
    id: 'rule_failed_logins',
    name: 'Repeated Failed Login Attempts',
    ruleType: 'failed_logins',
    threshold: 3,
    windowMinutes: 15,
    severity: 'high',
    enabled: true,
    description: 'Triggers when 3 or more failed authentication events occur within 15 minutes for the same actor or target.',
  },
  {
    id: 'rule_permission_denials',
    name: 'Repeated Application Authorization Denials',
    ruleType: 'permission_denials',
    threshold: 3,
    windowMinutes: 15,
    severity: 'medium',
    enabled: true,
    description: 'Triggers when 3 or more unauthorized access or permission-denied events occur within 15 minutes.',
  },
  {
    id: 'rule_role_branch_changes',
    name: 'Frequent Role or Branch Permission Modifications',
    ruleType: 'role_branch_changes',
    threshold: 2,
    windowMinutes: 60,
    severity: 'high',
    enabled: true,
    description: 'Triggers when a staff member undergoes multiple role or branch privilege alterations within 1 hour.',
  },
  {
    id: 'rule_sensitive_settings',
    name: 'Repeated Administrative Configuration Changes',
    ruleType: 'sensitive_settings',
    threshold: 3,
    windowMinutes: 30,
    severity: 'high',
    enabled: true,
    description: 'Triggers when critical administrative settings or billing structures are modified repeatedly in 30 minutes.',
  },
  {
    id: 'rule_rapid_actions',
    name: 'Rapid Security Action Burst',
    ruleType: 'rapid_actions',
    threshold: 10,
    windowMinutes: 5,
    severity: 'medium',
    enabled: true,
    description: 'Detects high-frequency security events within a 5-minute burst window indicating automated or anomalous activity.',
  },
];

export const SECURITY_OPERATIONS_DISCLOSURE = {
  clientVisibilityBoundary:
    'SmartCare Security Operations monitors client-observable events within this clinic instance. Direct Firebase Auth backend server logs (such as identity provider internal telemetry) are not accessible client-side without a custom backend service.',
  immutabilityGuarantee:
    'Security audit events and incident status histories are stored as append-only records with client-side verification and Firestore write-once rules. Modifying or deleting security history is permanently blocked.',
  sessionNotice:
    'Local sign-out clears browser credentials. For security enforcement, account suspension in the clinic staff directory revokes application access immediately upon next database verification.',
};

/**
 * Asserts that a text field contains NO clinical health information or credentials/secrets.
 */
export function assertNoSensitiveSecretsInSecurityText(
  text: string | undefined,
  fieldLabel = 'Security Text'
): string {
  const clean = String(text || '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  if (CLINICAL_PII_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Privacy safeguard: "${fieldLabel}" must not contain patient identifiers or clinical health details.`
    );
  }
  if (SECRET_PATTERNS.some((rx) => rx.test(clean))) {
    throw new Error(
      `Security safeguard: "${fieldLabel}" must not store raw passwords, tokens, private keys, or full IP addresses.`
    );
  }
  return clean;
}

/**
 * Sanitizes arbitrary text or metadata objects, masking IP addresses, passwords, or tokens.
 */
export function redactSensitiveSecurityData<T>(input: T): T {
  if (typeof input === 'string') {
    let sanitized = input;
    // Redact passwords and tokens
    sanitized = sanitized.replace(/(password|passwd|secret|token)\s*[:=]\s*[^\s,]+/gi, '$1=[REDACTED]');
    // Mask full IPv4 addresses
    sanitized = sanitized.replace(/\b(\d{1,3}\.\d{1,3}\.)\d{1,3}\.\d{1,3}\b/g, '$1*.*');
    // Redact bearer tokens
    sanitized = sanitized.replace(/bearer\s+[a-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
    return sanitized as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveSecurityData(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const copy: Record<string, any> = {};
    for (const [key, value] of Object.entries(input)) {
      if (/password|token|secret|credential|key/i.test(key)) {
        copy[key] = '[REDACTED_CREDENTIAL]';
      } else {
        copy[key] = redactSensitiveSecurityData(value);
      }
    }
    return copy as T;
  }
  return input;
}

export function assertAdminSecurityAccess(actor: SecurityActorContext): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for Security Operations.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active staff accounts may access security functions.');
  }
  if (actor.role !== 'Admin') {
    throw new Error('Access denied: Security incident investigations and access reviews are strictly restricted to Clinic Administrators.');
  }
}

/**
 * Creates a structured, sanitized SecurityEventRecord.
 */
export function createSecurityEventRecord(params: {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  actorUid: string;
  actorName: string;
  actorRole?: StaffRole;
  targetUid?: string;
  targetName?: string;
  branchId?: string;
  safeDescription: string;
  outcome: SecurityEventOutcome;
  sourceModule: string;
  correlationId?: string;
  metadata?: Record<string, string | number | boolean>;
}): SecurityEventRecord {
  assertNoSensitiveSecretsInSecurityText(params.safeDescription, 'Event Description');

  const now = new Date();
  const year = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const eventCode = `SEC-${year}-${rand}`;
  const id = `sec_evt_${Date.now()}_${rand}`;

  const cleanMetadata = params.metadata
    ? redactSensitiveSecurityData(params.metadata)
    : undefined;

  return {
    id,
    eventCode,
    eventType: params.eventType,
    severity: params.severity,
    actorUid: params.actorUid || 'system',
    actorName: params.actorName || 'System',
    actorRole: params.actorRole,
    targetUid: params.targetUid,
    targetName: params.targetName,
    branchId: params.branchId,
    timestamp: now.toISOString(),
    safeDescription: params.safeDescription,
    outcome: params.outcome,
    sourceModule: params.sourceModule || 'general',
    correlationId: params.correlationId,
    metadata: cleanMetadata,
    createdAt: now.toISOString(),
  };
}

/**
 * Deterministic, configurable suspicious activity detection.
 * Evaluates event stream against rules without automated disruptive actions.
 */
export function detectSuspiciousActivity(
  events: SecurityEventRecord[],
  rules: SuspiciousActivityRule[] = DEFAULT_SUSPICIOUS_RULES,
  nowIso = new Date().toISOString()
): SuspiciousActivityDetection[] {
  const nowMs = new Date(nowIso).getTime();
  const detections: SuspiciousActivityDetection[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const windowStartMs = nowMs - rule.windowMinutes * 60 * 1000;

    // Filter events within window
    const windowEvents = events.filter((e) => {
      const eTime = new Date(e.timestamp).getTime();
      return eTime >= windowStartMs && eTime <= nowMs;
    });

    if (rule.ruleType === 'failed_logins') {
      // Group by actorUid or targetName
      const failed = windowEvents.filter(
        (e) => e.eventType === 'auth_login_failed' || (e.eventType === 'repeated_failed_auth' && e.outcome === 'Failed')
      );
      const groups: Record<string, SecurityEventRecord[]> = {};
      for (const ev of failed) {
        const key = ev.targetName || ev.actorUid || 'unknown_target';
        groups[key] = groups[key] || [];
        groups[key].push(ev);
      }
      for (const [targetKey, evList] of Object.entries(groups)) {
        if (evList.length >= rule.threshold) {
          detections.push({
            id: `det_${rule.id}_${targetKey.replace(/[^a-zA-Z0-9]/g, '_')}_${windowStartMs}`,
            detectionCode: `DET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: rule.severity,
            targetActorName: targetKey,
            branchId: evList[0].branchId,
            triggeredAt: nowIso,
            eventCount: evList.length,
            reason: `${evList.length} failed login attempts detected in ${rule.windowMinutes} minutes for "${targetKey}" (threshold: ${rule.threshold}).`,
            relatedEventIds: evList.map((e) => e.id),
            status: 'Detected',
          });
        }
      }
    } else if (rule.ruleType === 'permission_denials') {
      const denials = windowEvents.filter(
        (e) => e.eventType === 'unauthorized_access_attempt' || e.outcome === 'Denied'
      );
      const groups: Record<string, SecurityEventRecord[]> = {};
      for (const ev of denials) {
        const key = ev.actorUid || 'unknown_actor';
        groups[key] = groups[key] || [];
        groups[key].push(ev);
      }
      for (const [actorKey, evList] of Object.entries(groups)) {
        if (evList.length >= rule.threshold) {
          detections.push({
            id: `det_${rule.id}_${actorKey}_${windowStartMs}`,
            detectionCode: `DET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: rule.severity,
            targetActorUid: actorKey,
            targetActorName: evList[0].actorName,
            branchId: evList[0].branchId,
            triggeredAt: nowIso,
            eventCount: evList.length,
            reason: `${evList.length} permission-denied authorization events in ${rule.windowMinutes} minutes by staff member "${evList[0].actorName}" (threshold: ${rule.threshold}).`,
            relatedEventIds: evList.map((e) => e.id),
            status: 'Detected',
          });
        }
      }
    } else if (rule.ruleType === 'role_branch_changes') {
      const privEvents = windowEvents.filter(
        (e) => e.eventType === 'role_permission_changed' || e.eventType === 'branch_access_changed'
      );
      const groups: Record<string, SecurityEventRecord[]> = {};
      for (const ev of privEvents) {
        const key = ev.targetUid || ev.targetName || 'general';
        groups[key] = groups[key] || [];
        groups[key].push(ev);
      }
      for (const [targetKey, evList] of Object.entries(groups)) {
        if (evList.length >= rule.threshold) {
          detections.push({
            id: `det_${rule.id}_${targetKey}_${windowStartMs}`,
            detectionCode: `DET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            ruleId: rule.id,
            ruleName: rule.name,
            severity: rule.severity,
            targetActorUid: evList[0].targetUid,
            targetActorName: evList[0].targetName || targetKey,
            branchId: evList[0].branchId,
            triggeredAt: nowIso,
            eventCount: evList.length,
            reason: `Repeated privilege modifications (${evList.length}) recorded within ${rule.windowMinutes} minutes for staff member "${evList[0].targetName || targetKey}".`,
            relatedEventIds: evList.map((e) => e.id),
            status: 'Detected',
          });
        }
      }
    } else if (rule.ruleType === 'sensitive_settings') {
      const settingEvents = windowEvents.filter((e) => e.eventType === 'sensitive_setting_changed');
      if (settingEvents.length >= rule.threshold) {
        detections.push({
          id: `det_${rule.id}_${windowStartMs}`,
          detectionCode: `DET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          targetActorUid: settingEvents[0].actorUid,
          targetActorName: settingEvents[0].actorName,
          branchId: settingEvents[0].branchId,
          triggeredAt: nowIso,
          eventCount: settingEvents.length,
          reason: `High frequency of critical administrative changes (${settingEvents.length} updates) within ${rule.windowMinutes} minutes.`,
          relatedEventIds: settingEvents.map((e) => e.id),
          status: 'Detected',
        });
      }
    } else if (rule.ruleType === 'rapid_actions') {
      if (windowEvents.length >= rule.threshold) {
        detections.push({
          id: `det_${rule.id}_${windowStartMs}`,
          detectionCode: `DET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          triggeredAt: nowIso,
          eventCount: windowEvents.length,
          reason: `Security action burst: ${windowEvents.length} events logged in a ${rule.windowMinutes}-minute window across the system.`,
          relatedEventIds: windowEvents.map((e) => e.id),
          status: 'Detected',
        });
      }
    }
  }

  return detections;
}

/**
 * Creates a new security incident from detected anomalous activity or staff report.
 */
export function createSecurityIncident(
  params: {
    title: string;
    category: SecurityIncidentCategory;
    severity: SecurityIncidentSeverity;
    branchId?: string;
    description: string;
    assignedOwnerUid?: string;
    assignedOwnerName?: string;
    linkedEventIds?: string[];
    linkedDetectionId?: string;
    containmentSummary?: string;
    correctiveActions?: string[];
  },
  actor: SecurityActorContext
): SecurityIncidentRecord {
  assertAdminSecurityAccess(actor);
  assertNoSensitiveSecretsInSecurityText(`${params.title} ${params.description}`, 'Incident Details');

  const now = new Date();
  const year = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const incidentCode = `INC-${year}-${rand}`;
  const id = `inc_${Date.now()}_${rand}`;

  const initialStatusEntry: SecurityIncidentStatusEntry = {
    id: `sh_${Date.now()}_0`,
    status: 'Open',
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: now.toISOString(),
    note: 'Security incident logged and opened for triage.',
  };

  return {
    id,
    incidentCode,
    title: params.title.trim(),
    category: params.category,
    severity: params.severity,
    status: 'Open',
    branchId: params.branchId,
    description: params.description.trim(),
    containmentSummary: params.containmentSummary?.trim() || undefined,
    assignedOwnerUid: params.assignedOwnerUid || actor.uid,
    assignedOwnerName: params.assignedOwnerName || actor.name,
    reportedByUid: actor.uid,
    reportedByName: actor.name,
    linkedEventIds: params.linkedEventIds || [],
    linkedDetectionId: params.linkedDetectionId,
    statusHistory: [initialStatusEntry],
    investigationNotes: [],
    correctiveActions: params.correctiveActions || [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

/**
 * Transitions security incident status with audit tracking and containment recording.
 */
export function transitionSecurityIncidentStatus(
  incident: SecurityIncidentRecord,
  newStatus: SecurityIncidentStatus,
  actor: SecurityActorContext,
  note?: string,
  containmentSummary?: string,
  newCorrectiveActions?: string[]
): SecurityIncidentRecord {
  assertAdminSecurityAccess(actor);
  if (note) {
    assertNoSensitiveSecretsInSecurityText(note, 'Status Note');
  }
  if (containmentSummary) {
    assertNoSensitiveSecretsInSecurityText(containmentSummary, 'Containment Summary');
  }

  const nowIso = new Date().toISOString();
  const statusEntry: SecurityIncidentStatusEntry = {
    id: `sh_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    status: newStatus,
    changedByUid: actor.uid,
    changedByName: actor.name,
    changedAt: nowIso,
    note: note?.trim(),
  };

  const updated: SecurityIncidentRecord = {
    ...incident,
    status: newStatus,
    statusHistory: [...incident.statusHistory, statusEntry],
    containmentSummary: containmentSummary !== undefined ? containmentSummary.trim() : incident.containmentSummary,
    correctiveActions: newCorrectiveActions || incident.correctiveActions,
    updatedAt: nowIso,
  };

  if (newStatus === 'Resolved' && !updated.resolvedAt) {
    updated.resolvedAt = nowIso;
  }
  if (newStatus === 'Closed' && !updated.closedAt) {
    updated.closedAt = nowIso;
  }

  return updated;
}

/**
 * Appends an internal investigation note, strictly restricted to Admin users.
 */
export function addSecurityIncidentInvestigationNote(
  incident: SecurityIncidentRecord,
  actor: SecurityActorContext,
  noteText: string
): SecurityIncidentRecord {
  assertAdminSecurityAccess(actor);
  assertNoSensitiveSecretsInSecurityText(noteText, 'Investigation Note');

  const nowIso = new Date().toISOString();
  const newNote: SecurityIncidentNote = {
    id: `inote_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    authorUid: actor.uid,
    authorName: actor.name,
    createdAt: nowIso,
    note: noteText.trim(),
  };

  return {
    ...incident,
    investigationNotes: [...incident.investigationNotes, newNote],
    updatedAt: nowIso,
  };
}

/**
 * Projects a security incident for an actor, strictly stripping confidential internal notes for non-Admins.
 */
export function projectSecurityIncidentForActor(
  incident: SecurityIncidentRecord,
  actor: SecurityActorContext
): SecurityIncidentRecord {
  if (actor.role !== 'Admin') {
    return {
      ...incident,
      investigationNotes: [],
      description: '[CONFIDENTIAL INVESTIGATION DETAILS RESTRICTED TO ADMIN]',
    };
  }
  return incident;
}

/**
 * Initiates a periodic staff access review cycle snapshotting active staff privileges.
 */
export function createStaffAccessReviewCycle(
  staffList: StaffMember[],
  branchId: string,
  period: string,
  actor: SecurityActorContext,
  title?: string
): StaffAccessReviewCycleRecord {
  assertAdminSecurityAccess(actor);

  const now = new Date();
  const year = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const cycleCode = `ACC-REV-${year}-${period}`;
  const id = `rev_cycle_${Date.now()}_${rand}`;

  const eligibleStaff = staffList.filter((s) => {
    if (s.status === 'rejected') return false;
    if (branchId === 'all') return true;
    return s.branchId === branchId || (s.branchIds && s.branchIds.includes(branchId));
  });

  const items: StaffAccessReviewItem[] = eligibleStaff.map((s) => ({
    staffId: s.id,
    staffUid: s.uid || s.id,
    staffName: s.name,
    email: s.email || '',
    designation: s.designation || 'Staff',
    role: s.role,
    branchId: s.branchId || 'branch-main',
    branchIds: s.branchIds || (s.branchId ? [s.branchId] : []),
    capabilities: {
      itAuthorized: Boolean((s as any).itAuthorized),
      labAuthorized: Boolean((s as any).labAuthorized),
      clinicalAuditorAuthorized: Boolean((s as any).clinicalAuditorAuthorized),
    },
    currentAccountStatus: s.status,
    reviewDecision: 'Confirmed', // Default confirmed baseline; Admin explicitly marks changes
  }));

  return {
    id,
    cycleCode,
    title: title || `${period} Periodic Staff Access Review`,
    period,
    branchId,
    initiatedByUid: actor.uid,
    initiatedByName: actor.name,
    status: 'In Progress',
    totalStaffCount: items.length,
    reviewedCount: 0,
    confirmedCount: items.length,
    changesRequiredCount: 0,
    actionPendingCount: 0,
    items,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

/**
 * Records an Admin's review decision for a staff account without silently mutating staff roles.
 */
export function recordStaffAccessReviewDecision(
  cycle: StaffAccessReviewCycleRecord,
  staffUid: string,
  decision: StaffAccessReviewStatus,
  actor: SecurityActorContext,
  notes?: string,
  actionRequiredDetails?: string
): StaffAccessReviewCycleRecord {
  assertAdminSecurityAccess(actor);
  if (notes) assertNoSensitiveSecretsInSecurityText(notes, 'Review Notes');
  if (actionRequiredDetails) assertNoSensitiveSecretsInSecurityText(actionRequiredDetails, 'Action Details');

  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  let confirmed = 0;
  let changesRequired = 0;
  let actionPending = 0;

  const updatedItems = cycle.items.map((item) => {
    if (item.staffUid === staffUid || item.staffId === staffUid) {
      updatedCount += 1;
      return {
        ...item,
        reviewDecision: decision,
        reviewNotes: notes?.trim() || item.reviewNotes,
        actionRequiredDetails: actionRequiredDetails?.trim() || item.actionRequiredDetails,
        reviewedAt: nowIso,
        reviewedByUid: actor.uid,
        reviewedByName: actor.name,
      };
    }
    return item;
  });

  // Tally counts
  for (const it of updatedItems) {
    if (it.reviewDecision === 'Confirmed') confirmed += 1;
    else if (it.reviewDecision === 'Change Required') changesRequired += 1;
    else if (it.reviewDecision === 'Suspended / Pending Admin Action') actionPending += 1;
  }

  const reviewed = updatedItems.filter((i) => Boolean(i.reviewedAt)).length;

  return {
    ...cycle,
    items: updatedItems,
    reviewedCount: reviewed,
    confirmedCount: confirmed,
    changesRequiredCount: changesRequired,
    actionPendingCount: actionPending,
    updatedAt: nowIso,
  };
}

/**
 * Finalizes an access review cycle once review decisions are completed.
 */
export function finalizeStaffAccessReviewCycle(
  cycle: StaffAccessReviewCycleRecord,
  actor: SecurityActorContext
): StaffAccessReviewCycleRecord {
  assertAdminSecurityAccess(actor);

  const nowIso = new Date().toISOString();
  return {
    ...cycle,
    status: 'Completed',
    completedAt: nowIso,
    completedByUid: actor.uid,
    completedByName: actor.name,
    updatedAt: nowIso,
  };
}

/**
 * Computes aggregated, privacy-safe Security Operations dashboard metrics.
 */
export function computeSecurityDashboardSummary(
  branchScope: string,
  events: SecurityEventRecord[],
  detections: SuspiciousActivityDetection[],
  incidents: SecurityIncidentRecord[],
  reviewCycles: StaffAccessReviewCycleRecord[]
): SecurityOperationsDashboardSummary {
  const isBranchScoped = branchScope && branchScope !== 'all';

  const scopedEvents = isBranchScoped
    ? events.filter((e) => !e.branchId || e.branchId === branchScope)
    : events;

  const scopedDetections = isBranchScoped
    ? detections.filter((d) => !d.branchId || d.branchId === branchScope)
    : detections;

  const scopedIncidents = isBranchScoped
    ? incidents.filter((i) => !i.branchId || i.branchId === branchScope)
    : incidents;

  const scopedReviews = isBranchScoped
    ? reviewCycles.filter((r) => r.branchId === 'all' || r.branchId === branchScope)
    : reviewCycles;

  const eventsBySeverity: Record<SecurityEventSeverity, number> = {
    info: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  let recentFailedOrDenied = 0;
  let recentPermissionChanges = 0;

  for (const ev of scopedEvents) {
    if (eventsBySeverity[ev.severity] !== undefined) {
      eventsBySeverity[ev.severity] += 1;
    }
    if (ev.outcome === 'Denied' || ev.outcome === 'Failed') {
      recentFailedOrDenied += 1;
    }
    if (ev.eventType === 'role_permission_changed' || ev.eventType === 'branch_access_changed') {
      recentPermissionChanges += 1;
    }
  }

  const incidentsByStatus: Record<SecurityIncidentStatus, number> = {
    Open: 0,
    Investigating: 0,
    Contained: 0,
    Resolved: 0,
    Closed: 0,
  };

  let openIncidentsCount = 0;
  for (const inc of scopedIncidents) {
    if (incidentsByStatus[inc.status] !== undefined) {
      incidentsByStatus[inc.status] += 1;
    }
    if (inc.status === 'Open' || inc.status === 'Investigating' || inc.status === 'Contained') {
      openIncidentsCount += 1;
    }
  }

  const activeDetections = scopedDetections.filter((d) => d.status === 'Detected').length;
  const pendingReviews = scopedReviews.filter((r) => r.status === 'In Progress').length;

  return {
    branchScope,
    totalEventsCount: scopedEvents.length,
    eventsBySeverity,
    recentFailedOrDeniedCount: recentFailedOrDenied,
    openIncidentsCount,
    incidentsByStatus,
    activeSuspiciousDetectionsCount: activeDetections,
    pendingAccessReviewsCount: pendingReviews,
    recentPermissionChangesCount: recentPermissionChanges,
  };
}
