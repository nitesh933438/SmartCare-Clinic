import React from 'react';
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
  Activity,
  FlaskConical,
  Scan,
  Video,
  Share2,
  Scissors,
  Syringe,
  Award,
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
  BadgeCheck,
  CalendarClock,
  Target,
  BookOpen,
  CircleDollarSign,
} from 'lucide-react';

export type NavModule =
  | 'dashboard'
  | 'patients'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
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
  | 'settings';

interface SidebarProps {
  currentModule: NavModule;
  onSelectModule: (module: NavModule) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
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

  const navItems: { id: NavModule; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'patients', label: t.nav.patients, icon: Users },
    { id: 'appointments', label: t.nav.appointments, icon: Calendar },
    { id: 'consultations', label: t.nav.consultations, icon: Stethoscope },
    { id: 'prescriptions', label: t.nav.prescriptions, icon: FileText },
    { id: 'laboratory', label: t.nav.laboratory, icon: FlaskConical },
    { id: 'radiology', label: t.nav.radiology, icon: Scan },
    { id: 'telemedicine', label: t.nav.telemedicine, icon: Video },
    { id: 'referrals', label: t.nav.referrals, icon: Share2 },
    { id: 'carePlans', label: t.nav.carePlans, icon: Activity },
    { id: 'procedures', label: t.nav.procedures, icon: Scissors },
    { id: 'vaccinations', label: t.nav.vaccinations, icon: Syringe },
    { id: 'pharmacy', label: t.nav.pharmacy, icon: Pill, badge: totalPharmacyAlerts },
    { id: 'medicineInventory', label: t.nav.medicineInventory, icon: Package },
    { id: 'salesBilling', label: t.nav.salesBilling, icon: Receipt },
    { id: 'purchases', label: t.nav.purchases, icon: ShoppingBag },
    { id: 'suppliers', label: t.nav.suppliers, icon: Truck },
    { id: 'expenses', label: t.nav.expenses, icon: Wallet },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
    { id: 'businessIntelligence', label: t.nav.businessIntelligence, icon: TrendingUp },
    { id: 'serviceQuality', label: t.nav.serviceQuality, icon: Award },
    { id: 'medicalCertificates', label: t.nav.medicalCertificates, icon: FileCheck },
    { id: 'externalRecords', label: t.nav.externalRecords, icon: FolderInput },
    { id: 'allergiesAdr', label: t.nav.allergiesAdr, icon: ShieldAlert },
    { id: 'chronicDisease', label: t.nav.chronicDisease, icon: HeartPulse },
    { id: 'clinicalSafety', label: t.nav.clinicalSafety, icon: AlertOctagon },
    { id: 'clinicalQa', label: t.nav.clinicalQa, icon: ClipboardCheck },
    { id: 'tasks', label: t.nav.tasks, icon: ListTodo },
    { id: 'maintenance', label: t.nav.maintenance, icon: Wrench },
    { id: 'biomedicalWaste', label: t.nav.biomedicalWaste, icon: Recycle },
    { id: 'emergencySafety', label: t.nav.emergencySafety, icon: Flame },
    { id: 'infectionControl', label: t.nav.infectionControl, icon: ShieldPlus },
    { id: 'qualityManagement', label: t.nav.qualityManagement, icon: ShieldCheck },
    { id: 'legalDocuments', label: t.nav.legalDocuments, icon: Scale },
    { id: 'procurement', label: t.nav.procurement, icon: ShoppingCart },
    { id: 'financialOperations', label: t.nav.financialOperations, icon: Landmark },
    { id: 'hrPayroll', label: t.nav.hrPayroll, icon: Briefcase },
    { id: 'itInfrastructure', label: t.nav.itInfrastructure, icon: Server },
    { id: 'staffRoles', label: t.nav.staffRoles, icon: UserCheck },
    { id: 'securityOperations', label: t.nav.securityOperations, icon: ShieldAlert },
    { id: 'dataPrivacy', label: t.nav.dataPrivacy, icon: ShieldCheck },
    { id: 'businessContinuity', label: t.nav.businessContinuity, icon: HardDriveDownload },
    { id: 'crmEngagement', label: t.nav.crmEngagement, icon: HeartHandshake },
    { id: 'clinicalKnowledgeBase', label: t.nav.clinicalKnowledgeBase, icon: BookOpenCheck },
    { id: 'patientSafetyIncidents', label: t.nav.patientSafetyIncidents, icon: ShieldAlert },
    { id: 'clinicalHandovers', label: t.nav.clinicalHandovers, icon: ArrowLeftRight },
    { id: 'patientSafetyAlerts', label: t.nav.patientSafetyAlerts, icon: BellRing },
    { id: 'clinicalQualityIndicators', label: t.nav.clinicalQualityIndicators, icon: Gauge },
    { id: 'clinicalGovernance', label: t.nav.clinicalGovernance, icon: FileCheck },
    { id: 'staffTraining', label: t.nav.staffTraining, icon: GraduationCap },
    { id: 'staffCredentials', label: t.nav.staffCredentials, icon: BadgeCheck },
    { id: 'staffScheduling', label: t.nav.staffScheduling, icon: CalendarClock },
    { id: 'staffPerformance', label: t.nav.staffPerformance, icon: Target },
    { id: 'staffWellness', label: t.nav.staffWellness, icon: HeartPulse },
    { id: 'patientEducation', label: t.nav.patientEducation, icon: BookOpen },
    { id: 'financialAssistance', label: t.nav.financialAssistance, icon: CircleDollarSign },
    { id: 'insuranceClaims', label: t.nav.insuranceClaims, icon: ShieldCheck },
    { id: 'patientTransport', label: t.nav.patientTransport, icon: Truck },
    { id: 'emergencyCarts', label: 'Emergency Carts & Readiness', icon: Flame },
    { id: 'emergencyCoordination', label: t.nav.emergencyCoordination || 'Emergency Coordination & Codes', icon: AlertOctagon },
    { id: 'medicalGas', label: t.nav.medicalGas || 'Medical Gas & Cylinder Safety', icon: Flame },
    { id: 'medicalElectricalSafety', label: t.nav.medicalElectricalSafety || 'Medical Electrical Safety & Testing', icon: Zap },
    { id: 'waterSafety', label: t.nav.waterSafety || 'Water Quality & Sanitation Safety', icon: Droplets },
    { id: 'auditLogs', label: t.nav.auditLogs, icon: History },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const authorizedNavItems = navItems.filter((item) => canPerform(item.id, 'view'));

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
          collapsed ? 'w-18' : 'w-64'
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
                  OPD & Pharmacy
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

        {/* Navigation list */}
        <div className="flex-1 overflow-y-auto px-2 py-4 space-y-1">
          {authorizedNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentModule === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all group ${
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

        {/* Clinic badge footer */}
        {!collapsed && (
          <div className="p-3 m-2 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[11px] shrink-0">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-400 inline-block" />
                Clinic Security Active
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
