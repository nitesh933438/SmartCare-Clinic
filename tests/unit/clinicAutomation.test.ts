import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CLINIC_AUTOMATION_SETTINGS,
  canRunAutomationCooldown,
  evaluateBackupOverdueStatus,
  evaluateOpenComplaintsForSlaAlert,
  evaluateOverdueFollowUpsForAlerts,
  evaluateStockAndExpiryAlerts,
  normalizeClinicAutomationSettings,
  selectSuggestedConsultationRoom,
} from '../../src/lib/clinicAutomation';

describe('Clinic Automation Engine & Controls', () => {
  it('normalizes and clamps automation settings within safe bounds', () => {
    const normalized = normalizeClinicAutomationSettings({
      masterAutomationEnabled: false,
      backgroundCheckCooldownMinutes: 1,
      expiryAlertLeadDays: 999,
      waitingDisplayRefreshSeconds: 2,
      followUpOverdueGraceDays: -4,
      backupReminderIntervalDays: 500,
      autoBlockExpiredDispense: false,
    });

    expect(normalized.masterAutomationEnabled).toBe(false);
    expect(normalized.backgroundCheckCooldownMinutes).toBe(5);
    expect(normalized.expiryAlertLeadDays).toBe(180);
    expect(normalized.waitingDisplayRefreshSeconds).toBe(10);
    expect(normalized.followUpOverdueGraceDays).toBe(0);
    expect(normalized.backupReminderIntervalDays).toBe(90);
    // Clinical safety invariant: expired medicine dispense block is always enforced
    expect(normalized.autoBlockExpiredDispense).toBe(true);
    expect(normalized.id).toBe('automation');
  });

  it('uses defaults cleanly when input is null or undefined', () => {
    expect(normalizeClinicAutomationSettings(null)).toEqual(
      DEFAULT_CLINIC_AUTOMATION_SETTINGS
    );
  });

  it('enforces cooldown gating before running background sweeps again', () => {
    const nowMs = Date.parse('2026-06-15T10:30:00.000Z');
    const fiveMinAgo = '2026-06-15T10:25:00.000Z';
    const twentyMinAgo = '2026-06-15T10:10:00.000Z';

    expect(
      canRunAutomationCooldown({
        lastRunIso: null,
        nowMs,
        cooldownMinutes: 15,
      })
    ).toBe(true);

    expect(
      canRunAutomationCooldown({
        lastRunIso: fiveMinAgo,
        nowMs,
        cooldownMinutes: 15,
      })
    ).toBe(false);

    expect(
      canRunAutomationCooldown({
        lastRunIso: twentyMinAgo,
        nowMs,
        cooldownMinutes: 15,
      })
    ).toBe(true);
  });

  it('evaluates low-stock, near-expiry within dynamic lead days, and expired medicines per branch', () => {
    const meds: any[] = [
      { id: 'm1', name: 'Med A', branchId: 'branch-main', stock: 5, reorderLevel: 10, expiryDate: '2026-07-05' },
      { id: 'm2', name: 'Med B', branchId: 'branch-main', stock: 50, reorderLevel: 10, expiryDate: '2026-08-10' },
      { id: 'm3', name: 'Med C', branchId: 'branch-main', stock: 20, reorderLevel: 5, expiryDate: '2026-06-01' },
      { id: 'm4', name: 'Med D', branchId: 'branch-east', stock: 2, reorderLevel: 5, expiryDate: '2026-06-20' },
    ];

    const window30 = evaluateStockAndExpiryAlerts({
      medicines: meds,
      todayIso: '2026-06-15',
      expiryAlertLeadDays: 30,
      branchId: 'branch-main',
    });
    expect(window30.lowStockCount).toBe(1);
    expect(window30.nearExpiryCount).toBe(1);
    expect(window30.expiredCount).toBe(1);

    const window90 = evaluateStockAndExpiryAlerts({
      medicines: meds,
      todayIso: '2026-06-15',
      expiryAlertLeadDays: 90,
      branchId: 'branch-main',
    });
    expect(window90.nearExpiryCount).toBe(2);
  });

  it('evaluates overdue follow-ups and open complaints SLA alerts accurately', () => {
    const fuRes = evaluateOverdueFollowUpsForAlerts({
      followUps: [
        { id: 'f1', status: 'Recommended', recommendedDate: '2026-06-15', branchId: 'branch-main' } as any,
        { id: 'f2', status: 'Recall Pending', recommendedDate: '2026-06-10', branchId: 'branch-main' } as any,
        { id: 'f3', status: 'Completed', recommendedDate: '2026-06-01', branchId: 'branch-main' } as any,
      ],
      todayIso: '2026-06-15',
      graceDays: 1,
      branchId: 'branch-main',
    });
    expect(fuRes.dueTodayCount).toBe(1);
    expect(fuRes.overdueCount).toBe(1);

    const slaRes = evaluateOpenComplaintsForSlaAlert({
      complaints: [
        { id: 'c1', status: 'Assigned', priority: 'Urgent', createdAt: '2026-06-10T09:00:00Z', branchId: 'branch-main' } as any,
        { id: 'c2', status: 'Resolved', priority: 'High', createdAt: '2026-06-01T09:00:00Z', branchId: 'branch-main' } as any,
      ],
      todayIso: '2026-06-15',
      branchId: 'branch-main',
    });
    expect(slaRes.overdueSlaCount).toBe(1);
    expect(slaRes.urgentOpenCount).toBe(1);
  });

  it('evaluates backup overdue state and selects matching available consultation room', () => {
    const nowMs = Date.parse('2026-06-15T12:00:00.000Z');
    expect(evaluateBackupOverdueStatus({ backupHistory: [], intervalDays: 7, nowMs }).isOverdue).toBe(true);

    const fresh = evaluateBackupOverdueStatus({
      backupHistory: [{ id: 'b1', status: 'Completed', createdAt: '2026-06-13T12:00:00.000Z' } as any],
      intervalDays: 7,
      nowMs,
    });
    expect(fresh.isOverdue).toBe(false);
    expect(fresh.daysSinceLastBackup).toBe(2);

    const room = selectSuggestedConsultationRoom({
      rooms: [
        { id: 'r1', name: 'Room 101', status: 'Occupied', branchId: 'branch-main', department: 'Cardiology' } as any,
        { id: 'r2', name: 'Room 102', status: 'Available', branchId: 'branch-main', department: 'General' } as any,
        { id: 'r3', name: 'Room 103', status: 'Available', branchId: 'branch-main', department: 'Cardiology' } as any,
      ],
      branchId: 'branch-main',
      department: 'Cardiology',
    });
    expect(room?.id).toBe('r3');
  });
});
