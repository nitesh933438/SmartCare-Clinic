import React from 'react';
import { WifiOff, ShieldCheck, RefreshCw, LogOut } from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';

interface OfflineScreenProps {
  title?: string;
  subtitle?: string;
  onRetry?: () => void;
  onSignOut?: () => void;
}

export const OfflineScreen: React.FC<OfflineScreenProps> = ({
  title = 'Internet Connection Required for Live Records',
  subtitle = 'SmartCare Clinic cannot load or save live patient records, prescriptions, consultations, or billing transactions while offline.',
  onRetry,
  onSignOut,
}) => {
  const { firebaseStatus, recheckConnection } = useNetwork();

  const handleRetry = () => {
    void recheckConnection().then((ok) => {
      if (ok && onRetry) onRetry();
    });
  };

  return (
    <div
      role="region"
      aria-label="Offline safety notice"
      className="max-w-lg mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-4"
    >
      <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
        <WifiOff className="w-6 h-6" />
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {subtitle}
        </p>
      </div>

      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
        <span>
          <strong>Healthcare Data Protection:</strong> To prevent stale diagnoses or shared-device exposure, sensitive patient data is never stored locally for offline editing.
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleRetry}
          disabled={firebaseStatus === 'checking'}
          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${firebaseStatus === 'checking' ? 'animate-spin' : ''}`} />
          <span>{firebaseStatus === 'checking' ? 'Checking...' : 'Check Connection'}</span>
        </button>

        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );
};
