/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { NetworkProvider, useNetwork } from './context/NetworkContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { EmergencyCoordinationProvider } from './context/EmergencyCoordinationContext';
import { MedicalGasProvider } from './context/MedicalGasContext';
import { MedicalElectricalSafetyProvider } from './context/MedicalElectricalSafetyContext';
import { WaterSafetyProvider } from './context/WaterSafetyContext';

import { Sidebar, NavModule } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { AuthScreen } from './components/auth/AuthScreen';
import { NetworkStatusBanner } from './components/pwa/NetworkStatusIndicator';
import { PWAUpdatePrompt } from './components/pwa/PWAUpdatePrompt';
import { OfflineScreen } from './components/pwa/OfflineScreen';
import { ModuleLoadingSkeleton } from './components/pwa/ModuleLoadingSkeleton';

import { Patient, Invoice } from './types/clinic';
import { ShieldAlert, AlertTriangle, X, Loader2, Home, Users, Calendar, Search, Menu } from 'lucide-react';

// Lazy-loaded Route & Portal Views for Code Splitting
const AccessPendingScreen = lazy(() =>
  import('./components/auth/AccessPendingScreen').then((m) => ({ default: m.AccessPendingScreen }))
);
const PatientAccessGateScreen = lazy(() =>
  import('./components/patientPortal/PatientAccessGateScreen').then((m) => ({
    default: m.PatientAccessGateScreen,
  }))
);
const PatientPortalShell = lazy(() =>
  import('./components/patientPortal/PatientPortalShell').then((m) => ({
    default: m.PatientPortalShell,
  }))
);

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const PatientsPage = lazy(() =>
  import('./pages/PatientsPage').then((m) => ({ default: m.PatientsPage }))
);
const AppointmentsPage = lazy(() =>
  import('./pages/AppointmentsPage').then((m) => ({ default: m.AppointmentsPage }))
);
const ConsultationsPage = lazy(() =>
  import('./pages/ConsultationsPage').then((m) => ({ default: m.ConsultationsPage }))
);
const PrescriptionsPage = lazy(() =>
  import('./pages/PrescriptionsPage').then((m) => ({ default: m.PrescriptionsPage }))
);
const LaboratoryPage = lazy(() =>
  import('./pages/LaboratoryPage').then((m) => ({ default: m.LaboratoryPage }))
);
const RadiologyPage = lazy(() =>
  import('./pages/RadiologyPage').then((m) => ({ default: m.RadiologyPage }))
);
const TelemedicinePage = lazy(() =>
  import('./pages/TelemedicinePage').then((m) => ({ default: m.TelemedicinePage }))
);
const ReferralsPage = lazy(() =>
  import('./pages/ReferralsPage').then((m) => ({ default: m.ReferralsPage }))
);
const CarePlansPage = lazy(() =>
  import('./pages/CarePlansPage').then((m) => ({ default: m.CarePlansPage }))
);
const ProceduresPage = lazy(() =>
  import('./pages/ProceduresPage').then((m) => ({ default: m.ProceduresPage }))
);
const VaccinationsPage = lazy(() =>
  import('./pages/VaccinationsPage').then((m) => ({ default: m.VaccinationsPage }))
);
const PharmacyPage = lazy(() =>
  import('./pages/PharmacyPage').then((m) => ({ default: m.PharmacyPage }))
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const BillingPage = lazy(() =>
  import('./pages/BillingPage').then((m) => ({ default: m.BillingPage }))
);
const PurchasesPage = lazy(() =>
  import('./pages/PurchasesPage').then((m) => ({ default: m.PurchasesPage }))
);
const SuppliersPage = lazy(() =>
  import('./pages/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
);
const ExpensesPage = lazy(() =>
  import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const BusinessIntelligencePage = lazy(() =>
  import('./pages/BusinessIntelligencePage').then((m) => ({
    default: m.BusinessIntelligencePage,
  }))
);
const ServiceQualityPage = lazy(() =>
  import('./pages/ServiceQualityPage').then((m) => ({ default: m.ServiceQualityPage }))
);
const MedicalCertificatesPage = lazy(() =>
  import('./pages/MedicalCertificatesPage').then((m) => ({ default: m.MedicalCertificatesPage }))
);
const ExternalRecordsPage = lazy(() =>
  import('./pages/ExternalRecordsPage').then((m) => ({ default: m.ExternalRecordsPage }))
);
const AllergiesAdrPage = lazy(() =>
  import('./pages/AllergiesAdrPage').then((m) => ({ default: m.AllergiesAdrPage }))
);
const ChronicDiseasePage = lazy(() =>
  import('./pages/ChronicDiseasePage').then((m) => ({ default: m.ChronicDiseasePage }))
);
const ClinicalSafetyPage = lazy(() =>
  import('./pages/ClinicalSafetyPage').then((m) => ({ default: m.ClinicalSafetyPage }))
);
const ClinicalQaPage = lazy(() =>
  import('./pages/ClinicalQaPage').then((m) => ({ default: m.ClinicalQaPage }))
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const MaintenancePage = lazy(() =>
  import('./pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage }))
);
const BiomedicalWastePage = lazy(() =>
  import('./pages/BiomedicalWastePage').then((m) => ({ default: m.BiomedicalWastePage }))
);
const EmergencySafetyPage = lazy(() =>
  import('./pages/EmergencySafetyPage').then((m) => ({ default: m.EmergencySafetyPage }))
);
const InfectionControlPage = lazy(() =>
  import('./pages/InfectionControlPage').then((m) => ({ default: m.InfectionControlPage }))
);
const QualityManagementPage = lazy(() =>
  import('./pages/QualityManagementPage').then((m) => ({ default: m.QualityManagementPage }))
);
const LegalDocumentsPage = lazy(() =>
  import('./pages/LegalDocumentsPage').then((m) => ({ default: m.LegalDocumentsPage }))
);
const ProcurementPage = lazy(() =>
  import('./pages/ProcurementPage').then((m) => ({ default: m.ProcurementPage }))
);
const FinancialOperationsPage = lazy(() =>
  import('./pages/FinancialOperationsPage').then((m) => ({ default: m.FinancialOperationsPage }))
);
const HrPayrollPage = lazy(() =>
  import('./pages/HrPayrollPage').then((m) => ({ default: m.HrPayrollPage }))
);
const ItInfrastructurePage = lazy(() =>
  import('./pages/ItInfrastructurePage').then((m) => ({ default: m.ItInfrastructurePage }))
);
const StaffPage = lazy(() =>
  import('./pages/StaffPage').then((m) => ({ default: m.StaffPage }))
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const SecurityOperationsPage = lazy(() =>
  import('./pages/SecurityOperationsPage').then((m) => ({ default: m.SecurityOperationsPage }))
);
const DataPrivacyPage = lazy(() =>
  import('./pages/DataPrivacyPage').then((m) => ({ default: m.DataPrivacyPage }))
);
const BusinessContinuityPage = lazy(() =>
  import('./pages/BusinessContinuityPage').then((m) => ({
    default: m.BusinessContinuityPage,
  }))
);
const CrmEngagementPage = lazy(() =>
  import('./pages/CrmEngagementPage').then((m) => ({
    default: m.CrmEngagementPage,
  }))
);
const ClinicalKnowledgeBasePage = lazy(() =>
  import('./pages/ClinicalKnowledgeBasePage').then((m) => ({
    default: m.ClinicalKnowledgeBasePage,
  }))
);
const PatientSafetyIncidentsPage = lazy(() =>
  import('./pages/PatientSafetyIncidentsPage').then((m) => ({
    default: m.PatientSafetyIncidentsPage,
  }))
);
const ClinicalHandoversPage = lazy(() =>
  import('./pages/ClinicalHandoversPage').then((m) => ({
    default: m.ClinicalHandoversPage,
  }))
);
const PatientSafetyAlertsPage = lazy(() =>
  import('./pages/PatientSafetyAlertsPage').then((m) => ({
    default: m.PatientSafetyAlertsPage,
  }))
);
const ClinicalQualityIndicatorsPage = lazy(() =>
  import('./pages/ClinicalQualityIndicatorsPage').then((m) => ({
    default: m.ClinicalQualityIndicatorsPage,
  }))
);
const ClinicalGovernancePage = lazy(() =>
  import('./pages/ClinicalGovernancePage').then((m) => ({
    default: m.ClinicalGovernancePage,
  }))
);
const StaffTrainingPage = lazy(() =>
  import('./pages/StaffTrainingPage').then((m) => ({
    default: m.StaffTrainingPage,
  }))
);
const StaffCredentialsPage = lazy(() =>
  import('./pages/StaffCredentialsPage').then((m) => ({
    default: m.StaffCredentialsPage,
  }))
);
const StaffSchedulingPage = lazy(() =>
  import('./pages/StaffSchedulingPage').then((m) => ({
    default: m.StaffSchedulingPage,
  }))
);
const StaffPerformancePage = lazy(() =>
  import('./pages/StaffPerformancePage').then((m) => ({
    default: m.StaffPerformancePage,
  }))
);
const StaffWellnessPage = lazy(() =>
  import('./pages/StaffWellnessPage').then((m) => ({
    default: m.StaffWellnessPage,
  }))
);
const PatientEducationPage = lazy(() =>
  import('./pages/PatientEducationPage').then((m) => ({
    default: m.PatientEducationPage,
  }))
);
const FinancialAssistancePage = lazy(() =>
  import('./pages/FinancialAssistancePage').then((m) => ({
    default: m.FinancialAssistancePage,
  }))
);
const InsuranceClaimsPage = lazy(() =>
  import('./pages/InsuranceClaimsPage').then((m) => ({
    default: m.InsuranceClaimsPage,
  }))
);
const TransportCoordinationPage = lazy(() =>
  import('./pages/TransportCoordinationPage').then((m) => ({
    default: m.TransportCoordinationPage,
  }))
);
const EmergencyCartsPage = lazy(() =>
  import('./pages/EmergencyCartsPage').then((m) => ({ default: m.EmergencyCartsPage }))
);
const EmergencyCoordinationPage = lazy(() =>
  import('./pages/EmergencyCoordinationPage').then((m) => ({ default: m.EmergencyCoordinationPage }))
);
const MedicalGasPage = lazy(() =>
  import('./pages/MedicalGasPage').then((m) => ({ default: m.MedicalGasPage }))
);
const ElectricalSafetyPage = lazy(() =>
  import('./pages/ElectricalSafetyPage').then((m) => ({ default: m.ElectricalSafetyPage }))
);
const WaterSafetyPage = lazy(() =>
  import('./pages/WaterSafetyPage').then((m) => ({ default: m.WaterSafetyPage }))
);
const PilotApprovalPage = lazy(() =>
  import('./pages/PilotApprovalPage').then((m) => ({ default: m.PilotApprovalPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

// Lazy-loaded Global Modals
const SearchModal = lazy(() =>
  import('./components/layout/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/auth/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const AddPatientModal = lazy(() =>
  import('./components/patients/AddPatientModal').then((m) => ({ default: m.AddPatientModal }))
);
const NewBillingModal = lazy(() =>
  import('./components/billing/NewBillingModal').then((m) => ({ default: m.NewBillingModal }))
);
const InvoiceModal = lazy(() =>
  import('./components/billing/InvoiceModal').then((m) => ({ default: m.InvoiceModal }))
);
const NotificationCenterModal = lazy(() =>
  import('./components/notifications/NotificationCenterModal').then((m) => ({
    default: m.NotificationCenterModal,
  }))
);

const ClinicPortal: React.FC = () => {
  const {
    currentUser,
    firebaseUser,
    isAuthenticated,
    isAuthLoading,
    isPending,
    isSuspended,
    isPatientSession,
    isPatientActiveLinked,
    sessionStatus,
    logout,
  } = useAuth();
  const {
    staff,
    patients,
    isDemoMode,
    isFirebaseLive,
    isSyncing,
    refreshFromFirestore,
    canPerform,
    logAccessDenied,
    userPreferences,
  } = useData();
  const { t } = useLanguage();
  const { isOffline } = useNetwork();

  const [currentModule, setCurrentModule] = useState<NavModule>('dashboard');
  const [hasAppliedDefaultDashboard, setHasAppliedDefaultDashboard] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('smartcare_sidebar_collapsed');
      if (saved === 'true' || saved === 'false') {
        return saved === 'true';
      }
    } catch {
      // Ignore storage access restrictions
    }
    // Auto-compact sidebar on small laptops / landscape tablets (1024px–1279px)
    return window.innerWidth >= 1024 && window.innerWidth < 1280;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [accessDeniedNotice, setAccessDeniedNotice] = useState<string | null>(null);

  const handleToggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('smartcare_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  // Auto-close mobile drawer when resizing up to desktop and auto-adjust when no user preference is saved
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const w = window.innerWidth;
      if (w >= 1024) {
        setIsMobileMenuOpen(false);
        try {
          const saved = window.localStorage.getItem('smartcare_sidebar_collapsed');
          if (saved !== 'true' && saved !== 'false') {
            setSidebarCollapsed(w < 1280);
          }
        } catch {
          setSidebarCollapsed(w < 1280);
        }
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Lock background page scroll while mobile sidebar drawer is open
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileMenuOpen]);

  // Global modals
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [isNewBillOpen, setIsNewBillOpen] = useState(false);
  const [activeInvoiceForView, setActiveInvoiceForView] = useState<Invoice | null>(null);
  const [billingPreselectedPatient, setBillingPreselectedPatient] = useState<Patient | null>(null);

  // Enforce staff directory Inactive status immediately in UI when matching active session
  const matchingStaffRecord = currentUser
    ? staff.find(
        (s) =>
          (s.uid && s.uid === currentUser.id) ||
          s.email.toLowerCase() === currentUser.email.toLowerCase()
      )
    : undefined;
  const isStaffDeactivated =
    Boolean(firebaseUser) && matchingStaffRecord?.employmentStatus === 'Inactive';

  const isLiveOffline = !isDemoMode && isOffline;

  // Apply user's preferred default dashboard once upon authentication & warm DashboardPage chunk
  useEffect(() => {
    if (!isAuthenticated || isPatientSession) {
      setHasAppliedDefaultDashboard(false);
      return;
    }
    if (!isPending && !isSuspended && !isStaffDeactivated) {
      void import('./pages/DashboardPage');
    }
    if (!hasAppliedDefaultDashboard) {
      const target = userPreferences.defaultDashboard;
      if (target && canPerform(target, 'view')) {
        setCurrentModule(target as NavModule);
      }
      setHasAppliedDefaultDashboard(true);
    }
  }, [
    isAuthenticated,
    isPatientSession,
    isPending,
    isSuspended,
    isStaffDeactivated,
    hasAppliedDefaultDashboard,
    userPreferences.defaultDashboard,
    canPerform,
  ]);

  // Ensure currentModule automatically falls back to dashboard if role switches or loses module access
  useEffect(() => {
    if (isAuthenticated && !isPatientSession && !canPerform(currentModule, 'view')) {
      setCurrentModule('dashboard');
    }
  }, [isAuthenticated, isPatientSession, currentUser?.role, currentModule, canPerform]);

  // Global keyboard shortcut ('/') to open quick search when not typing in a field
  useEffect(() => {
    if (!isAuthenticated || isPatientSession || isPending || isSuspended || isStaffDeactivated) {
      return;
    }
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);
      if (isEditable || isSearchOpen) return;
      e.preventDefault();
      setIsSearchOpen(true);
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isAuthenticated, isPatientSession, isPending, isSuspended, isStaffDeactivated, isSearchOpen]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-teal-600" />
        <span className="text-xs font-medium">Initializing SmartCare session...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen onSuccess={() => setCurrentModule('dashboard')} />;
  }

  // Strictly route Patient Portal accounts away from ALL staff UI & admin modules
  if (isPatientSession) {
    return (
      <Suspense fallback={<ModuleLoadingSkeleton label="Loading Patient Portal..." />}>
        {!isPatientActiveLinked ? <PatientAccessGateScreen /> : <PatientPortalShell />}
      </Suspense>
    );
  }

  if (isPending || isSuspended || isStaffDeactivated) {
    return (
      <Suspense fallback={<ModuleLoadingSkeleton label="Checking staff access..." />}>
        <AccessPendingScreen />
      </Suspense>
    );
  }

  const handleNavigate = (mod: NavModule) => {
    if (!canPerform(mod, 'view')) {
      logAccessDenied(mod, 'view');
      setAccessDeniedNotice(
        `Access denied: your role (${currentUser?.role}) cannot open '${mod}'.`
      );
      return;
    }
    setAccessDeniedNotice(null);
    setCurrentModule(mod);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleOpenAddPatient = () => {
    if (isLiveOffline) {
      setAccessDeniedNotice(
        'Offline Safety Guard: Internet connection is required to register patients in live clinic mode.'
      );
      return;
    }
    if (!canPerform('patients', 'create')) {
      logAccessDenied('patients', 'create');
      setAccessDeniedNotice(
        `Access denied: role (${currentUser?.role}) lacks 'patients.create' permission.`
      );
      return;
    }
    setIsAddPatientOpen(true);
  };

  const handleOpenNewBill = (patient: Patient | null = null) => {
    if (isLiveOffline) {
      setAccessDeniedNotice(
        'Offline Safety Guard: Internet connection is required to generate live invoices or billing entries.'
      );
      return;
    }
    if (!canPerform('salesBilling', 'create')) {
      logAccessDenied('salesBilling', 'create');
      setAccessDeniedNotice(
        `Access denied: role (${currentUser?.role}) lacks 'salesBilling.create' permission.`
      );
      return;
    }
    setBillingPreselectedPatient(patient);
    setIsNewBillOpen(true);
  };

  const renderActiveModule = () => {
    // If opened offline in live mode before any clinic records hydrated, present the safe offline screen
    if (isLiveOffline && !isFirebaseLive && !isSyncing && patients.length === 0) {
      return (
        <OfflineScreen
          onRetry={() => void refreshFromFirestore()}
          onSignOut={() => void logout()}
        />
      );
    }

    if (!canPerform(currentModule, 'view')) {
      return (
        <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Module Access Restricted
          </h2>
          <p className="text-xs text-slate-500">
            Your role ({currentUser?.role}) is not permitted to access this module.
          </p>
          <button
            onClick={() => setCurrentModule('dashboard')}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    switch (currentModule) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onOpenAddPatient={handleOpenAddPatient}
            onOpenBookAppointment={() => handleNavigate('appointments')}
            onOpenNewBill={() => handleOpenNewBill(null)}
            onOpenNewPrescription={() => handleNavigate('consultations')}
          />
        );
      case 'patients':
        return (
          <PatientsPage
            initialTab="directory"
            onBookAppointment={() => handleNavigate('appointments')}
            onNewInvoice={(pat) => handleOpenNewBill(pat)}
          />
        );
      case 'patientPortal':
        return (
          <PatientsPage
            initialTab="portalLinks"
            onBookAppointment={() => handleNavigate('appointments')}
            onNewInvoice={(pat) => handleOpenNewBill(pat)}
          />
        );
      case 'appointments':
        return (
          <AppointmentsPage
            onStartConsultation={() => handleNavigate('consultations')}
          />
        );
      case 'consultations':
        return (
          <ConsultationsPage
            onPrescribe={() => handleNavigate('prescriptions')}
          />
        );
      case 'prescriptions':
        return <PrescriptionsPage />;
      case 'laboratory':
        return <LaboratoryPage />;
      case 'radiology':
        return <RadiologyPage />;
      case 'telemedicine':
        return <TelemedicinePage />;
      case 'referrals':
        return <ReferralsPage />;
      case 'carePlans':
        return <CarePlansPage />;
      case 'procedures':
        return <ProceduresPage />;
      case 'vaccinations':
        return <VaccinationsPage />;
      case 'pharmacy':
        return <PharmacyPage onNewBill={() => handleOpenNewBill(null)} />;
      case 'medicineInventory':
        return <InventoryPage />;
      case 'salesBilling':
        return <BillingPage />;
      case 'purchases':
        return <PurchasesPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'expenses':
        return <ExpensesPage />;
      case 'reports':
        return <ReportsPage />;
      case 'businessIntelligence':
        return <BusinessIntelligencePage />;
      case 'serviceQuality':
        return <ServiceQualityPage />;
      case 'medicalCertificates':
        return <MedicalCertificatesPage />;
      case 'externalRecords':
        return <ExternalRecordsPage />;
      case 'allergiesAdr':
        return <AllergiesAdrPage />;
      case 'chronicDisease':
        return <ChronicDiseasePage />;
      case 'clinicalSafety':
        return <ClinicalSafetyPage />;
      case 'clinicalQa':
        return <ClinicalQaPage />;
      case 'tasks':
        return <TasksPage />;
      case 'maintenance':
        return <MaintenancePage />;
      case 'biomedicalWaste':
        return <BiomedicalWastePage />;
      case 'emergencySafety':
        return <EmergencySafetyPage />;
      case 'infectionControl':
        return <InfectionControlPage />;
      case 'qualityManagement':
        return <QualityManagementPage />;
      case 'legalDocuments':
        return <LegalDocumentsPage />;
      case 'procurement':
        return <ProcurementPage />;
      case 'financialOperations':
        return <FinancialOperationsPage />;
      case 'hrPayroll':
        return <HrPayrollPage />;
      case 'itInfrastructure':
        return <ItInfrastructurePage />;
      case 'staffRoles':
        return <StaffPage />;
      case 'auditLogs':
        return <AuditLogsPage />;
      case 'securityOperations':
        return <SecurityOperationsPage />;
      case 'dataPrivacy':
        return <DataPrivacyPage />;
      case 'businessContinuity':
        return <BusinessContinuityPage />;
      case 'crmEngagement':
        return <CrmEngagementPage />;
      case 'clinicalKnowledgeBase':
        return <ClinicalKnowledgeBasePage />;
      case 'patientSafetyIncidents':
        return <PatientSafetyIncidentsPage />;
      case 'clinicalHandovers':
        return <ClinicalHandoversPage />;
      case 'patientSafetyAlerts':
        return <PatientSafetyAlertsPage />;
      case 'clinicalQualityIndicators':
        return <ClinicalQualityIndicatorsPage />;
      case 'clinicalGovernance':
        return <ClinicalGovernancePage />;
      case 'staffTraining':
        return <StaffTrainingPage />;
      case 'staffCredentials':
        return <StaffCredentialsPage />;
      case 'staffScheduling':
        return <StaffSchedulingPage />;
      case 'staffPerformance':
        return <StaffPerformancePage />;
      case 'staffWellness':
        return <StaffWellnessPage />;
      case 'patientEducation':
        return <PatientEducationPage />;
      case 'financialAssistance':
        return <FinancialAssistancePage />;
      case 'insuranceClaims':
        return <InsuranceClaimsPage />;
      case 'patientTransport':
        return <TransportCoordinationPage />;
      case 'emergencyCarts':
        return <EmergencyCartsPage />;
      case 'emergencyCoordination':
        return <EmergencyCoordinationPage />;
      case 'medicalGas':
        return <MedicalGasPage />;
      case 'medicalElectricalSafety':
        return <ElectricalSafetyPage />;
      case 'waterSafety':
        return <WaterSafetyPage />;
      case 'pilotApproval':
        return <PilotApprovalPage />;
      case 'settings':
        return <SettingsPage onNavigate={handleNavigate} />;
      default:
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onOpenAddPatient={handleOpenAddPatient}
            onOpenBookAppointment={() => handleNavigate('appointments')}
            onOpenNewBill={() => handleOpenNewBill(null)}
            onOpenNewPrescription={() => handleNavigate('consultations')}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-clip transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-teal-600 focus:text-white focus:text-xs focus:font-semibold shadow-lg"
      >
        {t.shell.skipToContent}
      </a>

      {/* Sidebar */}
      <Sidebar
        currentModule={currentModule}
        onSelectModule={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Workspace Frame */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-[padding-left] duration-300 ease-in-out print:pl-0 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-72'
        }`}
      >
        {/* Topbar */}
        <Topbar
          currentModule={currentModule}
          onSelectModule={handleNavigate}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenNotificationCenter={() => setIsNotificationCenterOpen(true)}
          sidebarCollapsed={sidebarCollapsed}
        />

        {/* Page Content Viewport */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 pt-[76px] sm:pt-[84px] lg:pt-[88px] px-3 sm:px-5 lg:px-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto min-w-0 space-y-4 focus:outline-hidden print:pt-4"
        >
          <NetworkStatusBanner isDemoMode={isDemoMode} />

          {sessionStatus === 'expired' && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Your authentication session has expired or requires verification. Please re-authenticate or sign in again to continue protected writes.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsProfileOpen(true)}
                  className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
                >
                  Re-authenticate
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {accessDeniedNotice && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{accessDeniedNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setAccessDeniedNotice(null)}
                aria-label={t.shell.dismissNotice}
                className="p-1 text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer shrink-0 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <Suspense fallback={<ModuleLoadingSkeleton />}>
            {renderActiveModule()}
          </Suspense>
        </main>
      </div>

      {/* Global Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {isSearchOpen && (
          <SearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            onNavigate={handleNavigate}
          />
        )}

        {isProfileOpen && (
          <UserProfileModal
            isOpen={isProfileOpen}
            onClose={() => setIsProfileOpen(false)}
            onOpenAuditLogs={
              canPerform('auditLogs', 'view') ? () => handleNavigate('auditLogs') : undefined
            }
          />
        )}

        {isAddPatientOpen && (
          <AddPatientModal
            isOpen={isAddPatientOpen}
            onClose={() => setIsAddPatientOpen(false)}
            onCreated={() => {
              setCurrentModule('patients');
            }}
          />
        )}

        {isNewBillOpen && (
          <NewBillingModal
            isOpen={isNewBillOpen}
            onClose={() => {
              setIsNewBillOpen(false);
              setBillingPreselectedPatient(null);
            }}
            preselectedPatient={billingPreselectedPatient}
            onInvoiceCreated={(newInv) => {
              setActiveInvoiceForView(newInv);
            }}
          />
        )}

        {activeInvoiceForView && (
          <InvoiceModal
            invoice={activeInvoiceForView}
            isOpen={!!activeInvoiceForView}
            onClose={() => setActiveInvoiceForView(null)}
          />
        )}

        {isNotificationCenterOpen && (
          <NotificationCenterModal
            isOpen={isNotificationCenterOpen}
            onClose={() => setIsNotificationCenterOpen(false)}
            onNavigate={handleNavigate}
          />
        )}
      </Suspense>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={t.shell.mobileNavigation}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around text-slate-300 print:hidden"
      >
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          aria-current={currentModule === 'dashboard' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 gap-0.5 text-[10px] font-medium rounded-lg cursor-pointer ${currentModule === 'dashboard' ? 'text-teal-400' : 'text-slate-300 hover:text-white'}`}
        >
          <Home className="w-5 h-5" />
          <span>{t.shell.mobileNav.home}</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('patients')}
          aria-current={currentModule === 'patients' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 gap-0.5 text-[10px] font-medium rounded-lg cursor-pointer ${currentModule === 'patients' ? 'text-teal-400' : 'text-slate-300 hover:text-white'}`}
        >
          <Users className="w-5 h-5" />
          <span>{t.shell.mobileNav.patients}</span>
        </button>
        <button
          type="button"
          onClick={() => handleNavigate('appointments')}
          aria-current={currentModule === 'appointments' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 gap-0.5 text-[10px] font-medium rounded-lg cursor-pointer ${currentModule === 'appointments' ? 'text-teal-400' : 'text-slate-300 hover:text-white'}`}
        >
          <Calendar className="w-5 h-5" />
          <span>{t.shell.mobileNav.appts}</span>
        </button>
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 gap-0.5 text-[10px] font-medium rounded-lg text-slate-300 hover:text-white cursor-pointer"
        >
          <Search className="w-5 h-5" />
          <span>{t.shell.mobileNav.search}</span>
        </button>
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(true)}
          aria-expanded={isMobileMenuOpen}
          className="flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 gap-0.5 text-[10px] font-medium rounded-lg text-slate-300 hover:text-white cursor-pointer"
        >
          <Menu className="w-5 h-5" />
          <span>{t.shell.mobileNav.more}</span>
        </button>
      </nav>
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <NetworkProvider>
          <AuthProvider>
            <DataProvider>
              <EmergencyCoordinationProvider>
                <MedicalGasProvider>
                  <MedicalElectricalSafetyProvider>
                    <WaterSafetyProvider>
                      <ClinicPortal />
                      <PWAUpdatePrompt />
                    </WaterSafetyProvider>
                  </MedicalElectricalSafetyProvider>
                </MedicalGasProvider>
              </EmergencyCoordinationProvider>
            </DataProvider>
          </AuthProvider>
        </NetworkProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
