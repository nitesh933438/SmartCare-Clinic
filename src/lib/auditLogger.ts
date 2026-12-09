import { AuditLog, AuditResult, StaffRole, UserRole } from '../types/clinic';

const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'passcode',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'secret',
  'clinicalnotes',
  'medicalnotes',
  'cardnumber',
  'cvv',
  'upipin',
  'pin',
  'credential',
]);

/**
 * Strips any accidental sensitive keys (passwords, tokens, raw medical notes, card/UPI secrets)
 * and truncates string values before storing audit metadata in Firestore.
 */
export function sanitizeAuditMetadata(
  input?: Record<string, unknown>
): Record<string, string | number | boolean> | undefined {
  if (!input) return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.has(key.toLowerCase())) continue;
    if (typeof val === 'string') {
      clean[key] = val.slice(0, 120);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      clean[key] = val;
    } else if (typeof val === 'boolean') {
      clean[key] = val;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export interface BuildAuditLogInput {
  actorUid?: string;
  staffId?: string;
  userName: string;
  userRole: StaffRole | UserRole | 'Patient';
  action: string;
  module: string;
  targetId?: string;
  result?: AuditResult;
  reason?: string;
  metadata?: Record<string, unknown>;
  details: string;
}

export function createAuditLogRecord(input: BuildAuditLogInput): AuditLog {
  const now = new Date();
  const timeStr = `${now.toISOString().split('T')[0]} ${now.toTimeString().split(' ')[0]}`;
  return {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: timeStr,
    actorUid: input.actorUid || 'terminal-local',
    staffId: input.staffId || 'SC-EMP-000',
    userName: input.userName,
    userRole: input.userRole,
    action: input.action.toUpperCase().slice(0, 64),
    module: input.module.slice(0, 64),
    targetId: input.targetId?.slice(0, 128),
    result: input.result || 'Success',
    reason: input.reason?.slice(0, 200),
    metadata: sanitizeAuditMetadata(input.metadata),
    details: input.details.slice(0, 500),
    ipAddress: 'Clinic-Client-Session',
  };
}
