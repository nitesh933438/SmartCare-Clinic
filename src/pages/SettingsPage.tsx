import React, { Suspense, lazy, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { NavModule } from '../components/layout/Sidebar';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton';
import { NetworkStatusPill } from '../components/pwa/NetworkStatusIndicator';
import { ModuleLoadingSkeleton } from '../components/pwa/ModuleLoadingSkeleton';

const ClinicProfileTab = lazy(() =>
  import('../components/settings/ClinicProfileTab').then((m) => ({
    default: m.ClinicProfileTab,
  }))
);
const DoctorsDepartmentsTab = lazy(() =>
  import('../components/settings/DoctorsDepartmentsTab').then((m) => ({
    default: m.DoctorsDepartmentsTab,
  }))
);
const PreferencesTab = lazy(() =>
  import('../components/settings/PreferencesTab').then((m) => ({
    default: m.PreferencesTab,
  }))
);
const NotificationCenterPanel = lazy(() =>
  import('../components/notifications/NotificationCenterModal').then((m) => ({
    default: m.NotificationCenterPanel,
  }))
);
const BackupRecoveryTab = lazy(() =>
  import('../components/settings/BackupRecoveryTab').then((m) => ({
    default: m.BackupRecoveryTab,
  }))
);
const BranchesTab = lazy(() =>
  import('../components/settings/BranchesTab').then((m) => ({
    default: m.BranchesTab,
  }))
);
const AutomationControlTab = lazy(() =>
  import('../components/settings/AutomationControlTab').then((m) => ({
    default: m.AutomationControlTab,
  }))
);
import {
  Building2,
  Stethoscope,
  Sliders,
  Bell,
  Database,
  Cloud,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

type SettingsTabId = 'profile' | 'branches' | 'clinical' | 'automation' | 'preferences' | 'notifications' | 'backup';

interface SettingsPageProps {
  onNavigate?: (module: NavModule) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onNavigate }) => {
  const { t, language } = useLanguage();
  const { currentUser } = useAuth();
  const { unreadNotificationsCount, clinicSettings } = useData();

  const isAdmin = currentUser?.role === 'Admin';
  const [activeTab, setActiveTab] = useState<SettingsTabId>('profile');

  const tabs: Array<{
    id: SettingsTabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    adminOnly?: boolean;
  }> = [
    {
      id: 'profile',
      label: t.phase11?.clinicProfileTab || 'Clinic Profile',
      icon: <Building2 className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'branches',
      label: language === 'hi' ? 'शाखाएं एवं इकाइयां' : 'Branches & Units',
      icon: <Building2 className="w-3.5 h-3.5 shrink-0" />,
      adminOnly: true,
    },
    {
      id: 'clinical',
      label: t.phase11?.doctorsDeptsTab || 'Doctors & Departments',
      icon: <Stethoscope className="w-3.5 h-3.5 shrink-0" />,
      adminOnly: true,
    },
    {
      id: 'automation',
      label: language === 'hi' ? 'ऑटोमेशन व नियंत्रण' : 'Automation & Controls',
      icon: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'preferences',
      label: t.phase11?.preferencesTab || 'App & Display Preferences',
      icon: <Sliders className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'notifications',
      label: t.phase11?.notificationsTab || 'Notification Center',
      icon: <Bell className="w-3.5 h-3.5 shrink-0" />,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
    },
    {
      id: 'backup',
      label: t.phase11?.backupTab || 'Backup & Recovery',
      icon: <Database className="w-3.5 h-3.5 shrink-0" />,
      adminOnly: true,
    },
  ];

  return (
    <div className="space-y-5 pb-12 max-w-6xl min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.nav.settings} &amp; Clinic Administration
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Clinic profile, automation controls, regional preferences, notification center, and verified backups
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <NetworkStatusPill />
          <PWAInstallButton variant="card" />
          <div className="inline-flex items-center gap-2 h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            <Cloud className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span className="font-mono">{clinicSettings.timezone}</span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="font-mono font-semibold">{clinicSettings.currency}</span>
          </div>
        </div>
      </div>

      {/* Firebase Live Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Cloud className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Firebase Spark Free-Tier Backend Connected
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3 h-3" />
                Live
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
              smartcare-clinic-eabc0 · asia-southeast1 · Safe App-Shell PWA (Zero PHI Offline Cache)
            </p>
          </div>
        </div>
      </div>

      {/* Responsive Tab Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto md:flex-wrap bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
        {tabs
          .filter((tab) => !tab.adminOnly || isAdmin)
          .map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-teal-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
      </div>

      {/* Active Tab Content */}
      <Suspense fallback={<ModuleLoadingSkeleton label="Loading settings panel..." />}>
        {activeTab === 'profile' && <ClinicProfileTab />}
        {activeTab === 'branches' && <BranchesTab />}
        {activeTab === 'clinical' && <DoctorsDepartmentsTab />}
        {activeTab === 'automation' && <AutomationControlTab onNavigate={onNavigate} />}
        {activeTab === 'preferences' && <PreferencesTab />}
        {activeTab === 'notifications' && <NotificationCenterPanel onNavigate={onNavigate} />}
        {activeTab === 'backup' && <BackupRecoveryTab />}
      </Suspense>
    </div>
  );
};
