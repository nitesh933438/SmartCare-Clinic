import React, { useState } from 'react';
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

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const navGroups: NavGroup[] = [
    {
      title: 'Overview',
      modules: [
        { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { id: 'reports', label: t.nav.reports, icon: BarChart3 },
      ],
    },
    {
      title: 'Patient Care',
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
      title: 'Diagnostics',
      modules: [
        { id: 'laboratory', label: t.nav.laboratory, icon: FlaskConical },
        { id: 'radiology', label: t.nav.radiology, icon: Scan },
        { id: 'telemedicine', label: t.nav.telemedicine, icon: Video },
        { id: 'referrals', label: t.nav.referrals, icon: Share2 },
        { id: 'clinicalKnowledgeBase', label: t.nav.clinicalKnowledgeBase, icon: BookOpenCheck },
      ],
    },
    {
      title: 'Pharmacy & Finance',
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
      title: 'Clinic Operations',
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
      title: 'Safety & Emergency',
      modules: [
        { id: 'emergencySafety', label: t.nav.emergencySafety, icon: Flame },
        { id: 'emergencyCoordination', label: t.nav.emergencyCoordination || 'Emergency Coordination', icon: AlertOctagon },
        { id: 'emergencyCarts', label: 'Emergency Carts', icon: Flame },
        { id: 'medicalGas', label: t.nav.medicalGas || 'Medical Gas', icon: Flame },
        { id: 'medicalElectricalSafety', label: t.nav.medicalElectricalSafety || 'Electrical Safety', icon: Zap },
        { id: 'waterSafety', label: t.nav.waterSafety || 'Water Safety', icon: Droplets },
        { id: 'infectionControl', label: t.nav.infectionControl, icon: ShieldPlus },
        { id: 'biomedicalWaste', label: t.nav.biomedicalWaste, icon: Recycle },
        { id: 'patientSafetyIncidents', label: t.nav.patientSafetyIncidents, icon: ShieldAlert },
      ],
    },
    {
      title: 'Administration',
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
  ];

  const handleItemClick = (id: NavModule) => {
    onSelectModule(id);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 lg:z-30 flex flex-col bg-slate-900 text-slate-300 border-r border-slate-800 transition-all duration-300 ease-in-out ${
          collapsed ? 'w-20' : 'w-72'
        } ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <span className="font-bold text-base text-white tracking-tight block truncate">
                  {t.appName}
                </span>
                <span className="text-[10px] text-teal-400 font-medium tracking-wide uppercase">
                  Stage 2 Enterprise
                </span>
              </div>
            )}
          </div>

          <button
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Sidebar module filter when expanded */}
        {!collapsed && (
          <div className="p-3 border-b border-slate-800/60 bg-slate-950/40">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-500" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter modules..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700/80 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-teal-500 transition-colors"
              />
            </div>
          </div>
        )}

        {/* Navigation list with groups */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {navGroups.map((group) => {
            const authorizedModules = group.modules.filter(
              (item) =>
                canPerform(item.id, 'view') &&
                (!searchFilter ||
                  item.label.toLowerCase().includes(searchFilter.toLowerCase()))
            );

            if (authorizedModules.length === 0) return null;

            const isGroupCollapsed = collapsedGroups[group.title];

            return (
              <div key={group.title} className="space-y-1">
                {!collapsed && (
                  <button
                    onClick={() => toggleGroup(group.title)}
                    className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider hover:text-slate-200 transition-colors"
                  >
                    <span>{group.title}</span>
                    {isGroupCollapsed ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {(collapsed || !isGroupCollapsed) && (
                  <div className="space-y-0.5">
                    {authorizedModules.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentModule === item.id;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleItemClick(item.id)}
                          title={collapsed ? item.label : undefined}
                          className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all group relative ${
                            isActive
                              ? 'bg-teal-600 text-white shadow-xs font-semibold'
                              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                            }`}
                          />
                          {!collapsed && (
                            <span className="truncate flex-1 text-left">{item.label}</span>
                          )}
                          {!collapsed && item.badge && item.badge > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-mono font-medium ${
                                isActive
                                  ? 'bg-teal-800 text-teal-100'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Clinic badge footer */}
        {!collapsed && (
          <div className="p-3 m-2 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[11px] shrink-0">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-400 inline-block" />
                Enterprise Security
              </span>
              <span className="text-[10px] text-slate-500">{currentUser?.role || 'Staff'}</span>
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {currentUser?.name || 'Clinic Staff'}
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
