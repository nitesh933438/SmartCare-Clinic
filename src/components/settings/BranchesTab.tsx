/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ClinicBranch } from '../../types/clinic';
import { SUPPORTED_TIMEZONES } from '../../lib/clinicFormatting';
import {
  Building2,
  Plus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Phone,
  MapPin,
  X,
  Database,
  RefreshCw,
} from 'lucide-react';

export const BranchesTab: React.FC = () => {
  const { currentUser } = useAuth();
  const { branches, saveBranches, logAccessDenied, getBranchMigrationPreview } = useData();
  const [previewTick, setPreviewTick] = useState(0);
  const migrationPreview = React.useMemo(() => {
    void previewTick;
    return getBranchMigrationPreview();
  }, [getBranchMigrationPreview, previewTick]);

  const isAdmin = currentUser?.role === 'Admin';
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingBranch, setEditingBranch] = useState<ClinicBranch | null>(null);
  const [showModal, setShowModal] = useState(false);

  const openNewBranch = () => {
    setError(null);
    setEditingBranch({
      id: `branch-${Date.now()}`,
      code: `BR-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      address: '',
      phone: '',
      email: '',
      timezone: 'Asia/Kolkata',
      openingHours: '08:00 AM',
      closingHours: '08:00 PM',
      active: true,
      isDefault: false,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setShowModal(true);
  };

  const openEditBranch = (branch: ClinicBranch) => {
    setError(null);
    setEditingBranch({ ...branch });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      await logAccessDenied('settings', 'manage', 'clinicSettings/branches');
      setError('Only Clinic Admins can manage clinic branches.');
      return;
    }
    if (!editingBranch) return;

    if (!editingBranch.name.trim() || !editingBranch.code.trim()) {
      setError('Branch name and short code are required.');
      return;
    }

    const trimmedCode = editingBranch.code.trim().toUpperCase();
    const duplicateCode = branches.some(
      (b: ClinicBranch) => b.code.toUpperCase() === trimmedCode && b.id !== editingBranch.id
    );
    if (duplicateCode) {
      setError(`Branch code "${trimmedCode}" already exists. Please use a unique code.`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated: ClinicBranch = {
        ...editingBranch,
        name: editingBranch.name.trim(),
        code: trimmedCode,
        address: editingBranch.address.trim(),
        phone: editingBranch.phone.trim(),
        email: editingBranch.email.trim(),
        updatedAt: new Date().toISOString().slice(0, 10),
      };

      const exists = branches.some((b: ClinicBranch) => b.id === updated.id);
      let nextBranches: ClinicBranch[] = exists
        ? branches.map((b: ClinicBranch) => (b.id === updated.id ? updated : b))
        : [...branches, updated];

      // If marked as default, unset others
      if (updated.isDefault) {
        nextBranches = nextBranches.map((b: ClinicBranch) => ({
          ...b,
          isDefault: b.id === updated.id,
        }));
      }

      await saveBranches(nextBranches);
      setShowModal(false);
      setEditingBranch(null);
      setSuccess(`Successfully saved branch profile for ${updated.name}.`);
      setTimeout(() => setSuccess(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to save branch profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-teal-600" />
            Clinic Branches &amp; Multi-Unit Network
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage outpatient branches, contact details, operating hours, timezones, and operational status.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={openNewBranch}
            className="flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            Add Clinic Branch
          </button>
        )}
      </div>

      {success && (
        <div className="flex items-center gap-2.5 p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Branches Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {branches.map((branch: ClinicBranch) => (
          <div
            key={branch.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4 relative overflow-hidden"
          >
            {branch.isDefault && (
              <div className="absolute top-0 right-0 bg-teal-600 text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl tracking-wider uppercase">
                Primary Branch
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {branch.code}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        branch.active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {branch.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                    {branch.name}
                  </h3>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{branch.address || 'Address not configured'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{branch.phone || 'Phone not set'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {branch.openingHours} – {branch.closingHours} ({branch.timezone})
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-[11px] text-slate-400">ID: {branch.id}</span>
              {isAdmin && (
                <button
                  onClick={() => openEditBranch(branch)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950 dark:hover:text-teal-300 font-medium transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Branch
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Phase 33 Read-Only Safe Migration Preview */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-teal-600" />
              Branch Data Compatibility &amp; Safe Migration Preview (Read-Only)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Non-destructive audit of records containing explicit branch tags vs legacy default-branch resolution. No documents are altered automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreviewTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Inspection</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <div className="text-[11px] text-slate-500">Total Records Inspected</div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {migrationPreview.totalRecordsChecked}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Explicitly Branch-Tagged</div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-200">
              {migrationPreview.recordsWithBranchId}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70">
            <div className="text-[11px] text-amber-700 dark:text-amber-300">Legacy Fallback (Default Branch)</div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-800 dark:text-amber-200">
              {migrationPreview.recordsMissingBranchId}
            </div>
          </div>
        </div>

        {migrationPreview.warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
            {migrationPreview.warnings.map((w, idx) => (
              <div key={idx}>{w}</div>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 px-3 font-semibold">Collection</th>
                <th className="py-2 px-3 font-semibold text-right">Total</th>
                <th className="py-2 px-3 font-semibold text-right">Tagged</th>
                <th className="py-2 px-3 font-semibold text-right">Legacy Missing</th>
                <th className="py-2 px-3 font-semibold">Fallback Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {Object.entries(migrationPreview.breakdown).map(([col, stats]) => (
                <tr key={col}>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-800 dark:text-slate-200">{col}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{stats.total}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{stats.hasBranch}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">{stats.missingBranch}</td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{stats.defaultBranchTarget}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Add Modal */}
      {showModal && editingBranch && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-600" />
                {branches.some((b: ClinicBranch) => b.id === editingBranch.id)
                  ? 'Edit Clinic Branch Profile'
                  : 'Add New Clinic Branch'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Branch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingBranch.name}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, name: e.target.value })
                    }
                    placeholder="e.g. South Extension OPD"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Short Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingBranch.code}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, code: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. SOUTH"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono focus:outline-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Physical Address
                </label>
                <textarea
                  rows={2}
                  value={editingBranch.address}
                  onChange={(e) =>
                    setEditingBranch({ ...editingBranch, address: e.target.value })
                  }
                  placeholder="Full street address and landmark"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={editingBranch.phone}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, phone: e.target.value })
                    }
                    placeholder="+91 11 ..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editingBranch.email}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, email: e.target.value })
                    }
                    placeholder="branch@smartcare.com"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Opening Time
                  </label>
                  <input
                    type="text"
                    value={editingBranch.openingHours}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, openingHours: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Closing Time
                  </label>
                  <input
                    type="text"
                    value={editingBranch.closingHours}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, closingHours: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Timezone
                  </label>
                  <select
                    value={editingBranch.timezone}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, timezone: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-teal-600"
                  >
                    {SUPPORTED_TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={editingBranch.active}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, active: e.target.checked })
                    }
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
                  />
                  Active Branch (Operational)
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBranch.isDefault)}
                    onChange={(e) =>
                      setEditingBranch({ ...editingBranch, isDefault: e.target.checked })
                    }
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
                  />
                  Primary Default Branch
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition-all disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
