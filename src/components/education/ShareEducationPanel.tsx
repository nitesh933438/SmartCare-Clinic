/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  Patient,
  PatientEducationShareContext,
  PatientEducationShareRecord,
} from '../../types/clinic';
import {
  canShareEducationResource,
  PatientEducationActor,
  PATIENT_EDUCATION_DISCLOSURES,
} from '../../lib/patientEducation';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface ShareEducationPanelProps {
  patient: Pick<Patient, 'id' | 'patientId' | 'name' | 'branchId' | 'status'>;
  context: PatientEducationShareContext;
  consultationId?: string;
  followUpId?: string;
  programmeId?: string;
  compact?: boolean;
  onShared?: (share: PatientEducationShareRecord) => void;
}

export const ShareEducationPanel: React.FC<ShareEducationPanelProps> = ({
  patient,
  context,
  consultationId,
  followUpId,
  programmeId,
  compact = false,
  onShared,
}) => {
  const { currentUser } = useAuth();
  const {
    patientEducationResources,
    patientEducationShares,
    rolePermissions,
    shareEducationGuideWithPatient,
    revokePatientEducationShare,
    formatDateTime,
  } = useData();

  const actor: PatientEducationActor | null = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
    };
  }, [currentUser]);

  const shareableGuides = useMemo(
    () =>
      patientEducationResources.filter(
        (res) =>
          res.status === 'Published' &&
          res.doctorApproved &&
          canShareEducationResource(actor, res, rolePermissions)
      ),
    [patientEducationResources, actor, rolePermissions]
  );

  const patientShares = useMemo(
    () =>
      patientEducationShares.filter(
        (s) =>
          (s.patientId === patient.id || s.patientCode === patient.patientId) &&
          (!consultationId || s.consultationId === consultationId) &&
          (!followUpId || s.followUpId === followUpId)
      ),
    [patientEducationShares, patient.id, patient.patientId, consultationId, followUpId]
  );

  const [selectedResourceId, setSelectedResourceId] = useState<string>('');
  const [patientSafeNote, setPatientSafeNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState<string>('');

  const canShareAny = Boolean(actor && shareableGuides.length > 0 && canShareEducationResource(actor, null, rolePermissions));
  const effectiveResourceId =
    selectedResourceId && shareableGuides.some((g) => g.id === selectedResourceId)
      ? selectedResourceId
      : shareableGuides[0]?.id || '';

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !effectiveResourceId) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await shareEducationGuideWithPatient({
        resourceId: effectiveResourceId,
        patientId: patient.id,
        context,
        consultationId,
        followUpId,
        programmeId,
        patientSafeNote: patientSafeNote.trim() || undefined,
      });
      setPatientSafeNote('');
      setNotice({
        type: 'ok',
        text: `Shared ${created.resourceCode} (${created.resourceTitleEn}) to patient portal.`,
      });
      if (onShared) onShared(created);
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Unable to share patient education guide.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (shareId: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await revokePatientEducationShare({ shareId, reason: revokeReason });
      setRevokeTargetId(null);
      setRevokeReason('');
      setNotice({ type: 'ok', text: 'Shared guide access revoked with audit reason.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to revoke share.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      } text-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <div>
            <h4 className="font-semibold text-slate-900 dark:text-white">
              Share Patient Health Education Guide
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {patient.name} · <span className="font-mono tabular-nums">{patient.patientId}</span> · Context: {context}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-teal-700 dark:text-teal-400 font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Doctor-Approved Published Guides Only</span>
        </div>
      </div>

      {notice && (
        <div
          className={`p-2.5 rounded-lg border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {canShareAny ? (
        <form onSubmit={handleShare} className="space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Published Guide (EN / HI)
              </label>
              <select
                value={effectiveResourceId}
                onChange={(e) => setSelectedResourceId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {shareableGuides.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.resourceCode} — {g.titleEn} ({g.category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Patient-Safe Note (Zero Diagnosis / Zero Dosage)
              </label>
              <input
                type="text"
                maxLength={200}
                value={patientSafeNote}
                onChange={(e) => setPatientSafeNote(e.target.value)}
                placeholder="e.g., General hydration & rest guidance for reading at home"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {PATIENT_EDUCATION_DISCLOSURES.nonDiagnosticReminderNotice}
            </span>
            <button
              type="submit"
              disabled={busy || !effectiveResourceId || patient.status === 'Archived'}
              className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Share with Patient</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 text-[11px]">
          No Doctor-approved published guides are available within your role&apos;s sharing scope.
        </div>
      )}

      {patientShares.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Shared Guides History ({patientShares.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {patientShares.map((share) => (
              <div key={share.id} className="py-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {share.resourceTitleEn}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono tabular-nums">{share.shareCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{share.sharedFromContext}</span>
                      <span aria-hidden="true">·</span>
                      <span>By {share.sharedByName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateTime(share.sharedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          share.status === 'Acknowledged'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : share.status === 'Revoked'
                            ? 'text-rose-700 dark:text-rose-400 font-semibold'
                            : 'text-sky-700 dark:text-sky-400 font-semibold'
                        }
                      >
                        {share.status}
                      </span>
                    </div>
                    {share.patientSafeNote && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Note: {share.patientSafeNote}
                      </div>
                    )}
                    {share.status === 'Revoked' && share.revokeReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                        Revoked reason: {share.revokeReason}
                      </div>
                    )}
                  </div>

                  {share.status !== 'Revoked' &&
                    actor &&
                    (actor.role === 'Doctor' ||
                      actor.role === 'Admin' ||
                      share.sharedByUid === actor.uid) && (
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeTargetId(share.id);
                          setRevokeReason('');
                        }}
                        className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    )}
                </div>

                {revokeTargetId === share.id && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={revokeReason}
                      onChange={(e) => setRevokeReason(e.target.value)}
                      placeholder="Mandatory audit reason to revoke share..."
                      className="flex-1 min-w-48 px-2.5 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || !revokeReason.trim()}
                      onClick={() => handleRevoke(share.id)}
                      className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Confirm Revoke
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevokeTargetId(null)}
                      className="px-2.5 py-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
