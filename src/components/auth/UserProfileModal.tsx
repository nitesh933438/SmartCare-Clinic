import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PreferencesTab } from '../settings/PreferencesTab';
import {
  X,
  User,
  ShieldCheck,
  Building,
  Clock,
  LogOut,
  CheckCircle2,
  KeyRound,
  ExternalLink,
  Lock,
  Loader2,
  AlertCircle,
  Sliders,
} from 'lucide-react';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuditLogs?: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  onOpenAuditLogs,
}) => {
  const {
    currentUser,
    firebaseUser,
    sessionStatus,
    lastSensitiveReauthAt,
    reauthenticateSession,
    logout,
    switchUser,
    demoUsers,
  } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'profile' | 'preferences'>('profile');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthLoading, setReauthLoading] = useState(false);
  const [reauthMsg, setReauthMsg] = useState<string | null>(null);
  const [reauthErr, setReauthErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !currentUser) return null;

  const isPasswordProvider =
    firebaseUser && firebaseUser.providerData[0]?.providerId === 'password';

  const handleReauth = async () => {
    setReauthErr(null);
    setReauthMsg(null);
    setReauthLoading(true);
    try {
      await reauthenticateSession(reauthPassword || undefined);
      setReauthPassword('');
      setReauthMsg('Session re-authenticated and verified for sensitive operations.');
    } catch (err: any) {
      setReauthErr(err?.message || 'Reauthentication failed.');
    } finally {
      setReauthLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.topbar.profile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {t.topbar.profile}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div
          role="tablist"
          aria-label={t.topbar.profile}
          className="px-6 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-slate-50/60 dark:bg-slate-800/30"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile &amp; Session</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preferences'}
            onClick={() => setActiveTab('preferences')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'preferences'
                ? 'bg-slate-900 text-white dark:bg-teal-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Personal Preferences &amp; Alerts</span>
          </button>
        </div>

        {/* Modal Body */}
        {activeTab === 'preferences' ? (
          <div className="p-5 max-h-[70vh] overflow-y-auto">
            <PreferencesTab compact />
          </div>
        ) : (
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Top Profile Snapshot */}
          <div className="flex items-center gap-4">
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                loading="lazy"
                decoding="async"
                className="w-16 h-16 rounded-full object-cover border-2 border-teal-500 shadow-sm"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-slate-900 dark:bg-teal-600 text-white font-bold text-xl flex items-center justify-center shadow-xs">
                {currentUser.name.charAt(0)}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {currentUser.name}
                </h4>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  {currentUser.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {currentUser.email}
              </p>
              <div className="inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                {currentUser.role}
              </div>
            </div>
          </div>

          {/* Details Table */}
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200 dark:border-slate-700/80 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5" /> Department:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {currentUser.department}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Clinic Terminal:
              </span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {currentUser.clinicId}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Session Security:
              </span>
              <span className="font-medium text-teal-600 dark:text-teal-400">
                {firebaseUser
                  ? `${firebaseUser.providerData[0]?.providerId || 'firebase'} (${sessionStatus})`
                  : 'Preview Terminal'}
              </span>
            </div>

            {lastSensitiveReauthAt && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Re-authenticated:
                </span>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {new Date(lastSensitiveReauthAt).toLocaleTimeString()}
                </span>
              </div>
            )}
          </div>

          {/* Live Firebase Session Security vs Demo Mode Switcher */}
          {firebaseUser ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Role Locked to Verified Firestore Profile</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Client-side role switching is disabled during live Firebase sessions. Only authorized Admins can modify staff roles.
                  </p>
                </div>
              </div>

              {isPasswordProvider && (
                <input
                  type="password"
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Enter password to verify identity"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              )}

              {reauthErr && (
                <div className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{reauthErr}</span>
                </div>
              )}

              {reauthMsg && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{reauthMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleReauth}
                disabled={reauthLoading}
                className="w-full py-1.5 px-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {reauthLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Re-authenticate Session</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
                {t.topbar.switchRole} (Preview Mode):
              </span>
              <div className="grid grid-cols-2 gap-2">
                {demoUsers.map((u) => {
                  const isSelected = currentUser.email === u.email || currentUser.id === u.id;
                  return (
                    <button
                      key={u.id}
                      onClick={() => {
                        switchUser(u.id);
                      }}
                      className={`text-left p-2 rounded-lg border text-xs transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600 shadow-xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <div className="font-semibold truncate">{u.name}</div>
                      <div className={`text-[10px] truncate ${isSelected ? 'text-teal-200' : 'text-slate-500'}`}>
                        {u.role}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          {onOpenAuditLogs && (
            <button
              onClick={() => {
                onClose();
                onOpenAuditLogs();
              }}
              className="text-xs text-slate-600 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 font-medium flex items-center gap-1 cursor-pointer"
            >
              <span>View Audit Logs</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={() => {
              onClose();
              logout();
            }}
            className="ml-auto px-4 py-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.topbar.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
