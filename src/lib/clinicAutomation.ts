import {
  BackupRecord,
  ClinicAutomationControlSettings,
  ClinicResource,
  FollowUpRecommendation,
  Medicine,
  PatientComplaintRecord,
} from '../types/clinic';
import { daysBetweenIso } from './analyticsEngine';
import { resolveRecordBranchId } from './branchIsolation';

export const DEFAULT_CLINIC_AUTOMATION_SETTINGS: ClinicAutomationControlSettings = {
  id: 'automation',
  masterAutomationEnabled: true,
  autoRunOnSessionStart: true,
  backgroundCheckCooldownMinutes: 15,
  workflowAutoSweepEnabled: true,
  workflowDueAlertsEnabled: true,
  stockAutoAlertsEnabled: true,
  expiryAlertLeadDays: 90,
  autoBlockExpiredDispense: true,
  queueAutoTokenAssign: true,
  queueAutoAssignAvailableRoom: true,
  waitingDisplayRefreshSeconds: 30,
  followUpAutoAlertsEnabled: true,
  followUpOverdueGraceDays: 1,
  itAutoExpiryRemindersEnabled: true,
  complaintSlaAutoAlertEnabled: true,
  workforceAutoShiftAlertEnabled: true,
  backupReminderEnabled: true,
  backupReminderIntervalDays: 7,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function normalizeClinicAutomationSettings(
  raw?: Partial<ClinicAutomationControlSettings> | null
): ClinicAutomationControlSettings {
  const merged = {
    ...DEFAULT_CLINIC_AUTOMATION_SETTINGS,
    ...(raw || {}),
  };
  return {
    ...merged,
    id: 'automation',
    masterAutomationEnabled: Boolean(merged.masterAutomationEnabled),
    autoRunOnSessionStart: Boolean(merged.autoRunOnSessionStart),
    backgroundCheckCooldownMinutes: clampInt(
      merged.backgroundCheckCooldownMinutes,
      DEFAULT_CLINIC_AUTOMATION_SETTINGS.backgroundCheckCooldownMinutes,
      5,
      1440
    ),
    workflowAutoSweepEnabled: Boolean(merged.workflowAutoSweepEnabled),
    workflowDueAlertsEnabled: Boolean(merged.workflowDueAlertsEnabled),
    stockAutoAlertsEnabled: Boolean(merged.stockAutoAlertsEnabled),
    expiryAlertLeadDays: clampInt(
      merged.expiryAlertLeadDays,
      DEFAULT_CLINIC_AUTOMATION_SETTINGS.expiryAlertLeadDays,
      7,
      180
    ),
    // Clinical safety guard: always prevent dispensing expired batches
    autoBlockExpiredDispense: true,
    queueAutoTokenAssign: Boolean(merged.queueAutoTokenAssign),
    queueAutoAssignAvailableRoom: Boolean(merged.queueAutoAssignAvailableRoom),
    waitingDisplayRefreshSeconds: clampInt(
      merged.waitingDisplayRefreshSeconds,
      DEFAULT_CLINIC_AUTOMATION_SETTINGS.waitingDisplayRefreshSeconds,
      10,
      300
    ),
    followUpAutoAlertsEnabled: Boolean(merged.followUpAutoAlertsEnabled),
    followUpOverdueGraceDays: clampInt(
      merged.followUpOverdueGraceDays,
      DEFAULT_CLINIC_AUTOMATION_SETTINGS.followUpOverdueGraceDays,
      0,
      30
    ),
    itAutoExpiryRemindersEnabled: Boolean(merged.itAutoExpiryRemindersEnabled),
    complaintSlaAutoAlertEnabled: Boolean(merged.complaintSlaAutoAlertEnabled),
    workforceAutoShiftAlertEnabled: Boolean(merged.workforceAutoShiftAlertEnabled),
    backupReminderEnabled: Boolean(merged.backupReminderEnabled),
    backupReminderIntervalDays: clampInt(
      merged.backupReminderIntervalDays,
      DEFAULT_CLINIC_AUTOMATION_SETTINGS.backupReminderIntervalDays,
      1,
      90
    ),
  };
}

export function canRunAutomationCooldown(params: {
  lastRunIso?: string | null;
  nowMs?: number;
  cooldownMinutes: number;
}): boolean {
  if (!params.lastRunIso) return true;
  const parsed = Date.parse(params.lastRunIso);
  if (!Number.isFinite(parsed)) return true;
  const nowMs = params.nowMs ?? Date.now();
  const minGapMs = Math.max(5, Number(params.cooldownMinutes) || 15) * 60 * 1000;
  return nowMs - parsed >= minGapMs;
}

export function readAutomationLastRunTimestamp(uid?: string | null): string | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    return window.localStorage.getItem(`smartcare_auto_sweep_${uid}`);
  } catch {
    return null;
  }
}

export function writeAutomationLastRunTimestamp(uid?: string | null, iso?: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`smartcare_auto_sweep_${uid}`, iso || new Date().toISOString());
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function evaluateStockAndExpiryAlerts(params: {
  medicines: Medicine[];
  todayIso: string;
  expiryAlertLeadDays: number;
  branchId?: string;
}): {
  lowStockCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  sampleLowStockNames: string[];
  sampleExpiringNames: string[];
} {
  const leadDays = clampInt(params.expiryAlertLeadDays, 90, 7, 180);
  const scoped = params.medicines.filter((m) => {
    if (!params.branchId || params.branchId === 'all') return true;
    return resolveRecordBranchId(m.branchId) === params.branchId;
  });

  const lowStock = scoped.filter((m) => Number(m.stock || 0) <= Number(m.reorderLevel || 0));
  const nearExpiry = scoped.filter((m) => {
    if (!m.expiryDate) return false;
    const diff = daysBetweenIso(params.todayIso, m.expiryDate);
    return diff >= 0 && diff <= leadDays;
  });
  const expired = scoped.filter((m) => {
    if (!m.expiryDate) return false;
    return daysBetweenIso(params.todayIso, m.expiryDate) < 0;
  });

  return {
    lowStockCount: lowStock.length,
    nearExpiryCount: nearExpiry.length,
    expiredCount: expired.length,
    sampleLowStockNames: lowStock.slice(0, 3).map((m) => m.name || 'Medicine'),
    sampleExpiringNames: nearExpiry.slice(0, 3).map((m) => m.name || 'Medicine'),
  };
}

export function evaluateOverdueFollowUpsForAlerts(params: {
  followUps: FollowUpRecommendation[];
  todayIso: string;
  graceDays: number;
  branchId?: string;
}): {
  overdueCount: number;
  dueTodayCount: number;
} {
  const grace = clampInt(params.graceDays, 1, 0, 30);
  const activeStatuses = new Set(['Recommended', 'Recall Pending', 'Pending']);
  const scoped = params.followUps.filter((f) => {
    if (!activeStatuses.has(String(f.status || ''))) return false;
    if (!params.branchId || params.branchId === 'all') return true;
    return resolveRecordBranchId(f.branchId) === params.branchId;
  });

  let overdueCount = 0;
  let dueTodayCount = 0;
  for (const fu of scoped) {
    const dueDate = String(fu.recommendedDate || '').slice(0, 10);
    if (!dueDate) continue;
    const deltaDays = daysBetweenIso(dueDate, params.todayIso);
    if (deltaDays === 0) {
      dueTodayCount += 1;
    } else if (deltaDays > grace) {
      overdueCount += 1;
    }
  }
  return { overdueCount, dueTodayCount };
}

export function evaluateOpenComplaintsForSlaAlert(params: {
  complaints: PatientComplaintRecord[];
  todayIso: string;
  branchId?: string;
}): {
  overdueSlaCount: number;
  urgentOpenCount: number;
} {
  const closedStatuses = new Set(['Resolved', 'Closed']);
  const scoped = params.complaints.filter((c) => {
    if (closedStatuses.has(String(c.status || ''))) return false;
    if (!params.branchId || params.branchId === 'all') return true;
    return resolveRecordBranchId(c.branchId) === params.branchId;
  });

  let overdueSlaCount = 0;
  let urgentOpenCount = 0;

  for (const c of scoped) {
    if (c.priority === 'Urgent' || c.priority === 'High') {
      urgentOpenCount += 1;
    }
    const slaDue = String(c.slaDueDate || c.targetResolutionDate || '').slice(0, 10);
    if (slaDue) {
      if (daysBetweenIso(slaDue, params.todayIso) > 0) {
        overdueSlaCount += 1;
      }
    } else if (c.createdAt) {
      const createdDay = String(c.createdAt).slice(0, 10);
      const threshold = c.priority === 'Urgent' ? 1 : 3;
      if (daysBetweenIso(createdDay, params.todayIso) > threshold) {
        overdueSlaCount += 1;
      }
    }
  }

  return { overdueSlaCount, urgentOpenCount };
}

export function evaluateBackupOverdueStatus(params: {
  backupHistory: BackupRecord[];
  intervalDays: number;
  nowMs?: number;
}): {
  isOverdue: boolean;
  daysSinceLastBackup: number | null;
  lastBackupIso: string | null;
} {
  const intervalDays = clampInt(params.intervalDays, 7, 1, 90);
  const completed = params.backupHistory
    .filter((b) => !b.status || b.status === 'Completed' || b.status === 'Verified')
    .sort((a, b) =>
      String(b.createdAt || b.exportedAt || '').localeCompare(
        String(a.createdAt || a.exportedAt || '')
      )
    );

  if (completed.length === 0) {
    return {
      isOverdue: true,
      daysSinceLastBackup: null,
      lastBackupIso: null,
    };
  }

  const lastIso = String(completed[0].createdAt || completed[0].exportedAt || '');
  const lastMs = Date.parse(lastIso);
  if (!Number.isFinite(lastMs)) {
    return {
      isOverdue: true,
      daysSinceLastBackup: null,
      lastBackupIso: null,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const daysSince = Math.max(0, Math.floor((nowMs - lastMs) / (24 * 60 * 60 * 1000)));
  return {
    isOverdue: daysSince >= intervalDays,
    daysSinceLastBackup: daysSince,
    lastBackupIso: lastIso,
  };
}

export function selectSuggestedConsultationRoom(params: {
  rooms: ClinicResource[];
  branchId: string;
  department?: string;
}): ClinicResource | undefined {
  const activeRooms = params.rooms.filter(
    (r) =>
      r.status === 'Available' &&
      resolveRecordBranchId(r.branchId) === resolveRecordBranchId(params.branchId)
  );
  if (activeRooms.length === 0) return undefined;
  if (params.department) {
    const deptMatch = activeRooms.find(
      (r) =>
        String(r.department || '').toLowerCase() === params.department!.toLowerCase()
    );
    if (deptMatch) return deptMatch;
  }
  return activeRooms[0];
}
