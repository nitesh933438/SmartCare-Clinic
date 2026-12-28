import React from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle2, X, ShieldAlert } from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';

interface NetworkStatusPillProps {
  isDemoMode?: boolean;
  compact?: boolean;
}

export const NetworkStatusPill: React.FC<NetworkStatusPillProps> = ({
  isDemoMode = false,
  compact = false,
}) => {
  const { isOffline, firebaseStatus, recheckConnection } = useNetwork();

  if (isDemoMode) {
    return (
      <div
        className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0"
        title="Local Demo Sandbox — No access to live Firestore records"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block shrink-0" />
        <span>{compact ? 'Demo' : 'Demo Sandbox (Local Only)'}</span>
      </div>
    );
  }

  if (isOffline) {
    return (
      <button
        type="button"
        onClick={() => void recheckConnection()}
        className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
        title="Offline — Click to retry Firebase connection"
        role="status"
        aria-live="polite"
      >
        <WifiOff className="w-3 h-3 shrink-0" />
        <span>Offline</span>
      </button>
    );
  }

  if (firebaseStatus === 'checking') {
    return (
      <div
        className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
        role="status"
        aria-live="polite"
      >
        <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
        <span>Checking...</span>
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-800 dark:text-teal-300 whitespace-nowrap shrink-0"
      title="Online — Live Firebase connection verified"
      role="status"
      aria-live="polite"
    >
      <Wifi className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
      <span>Online</span>
    </div>
  );
};

interface NetworkStatusBannerProps {
  isDemoMode?: boolean;
}

export const NetworkStatusBanner: React.FC<NetworkStatusBannerProps> = ({ isDemoMode = false }) => {
  const {
    isOffline,
    firebaseStatus,
    justRestored,
    lastNetworkError,
    dismissRestoredToast,
    recheckConnection,
  } = useNetwork();

  if (isDemoMode) return null;

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="assertive"
          className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-200 shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Offline Mode — Live clinic &amp; patient actions disabled
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300/90 mt-0.5">
                Live patient records, prescriptions, consultations, and billing writes require an active internet connection.
                {lastNetworkError ? ` (${lastNetworkError})` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void recheckConnection()}
            disabled={firebaseStatus === 'checking'}
            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 self-start sm:self-center shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${firebaseStatus === 'checking' ? 'animate-spin' : ''}`} />
            <span>{firebaseStatus === 'checking' ? 'Checking...' : 'Retry Connection'}</span>
          </button>
        </div>
      )}

      {justRestored && !isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-4 left-4 sm:left-auto right-4 z-50 sm:max-w-sm bg-slate-900 dark:bg-teal-700 text-white border border-teal-500/40 rounded-xl px-4 py-3 shadow-xl flex items-center gap-3 text-xs animate-in fade-in slide-in-from-bottom-2"
        >
          <CheckCircle2 className="w-4 h-4 text-teal-400 dark:text-white shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Connection restored</p>
            <p className="text-[11px] text-slate-300 dark:text-teal-100">
              Live Firebase sync and clinic actions are back online.
            </p>
          </div>
          <button
            type="button"
            onClick={dismissRestoredToast}
            className="p-1 rounded text-slate-300 hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
