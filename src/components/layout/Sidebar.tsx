import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  LayoutDashboard,
  Users,
  Calendar,
  Stethoscope,
  FileText,
  Pill,
  Package,
  Receipt,
  ShoppingBag,
  Truck,
  Wallet,
  BarChart3,
  UserCheck,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Activity,
  FlaskConical,
  Scan,
  Video,
  Share2,
  Scissors,
  Syringe,
  GraduationCap,
  FileCheck,
  FolderInput,
  ShieldAlert,
  HeartPulse,
  AlertOctagon,
  ClipboardCheck,
  ListTodo,
  Wrench,
  Recycle,
  Flame,
  ShieldPlus,
  ShieldCheck,
  Scale,
  ShoppingCart,
  Landmark,
  Briefcase,
  Server,
  TrendingUp,
  HardDriveDownload,
  HeartHandshake,
  BookOpenCheck,
  ArrowLeftRight,
  BellRing,
  Gauge,
  CalendarClock,
  Target,
  BookOpen,
  CircleDollarSign,
  Zap,
  Droplets,
  Search,
  Award,
  BadgeCheck,
  X,
} from 'lucide-react';

export type NavModule =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
  | 'patientPortal'
  | 'laboratory'
  | 'radiology'
  | 'telemedicine'
  | 'referrals'
  | 'carePlans'
  | 'procedures'
  | 'vaccinations'
  | 'pharmacy'
  | 'medicineInventory'
  | 'salesBilling'
  | 'purchases'
  | 'suppliers'
  | 'expenses'
  | 'reports'
  | 'businessIntelligence'
  | 'serviceQuality'
  | 'medicalCertificates'
  | 'externalRecords'
  | 'allergiesAdr'
  | 'chronicDisease'
  | 'clinicalSafety'
  | 'clinicalQa'
  | 'tasks'
  | 'maintenance'
  | 'biomedicalWaste'
  | 'emergencySafety'
  | 'infectionControl'
  | 'qualityManagement'
  | 'legalDocuments'
  | 'procurement'
  | 'financialOperations'
  | 'hrPayroll'
  | 'itInfrastructure'
  | 'staffRoles'
  | 'auditLogs'
  | 'securityOperations'
  | 'dataPrivacy'
  | 'businessContinuity'
  | 'crmEngagement'
  | 'clinicalKnowledgeBase'
  | 'patientSafetyIncidents'
  | 'clinicalHandovers'
  | 'patientSafetyAlerts'
  | 'clinicalQualityIndicators'
  | 'clinicalGovernance'
  | 'staffTraining'
  | 'staffCredentials'
  | 'staffScheduling'
  | 'staffPerformance'
  | 'staffWellness'
  | 'patientEducation'
  | 'financialAssistance'
  | 'insuranceClaims'
  | 'patientTransport'
  | 'emergencyCarts'
  | 'emergencyCoordination'
  | 'medicalGas'
  | 'medicalElectricalSafety'
  | 'waterSafety'
  | 'pilotApproval'
  | 'settings';

interface SidebarProps {
  currentModule: NavModule;
  onSelectModule: (module: NavModule) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavGroupItem {
  id: NavModule;
  label: string;
  icon: React.ElementType;
  badge?: number;
}

interface NavGroup {
  title: string;
  modules: NavGroupItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentModule,
  onSelectModule,
  collapsed,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const { lowStockMedicines, expiringMedicines, canPerform } = useData();

  const totalPharmacyAlerts = lowStockMedicines.length + expiringMedicines.length;
  const [searchFilter, setSearchFilter] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const navRef = useRef<HTMLElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);

  // Mobile drawer always displays full expanded labels even if desktop rail is collapsed
  const isCollapsedView = collapsed && !isMobileOpen;

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (!isMobileOpen || !onCloseMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const navGroups: Array<NavGroup & { key: string }> = useMemo(() => [
    {
      key: 'overview',
      title: t.shell.sidebarGroups.overview,
      modules: [
        { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { id: 'reports', label: t.nav.reports, icon: BarChart3 },
      ],
    },
    {
      key: 'patientCare',
      title: t.shell.sidebarGroups.patientCare,
      modules: [
        { id: 'patients', label: t.nav.patients, icon: Users },
        { id: 'appointments', label: t.nav.appointments, icon: Calendar },
        { id: 'consultations', label: t.nav.consultations, icon: Stethoscope },
        { id: 'prescriptions', label: t.nav.prescriptions, icon: FileText },
        { id: 'patientPortal', label: t.nav.patientPortal || 'Patient Portal', icon: UserCheck },
        { id: 'carePlans', label: t.nav.carePlans, icon: Activity },
        { id: 'procedures', label: t.nav.procedures, icon: Scissors },
        { id: 'vaccinations', label: t.nav.vaccinations, icon: Syringe },
        { id: 'medicalCertificates', label: t.nav.medicalCertificates, icon: FileCheck },
        { id: 'externalRecords', label: t.nav.externalRecords, icon: FolderInput },
        { id: 'allergiesAdr', label: t.nav.allergiesAdr, icon: ShieldAlert },
        { id: 'chronicDisease', label: t.nav.chronicDisease, icon: HeartPulse },
        { id: 'tasks', label: t.nav.tasks, icon: ListTodo },
        { id: 'crmEngagement', label: t.nav.crmEngagement, icon: HeartHandshake },
        { id: 'patientEducation', label: t.nav.patientEducation, icon: BookOpen },
        { id: 'clinicalHandovers', label: t.nav.clinicalHandovers, icon: ArrowLeftRight },
        { id: 'patientSafetyAlerts', label: t.nav.patientSafetyAlerts, icon: BellRing },
      ],
    },
    {
      key: 'diagnostics',
      title: t.shell.sidebarGroups.diagnostics,
      modules: [
        { id: 'laboratory', label: t.nav.laboratory, icon: FlaskConical },
        { id: 'radiology', label: t.nav.radiology, icon: Scan },
        { id: 'telemedicine', label: t.nav.telemedicine, icon: Video },
        { id: 'referrals', label: t.nav.referrals, icon: Share2 },
        { id: 'clinicalKnowledgeBase', label: t.nav.clinicalKnowledgeBase, icon: BookOpenCheck },
      ],
    },
    {
      key: 'pharmacyFinance',
      title: t.shell.sidebarGroups.pharmacyFinance,
      modules: [
        { id: 'pharmacy', label: t.nav.pharmacy, icon: Pill, badge: totalPharmacyAlerts },
        { id: 'medicineInventory', label: t.nav.medicineInventory, icon: Package },
        { id: 'salesBilling', label: t.nav.salesBilling, icon: Receipt },
        { id: 'purchases', label: t.nav.purchases, icon: ShoppingBag },
        { id: 'suppliers', label: t.nav.suppliers, icon: Truck },
        { id: 'expenses', label: t.nav.expenses, icon: Wallet },
        { id: 'financialOperations', label: t.nav.financialOperations, icon: Landmark },
        { id: 'financialAssistance', label: t.nav.financialAssistance, icon: CircleDollarSign },
        { id: 'insuranceClaims', label: t.nav.insuranceClaims, icon: ShieldCheck },
      ],
    },
    {
      key: 'clinicOperations',
      title: t.shell.sidebarGroups.clinicOperations,
      modules: [
        { id: 'staffRoles', label: t.nav.staffRoles, icon: UserCheck },
        { id: 'maintenance', label: t.nav.maintenance, icon: Wrench },
        { id: 'procurement', label: t.nav.procurement, icon: ShoppingCart },
        { id: 'staffTraining', label: t.nav.staffTraining, icon: GraduationCap },
        { id: 'staffCredentials', label: t.nav.staffCredentials, icon: BadgeCheck },
        { id: 'staffScheduling', label: t.nav.staffScheduling, icon: CalendarClock },
        { id: 'staffPerformance', label: t.nav.staffPerformance, icon: Target },
        { id: 'staffWellness', label: t.nav.staffWellness, icon: HeartPulse },
        { id: 'patientTransport', label: t.nav.patientTransport, icon: Truck },
      ],
    },
    {
      key: 'safetyEmergency',
      title: t.shell.sidebarGroups.safetyEmergency,
      modules: [
        { id: 'emergencySafety', label: t.nav.emergencySafety, icon: Flame },
        { id: 'emergencyCoordination', label: t.nav.emergencyCoordination || 'Emergency Coordination', icon: AlertOctagon },
        { id: 'emergencyCarts', label: t.nav.emergencyCarts || 'Emergency Carts', icon: Flame },
        { id: 'medicalGas', label: t.nav.medicalGas || 'Medical Gas', icon: Flame },
        { id: 'medicalElectricalSafety', label: t.nav.medicalElectricalSafety || 'Electrical Safety', icon: Zap },
        { id: 'waterSafety', label: t.nav.waterSafety || 'Water Safety', icon: Droplets },
        { id: 'infectionControl', label: t.nav.infectionControl, icon: ShieldPlus },
        { id: 'biomedicalWaste', label: t.nav.biomedicalWaste, icon: Recycle },
        { id: 'patientSafetyIncidents', label: t.nav.patientSafetyIncidents, icon: ShieldAlert },
      ],
    },
    {
      key: 'administration',
      title: t.shell.sidebarGroups.administration,
      modules: [
        { id: 'businessIntelligence', label: t.nav.businessIntelligence, icon: TrendingUp },
        { id: 'serviceQuality', label: t.nav.serviceQuality, icon: Award },
        { id: 'clinicalSafety', label: t.nav.clinicalSafety, icon: AlertOctagon },
        { id: 'clinicalQa', label: t.nav.clinicalQa, icon: ClipboardCheck },
        { id: 'qualityManagement', label: t.nav.qualityManagement, icon: ShieldCheck },
        { id: 'legalDocuments', label: t.nav.legalDocuments, icon: Scale },
        { id: 'hrPayroll', label: t.nav.hrPayroll, icon: Briefcase },
        { id: 'itInfrastructure', label: t.nav.itInfrastructure, icon: Server },
        { id: 'auditLogs', label: t.nav.auditLogs, icon: History },
        { id: 'securityOperations', label: t.nav.securityOperations, icon: ShieldAlert },
        { id: 'dataPrivacy', label: t.nav.dataPrivacy, icon: ShieldCheck },
        { id: 'businessContinuity', label: t.nav.businessContinuity, icon: HardDriveDownload },
        { id: 'clinicalQualityIndicators', label: t.nav.clinicalQualityIndicators, icon: Gauge },
        { id: 'clinicalGovernance', label: t.nav.clinicalGovernance, icon: FileCheck },
        { id: 'pilotApproval', label: t.nav.pilotApproval, icon: ClipboardCheck },
        { id: 'settings', label: t.nav.settings, icon: Settings },
      ],
    },
  ], [t, totalPharmacyAlerts]);

  // Auto-expand the group containing the active module when navigation changes
  const activeGroupKey = useMemo(
    () => navGroups.find((g) => g.modules.some((m) => m.id === currentModule))?.key,
    [navGroups, currentModule]
  );
  useEffect(() => {
    if (activeGroupKey) {
      setCollapsedGroups((prev) => (prev[activeGroupKey] ? { ...prev, [activeGroupKey]: false } : prev));
    }
    const timer = window.setTimeout(() => {
      activeItemRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [currentModule, activeGroupKey, isMobileOpen]);

  const handleItemClick = (id: NavModule) => {
    onSelectModule(id);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden print:hidden"
        />
      )}

      {/* Sidebar container (desktop workspace width contract: collapsed ? 'w-20' : 'w-72') */}
      <aside
        aria-label={t.shell.primaryNavigation}
        className={`fixed top-0 left-0 h-[100dvh] max-h-[100dvh] z-50 lg:z-30 flex flex-col bg-slate-900 text-slate-300 border-r border-slate-800 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-[width,transform] duration-300 ease-in-out print:hidden ${
          isCollapsedView ? 'w-[min(18rem,85vw)] lg:w-20' : 'w-[min(18rem,85vw)] lg:w-72'
        } ${
          isMobileOpen ? 'translate-x-0 shadow-2xl lg:shadow-none' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand header (locked h-16 to align cleanly with Topbar bottom border) */}
        <div
          className={`h-16 flex items-center border-b border-slate-800/80 shrink-0 ${
            isCollapsedView ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-3 overflow-hidden min-w-0">
            <button
              type="button"
              onClick={isCollapsedView ? onToggleCollapse : undefined}
              title={isCollapsedView ? t.shell.expandSidebar : t.appName}
              aria-label={isCollapsedView ? t.shell.expandSidebar : t.appName}
              className={`w-9 h-9 rounded-lg bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0 ${
                isCollapsedView ? 'cursor-pointer hover:bg-teal-500/30 transition-colors' : 'cursor-default'
              }`}
            >
              <Activity className="w-5 h-5" />
            </button>
            {!isCollapsedView && (
              <div className="truncate min-w-0">
                <span className="font-bold text-base text-white tracking-tight block truncate leading-tight">
                  {t.appName}
                </span>
                <span className="text-[10px] text-teal-400 font-medium tracking-wide uppercase block truncate">
                  {t.shell.enterpriseClinic}
                </span>
              </div>
            )}
          </div>

          {!isCollapsedView && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={t.shell.collapseSidebar}
              title={t.shell.collapseSidebar}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={t.shell.closeMenu}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Dedicated expand button row on collapsed desktop rail */}
        {isCollapsedView && (
          <div className="hidden lg:flex justify-center py-2 border-b border-slate-800/60 shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={t.shell.expandSidebar}
              title={t.shell.expandSidebar}
              className="inline-flex items-center justify-center w-10 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Sidebar module filter when expanded */}
        {!isCollapsedView && (
          <div className="p-3 border-b border-slate-800/60 bg-slate-950/40 shrink-0">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
              <input
                type="text"
                aria-label={t.shell.filterModulesLabel}
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder={t.shell.filterModulesPlaceholder}
                className="w-full h-9 pl-8 pr-8 bg-slate-900 border border-slate-700/80 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-teal-500 transition-colors"
              />
              {searchFilter && (
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  aria-label={t.shell.clearFilter}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Navigation list with groups (independent contained scrolling) */}
        <nav
          ref={navRef}
          aria-label={t.shell.primaryNavigation}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scroll overscroll-contain py-3 space-y-4 ${
            isCollapsedView ? 'px-2' : 'px-3'
          }`}
        >
          {navGroups.map((group) => {
            const trimmedFilter = searchFilter.trim().toLowerCase();
            const authorizedModules = group.modules.filter(
              (item) =>
                canPerform(item.id, 'view') &&
                (!trimmedFilter ||
                  item.label.toLowerCase().includes(trimmedFilter))
            );

            if (authorizedModules.length === 0) return null;

            // Always show matching groups when searching
            const isGroupCollapsed = !trimmedFilter && Boolean(collapsedGroups[group.key]);

            return (
              <div key={group.key} className="space-y-1">
                {!isCollapsedView && (
                  <button
                    type="button"
                    aria-expanded={!isGroupCollapsed}
                    onClick={() => toggleGroup(group.key)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{group.title}</span>
                    {isGroupCollapsed ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                )}

                {(isCollapsedView || !isGroupCollapsed) && (
                  <div className="space-y-0.5">
                    {authorizedModules.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentModule === item.id;

                      return (
                        <button
                          key={item.id}
                          ref={isActive ? activeItemRef : undefined}
                          type="button"
                          onClick={() => handleItemClick(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                          title={isCollapsedView ? item.label : undefined}
                          aria-label={isCollapsedView ? item.label : undefined}
                          className={`w-full flex items-center min-h-[40px] lg:min-h-[38px] rounded-lg text-xs font-medium transition-colors group relative cursor-pointer ${
                            isCollapsedView ? 'justify-center px-0' : 'gap-3 px-3 py-2'
                          } ${
                            isActive
                              ? 'bg-teal-600 text-white shadow-xs font-semibold'
                              : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                            }`}
                          />
                          {!isCollapsedView && (
                            <span className="truncate flex-1 text-left">{item.label}</span>
                          )}
                          {!isCollapsedView && item.badge && item.badge > 0 ? (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-mono font-medium shrink-0 ${
                                isActive
                                  ? 'bg-teal-800 text-teal-100'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                          {isCollapsedView && item.badge && item.badge > 0 ? (
                            <span
                              className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-bold font-mono tabular-nums flex items-center justify-center"
                              aria-hidden="true"
                            >
                              {item.badge > 9 ? '9+' : item.badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Clinic badge footer */}
        {!isCollapsedView && (
          <div className="p-3 m-2 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[11px] shrink-0">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-teal-400 inline-block shrink-0" />
                <span className="truncate">{t.shell.enterpriseSecurity}</span>
              </span>
              <span className="text-[10px] text-slate-400 shrink-0 ml-2">{currentUser?.role || 'Staff'}</span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {currentUser?.name || 'Clinic Staff'}
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
