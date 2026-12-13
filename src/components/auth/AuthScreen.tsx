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
} from 'lucide-react';
import { PortalAccountType, StaffRole } from '../../types/clinic';
import { useNetwork } from '../../context/NetworkContext';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';

interface AuthScreenProps {
  onSuccess?: () => void;
}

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
  const [regRole, setRegRole] = useState<StaffRole>('Receptionist');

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

  // Forgot password modal state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (!showForgotPassword) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowForgotPassword(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForgotPassword]);

  // Handle Google Sign In (Staff or Patient Portal)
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

  // Handle Email/Password Sign In (Staff or Patient Portal)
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

  // Handle Quick Demo Staff Sandbox
  const handleQuickDemoSelect = (userEmail: string, role: StaffRole) => {
    setError(null);
    loginAsDemo(userEmail, role).then(() => {
      if (onSuccess) onSuccess();
    });
  };

  // Handle Demo Patient Portal Preview
  const handleDemoPatientSelect = () => {
    setError(null);
    loginAsDemoPatient().then(() => {
      if (onSuccess) onSuccess();
    });
  };

  // Handle Real Firebase Password Reset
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
        `Firebase password reset email dispatched to ${resetEmail}. Check your inbox or spam folder.`
      );
    } catch (err: any) {
      setResetLoading(false);
      setResetError(err?.message || 'Failed to send password reset email.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between text-slate-800 dark:text-slate-100 transition-colors">
      {/* Top utility bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-teal-600 flex items-center justify-center text-white shadow-xs">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="font-bold text-lg text-slate-900 dark:text-white tracking-tight">
              {t.appName}
            </span>
            <span className="hidden sm:inline-block ml-2 text-xs text-slate-500 dark:text-slate-400">
              {t.appTagline}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <NetworkStatusPill />
          <PWAInstallButton />
          {/* Language Selector */}
          <div className="relative inline-flex items-center">
            <Globe className="w-4 h-4 text-slate-500 mr-1.5" />
            <select
              aria-label="Language selector"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
              className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-2 py-1 text-slate-700 dark:text-slate-300 focus:outline-hidden focus:ring-1 focus:ring-teal-500 cursor-pointer"
            >
              <option value="en">English (EN)</option>
              <option value="hi">हिंदी (HI)</option>
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            title={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </header>

      {/* Main Login Card Area */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-xl">
          <div className="mb-4">
            <NetworkStatusBanner />
          </div>
          {/* Firebase Active Connection Banner */}
          <div className="mb-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-xl p-3.5 flex items-start gap-3 text-xs text-teal-900 dark:text-teal-200">
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Firebase Cloud Authentication & Security Active</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-teal-100 dark:bg-teal-900 text-teal-800 dark:text-teal-200 font-medium">
                  asia-southeast1
                </span>
              </div>
              <p className="mt-0.5 text-teal-700 dark:text-teal-300/80">
                Connected to project <strong className="font-mono">smartcare-clinic-eabc0</strong>. Staff authorization enforced by server-side Firestore security rules.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            {/* Card Header with Branding */}
            <div className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {portalMode === 'patient' ? 'SmartCare Patient Portal' : t.auth.title}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {portalMode === 'patient'
                      ? 'Book appointments, view approved prescriptions, and track invoices.'
                      : t.auth.subtitle}
                  </p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-100 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                  {portalMode === 'patient' ? (
                    <HeartPulse className="w-6 h-6" />
                  ) : (
                    <Stethoscope className="w-6 h-6" />
                  )}
                </div>
              </div>

              {/* Top-Level Portal Switcher */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('staff');
                    setError(null);
                    setSuccessNotice(null);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    portalMode === 'staff'
                      ? 'bg-slate-900 dark:bg-teal-600 border-slate-900 dark:border-teal-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>Clinic Staff Terminal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPortalMode('patient');
                    setError(null);
                    setSuccessNotice(null);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    portalMode === 'patient'
                      ? 'bg-teal-600 border-teal-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <HeartPulse className="w-3.5 h-3.5" />
                  <span>Patient Portal</span>
                </button>
              </div>

              {/* Sub-Mode Switcher Tabs */}
              {portalMode === 'staff' ? (
                <div className="mt-3 flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      authMode === 'signin'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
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
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      authMode === 'requestAccess'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t.auth.requestAccessTab}
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setPatientAuthMode('signin');
                      setError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      patientAuthMode === 'signin'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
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
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      patientAuthMode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Create Patient Account
                  </button>
                </div>
              )}
            </div>

            {/* Form Body */}
            <div className="p-6 sm:p-8 space-y-4">
              {/* Error Alert */}
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-semibold block mb-0.5">Authentication Notice</span>
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label="Dismiss authentication notice"
                    className="text-rose-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Success Alert */}
              {successNotice && (
                <div role="status" className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successNotice}</span>
                </div>
              )}

              {/* OFFICIAL GOOGLE-BRANDED BUTTON (Google Brand Guidelines compliant) */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isOffline || googleLoading || loading}
                aria-label="Continue with Google"
                className="w-full h-11 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-slate-100 dark:active:bg-slate-700 text-slate-700 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-sm flex items-center justify-center gap-3 transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {googleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600 dark:text-teal-400" />
                    <span>Signing in with Google...</span>
                  </>
                ) : (
                  <>
                    {/* Authentic Multicolor Google 'G' Logo SVG */}
                    <svg
                      className="w-4.5 h-4.5 shrink-0"
                      viewBox="0 0 24 24"
                      xmlns="http://www.w3.org/2000/svg"
                    >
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

              {/* Divider */}
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
                <span className="bg-white dark:bg-slate-900 px-3 text-[11px] text-slate-400 uppercase tracking-wider absolute">
                  {portalMode === 'patient'
                    ? patientAuthMode === 'signin'
                      ? 'or patient email sign in'
                      : 'or create a patient portal account'
                    : authMode === 'signin'
                    ? 'or clinic email login'
                    : 'or register with staff credentials'}
                </span>
              </div>

              {/* Active Form */}
              {(portalMode === 'staff' && authMode === 'signin') ||
              (portalMode === 'patient' && patientAuthMode === 'signin') ? (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.auth.emailLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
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
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                        className="text-xs text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        {t.auth.forgotPassword}
                      </button>
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        title={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                        aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 text-teal-600 rounded border-slate-300 dark:border-slate-700 dark:bg-slate-800 focus:ring-teal-500 cursor-pointer"
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        {t.auth.rememberMe}
                      </span>
                    </label>

                    <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      HIPAA / DISHA Compliant
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isOffline || loading || googleLoading}
                    className="w-full mt-2 py-2.5 px-4 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t.auth.signingIn}</span>
                      </>
                    ) : (
                      <>
                        <span>{t.auth.signInButton}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : portalMode === 'patient' ? (
                /* Patient Portal Registration Form */
                <form onSubmit={handlePatientRegister} className="space-y-3.5">
                  <div className="p-3 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 rounded-lg text-xs text-teal-800 dark:text-teal-200">
                    <p className="font-semibold mb-0.5">Patient Privacy & Verification</p>
                    <p className="text-[11px] leading-relaxed">
                      New patient accounts require email verification and front-desk verification before viewing clinic records or booking appointments.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={patRegName}
                        onChange={(e) => setPatRegName(e.target.value)}
                        placeholder="Aarav Mehta"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Email Address *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        required
                        value={patRegEmail}
                        onChange={(e) => setPatRegEmail(e.target.value)}
                        placeholder="aarav.mehta@example.com"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Password (min 6 characters) *
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={patRegShowPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={patRegPassword}
                        onChange={(e) => setPatRegPassword(e.target.value)}
                        placeholder="Choose a strong password"
                        className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setPatRegShowPassword(!patRegShowPassword)}
                        aria-label={patRegShowPassword ? t.auth.hidePassword : t.auth.showPassword}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {patRegShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isOffline || loading || googleLoading}
                    className="w-full mt-2 py-2.5 px-4 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>Register Patient Portal Account</span>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                /* Request Staff Access Form */
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-800 dark:text-amber-300">
                    <p className="font-semibold mb-0.5">Staff Onboarding Protocol</p>
                    <p className="text-[11px] leading-relaxed">
                      New staff registrations are created with <strong className="font-mono">status: 'pending'</strong>. You will be routed to the Access Pending screen until clinic administration verifies your role in Firestore.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.fullNameLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Dr. Sneha Kulkarni"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.emailLabel}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="staff.member@smartcare.clinic"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.requestedRoleLabel}
                    </label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500"
                    >
                      <option value="Receptionist">Receptionist (Front Desk & Appointments)</option>
                      <option value="Doctor">Doctor (Clinical Outpatient & Prescriptions)</option>
                      <option value="Pharmacist">Pharmacist (Pharmacy & Dispensing)</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Privileged roles (Admin, Accountant) can only be assigned internally by an active Clinic Admin.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.passwordLabel} (min 6 characters)
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={regShowPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Secure password"
                        className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => setRegShowPassword(!regShowPassword)}
                        aria-label={regShowPassword ? t.auth.hidePassword : t.auth.showPassword}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {regShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isOffline || loading || googleLoading}
                    className="w-full mt-2 py-2.5 px-4 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting Request...</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>{t.auth.submitRequest}</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Clearly Isolated Local Demo Sandbox Preview */}
              {isDemoSandboxEnabled() && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5" />
                      <span>Local Demo Sandbox (Offline Preview)</span>
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Fictional sample data only · Zero Firestore access
                    </span>
                  </div>

                  {portalMode === 'patient' ? (
                    <button
                      type="button"
                      onClick={handleDemoPatientSelect}
                      className="w-full text-left p-2.5 rounded-lg border text-xs transition-all bg-amber-50/50 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200 border-amber-200 dark:border-amber-800/80 hover:border-amber-400 cursor-pointer flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold">Aarav Mehta (SC-2026-1042) — Demo Patient</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Preview patient dashboard, approved Rx, appointments & invoices locally
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-600 shrink-0" />
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {demoUsers.map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => handleQuickDemoSelect(user.email, user.role)}
                          className="text-left p-2 rounded-lg border text-xs transition-all bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-500 dark:hover:border-amber-500 cursor-pointer group"
                        >
                          <div className="font-semibold truncate group-hover:text-amber-600 dark:group-hover:text-amber-400">
                            {user.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {user.role} (Demo)
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Terminal Status Footer */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Terminal: OPD-PUNE-CENTRAL-01</span>
              <span className="text-teal-600 dark:text-teal-400 font-medium">
                Firebase Firestore Active
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Forgot Password Modal (Real Firebase Auth sendPasswordResetEmail) */}
      {showForgotPassword && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowForgotPassword(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.auth.forgotPassword}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-xl relative animate-in fade-in zoom-in-95"
          >
            <button
              type="button"
              onClick={() => setShowForgotPassword(false)}
              aria-label="Close reset password modal"
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.auth.forgotPassword}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {t.auth.resetInstructions}
            </p>

            {resetError && (
              <div role="alert" className="mb-3 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccess ? (
              <div className="p-4 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg text-xs text-teal-800 dark:text-teal-200 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Password Reset Email Sent
                </div>
                <p>{resetSuccess}</p>
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="mt-2 text-xs font-semibold text-teal-700 dark:text-teal-300 underline cursor-pointer"
                >
                  {t.auth.backToLogin}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendReset} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.auth.emailLabel}
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                    placeholder="dr.sharma@smartcare.clinic"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(false)}
                    className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={isOffline || resetLoading}
                    className="px-3 py-1.5 text-xs bg-slate-900 dark:bg-teal-600 text-white rounded-md font-medium hover:bg-slate-800 dark:hover:bg-teal-500 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    {resetLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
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

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
        SmartCare Clinic & Pharmacy Management Suite · Phase 2 Security Architecture
      </footer>
    </div>
  );
};
