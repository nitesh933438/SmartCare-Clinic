import React, { useState, useEffect } from 'react';
import {
  AuditLog,
  ClinicModuleId,
  PermissionAction,
  RoleModulePermissions,
  RolePermissionsMatrix,
  StaffRole,
} from '../../types/clinic';
import {
  CLINIC_MODULES,
  PERMISSION_ACTIONS,
  STAFF_ROLES,
  cloneDefaultRolePermissions,
} from '../../lib/permissions';
import { sanitizeAdminPermissionsFloor, summarizePermissionChanges } from '../../lib/staffGuards';
import { useAuth } from '../../context/AuthContext';
import {
  Shield,
  Lock,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  History,
} from 'lucide-react';

interface PermissionMatrixTabProps {
  rolePermissions: RolePermissionsMatrix;
  canManagePermissions: boolean;
  auditLogs: AuditLog[];
  onSaveRolePermissions: (
    targetRole: StaffRole,
    updatedModules: RoleModulePermissions,
    reason?: string
  ) => Promise<void>;
}

export const PermissionMatrixTab: React.FC<PermissionMatrixTabProps> = ({
  rolePermissions,
  canManagePermissions,
  auditLogs,
  onSaveRolePermissions,
}) => {
  const { firebaseUser, reauthenticateSession } = useAuth();
  const [selectedRole, setSelectedRole] = useState<StaffRole>('Doctor');
  const [draftModules, setDraftModules] = useState<RoleModulePermissions>(
    () => rolePermissions['Doctor']
  );
  const [changeReason, setChangeReason] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    setDraftModules(JSON.parse(JSON.stringify(rolePermissions[selectedRole])));
    setFeedback(null);
  }, [selectedRole, rolePermissions]);

  const pendingDiffs = summarizePermissionChanges(rolePermissions[selectedRole], draftModules);
  const isPasswordProvider =
    firebaseUser && firebaseUser.providerData[0]?.providerId === 'password';

  const isLockedAdminCell = (modId: ClinicModuleId, action: PermissionAction): boolean => {
    if (selectedRole !== 'Admin') return false;
    if (modId === 'staffRoles' && (action === 'view' || action === 'manage' || action === 'approve'))
      return true;
    if (modId === 'auditLogs' && (action === 'view' || action === 'export')) return true;
    if (modId === 'settings' && (action === 'view' || action === 'edit' || action === 'manage'))
      return true;
    return false;
  };

  const handleToggle = (modId: ClinicModuleId, action: PermissionAction) => {
    if (!canManagePermissions || isLockedAdminCell(modId, action)) return;
    setDraftModules((prev) => {
      const next = {
        ...prev,
        [modId]: {
          ...prev[modId],
          [action]: !prev[modId][action],
        },
      };
      return sanitizeAdminPermissionsFloor(selectedRole, next);
    });
  };

  const handleResetDefaults = () => {
    if (!canManagePermissions) return;
    const defaults = cloneDefaultRolePermissions()[selectedRole];
    setDraftModules(defaults);
  };

  const handleCommitChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      if (firebaseUser) {
        await reauthenticateSession(reauthPassword || undefined);
      }
      await onSaveRolePermissions(
        selectedRole,
        draftModules,
        changeReason.trim() || 'Clinic RBAC matrix update'
      );
      setShowConfirmModal(false);
      setChangeReason('');
      setReauthPassword('');
      setFeedback({
        type: 'success',
        msg: `Saved ${pendingDiffs.length} permission change(s) for role '${selectedRole}' and logged to audit trail.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Permission update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const permissionHistory = auditLogs
    .filter((l) =>
      ['PERMISSION_CHANGED', 'ROLE_ASSIGNED', 'STAFF_APPROVED'].includes(l.action)
    )
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-teal-600" />
              <span>Fine-Grained Role Permissions Matrix (5 Roles × 15 Modules)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Least-privilege permissions enforced across UI guards, DataContext mutations, and Firestore security rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STAFF_ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRole(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selectedRole === r
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {!canManagePermissions && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Read-only permission view. Only active Clinic Admins can alter role permissions.
            </span>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-4">Clinic Module</th>
                {PERMISSION_ACTIONS.map((act) => (
                  <th key={act} className="py-2.5 px-3 text-center">
                    {act}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {CLINIC_MODULES.map((mod) => (
                <tr key={mod.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                    {mod.label}
                  </td>
                  {PERMISSION_ACTIONS.map((act) => {
                    const supported = mod.supportedActions.includes(act);
                    if (!supported) {
                      return (
                        <td key={act} className="py-2.5 px-3 text-center text-slate-300 dark:text-slate-700">
                          —
                        </td>
                      );
                    }
                    const checked = Boolean(draftModules[mod.id]?.[act]);
                    const locked = isLockedAdminCell(mod.id, act);
                    return (
                      <td key={act} className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canManagePermissions || locked}
                          onChange={() => handleToggle(mod.id, act)}
                          aria-label={`${selectedRole} ${mod.label} ${act}`}
                          title={
                            locked
                              ? 'Protected Admin recovery permission'
                              : `${selectedRole}: ${mod.label}.${act}`
                          }
                          className="w-4 h-4 text-teal-600 rounded border-slate-300 dark:border-slate-700 focus:ring-teal-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManagePermissions && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="text-xs text-slate-500">
              {pendingDiffs.length > 0 ? (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {pendingDiffs.length} unsaved change(s) for {selectedRole}
                </span>
              ) : (
                <span>No pending edits for {selectedRole}</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Load Least-Privilege Defaults</span>
              </button>

              <button
                type="button"
                disabled={pendingDiffs.length === 0}
                onClick={() => setShowConfirmModal(true)}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Review & Save Permissions</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Permission Change History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-teal-600" />
          <span>Permission & Role Change History</span>
        </h4>
        {permissionHistory.length === 0 ? (
          <p className="text-xs text-slate-400">No role or permission changes logged yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {permissionHistory.map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                      {item.action}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.userName}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1">{item.details}</p>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                  {item.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation & Reauthentication Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCommitChanges}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirm RBAC Policy Change ({selectedRole})
                </h4>
                <p className="text-[11px] text-slate-500">
                  Every permission toggle is permanently recorded in the clinic audit trail.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 max-h-36 overflow-y-auto space-y-1 font-mono text-[11px]">
              {pendingDiffs.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Change Justification *
              </label>
              <input
                type="text"
                required
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="e.g. Grant pharmacy export access per audit policy"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            {isPasswordProvider && (
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Admin Password (Reauthentication Required) *
                </label>
                <input
                  type="password"
                  required
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Confirm your Admin password"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Verifying & Saving...' : 'Confirm & Apply'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
