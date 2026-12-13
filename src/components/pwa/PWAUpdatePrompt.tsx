import React from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';

export const PWAUpdatePrompt: React.FC = () => {
  const { updateAvailable, updatingApp, applyAppUpdate, dismissUpdatePrompt } = useNetwork();

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-50 sm:max-w-sm bg-slate-900 text-white border border-teal-500/40 rounded-xl p-4 shadow-2xl space-y-3 print:hidden"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-500/40 text-teal-300 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">
              New SmartCare Clinic version available
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
              Finish any active form, then refresh to load the latest application update safely.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissUpdatePrompt}
          className="p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Dismiss update notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={dismissUpdatePrompt}
          className="px-3 py-1.5 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => void applyAppUpdate()}
          disabled={updatingApp}
          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${updatingApp ? 'animate-spin' : ''}`} />
          <span>{updatingApp ? 'Updating...' : 'Refresh Now'}</span>
        </button>
      </div>
    </div>
  );
};
