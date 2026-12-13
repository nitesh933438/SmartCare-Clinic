import React, { useEffect, useState } from 'react';
import { isDemoSandboxEnabled, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  Activity,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  Stethoscope,
  ArrowRight,
  Sun,
  Moon,
  Globe,
  AlertCircle,
  CheckCircle2,
  X,
  Loader2,
  KeyRound,
  UserPlus,
  HeartPulse,
  FlaskConical,
  Pill,
  CreditCard,
  Check,
  HelpCircle,
  ChevronRight,
} from 'lucide-react';
import { PortalAccountType, StaffRole } from '../../types/clinic';
import { useNetwork } from '../../context/NetworkContext';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';

interface AuthScreenProps {
  onSuccess?: () => void;
}

interface RoleInfo {
  id: StaffRole | 'Patient';
  title: string;
  badge: string;
  department: string;
  icon: React.ComponentType<{ className?: string }>;
  tagline: string;
  overview: string;
  keyResponsibilities: string[];
  corePermissions: string[];
  securityTier: string;
}

const SYSTEM_ROLES: RoleInfo[] = [
  {
    id: 'Doctor',
    title: 'Doctor / Clinical Lead',
    badge: 'Clinical OPD/IPD',
    department: 'Clinical Consultations & Diagnosis',
    icon: Stethoscope,
    tagline: 'Patient consultation records, vital signs telemetry & digital e-Prescriptions.',
    overview:
      'Performs outpatient medical consultations, records vital signs, documents diagnoses, orders diagnostic lab & imaging tests, and issues digital prescriptions with real-time drug interaction warnings.',
    keyResponsibilities: [
      'Document outpatient clinical encounters and subjective/objective findings',
      'Issue electronic prescriptions with automated drug allergy cross-checks',
      'Order and review diagnostic laboratory investigations and radiology reports',
      'Certify medical certificates and structured clinical care plans',
    ],
    corePermissions: ['Clinical History', 'Prescription Approval', 'Diagnostic Lab Orders', 'Discharge Summaries'],
    securityTier: 'Confidential Clinical · Tier 3',
  },
  {
    id: 'Receptionist',
    title: 'Receptionist / Front Desk',
    badge: 'Front Desk & Queue',
    department: 'Patient Administration & Intake',
    icon: UserPlus,
    tagline: 'Patient demographic intake, token queue dispenser & appointment booking.',
    overview:
      'Manages clinic reception, registers new patients with identity deduplication, dispenses OPD waiting queue tokens, coordinates doctor appointment calendars, and checks in patient arrivals.',
    keyResponsibilities: [
      'Register permanent patient demographics with identity deduplication',
      'Generate real-time OPD token queue numbers and manage display boards',
      'Book, reschedule, and manage doctor appointment rosters',
      'Handle walk-in registrations and emergency patient check-ins',
    ],
    corePermissions: ['Patient Registration', 'Token Queue Dispense', 'Appointment Roster', 'Identity Verification'],
    securityTier: 'Operational Desk · Tier 1',
  },
  {
    id: 'Pharmacist',
    title: 'Pharmacist / Dispensary',
    badge: 'Pharmacy & Stock',
    department: 'Pharmacy & Central Medical Store',
    icon: Pill,
    tagline: 'Prescription fulfillment, FEFO batch inventory & POS counter sales.',
    overview:
      'Dispenses doctor-issued prescriptions with barcode verification, manages pharmacy warehouse inventory, tracks batch expiries under FEFO protocols, and handles counter sales.',
    keyResponsibilities: [
      'Validate doctor prescriptions and dispense required medication dosages',
      'Track batch numbers, manufacturing dates, and near-expiry quarantines',
      'Conduct direct over-the-counter (OTC) pharmacy point-of-sale billing',
      'Monitor safety stock levels and trigger inventory purchase requests',
    ],
    corePermissions: ['Prescription Dispensing', 'Batch Expiry Control', 'Counter POS Sales', 'Stock Reorders'],
    securityTier: 'Pharmaceutical · Tier 2',
  },
  {
    id: 'Accountant',
    title: 'Accountant / Finance',
    badge: 'Billing & Ledger',
    department: 'Finance, Revenue & Audit',
    icon: CreditCard,
    tagline: 'Consolidated billing, GST taxation, payment receipts & ledger audit.',
    overview:
      'Generates itemized GST-compliant invoices across clinical consultations, lab tests, and pharmacy purchases. Balances daily cash drawers, records multi-mode payments, and audits ledgers.',
    keyResponsibilities: [
      'Generate consolidated patient invoices with itemized taxes and discounts',
      'Record multi-mode payments: Cash, UPI, Credit Card, and TPA Insurance',
      'Conduct end-of-shift cash drawer reconciliations and audit variances',
      'Process authorized patient refunds and monitor fiscal journal ledgers',
    ],
    corePermissions: ['Invoice Generation', 'Payment Receipts', 'Cash Session Audit', 'Ledger Balancing'],
    securityTier: 'Fiscal Governance · Tier 3',
  },
  {
    id: 'Admin',
    title: 'Super Admin / Director',
    badge: 'System Governance',
    department: 'Executive Clinic Administration & Security',
    icon: ShieldCheck,
    tagline: 'Multi-branch control, pending staff verification & security audit vault.',
    overview:
      'Holds supreme operational governance across all clinic branches. Approves pending staff onboarding requests, enforces RBAC policies, and audits immutable security trails.',
    keyResponsibilities: [
      'Review and authorize pending staff account registrations with role grants',
      'Configure multi-branch locations, departmental rooms, and doctor rosters',
      'Inspect immutable security audit logs and unauthorized access attempts',
      'Manage system backup policies, Disaster Recovery, and clinic settings',
    ],
    corePermissions: ['Staff RBAC Management', 'Audit Trail Vault', 'Multi-Branch Control', 'System Security'],
    securityTier: 'Executive Authority · Tier 4',
  },
  {
    id: 'Patient',
    title: 'Patient Portal / Self-Care',
    badge: 'Patient Portal',
    department: 'Patient Self-Service (Remote Web & Mobile)',
    icon: HeartPulse,
    tagline: 'Online doctor booking, real-time OPD queue status & digital Rx.',
    overview:
      'Provides registered patients with 24/7 personal access to book appointments, inspect live OPD queue tokens, download verified doctor prescriptions, and view billing invoices.',
    keyResponsibilities: [
      'Book and manage outpatient appointments with preferred clinic doctors',
      'Track live OPD waiting queue status directly from phone or browser',
      'Download doctor-verified prescriptions and diagnostic lab reports',
      'Inspect itemized clinic invoices and verified payment receipts',
    ],
    corePermissions: ['Appointment Booking', 'Live Queue Telemetry', 'Digital Rx Download', 'Invoice History'],
    securityTier: 'Patient Confidential · End-User Tier',
  },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const {
    loginWithGoogle,
    loginWithEmail,
    registerStaffRequest,
    loginPatientWithEmail,
    registerPatientAccount,
    loginPatientWithGoogle,
    sendPasswordReset,
    loginAsDemo,
    loginAsDemoPatient,
    setRememberMePreference,
    demoUsers,
  } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { isOffline } = useNetwork();

  // Top-level portal selector: 'staff' | 'patient'
  const [portalMode, setPortalMode] = useState<PortalAccountType>('staff');

  // Staff mode: 'signin' | 'requestAccess'
  const [authMode, setAuthMode] = useState<'signin' | 'requestAccess'>('signin');
  // Patient mode: 'signin' | 'register'
  const [patientAuthMode, setPatientAuthMode] = useState<'signin' | 'register'>('signin');

  // Sign In state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Staff Request Access state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [regRole, setRegRole] = useState<StaffRole>('Doctor');

  // Patient Portal Registration state
  const [patRegName, setPatRegName] = useState('');
  const [patRegEmail, setPatRegEmail] = useState('');
  const [patRegPassword, setPatRegPassword] = useState('');
  const [patRegShowPassword, setPatRegShowPassword] = useState(false);

  // Loading & Error states
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Role directory modal state
  const [showRoleDirectory, setShowRoleDirectory] = useState(false);
  const [selectedModalRoleId, setSelectedModalRoleId] = useState<StaffRole | 'Patient'>('Doctor');

  // Forgot password modal state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (!showForgotPassword && !showRoleDirectory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowForgotPassword(false);
        setShowRoleDirectory(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForgotPassword, showRoleDirectory]);

  // Handle Google Sign In
  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessNotice(null);
    setGoogleLoading(true);
    try {
      await setRememberMePreference(rememberMe);
      const ok =
        portalMode === 'patient'
          ? await loginPatientWithGoogle()
          : await loginWithGoogle(regRole);
      setGoogleLoading(false);
      if (ok && onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setGoogleLoading(false);
      setError(err?.message || 'Google authentication was cancelled or failed.');
    }
  };

  // Handle Email/Password Sign In
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setError(null);
    setSuccessNotice(null);
    setLoading(true);

    try {
      await setRememberMePreference(rememberMe);
      const ok =
        portalMode === 'patient'
          ? await loginPatientWithEmail(email.trim(), password)
          : await loginWithEmail(email.trim(), password);
      setLoading(false);
      if (ok && onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setLoading(false);
      setError(err?.message || 'Sign in failed. Check your email or password.');
    }
  };

  // Handle Request Staff Access (Registration)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regEmail.trim()) {
      setError('Please provide your full name and staff email.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await setRememberMePreference(rememberMe);
      const ok = await registerStaffRequest(regEmail, regPassword, regName, regRole);
      setLoading(false);
      if (ok && onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setLoading(false);
      setError(err?.message || 'Staff registration request failed.');
    }
  };

  // Handle Patient Account Registration
  const handlePatientRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patRegName.trim() || !patRegEmail.trim()) {
      setError('Please enter your full name and email address.');
      return;
    }
    if (patRegPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setError(null);
    setSuccessNotice(null);
    setLoading(true);
    try {
      await setRememberMePreference(rememberMe);
      const ok = await registerPatientAccount(patRegEmail.trim(), patRegPassword, patRegName.trim());
      setLoading(false);
      if (ok && onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setLoading(false);
      setError(err?.message || 'Patient portal registration failed.');
    }
  };

  // Quick Demo Handlers (Disabled in real mode, preserved for regression safety)
  const handleQuickDemoSelect = (userEmail: string, role: StaffRole) => {
    setError(null);
    loginAsDemo(userEmail, role).then(() => {
      if (onSuccess) onSuccess();
    });
  };

  const handleDemoPatientSelect = () => {
    setError(null);
    loginAsDemoPatient().then(() => {
      if (onSuccess) onSuccess();
    });
  };

  // Real Firebase Password Reset
  const handleSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) {
      setResetError('Please enter your clinic email.');
      return;
    }
    setResetLoading(true);
    setResetError(null);
    try {
      await sendPasswordReset(resetEmail);
      setResetLoading(false);
      setResetSuccess(
        `Firebase password reset link dispatched to ${resetEmail}. Check your inbox or spam folder.`
      );
    } catch (err: any) {
      setResetLoading(false);
      setResetError(err?.message || 'Failed to send password reset email.');
    }
  };

  const activeModalRole = SYSTEM_ROLES.find((r) => r.id === selectedModalRoleId) || SYSTEM_ROLES[0];
  const ActiveModalRoleIcon = activeModalRole.icon;

  const currentSelectedStaffRoleInfo = SYSTEM_ROLES.find((r) => r.id === regRole) || SYSTEM_ROLES[0];

  return (
    <div className="min-h-screen bg-slate-100/90 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between relative selection:bg-teal-500 selection:text-white transition-colors duration-200">
      {/* Soft Ambient Radial Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-120 sm:w-160 h-96 bg-teal-500/10 dark:bg-teal-500/15 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-80 bg-cyan-500/5 dark:bg-cyan-500/10 rounded-full blur-[120px]" />
      </div>

      {/* Auto-Adjustable Header: Perfectly responsive on all screen sizes */}
      <header className="relative z-20 w-full border-b border-slate-200/90 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/90 backdrop-blur-md transition-colors shrink-0">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-12 sm:h-13 flex items-center justify-between gap-2">
          {/* Brand Area */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-teal-600 via-teal-500 to-cyan-600 flex items-center justify-center text-white shadow-sm shadow-teal-500/20 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white tracking-tight truncate">
                {t.appName}
              </span>
              <span className="hidden sm:inline-flex text-[10px] font-semibold px-1.5 py-0.2 rounded-md bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shrink-0">
                v1.0
              </span>
            </div>
          </div>

          {/* Controls Area */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NetworkStatusPill compact={true} />

            <div className="hidden md:inline-flex">
              <PWAInstallButton />
            </div>

            {/* Compact Language Selector */}
            <div className="relative inline-flex items-center">
              <Globe className="w-3.5 h-3.5 text-slate-400 mr-1 hidden sm:inline shrink-0" />
              <select
                aria-label="Language selector"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
                className="text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-teal-500 cursor-pointer shadow-2xs"
              >
                <option value="en">EN</option>
                <option value="hi">हिंदी</option>
              </select>
            </div>

            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer shrink-0"
              title={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-cyan-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Guaranteed Viewport Fit on All Devices */}
      <main className="relative z-10 flex-1 w-full max-w-md mx-auto px-3.5 sm:px-4 py-2 sm:py-3 flex flex-col justify-start sm:justify-center my-auto overflow-y-auto">
        <div className="mb-1.5 w-full">
          <NetworkStatusBanner />
        </div>

        {/* Executive Authentication Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-xl shadow-slate-200/70 dark:shadow-2xl dark:shadow-black/60 relative overflow-hidden transition-all">
          {/* Top Teal Accent Stripe */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 via-cyan-500 to-teal-600" />

          {/* Top Segmented Terminal Switcher */}
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 dark:bg-slate-950/80 rounded-xl border border-slate-200 dark:border-slate-800 mb-2.5">
            <button
              type="button"
              onClick={() => {
                setPortalMode('staff');
                setError(null);
                setSuccessNotice(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer truncate ${
                portalMode === 'staff'
                  ? 'bg-teal-600 text-white shadow-xs ring-1 ring-teal-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Staff Terminal</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPortalMode('patient');
                setError(null);
                setSuccessNotice(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer truncate ${
                portalMode === 'patient'
                  ? 'bg-teal-600 text-white shadow-xs ring-1 ring-teal-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Patient Portal</span>
            </button>
          </div>

          {/* Heading with Integrated Role Indicator */}
          <div className="mb-2">
            <div className="flex items-center justify-between">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                {portalMode === 'patient'
                  ? patientAuthMode === 'signin'
                    ? 'Patient Portal Sign In'
                    : 'Register Patient Account'
                  : authMode === 'signin'
                  ? 'Clinic Staff Sign In'
                  : 'Request Staff Access'}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setSelectedModalRoleId(portalMode === 'patient' ? 'Patient' : 'Doctor');
                  setShowRoleDirectory(true);
                }}
                className="text-[10px] text-teal-700 dark:text-teal-400 font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
                title="Inspect Clinic Roles & Access Scopes"
              >
                <HelpCircle className="w-3 h-3" />
                <span>Role Info</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {portalMode === 'patient'
                ? 'Doctor appointments, verified prescriptions & receipts.'
                : authMode === 'signin'
                ? 'Doctor · Reception · Pharmacy · Accounts · Super Admin'
                : 'Select your role and submit for administrator verification.'}
            </p>
          </div>

          {/* Sub-Mode Switcher */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950/80 rounded-lg border border-slate-200 dark:border-slate-800 mb-2.5">
            {portalMode === 'staff' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setError(null);
                  }}
                  className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer text-center truncate ${
                    authMode === 'signin'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.auth.signInTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('requestAccess');
                    setError(null);
                  }}
                  className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer text-center truncate ${
                    authMode === 'requestAccess'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.auth.requestAccessTab}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPatientAuthMode('signin');
                    setError(null);
                  }}
                  className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer text-center truncate ${
                    patientAuthMode === 'signin'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Patient Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPatientAuthMode('register');
                    setError(null);
                  }}
                  className={`flex-1 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer text-center truncate ${
                    patientAuthMode === 'register'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Register Account
                </button>
              </>
            )}
          </div>

          {/* Alert Notifications */}
          {error && (
            <div
              role="alert"
              className="mb-2.5 p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-1.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="flex-1 text-[11px] leading-tight">
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss alert"
                className="text-rose-400 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {successNotice && (
            <div
              role="status"
              className="mb-2.5 p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="text-[11px]">{successNotice}</span>
            </div>
          )}

          {/* Official Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isOffline || googleLoading || loading}
            aria-label="Continue with Google"
            className="w-full h-9 px-3 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.99] text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-2xs hover:shadow-xs"
          >
            {googleLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600 dark:text-teal-400" />
                <span>Signing in with Google...</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>{t.auth.continueWithGoogle}</span>
              </>
            )}
          </button>

          {/* Clean Divider */}
          <div className="relative flex items-center justify-center my-2">
            <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
            <span className="bg-white dark:bg-slate-900 px-2 text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-wider absolute">
              {portalMode === 'patient'
                ? patientAuthMode === 'signin'
                  ? 'or patient email'
                  : 'or registration'
                : authMode === 'signin'
                ? 'or clinic email'
                : 'or staff details'}
            </span>
          </div>

          {/* Form Content */}
          {(portalMode === 'staff' && authMode === 'signin') ||
          (portalMode === 'patient' && patientAuthMode === 'signin') ? (
            /* Sign In Form */
            <form onSubmit={handleSignIn} className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  {t.auth.emailLabel}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      portalMode === 'patient'
                        ? 'patient@example.com'
                        : 'dr.sharma@smartcare.clinic'
                    }
                    className="w-full h-9 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:bg-white dark:focus:bg-slate-950 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {t.auth.passwordLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email);
                      setShowForgotPassword(true);
                      setResetSuccess(null);
                      setResetError(null);
                    }}
                    className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    {t.auth.forgotPassword}
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-9 pl-8 pr-9 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:bg-white dark:focus:bg-slate-950 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                    title={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                    aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-teal-600 focus:ring-teal-500 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">{t.auth.rememberMe}</span>
                </label>

                <span className="text-[10px] text-teal-700 dark:text-teal-400 flex items-center gap-1 font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  Real Firebase Auth Active
                </span>
              </div>

              <button
                type="submit"
                disabled={isOffline || loading || googleLoading}
                className="w-full mt-1.5 h-9.5 sm:h-10 bg-teal-600 hover:bg-teal-700 dark:hover:bg-teal-500 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-teal-600/20 active:scale-[0.98] cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.auth.signingIn}</span>
                  </>
                ) : (
                  <>
                    <span>{t.auth.signInButton}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
          ) : portalMode === 'patient' ? (
            /* Patient Registration Form */
            <form onSubmit={handlePatientRegister} className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Full Legal Name *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    required
                    value={patRegName}
                    onChange={(e) => setPatRegName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="w-full h-8.5 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Email Address *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="email"
                    required
                    value={patRegEmail}
                    onChange={(e) => setPatRegEmail(e.target.value)}
                    placeholder="aarav.mehta@example.com"
                    className="w-full h-8.5 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Password (min 6 characters) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type={patRegShowPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={patRegPassword}
                    onChange={(e) => setPatRegPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-8.5 pl-8 pr-8 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setPatRegShowPassword(!patRegShowPassword)}
                    aria-label={patRegShowPassword ? t.auth.hidePassword : t.auth.showPassword}
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                  >
                    {patRegShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isOffline || loading || googleLoading}
                className="w-full mt-1.5 h-9.5 sm:h-10 bg-teal-600 hover:bg-teal-700 dark:hover:bg-teal-500 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-teal-600/20 active:scale-[0.98] cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register Patient Account</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Staff Request Access Form: All 5 Staff Roles Fully Supported */
            <form onSubmit={handleRegister} className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Clinic Role *
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { role: 'Doctor', icon: Stethoscope, label: 'Doctor' },
                    { role: 'Receptionist', icon: UserPlus, label: 'Reception' },
                    { role: 'Pharmacist', icon: Pill, label: 'Pharmacy' },
                    { role: 'Accountant', icon: CreditCard, label: 'Accounts' },
                    { role: 'Admin', icon: ShieldCheck, label: 'Admin' },
                  ].map((item) => {
                    const ItemIcon = item.icon;
                    const isSelected = regRole === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => setRegRole(item.role as StaffRole)}
                        className={`py-1 px-0.5 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                          isSelected
                            ? 'bg-teal-600 text-white border-teal-600 shadow-2xs ring-1 ring-teal-400'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        <ItemIcon className="w-3 h-3" />
                        <span className="text-[10px] font-bold leading-tight truncate w-full text-center">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {/* Live Role Capability Tagline */}
                <p className="text-[10px] text-teal-700 dark:text-teal-400 mt-1 leading-snug truncate">
                  <strong>{currentSelectedStaffRoleInfo.title}:</strong> {currentSelectedStaffRoleInfo.tagline}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  {t.auth.fullNameLabel} *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Dr. Sneha Kulkarni"
                    className="w-full h-8.5 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  {t.auth.emailLabel} *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="staff.member@smartcare.clinic"
                    className="w-full h-8.5 pl-8 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Password (min 6 characters) *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type={regShowPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-8.5 pl-8 pr-8 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setRegShowPassword(!regShowPassword)}
                    aria-label={regShowPassword ? t.auth.hidePassword : t.auth.showPassword}
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                  >
                    {regShowPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                Requires Super Admin authorization before clinic workspace access is granted.
              </p>

              <button
                type="submit"
                disabled={isOffline || loading || googleLoading}
                className="w-full mt-1.5 h-9.5 sm:h-10 bg-teal-600 hover:bg-teal-700 dark:hover:bg-teal-500 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-teal-600/20 active:scale-[0.98] cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t.auth.submitRequest}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Local Demo Sandbox Guard (Disabled in real mode, preserved for regression safety) */}
          {isDemoSandboxEnabled() && (
            <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
                  <FlaskConical className="w-3 h-3" />
                  <span>Demo Sandbox (Offline)</span>
                </span>
                <span className="text-[10px] text-slate-500">Zero Firestore access</span>
              </div>

              {portalMode === 'patient' ? (
                <button
                  type="button"
                  onClick={handleDemoPatientSelect}
                  className="w-full text-left p-1.5 rounded-xl border text-xs bg-amber-50/50 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200 border-amber-200 dark:border-amber-800 flex items-center justify-between"
                >
                  <span className="font-semibold text-xs">Aarav Mehta (Demo Patient)</span>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-600" />
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-1">
                  {demoUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => handleQuickDemoSelect(user.email, user.role)}
                      className="text-left p-1.5 rounded-xl border text-xs bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500 cursor-pointer"
                    >
                      <div className="font-semibold text-[10px] truncate">{user.name}</div>
                      <div className="text-[9px] text-slate-500 truncate">{user.role}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Clinic Role Explorer Strip */}
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <button
            type="button"
            onClick={() => {
              setSelectedModalRoleId('Doctor');
              setShowRoleDirectory(true);
            }}
            className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer text-[11px]"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Clinic Roles & Scopes Directory</span>
            <ChevronRight className="w-3 h-3" />
          </button>

          <span className="text-[10px] text-slate-400 dark:text-slate-500">
            Real Firebase Auth
          </span>
        </div>
      </main>

      {/* Role Directory Modal */}
      {showRoleDirectory && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRoleDirectory(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Clinic Roles and Access Scopes Directory"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-5 shadow-2xl relative my-auto animate-in fade-in zoom-in-95 text-slate-900 dark:text-white max-h-[88vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setShowRoleDirectory(false)}
              aria-label="Close role directory modal"
              className="absolute top-3.5 right-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold">System Roles & Operational Scopes</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Real role capabilities enforced by server-side Firestore security rules
                </p>
              </div>
            </div>

            {/* Quick Role Switcher Pills */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 my-2.5">
              {SYSTEM_ROLES.map((r) => {
                const isSelected = selectedModalRoleId === r.id;
                const RIcon = r.icon;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedModalRoleId(r.id)}
                    className={`py-1.5 px-1 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-600 text-white border-teal-600 shadow-2xs ring-1 ring-teal-400'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <RIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate w-full text-center">{r.id === 'Admin' ? 'Super Admin' : r.id}</span>
                  </button>
                );
              })}
            </div>

            {/* Selected Role Detail */}
            <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ActiveModalRoleIcon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {activeModalRole.title}
                    </h4>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {activeModalRole.department}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 border border-slate-200 dark:border-slate-800 font-semibold shrink-0">
                  {activeModalRole.securityTier}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeModalRole.overview}
              </p>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 block mb-1">
                  Core Clinical Responsibilities
                </span>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                  {activeModalRole.keyResponsibilities.map((resp, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      <span className="leading-snug text-[11px]">{resp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Verified Permission Rights:
                </span>
                <div className="flex flex-wrap gap-1">
                  {activeModalRole.corePermissions.map((perm, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 border border-slate-200 dark:border-slate-800 font-medium"
                    >
                      {perm}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Need access? Request in Staff Access tab.
              </span>
              <button
                type="button"
                onClick={() => setShowRoleDirectory(false)}
                className="px-3.5 py-1.5 bg-slate-900 dark:bg-teal-600 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 dark:hover:bg-teal-500 cursor-pointer transition-colors"
              >
                Close Directory
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForgotPassword(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.auth.forgotPassword}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl max-w-sm w-full p-4 sm:p-5 shadow-2xl relative animate-in fade-in zoom-in-95 text-slate-900 dark:text-white"
          >
            <button
              type="button"
              onClick={() => setShowForgotPassword(false)}
              aria-label="Close reset password modal"
              className="absolute top-3.5 right-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold">{t.auth.forgotPassword}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Firebase Password Reset</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 mb-3 leading-relaxed">
              {t.auth.resetInstructions}
            </p>

            {resetError && (
              <div
                role="alert"
                className="mb-2.5 p-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span className="text-[11px]">{resetError}</span>
              </div>
            )}

            {resetSuccess ? (
              <div className="p-3 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-2xl text-xs text-teal-800 dark:text-teal-200 space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-teal-700 dark:text-teal-300 text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Password Reset Link Dispatched</span>
                </div>
                <p className="leading-relaxed text-[11px]">{resetSuccess}</p>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="w-full py-1.5 px-3 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  {t.auth.backToLogin}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendReset} className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.emailLabel}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                      <Mail className="w-3.5 h-3.5" />
                    </div>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                      placeholder="dr.sharma@smartcare.clinic"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(false)}
                    className="px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={isOffline || resetLoading}
                    className="px-3.5 py-1 text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white rounded-xl cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    {resetLoading ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{t.auth.sendingReset}</span>
                      </>
                    ) : (
                      <span>{t.auth.sendResetLink}</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Responsive Compact Footer */}
      <footer className="relative z-10 w-full border-t border-slate-200/90 dark:border-slate-800/80 bg-white/95 dark:bg-slate-950/90 backdrop-blur-md shrink-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-9 sm:h-10 flex items-center justify-between text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">SmartCare Clinic & Pharmacy System · v1.0</span>
          <span className="font-mono text-[10px] sm:text-[11px] text-teal-700 dark:text-teal-400 font-semibold shrink-0">
            Real Firebase Auth Active
          </span>
        </div>
      </footer>
    </div>
  );
};
