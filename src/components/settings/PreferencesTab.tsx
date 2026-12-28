import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useTheme } from '../../context/ThemeContext';
import {
  AppPreferences,
  ClinicDateFormat,
  ClinicModuleId,
  ClinicTimeFormat,
  CurrencyDisplayMode,
  NumberFormatLocale,
} from '../../types/clinic';
import {
  formatClinicCurrency,
  formatClinicDate,
  formatClinicTime,
} from '../../lib/clinicFormatting';
import { ROLE_ALLOWED_CATEGORIES } from '../../lib/notifications';
import {
  Sliders,
  Sun,
  Moon,
  Monitor,
  Bell,
  Check,
  CheckCircle2,
  AlertCircle,
  Eye,
} from 'lucide-react';

const DASHBOARD_MODULES: Array<{ id: ClinicModuleId; label: string }> = [
  { id: 'dashboard', label: 'Clinical Overview Dashboard' },
  { id: 'patients', label: 'Patients Directory' },
  { id: 'appointments', label: 'Appointments & OPD Queue' },
  { id: 'consultations', label: 'Consultations' },
  { id: 'laboratory', label: 'Laboratory & Diagnostics' },
  { id: 'radiology', label: 'Radiology & Imaging' },
  { id: 'pharmacy', label: 'Pharmacy POS' },
  { id: 'medicineInventory', label: 'Medicine Inventory' },
  { id: 'salesBilling', label: 'Sales & Billing' },
  { id: 'expenses', label: 'Clinic Expenses & Finance' },
  { id: 'reports', label: 'Reports & Analytics' },
];

export const PreferencesTab: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { currentUser } = useAuth();
  const { resolvedTheme } = useTheme();
  const {
    userPreferences,
    clinicSettings,
    updateUserPreferences,
    canPerform,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const roleAllowedCats = currentUser?.role
    ? ROLE_ALLOWED_CATEGORIES[currentUser.role]
    : ['appointments', 'admin'];

  const [prefs, setPrefs] = useState<AppPreferences>(userPreferences);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setPrefs(userPreferences);
  }, [userPreferences]);

  const permittedDashboards = DASHBOARD_MODULES.filter((m) => canPerform(m.id, 'view'));

  const handleSave = async (applyAsClinicDefault: boolean) => {
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await updateUserPreferences(prefs, applyAsClinicDefault);
      setSuccess(
        applyAsClinicDefault
          ? 'Saved your preferences and updated clinic-wide defaults.'
          : 'Saved your personal display and notification preferences.'
      );
      setTimeout(() => setSuccess(null), 3500);
    } catch (err: any) {
      setError(err?.message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const sampleNow = new Date();
  const previewDate = formatClinicDate(sampleNow, {
    timezone: clinicSettings.timezone,
    dateFormat: prefs.dateFormat,
  });
  const previewTime = formatClinicTime(sampleNow, {
    timezone: clinicSettings.timezone,
    timeFormat: prefs.timeFormat,
  });
  const previewCurrency = formatClinicCurrency(12450.5, {
    currency: clinicSettings.currency,
    currencyDisplay: prefs.currencyDisplay,
    numberFormat: prefs.numberFormat,
  });

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Language, Theme & Formatting */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Sliders className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Regional Display, Formatting &amp; Workspace Preferences
          </h3>
        </div>

        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4 text-xs`}>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Preferred Language
            </label>
            <select
              value={prefs.defaultLanguage}
              onChange={(e) =>
                setPrefs({ ...prefs, defaultLanguage: e.target.value as 'en' | 'hi' })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="en">English (Clinical Standard)</option>
              <option value="hi">हिंदी (Hindi Regional)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Theme Mode
            </label>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Theme mode">
              <button
                type="button"
                role="radio"
                aria-checked={prefs.defaultTheme === 'light'}
                onClick={() => setPrefs({ ...prefs, defaultTheme: 'light' })}
                className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  prefs.defaultTheme === 'light'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>Light</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={prefs.defaultTheme === 'dark'}
                onClick={() => setPrefs({ ...prefs, defaultTheme: 'dark' })}
                className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  prefs.defaultTheme === 'dark'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={prefs.defaultTheme === 'system'}
                onClick={() => setPrefs({ ...prefs, defaultTheme: 'system' })}
                className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  prefs.defaultTheme === 'system'
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span>System</span>
              </button>
            </div>
            {prefs.defaultTheme === 'system' && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Follows device setting (currently {resolvedTheme === 'dark' ? 'Dark' : 'Light'}).
              </p>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Date Format
            </label>
            <select
              value={prefs.dateFormat}
              onChange={(e) =>
                setPrefs({ ...prefs, dateFormat: e.target.value as ClinicDateFormat })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            >
              <option value="DD MMM YYYY">DD MMM YYYY (07 Mar 2026)</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY (07/03/2026)</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY (03/07/2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (2026-03-07)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Time Format
            </label>
            <select
              value={prefs.timeFormat}
              onChange={(e) =>
                setPrefs({ ...prefs, timeFormat: e.target.value as ClinicTimeFormat })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="12h">12-Hour (02:30 PM)</option>
              <option value="24h">24-Hour (14:30)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Currency Display
            </label>
            <select
              value={prefs.currencyDisplay}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  currencyDisplay: e.target.value as CurrencyDisplayMode,
                })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="symbol">Symbol (₹12,450.50)</option>
              <option value="code">ISO Code (INR 12,450.50)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Number Grouping
            </label>
            <select
              value={prefs.numberFormat}
              onChange={(e) =>
                setPrefs({ ...prefs, numberFormat: e.target.value as NumberFormatLocale })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="en-IN">Indian Grouping (1,00,000.00)</option>
              <option value="en-US">International (100,000.00)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Default Landing Workspace
            </label>
            <select
              value={prefs.defaultDashboard}
              onChange={(e) =>
                setPrefs({ ...prefs, defaultDashboard: e.target.value as ClinicModuleId })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {permittedDashboards.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Default Table Page Size
            </label>
            <select
              value={prefs.tablePageSize}
              onChange={(e) =>
                setPrefs({
                  ...prefs,
                  tablePageSize: Number(e.target.value) as 10 | 15 | 25 | 50,
                })
              }
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            >
              <option value={10}>10 rows per page</option>
              <option value={15}>15 rows per page</option>
              <option value={25}>25 rows per page</option>
              <option value={50}>50 rows per page</option>
            </select>
          </div>
        </div>

        {/* Live Sample Preview */}
        <div className="mt-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
            <Eye className="w-3.5 h-3.5 text-teal-600" />
            <span>Live Format Preview ({clinicSettings.timezone}):</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-900 dark:text-white">
            <span>Date: {previewDate}</span>
            <span>Time: {previewTime}</span>
            <span>Amount: {previewCurrency}</span>
          </div>
        </div>
      </div>

      {/* Personal Notification Preferences */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Bell className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            In-App Notification Preferences
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { key: 'appointments', label: 'Appointment & OPD Queue Alerts', cat: 'appointments' },
            { key: 'radiology', label: 'Radiology & Imaging Alerts', cat: 'radiology' },
            { key: 'inventory', label: 'Pharmacy Stock & Expiry Alerts', cat: 'inventory' },
            { key: 'finance', label: 'Invoices & Supplier Payables', cat: 'finance' },
            { key: 'approvals', label: 'Staff & Expense Approvals', cat: 'approvals' },
            { key: 'adminAlerts', label: 'Clinic Admin Broadcasts', cat: 'admin' },
            { key: 'clinicalQa', label: 'Clinical QA & Record Audits', cat: 'clinical_qa' },
            { key: 'tasks', label: 'Workflow Tasks & Escalations', cat: 'tasks' },
            { key: 'desktopBadge', label: 'Show Unread Count Badge in Topbar', cat: 'all' },
          ].map((item) => {
            const allowedByRole =
              item.cat === 'all' || isAdmin || roleAllowedCats.includes(item.cat as any);
            const checked =
              prefs.notificationPreferences[
                item.key as keyof AppPreferences['notificationPreferences']
              ];
            return (
              <label
                key={item.key}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border ${
                  allowedByRole
                    ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 cursor-pointer'
                    : 'bg-slate-50/40 dark:bg-slate-900 border-slate-200/60 dark:border-slate-800 opacity-55 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!allowedByRole}
                  checked={allowedByRole ? checked : false}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      notificationPreferences: {
                        ...prefs.notificationPreferences,
                        [item.key]: e.target.checked,
                      },
                    })
                  }
                  className="mt-0.5 rounded border-slate-300 text-teal-600"
                />
                <div>
                  <span className="font-medium text-slate-800 dark:text-slate-200 block">
                    {item.label}
                  </span>
                  {!allowedByRole && (
                    <span className="text-[10px] text-slate-400">
                      Not permitted for {currentUser?.role} role
                    </span>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave(false)}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Personal Preferences'}</span>
        </button>

        {isAdmin && !compact && (
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="px-4 py-2 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            Save &amp; Set as Clinic-Wide Default
          </button>
        )}
      </div>
    </div>
  );
};
