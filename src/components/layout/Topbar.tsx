import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useData } from '../../context/DataContext';
import { NavModule } from './Sidebar';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { NetworkStatusPill } from '../pwa/NetworkStatusIndicator';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Globe,
  Menu,
  LogOut,
  UserCheck,
  ChevronDown,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  Lock,
  Building2,
} from 'lucide-react';
import { canStaffAccessBranch } from '../../lib/branchIsolation';

interface TopbarProps {
  currentModule: NavModule;
  onSelectModule: (module: NavModule) => void;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  onOpenProfile?: () => void;
  onOpenNotificationCenter?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  currentModule,
  onSelectModule,
  onOpenMobileMenu,
  onOpenSearch,
  onOpenProfile,
  onOpenNotificationCenter,
}) => {
  const { currentUser, firebaseUser, sessionStatus, logout, switchUser, demoUsers } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const {
    visibleNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    isNotificationRead,
    userPreferences,
    clinicSettings,
    isDemoMode,
    isFirebaseLive,
    formatDateTime,
    canPerform,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
  } = useData();

  const accessibleBranches = branches.filter((b) => canStaffAccessBranch(currentUser, b.id));

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const showBadge = userPreferences.notificationPreferences.desktopBadge;

  // Close menus on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <header className="sticky top-0 z-20 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 transition-colors print:hidden">
      {/* Left zone: Mobile trigger & breadcrumb title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg shrink-0 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider hidden sm:inline shrink-0">
            SmartCare
          </span>
          <span className="text-xs text-slate-300 dark:text-slate-700 hidden sm:inline shrink-0">/</span>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
            {t.nav[currentModule] || currentModule}
          </h2>
        </div>

        {/* Environment mode (Demo Sandbox vs Live Firebase) + Network Status */}
        <NetworkStatusPill isDemoMode={isDemoMode || !firebaseUser} />
        {accessibleBranches.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs">
            <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            {accessibleBranches.length > 1 || currentUser?.role === 'Admin' ? (
              <select
                aria-label="Active clinic branch"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-hidden cursor-pointer max-w-44 truncate"
              >
                {accessibleBranches.map((b) => (
                  <option key={b.id} value={b.id} className="bg-white dark:bg-slate-900">
                    {b.code} · {b.name} {!b.active ? '(Inactive)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate max-w-40">
                {activeBranch?.code || 'MAIN'} · {activeBranch?.name || 'Main Clinic'}
              </span>
            )}
          </div>
        )}
        {!(isDemoMode || !firebaseUser) && (
          <div
            className={`hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border ${
              isFirebaseLive
                ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-200/80 dark:border-teal-800/80 text-teal-800 dark:text-teal-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
            title={`Active clinic timezone: ${activeBranch?.timezone || clinicSettings.timezone}`}
          >
            <span className="font-mono text-[10px]">{activeBranch?.timezone || clinicSettings.timezone}</span>
          </div>
        )}
      </div>

      {/* Center / Search zone */}
      <div className="flex-1 max-w-md hidden md:block">
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between px-3 py-1.5 bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs text-slate-500 dark:text-slate-400 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5" />
            <span className="truncate">{t.topbar.searchPlaceholder}</span>
          </div>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-400">
            /
          </kbd>
        </button>
      </div>

      {/* Right actions: install app, search mobile, language, theme, notifications, profile */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div className="hidden sm:inline-flex">
          <PWAInstallButton />
        </div>
        {/* Mobile search button */}
        <button
          onClick={onOpenSearch}
          className="md:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Language selector */}
        <div className="relative flex items-center">
          <Globe className="w-3.5 h-3.5 text-slate-500 mr-1" />
          <select
            aria-label="Language selector"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
          >
            <option value="en">EN</option>
            <option value="hi">हिंदी</option>
          </select>
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors"
          title={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            aria-haspopup="menu"
            aria-expanded={showNotifications}
            aria-label={t.topbar.notifications}
            className="relative p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {showBadge && unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center font-mono">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-1rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden z-50 animate-in fade-in zoom-in-95">
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
                <span className="font-semibold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                  {t.topbar.notificationsTitle}
                </span>
                {unreadNotificationsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllNotificationsRead()}
                    className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Mark all read ({unreadNotificationsCount})
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {visibleNotifications.slice(0, 8).map((notif) => {
                  const read = isNotificationRead(notif);
                  return (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => {
                        markNotificationRead(notif.id);
                        if (notif.actionModule && canPerform(notif.actionModule, 'view')) {
                          onSelectModule(notif.actionModule as NavModule);
                        }
                        setShowNotifications(false);
                      }}
                      className={`w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors block ${
                        read ? 'opacity-70' : 'bg-teal-50/25 dark:bg-teal-950/15'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          {!read && <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />}
                          {notif.title}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono uppercase whitespace-nowrap">
                          {notif.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {notif.message}
                      </p>
                      <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{formatDateTime(notif.createdAt)}</span>
                      </div>
                    </button>
                  );
                })}

                {visibleNotifications.length === 0 && (
                  <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                    <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-teal-500" />
                    <span>{t.topbar.noNotifications}</span>
                  </div>
                )}
              </div>

              <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between px-3">
                <span className="text-[10px] text-slate-400">
                  {visibleNotifications.length} role-scoped item(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    if (onOpenNotificationCenter) {
                      onOpenNotificationCenter();
                    } else if (canPerform('settings', 'view')) {
                      onSelectModule('settings');
                    }
                  }}
                  className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Notification Center &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            aria-haspopup="menu"
            aria-expanded={showProfileMenu}
            aria-label={t.topbar.profile}
            className="flex items-center gap-2 p-1 pl-2 pr-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-md bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center font-bold text-xs">
              {currentUser?.name.charAt(0) || 'U'}
            </div>
            <div className="hidden sm:block text-left max-w-28 truncate">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {currentUser?.name || 'Staff User'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {currentUser?.role || 'Doctor'}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-2 z-50 animate-in fade-in zoom-in-95">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {currentUser?.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser?.email}
                </p>
                <span className="inline-block mt-1 text-[10px] font-medium text-teal-700 dark:text-teal-300">
                  {currentUser?.department}
                </span>
              </div>

              {onOpenProfile && (
                <button
                  onClick={() => {
                    onOpenProfile();
                    setShowProfileMenu(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center gap-2 font-medium mb-1 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-teal-600" />
                  <span>{t.topbar.profile} &amp; Session</span>
                </button>
              )}

              {/* Role Switcher (strictly preview-only when no live Firebase user) */}
              {firebaseUser ? (
                <div className="px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                  <span>
                    Role locked to Firestore ({sessionStatus}).
                  </span>
                </div>
              ) : (
                <div className="py-1">
                  <span className="px-3 text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                    {t.topbar.switchRole} (Preview)
                  </span>
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        switchUser(u.id);
                        setShowProfileMenu(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 rounded-md text-xs flex items-center justify-between cursor-pointer ${
                        currentUser?.id === u.id
                          ? 'bg-slate-100 dark:bg-slate-800 text-teal-600 dark:text-teal-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="truncate">{u.role}</span>
                      {currentUser?.id === u.id && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 dark:border-slate-800 pt-1 mt-1">
                <button
                  onClick={() => {
                    logout();
                    setShowProfileMenu(false);
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-md text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.topbar.signOut}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
