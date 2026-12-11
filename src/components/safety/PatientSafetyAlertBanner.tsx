import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  canActorAcknowledgeAlert,
  isAlertReviewOverdue,
  SafetyAlertActorContext,
} from '../../lib/patientSafetyAlerts';
import { PatientSafetyAlert } from '../../types/clinic';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

interface PatientSafetyAlertBannerProps {
  patientId?: string;
  encounterReference?: string;
  contextLabel?: string;
  compact?: boolean;
}

export const PatientSafetyAlertBanner: React.FC<PatientSafetyAlertBannerProps> = ({
  patientId,
  encounterReference,
  contextLabel,
  compact = false,
}) => {
  const { currentUser, firebaseUser, isPatientSession } = useAuth();
  const {
    patientSafetyAlerts,
    getClinicalSafetyEncounterSummary,
    acknowledgePatientSafetyAlertAction,
    formatDate,
  } = useData();

  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [ackFeedback, setAckFeedback] = useState<string | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);

  if (!patientId) return null;
  if (!isPatientSession && (!currentUser || currentUser.role === 'Accountant')) {
    return null;
  }

  // Patient Portal path: only portal-approved Active/Verified patient-facing summaries
  if (isPatientSession) {
    const portalAlerts = patientSafetyAlerts.filter((a) => a.patientId === patientId);
    if (portalAlerts.length === 0) return null;

    return (
      <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="text-xs font-semibold uppercase tracking-wide">
              Clinic Safety Reminders ({portalAlerts.length})
            </h3>
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-300">
            Doctor-Approved Summary Only
          </span>
        </div>
        <div className="divide-y divide-amber-200/70 dark:divide-amber-800/50">
          {portalAlerts.map((alert) => (
            <div key={alert.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">{alert.title}</span>
                <span className="text-slate-400">·</span>
                <span className="text-amber-800 dark:text-amber-300 font-medium">
                  {alert.category}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {alert.verifiedAt ? `Verified ${formatDate(alert.verifiedAt)}` : 'Verified'}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300">{alert.description}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Staff path
  const actorUid = firebaseUser?.uid || currentUser?.uid || currentUser?.id || '';
  const actor: SafetyAlertActorContext | null = currentUser
    ? {
        uid: actorUid,
        name: currentUser.name,
        role: currentUser.role,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
        status: currentUser.status,
      }
    : null;

  const summary = getClinicalSafetyEncounterSummary(patientId, encounterReference);
  const unverifiedPendingCount =
    currentUser?.role === 'Receptionist'
      ? 0
      : patientSafetyAlerts.filter(
          (a) => a.patientId === patientId && a.status === 'Submitted for Verification'
        ).length;

  if (summary.totalActiveCount === 0 && unverifiedPendingCount === 0) {
    return null;
  }

  const handleAcknowledge = async (alert: PatientSafetyAlert) => {
    setAcknowledgingId(alert.id);
    setAckError(null);
    setAckFeedback(null);
    try {
      const res = await acknowledgePatientSafetyAlertAction({
        alertId: alert.id,
        encounterReference,
        acknowledgementNotes: contextLabel ? `Acknowledged in ${contextLabel}` : undefined,
      });
      setAckFeedback(
        res.duplicateIgnored
          ? `Alert ${alert.alertReference} v${alert.version} already acknowledged for this encounter.`
          : `Acknowledged ${alert.alertReference} v${alert.version}.`
      );
    } catch (err) {
      setAckError(err instanceof Error ? err.message : 'Unable to record acknowledgement.');
    } finally {
      setAcknowledgingId(null);
    }
  };

  const getSeverityAccent = (severity: PatientSafetyAlert['severity']) => {
    if (severity === 'Critical / STAT') {
      return 'text-rose-700 dark:text-rose-300';
    }
    if (severity === 'High') {
      return 'text-amber-700 dark:text-amber-300';
    }
    if (severity === 'Moderate') {
      return 'text-sky-700 dark:text-sky-300';
    }
    return 'text-slate-600 dark:text-slate-300';
  };

  const containerBorder = summary.hasUnacknowledgedCritical
    ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/70'
    : summary.totalActiveCount > 0
      ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/70'
      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800';

  const safeEnc = (encounterReference || '').trim();

  return (
    <div className={`border rounded-xl ${compact ? 'p-3' : 'p-4'} space-y-2.5 ${containerBorder}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <BellRing
            className={`w-4 h-4 shrink-0 ${
              summary.hasUnacknowledgedCritical
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Patient Safety Alerts ({summary.totalActiveCount} Active)
          </span>
          {summary.criticalCount > 0 && (
            <>
              <span className="text-slate-400 text-xs">·</span>
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                {summary.criticalCount} High / Critical
              </span>
            </>
          )}
          {summary.unacknowledgedCount > 0 && (
            <>
              <span className="text-slate-400 text-xs">·</span>
              <span className="text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                {summary.unacknowledgedCount} Awaiting Your Acknowledgement
              </span>
            </>
          )}
          {unverifiedPendingCount > 0 && (
            <>
              <span className="text-slate-400 text-xs">·</span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                {unverifiedPendingCount} Pending Doctor Verification (Unverified)
              </span>
            </>
          )}
        </div>
        {contextLabel && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{contextLabel}</span>
        )}
      </div>

      {ackError && (
        <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg px-2.5 py-1.5">
          {ackError}
        </div>
      )}
      {ackFeedback && (
        <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-2.5 py-1.5">
          {ackFeedback}
        </div>
      )}

      {summary.alerts.length > 0 && (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {summary.alerts.map((alert) => {
            const isAcked = alert.acknowledgements.some(
              (ack) =>
                ack.staffUid === actorUid &&
                ack.alertVersion === alert.version &&
                (!safeEnc || (ack.encounterReference || '').trim() === safeEnc)
            );
            const canAck = actor ? canActorAcknowledgeAlert(actor, alert).allowed : false;
            const overdue = isAlertReviewOverdue(alert);

            return (
              <div key={alert.id} className="py-2.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className={`font-bold uppercase tracking-wide ${getSeverityAccent(alert.severity)}`}>
                      {alert.severity}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {alert.title}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{alert.category}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {alert.alertReference} v{alert.version}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300">{alert.description}</p>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Source: {alert.source}</span>
                    <span>·</span>
                    <span>Status: {alert.status}</span>
                    {alert.verifiedAt && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="w-3 h-3" />
                          Verified {formatDate(alert.verifiedAt)}
                          {alert.verifiedByName ? ` (${alert.verifiedByName})` : ''}
                        </span>
                      </>
                    )}
                    {alert.reviewDueDate && (
                      <>
                        <span>·</span>
                        <span
                          className={`inline-flex items-center gap-1 tabular-nums ${
                            overdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          Review: {formatDate(alert.reviewDueDate)}
                          {overdue ? ' (Overdue)' : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {isAcked ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Acknowledged
                    </span>
                  ) : canAck ? (
                    <button
                      type="button"
                      disabled={acknowledgingId === alert.id}
                      onClick={() => handleAcknowledge(alert)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {acknowledgingId === alert.id ? 'Recording...' : 'Acknowledge Alert'}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Clinical Review Required
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>
          Clinical awareness only — unverified drafts are excluded from active warnings; acknowledgement confirms awareness and does not constitute an automated treatment decision.
        </span>
      </div>
    </div>
  );
};
