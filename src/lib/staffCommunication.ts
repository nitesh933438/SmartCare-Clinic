import {
  StaffMessageRecord,
  StaffAnnouncementRecord,
  TaskDiscussionCommentRecord,
  StaffHandoverRecord,
  StaffRole,
  StaffMember,
} from '../types/clinic';
import { canStaffAccessBranch, resolveRecordBranchId } from './branchIsolation';
import { sanitizeNotificationText, createSafeNotification } from './notifications';

export interface StaffCommActorContext {
  uid: string;
  name: string;
  role: StaffRole;
  department: string;
  status?: StaffMember['status'] | 'active' | 'pending' | 'suspended' | 'rejected';
  branchId?: string;
  branchIds?: string[];
}

export function sanitizeCommId(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || `msg_${Date.now()}`).slice(0, 120);
}

export function assertActiveStaffActor(actor?: StaffCommActorContext | null): void {
  if (!actor || !actor.uid) {
    throw new Error('Authentication required for staff communication.');
  }
  if (actor.status && actor.status !== 'active') {
    throw new Error('Access denied: only active clinic staff accounts may participate in internal communication.');
  }
}

export function createStaffMessage(params: {
  actor: StaffCommActorContext;
  scope: StaffMessageRecord['scope'];
  messageText: string;
  recipientUid?: string;
  recipientName?: string;
  branchId?: string;
  department?: string;
  nowIso?: string;
}): StaffMessageRecord {
  const { actor, scope, messageText } = params;
  assertActiveStaffActor(actor);

  const cleanText = (messageText || '').trim();
  if (!cleanText || cleanText.length > 2000) {
    throw new Error('Message text is required and must not exceed 2000 characters.');
  }

  // Prevent patient PII/PHI leakage in staff messages
  const lower = cleanText.toLowerCase();
  if (lower.includes('patient diagnosis') || lower.includes('patient ssn') || lower.includes('confidential medical record')) {
    throw new Error('Staff chat policy: patient-identifiable medical records must not be transmitted through general staff chat. Use authorized clinical consultation notes.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const branchId = scope === 'Branch' || scope === 'Department' ? resolveRecordBranchId(params.branchId || actor.branchId) : undefined;
  if (scope === 'Branch' && branchId && !canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied: staff member ${actor.name} cannot post to branch ${branchId}.`);
  }

  return {
    id: sanitizeCommId(`smsg_${actor.uid}_${Date.now()}`),
    scope,
    senderUid: actor.uid,
    senderName: actor.name,
    senderRole: actor.role,
    ...(params.recipientUid ? { recipientUid: params.recipientUid, recipientName: params.recipientName || 'Staff Member' } : {}),
    ...(branchId ? { branchId } : {}),
    ...(params.department ? { department: params.department.trim().slice(0, 64) } : {}),
    messageText: cleanText,
    readByUids: [actor.uid],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createStaffAnnouncement(params: {
  actor: StaffCommActorContext;
  title: string;
  content: string;
  targetType: StaffAnnouncementRecord['targetType'];
  targetValue?: string;
  priority: StaffAnnouncementRecord['priority'];
  effectiveDate: string;
  expiryDate: string;
  branchId?: string;
  nowIso?: string;
}): StaffAnnouncementRecord {
  const { actor, title, content, targetType, priority, effectiveDate, expiryDate } = params;
  assertActiveStaffActor(actor);
  if (actor.role !== 'Admin' && actor.role !== 'Doctor') {
    throw new Error('Access denied: only Admin or Doctor staff can create clinic announcements.');
  }

  const cleanTitle = (title || '').trim();
  const cleanContent = (content || '').trim();
  if (!cleanTitle || cleanTitle.length > 128 || !cleanContent || cleanContent.length > 4000) {
    throw new Error('Valid announcement title (max 128 chars) and content (max 4000 chars) are required.');
  }
  if (!effectiveDate || !expiryDate || effectiveDate > expiryDate) {
    throw new Error('Effective date must precede or equal expiry date.');
  }

  const branchId = resolveRecordBranchId(params.branchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied for creating announcement in branch ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();

  return {
    id: sanitizeCommId(`sann_${Date.now()}`),
    title: cleanTitle,
    content: cleanContent,
    targetType,
    ...(params.targetValue ? { targetValue: params.targetValue.trim().slice(0, 64) } : {}),
    priority,
    effectiveDate,
    expiryDate,
    createdByUid: actor.uid,
    createdByName: actor.name,
    createdByRole: actor.role,
    branchId,
    acknowledgedByUids: [actor.uid],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createTaskDiscussionComment(params: {
  actor: StaffCommActorContext;
  taskId: string;
  commentText: string;
  nowIso?: string;
}): TaskDiscussionCommentRecord {
  const { actor, taskId, commentText } = params;
  assertActiveStaffActor(actor);
  const cleanText = (commentText || '').trim();
  if (!cleanText || cleanText.length > 1000) {
    throw new Error('Task discussion comment text required (max 1000 chars).');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: sanitizeCommId(`tdisc_${taskId}_${Date.now()}`),
    taskId,
    authorUid: actor.uid,
    authorName: actor.name,
    authorRole: actor.role,
    commentText: cleanText,
    createdAt: nowIso,
  };
}

export function createStaffHandover(params: {
  actor: StaffCommActorContext;
  incomingStaffUid?: string;
  incomingTeamLabel?: string;
  branchId?: string;
  department?: string;
  pendingOperationalItems: string[];
  linkedTaskIds?: string[];
  notes?: string;
  nowIso?: string;
}): StaffHandoverRecord {
  const { actor, pendingOperationalItems } = params;
  assertActiveStaffActor(actor);
  if (!pendingOperationalItems || pendingOperationalItems.length === 0) {
    throw new Error('Handover record must include at least one pending operational item.');
  }

  const branchId = resolveRecordBranchId(params.branchId || actor.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied for creating handover record in branch ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    id: sanitizeCommId(`shov_${actor.uid}_${Date.now()}`),
    outgoingStaffUid: actor.uid,
    outgoingStaffName: actor.name,
    outgoingStaffRole: actor.role,
    ...(params.incomingStaffUid ? { incomingStaffUid: params.incomingStaffUid } : {}),
    ...(params.incomingTeamLabel ? { incomingTeamLabel: params.incomingTeamLabel.trim().slice(0, 64) } : {}),
    branchId,
    department: (params.department || actor.department || 'General').trim().slice(0, 64),
    handoverTimestamp: nowIso,
    pendingOperationalItems: pendingOperationalItems.map((i) => i.trim().slice(0, 256)).filter(Boolean),
    linkedTaskIds: params.linkedTaskIds || [],
    acknowledged: false,
    ...(params.notes ? { notes: params.notes.trim().slice(0, 500) } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function acknowledgeStaffHandover(params: {
  actor: StaffCommActorContext;
  handover: StaffHandoverRecord;
  nowIso?: string;
}): StaffHandoverRecord {
  const { actor, handover } = params;
  assertActiveStaffActor(actor);
  if (handover.outgoingStaffUid === actor.uid) {
    throw new Error('Outgoing staff member cannot acknowledge their own handover record.');
  }
  const branchId = resolveRecordBranchId(handover.branchId);
  if (!canStaffAccessBranch(actor, branchId)) {
    throw new Error(`Branch isolation denied for acknowledging handover in branch ${branchId}.`);
  }

  const nowIso = params.nowIso || new Date().toISOString();
  return {
    ...handover,
    acknowledged: true,
    acknowledgedByUid: actor.uid,
    acknowledgedByName: actor.name,
    acknowledgedAtUtc: nowIso,
    updatedAt: nowIso,
  };
}

export function buildStaffCommNotification(params: {
  recipientUid?: string;
  recipientRoles?: StaffRole[];
  title: string;
  message: string;
  relatedRecordId?: string;
  createdByUid?: string;
}): ReturnType<typeof createSafeNotification> {
  const { recipientUid, recipientRoles, title, message, relatedRecordId, createdByUid } = params;
  return createSafeNotification({
    recipientUid,
    recipientRoles: recipientRoles || (recipientUid ? undefined : ['Admin', 'Doctor', 'Receptionist', 'Pharmacist']),
    title: sanitizeNotificationText(title, 96),
    message: sanitizeNotificationText(message, 220),
    type: 'task_assigned',
    category: 'tasks',
    relatedRecordId,
    actionModule: 'tasks',
    createdByUid,
    priority: 'normal',
  });
}
