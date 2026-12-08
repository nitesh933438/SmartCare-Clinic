/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';

import { Sidebar, NavModule } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { SearchModal } from './components/layout/SearchModal';
import { AuthScreen } from './components/auth/AuthScreen';
import { AccessPendingScreen } from './components/auth/AccessPendingScreen';
import { UserProfileModal } from './components/auth/UserProfileModal';

// Pages
import { DashboardPage } from './pages/DashboardPage';
import { PatientsPage } from './pages/PatientsPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { ConsultationsPage } from './pages/ConsultationsPage';
import { PrescriptionsPage } from './pages/PrescriptionsPage';
import { PharmacyPage } from './pages/PharmacyPage';
import { InventoryPage } from './pages/InventoryPage';
import { BillingPage } from './pages/BillingPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { StaffPage } from './pages/StaffPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';

// Modals
import { AddPatientModal } from './components/patients/AddPatientModal';
import { NewBillingModal } from './components/billing/NewBillingModal';
import { InvoiceModal } from './components/billing/InvoiceModal';
import { NotificationCenterModal } from './components/notifications/NotificationCenterModal';
import { Patient, Invoice } from './types/clinic';
import { ShieldAlert, AlertTriangle, X } from 'lucide-react';

const ClinicPortal: React.FC = () => {
  const {
    currentUser,
    firebaseUser,
    isAuthenticated,
    isPending,
    isSuspended,
    sessionStatus,
    logout,
  } = useAuth();
  const { staff, canPerform, logAccessDenied, userPreferences } = useData();

  const [currentModule, setCurrentModule] = useState<NavModule>('dashboard');
  const [hasAppliedDefaultDashboard, setHasAppliedDefaultDashboard] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [accessDeniedNotice, setAccessDeniedNotice] = useState<string | null>(null);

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

  // Apply user's preferred default dashboard once upon authentication
  useEffect(() => {
    if (!isAuthenticated) {
      setHasAppliedDefaultDashboard(false);
      return;
    }
    if (!hasAppliedDefaultDashboard) {
      const target = userPreferences.defaultDashboard;
      if (target && canPerform(target, 'view')) {
        setCurrentModule(target as NavModule);
      }
      setHasAppliedDefaultDashboard(true);
    }
  }, [isAuthenticated, hasAppliedDefaultDashboard, userPreferences.defaultDashboard, canPerform]);

  // Ensure currentModule automatically falls back to dashboard if role switches or loses module access
  useEffect(() => {
    if (isAuthenticated && !canPerform(currentModule, 'view')) {
      setCurrentModule('dashboard');
    }
  }, [isAuthenticated, currentUser?.role, currentModule, canPerform]);

  if (!isAuthenticated) {
    return <AuthScreen onSuccess={() => setCurrentModule('dashboard')} />;
  }

  if (isPending || isSuspended || isStaffDeactivated) {
    return <AccessPendingScreen />;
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
  };

  const handleOpenAddPatient = () => {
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
      case 'staffRoles':
        return <StaffPage />;
      case 'auditLogs':
        return <AuditLogsPage />;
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      {/* Sidebar */}
      <Sidebar
        currentModule={currentModule}
        onSelectModule={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Workspace Frame */}
      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out ${
          sidebarCollapsed ? 'lg:pl-18' : 'lg:pl-64'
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
        />

        {/* Page Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {sessionStatus === 'expired' && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Your authentication session has expired or requires verification. Please re-authenticate or sign in again to continue protected writes.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setIsProfileOpen(true)}
                  className="px-3 py-1 rounded-md bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  Re-authenticate
                </button>
                <button
                  onClick={logout}
                  className="px-3 py-1 rounded-md border border-amber-300 dark:border-amber-700 font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}

          {accessDeniedNotice && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{accessDeniedNotice}</span>
              </div>
              <button
                onClick={() => setAccessDeniedNotice(null)}
                className="text-rose-400 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {renderActiveModule()}
        </main>
      </div>

      {/* Global Modals */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={handleNavigate}
      />

      <UserProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        onOpenAuditLogs={
          canPerform('auditLogs', 'view') ? () => handleNavigate('auditLogs') : undefined
        }
      />

      <AddPatientModal
        isOpen={isAddPatientOpen}
        onClose={() => setIsAddPatientOpen(false)}
        onCreated={() => {
          setCurrentModule('patients');
        }}
      />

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

      <InvoiceModal
        invoice={activeInvoiceForView}
        isOpen={!!activeInvoiceForView}
        onClose={() => setActiveInvoiceForView(null)}
      />

      <NotificationCenterModal
        isOpen={isNotificationCenterOpen}
        onClose={() => setIsNotificationCenterOpen(false)}
        onNavigate={handleNavigate}
      />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <DataProvider>
            <ClinicPortal />
          </DataProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
