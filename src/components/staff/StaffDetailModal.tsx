import React, { useState } from 'react';
import { AuditLog, StaffCredentialRecord, StaffMember } from '../../types/clinic';
import { useAuth } from '../../context/AuthContext';
import { summarizeStaffProfileCredentials } from '../../lib/staffCredentials';
import {
  X,
  Phone,
  Mail,
  Award,
  Calendar,
  Building,
  ShieldAlert,
  RotateCcw,
  Ban,
  AlertCircle,
  Clock,
  FileBadge,
  BadgeCheck,
  Lock,
} from 'lucide-react';

interface StaffDetailModalProps {
  member: StaffMember | null;
  auditLogs: AuditLog[];
  staffCredentials?: StaffCredentialRecord[];
  canManage: boolean;
  canViewCredentialRegistry?: boolean;
  canViewConfidentialDetails?: boolean;
  onClose: () => void;
  onEdit: (member: StaffMember) => void;
  onDeactivate: (id: string, reason: string) => Promise<void>;
  onReactivate: (id: string, reason: string) => Promise<void>;
}

export const StaffDetailModal: React.FC<StaffDetailModalProps> = ({
  member,
  auditLogs,
  staffCredentials = [],
  canManage,
  canViewCredentialRegistry = false,
  canViewConfidentialDetails = false,
  onClose,
  onEdit,
  onDeactivate,
  onReactivate,
}) => {
  const { firebaseUser, reauthenticateSession } = useAuth();
  const [actionMode, setActionMode] = useState<'none' | 'deactivate' | 'reactivate'>('none');
  const [reason, setReason] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!member) return null;

  const staffLogs = auditLogs
    .filter(
      (l) =>
        (l.staffId && l.staffId === member.employeeId) ||
        (member.uid && l.actorUid === member.uid) ||
        l.userName.toLowerCase() === member.name.toLowerCase()
    )
    .slice(0, 8);

  const isPasswordProvider =
    firebaseUser && firebaseUser.providerData[0]?.providerId === 'password';

  const handleConfirmStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (actionMode === 'deactivate' && !reason.trim()) {
      setError('Deactivation reason is mandatory for the clinic audit trail.');
      return;
    }

    setProcessing(true);
    try {
      if (firebaseUser) {
        await reauthenticateSession(reauthPassword || undefined);
      }

      if (actionMode === 'deactivate') {
        await onDeactivate(member.id, reason.trim());
      } else if (actionMode === 'reactivate') {
        await onReactivate(member.id, reason.trim() || 'Authorized reactivation');
      }
      setActionMode('none');
      setReason('');
      setReauthPassword('');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to update staff employment status.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {member.photoURL ? (
              <img
                src={member.photoURL}
                alt={member.name}
                loading="lazy"
                decoding="async"
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-teal-600 text-white font-bold text-base flex items-center justify-center">
                {member.name.charAt(0)}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{member.name}</h3>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    member.employmentStatus === 'Active'
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {member.employmentStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-mono">
                {member.employeeId} · {member.designation} ({member.role})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto text-xs">
          {/* Profile Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Building className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Dept: <strong>{member.department}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{member.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">{member.email}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{member.shift}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Award className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{member.qualification || 'Standard Staff Credential'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono">
              <FileBadge className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                {canViewConfidentialDetails
                  ? member.licenseNumber || 'N/A'
                  : member.licenseNumber
                  ? 'Restricted (Authorized Governance Only)'
                  : 'N/A'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Joined: {member.joiningDate}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px]">
              <span>Updated: {member.updatedAt}</span>
            </div>
          </div>

          {/* Phase 85: Credential & Professional Registration Summary */}
          {(() => {
            if (!canViewCredentialRegistry && !canViewConfidentialDetails) {
              return (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 text-[11px] text-slate-500">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Confidential staff credential documents, license numbers, and verification histories are restricted to authorized administrators and clinical leads.
                  </span>
                </div>
              );
            }

            const memberCredentials = member.uid
              ? staffCredentials.filter((c) => c.staffUid === member.uid && c.verificationStatus !== 'Archived')
              : [];
            const summary = summarizeStaffProfileCredentials(member.uid, staffCredentials);

            return (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <BadgeCheck className="w-4 h-4 text-teal-600" />
                    <span>Credential & License Governance Summary</span>
                  </h4>
                  <span className="text-[10px] font-mono text-slate-400">
                    {summary.total} Active Record{summary.total === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-900">
                    <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      {summary.verifiedCount}
                    </div>
                    <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400">Verified</div>
                  </div>
                  <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-900">
                    <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                      {summary.pendingCount}
                    </div>
                    <div className="text-[10px] text-amber-700/80 dark:text-amber-400">Pending</div>
                  </div>
                  <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-900">
                    <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
                      {summary.upcomingRenewalCount}
                    </div>
                    <div className="text-[10px] text-sky-700/80 dark:text-sky-400">Renewals Due</div>
                  </div>
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-900">
                    <div className="text-sm font-bold text-rose-700 dark:text-rose-300">
                      {summary.expiredCount}
                    </div>
                    <div className="text-[10px] text-rose-700/80 dark:text-rose-400">Expired</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      {summary.suspendedOrRestrictedCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Suspended/Rej.</div>
                  </div>
                </div>

                {memberCredentials.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
                    {memberCredentials.map((cred) => (
                      <div key={cred.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {cred.title}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {cred.credentialType} · {cred.issuingAuthority}
                            {canViewConfidentialDetails && cred.registrationOrCertificateNumber
                              ? ` · #${cred.registrationOrCertificateNumber}`
                              : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              cred.verificationStatus === 'Verified'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : cred.verificationStatus === 'Expired' ||
                                  cred.verificationStatus === 'Suspended' ||
                                  cred.verificationStatus === 'Rejected'
                                ? 'bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {cred.verificationStatus}
                          </span>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {cred.isPermanent ? 'Permanent' : `Exp: ${cred.expiryDate || 'N/A'}`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    No credentials registered in the credential governance registry for this staff profile yet.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Deactivate / Reactivate Inline Confirmation */}
          {actionMode !== 'none' && (
            <form
              onSubmit={handleConfirmStatusChange}
              className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3"
            >
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4" />
                <span>
                  {actionMode === 'deactivate'
                    ? `Confirm Staff Deactivation (${member.employeeId})`
                    : `Confirm Staff Reactivation (${member.employeeId})`}
                </span>
              </div>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                {actionMode === 'deactivate'
                  ? 'Deactivating revokes clinic access while preserving all historical clinical & billing records.'
                  : 'Reactivating restores clinic access according to assigned role permissions.'}
              </p>

              {error && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-lg text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required={actionMode === 'deactivate'}
                placeholder={
                  actionMode === 'deactivate'
                    ? 'Reason for deactivation (e.g. Resignation, Leave of absence)...'
                    : 'Reason for reactivation (optional)...'
                }
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              />

              {isPasswordProvider && (
                <input
                  type="password"
                  required
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Enter your Admin password to confirm reauthentication"
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('none');
                    setError(null);
                  }}
                  className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/60 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className={`px-4 py-1.5 rounded-lg text-white font-semibold cursor-pointer ${
                    actionMode === 'deactivate'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-teal-600 hover:bg-teal-500'
                  }`}
                >
                  {processing
                    ? 'Applying...'
                    : actionMode === 'deactivate'
                    ? 'Confirm Deactivate'
                    : 'Confirm Reactivate'}
                </button>
              </div>
            </form>
          )}

          {/* Recent Audit Activity for this Staff Member */}
          <div>
            <h4 className="font-bold text-slate-900 dark:text-white mb-2">
              Recent Audit Activity ({staffLogs.length})
            </h4>
            {staffLogs.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic py-3">
                No audit events recorded for this staff profile yet.
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {staffLogs.map((log) => (
                  <div key={log.id} className="p-2.5 flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {log.action}
                      </span>
                      <p className="text-slate-600 dark:text-slate-300 mt-1">{log.details}</p>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {log.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          {canManage ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(member);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Edit Profile
              </button>

              {member.employmentStatus === 'Active' ? (
                <button
                  type="button"
                  onClick={() => setActionMode('deactivate')}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Deactivate Staff</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActionMode('reactivate')}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reactivate Staff</span>
                </button>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">
              Read-only staff view
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
