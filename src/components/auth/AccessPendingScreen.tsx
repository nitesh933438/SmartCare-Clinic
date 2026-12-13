import React, { useState } from 'react';
import { isDemoSandboxEnabled, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useNetwork } from '../../context/NetworkContext';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';
import {
  Activity,
  Clock,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  LogOut,
  Sun,
  Moon,
  Globe,
  UserCheck,
  AlertTriangle,
  Lock,
} from 'lucide-react';

export const AccessPendingScreen: React.FC = () => {
  const { currentUser, staffProfile, firebaseUser, refreshProfile, logout, loginAsDemo, demoUsers } =
    useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isOffline } = useNetwork();

  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isSuspended =
    currentUser?.status === 'suspended' || currentUser?.status === 'rejected';

  const handleCheckStatus = async () => {
    setChecking(true);
    setStatusMessage(null);
    try {
      await refreshProfile();
      setChecking(false);
      setStatusMessage('Checked Firestore database. Status remains pending approval.');
    } catch {
      setChecking(false);
      setStatusMessage('Could not verify status. Please ensure your connection is active.');
    }
  };

  const handleUseDemo = async (email: string) => {
    const user = demoUsers.find((u) => u.email === email) || demoUsers[0];
    await loginAsDemo(user.email, user.role);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between text-slate-800 dark:text-slate-100 transition-colors">
      {/* Top utility bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-teal-600 flex items-center justify-center text-white shadow-xs">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-lg text-slate-900 dark:text-white tracking-tight">
              {t.appName}
            </span>
            <span className="hidden sm:inline-block ml-2 text-xs text-slate-500 dark:text-slate-400">
              {t.appTagline}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <NetworkStatusPill />
          <div className="relative inline-flex items-center">
            <Globe className="w-4 h-4 text-slate-500 mr-1.5" />
            <select
              aria-label="Language selector"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
              className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-2 py-1 text-slate-700 dark:text-slate-300 focus:outline-hidden focus:ring-1 focus:ring-teal-500 cursor-pointer"
            >
              <option value="en">English (EN)</option>
              <option value="hi">हिंदी (HI)</option>
            </select>
          </div>

          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            title={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </header>

      {/* Main card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 sm:p-8 relative overflow-hidden space-y-4">
          <NetworkStatusBanner />
          {/* Header icon badge */}
          <div className="flex flex-col items-center text-center">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${
                isSuspended
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isSuspended ? (
                <ShieldAlert className="w-8 h-8" />
              ) : (
                <Clock className="w-8 h-8 animate-pulse" />
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isSuspended ? t.auth.accountSuspendedTitle : t.auth.accessPendingTitle}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md">
              {isSuspended ? t.auth.accountSuspendedSubtitle : t.auth.accessPendingSubtitle}
            </p>
          </div>

          {/* User profile card */}
          <div className="mt-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-3">
              {currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  loading="lazy"
                  decoding="async"
                  className="w-12 h-12 rounded-full object-cover border-2 border-white dark:border-slate-700 shadow-xs"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-slate-800 dark:bg-teal-600 text-white font-bold text-base flex items-center justify-center">
                  {currentUser?.name?.charAt(0) || 'U'}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {currentUser?.name}
                  </h3>
                  <span
                    className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full ${
                      isSuspended
                        ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {currentUser?.status || 'pending'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {currentUser?.email}
                </p>
                <p className="text-[11px] text-teal-600 dark:text-teal-400 mt-0.5">
                  Requested Role: <strong className="font-semibold">{currentUser?.role}</strong>
                </p>
              </div>
            </div>

            {/* Firestore UID metadata */}
            <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <div className="flex justify-between">
                <span>Account UID:</span>
                <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300 truncate max-w-48">
                  {currentUser?.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Database:</span>
                <span className="font-mono text-[10px] text-slate-700 dark:text-slate-300">
                  smartcare-clinic-eabc0 (asia-southeast1)
                </span>
              </div>
            </div>
          </div>

          {/* Security policy explainer */}
          <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-lg text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
            <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              {isSuspended ? (
                <>
                  <strong>Account Access Revoked:</strong> This staff profile has been deactivated or rejected by Clinic Administration. Clinical records, billing, and inventory modules are blocked. Contact your Clinic Admin to request reactivation.
                </>
              ) : (
                <>
                  <strong>Zero-Trust Clinic Policy:</strong> To prevent unauthorized exposure of patient medical records, staff accounts remain pending until verified in Firestore by an active Clinic Admin.
                </>
              )}
            </p>
          </div>

          {statusMessage && (
            <div className="mt-3 p-2.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300 text-center animate-in fade-in">
              {statusMessage}
            </div>
          )}

          {/* Primary Action Buttons */}
          <div className="mt-6 space-y-2.5">
            <button
              onClick={handleCheckStatus}
              disabled={isOffline || checking}
              className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs sm:text-sm rounded-lg flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Querying Firestore...' : t.auth.checkStatusBtn}</span>
            </button>

            <button
              onClick={logout}
              className="w-full py-2 px-4 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-medium text-xs sm:text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.topbar.signOut}</span>
            </button>
          </div>

          {/* Reviewer / Evaluator Preview Access (hidden when suspended Firebase account is active or demo sandbox disabled) */}
          {isDemoSandboxEnabled() && !(firebaseUser && isSuspended) && (
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
              <span className="text-[11px] text-slate-400 block mb-2 font-medium">
                Reviewer / Demo Quick Access (signs out of pending session):
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {demoUsers.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => handleUseDemo(u.email)}
                    className="px-2.5 py-1 text-[11px] bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-600 dark:hover:text-teal-400 border border-slate-200 dark:border-slate-700 rounded-md transition-colors font-medium cursor-pointer"
                  >
                    {u.role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
        SmartCare Clinic · Electronic Health Records & Pharmacy Platform
      </footer>
    </div>
  );
};
