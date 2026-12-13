import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNetwork } from '../../context/NetworkContext';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';
import {
  Activity,
  MailCheck,
  ShieldAlert,
  Clock,
  Link2,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  Send,
  UserCheck,
  XCircle,
} from 'lucide-react';

export const PatientAccessGateScreen: React.FC = () => {
  const {
    patientAccount,
    firebaseUser,
    isPatientEmailVerified,
    isDemoPatient,
    resendPatientVerificationEmail,
    checkPatientEmailVerification,
    logout,
  } = useAuth();
  const {
    patientLinkRequests,
    submitPatientLinkRequest,
    refreshPatientWorkspace,
    formatDateTime,
  } = useData();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const { isOffline } = useNetwork();
  const isLiveOffline = !isDemoPatient && isOffline;

  const [claimedPatientCode, setClaimedPatientCode] = useState(
    patientAccount?.claimedPatientCode || ''
  );
  const [claimedName, setClaimedName] = useState(patientAccount?.name || '');
  const [claimedPhone, setClaimedPhone] = useState(patientAccount?.claimedPhone || '');
  const [claimedDobOrAge, setClaimedDobOrAge] = useState(
    patientAccount?.claimedDobOrAge || ''
  );
  const [notes, setNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [verifMessage, setVerifMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const status = patientAccount?.status || 'unlinked';
  const latestRequest = patientLinkRequests.find(
    (r) => r.patientUid === patientAccount?.uid
  );

  const handleResendEmail = async () => {
    setBusy(true);
    setError(null);
    setVerifMessage(null);
    try {
      await resendPatientVerificationEmail();
      setVerifMessage(
        `Verification email sent to ${patientAccount?.email}. Open the verification link, then click "Check Verification Status".`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to dispatch verification email right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setBusy(true);
    setError(null);
    setVerifMessage(null);
    try {
      const ok = await checkPatientEmailVerification();
      if (ok) {
        setSuccessMsg('Email verified! You can now submit your clinic record linking claim.');
      } else {
        setVerifMessage(
          'Email is not verified yet. Please click the verification link in your inbox (or spam folder).'
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to refresh verification state.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimedName.trim() || !claimedPhone.trim()) {
      setError('Full name and registered mobile phone number are required.');
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await submitPatientLinkRequest({
        claimedPatientCode: claimedPatientCode.trim() || undefined,
        claimedName: claimedName.trim(),
        claimedPhone: claimedPhone.trim(),
        claimedDobOrAge: claimedDobOrAge.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setSuccessMsg(
        'Your linking claim has been sent to the clinic front desk. Protected records stay locked until verified by clinic staff.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to submit record-linking request.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setError(null);
    try {
      await refreshPatientWorkspace();
    } catch (err: any) {
      setError(err?.message || 'Unable to refresh account status.');
    } finally {
      setBusy(false);
    }
  };

  const showClaimForm =
    isPatientEmailVerified && (status === 'unlinked' || status === 'rejected');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors">
      {/* Header */}
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="font-bold text-base sm:text-lg text-slate-900 dark:text-white tracking-tight truncate block">
              SmartCare Patient Portal
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Identity & Record-Linking Security Gate
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NetworkStatusPill isDemoMode={isDemoPatient} />
          <select
            aria-label="Language selector"
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-2 py-1 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <option value="en">EN</option>
            <option value="hi">हिंदी</option>
          </select>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Status Banner */}
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
            <div className="flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  !isPatientEmailVerified
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600'
                    : status === 'suspended' || status === 'rejected'
                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600'
                    : status === 'pending_verification'
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600'
                    : 'bg-teal-50 dark:bg-teal-950/50 text-teal-600'
                }`}
              >
                {!isPatientEmailVerified ? (
                  <MailCheck className="w-6 h-6" />
                ) : status === 'suspended' ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : status === 'rejected' ? (
                  <XCircle className="w-6 h-6" />
                ) : status === 'pending_verification' ? (
                  <Clock className="w-6 h-6" />
                ) : (
                  <Link2 className="w-6 h-6" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                    {!isPatientEmailVerified
                      ? 'Verify Your Email Address'
                      : status === 'suspended'
                      ? 'Portal Access Suspended'
                      : status === 'rejected'
                      ? 'Record Link Claim Declined'
                      : status === 'pending_verification'
                      ? 'Awaiting Clinic Staff Approval'
                      : 'Link Your Clinic Patient Record'}
                  </h1>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {isDemoPatient ? 'Demo' : status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Signed in as <strong className="text-slate-800 dark:text-slate-200">{patientAccount?.email || firebaseUser?.email}</strong>
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4 text-xs">
            <NetworkStatusBanner isDemoMode={isDemoPatient} />
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {verifMessage && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{verifMessage}</span>
              </div>
            )}

            {/* Gate 1: Email Verification Required */}
            {!isPatientEmailVerified && (
              <div className="space-y-4">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  To protect medical records, SmartCare Clinic requires email verification before you can submit a patient-record linking claim or view protected health data.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isLiveOffline || busy}
                    onClick={handleCheckVerified}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Check Verification Status</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLiveOffline || busy}
                    onClick={handleResendEmail}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Resend Verification Email</span>
                  </button>
                </div>
              </div>
            )}

            {/* Gate 2: Suspended */}
            {isPatientEmailVerified && status === 'suspended' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-1">
                  <p className="font-semibold">Portal Access Restricted by Clinic Administration</p>
                  <p>
                    {patientAccount?.rejectionReason ||
                      'Your patient portal link is currently suspended. Please contact the SmartCare Clinic front desk with your Patient ID and photo ID to restore access.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isLiveOffline || busy}
                  onClick={handleRefresh}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>Refresh Status</span>
                </button>
              </div>
            )}

            {/* Gate 3: Pending Staff Verification */}
            {isPatientEmailVerified && status === 'pending_verification' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2 text-blue-900 dark:text-blue-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-blue-600" />
                    <span>Verification Request Under Review</span>
                  </div>
                  <p className="leading-relaxed">
                    Reception or Clinic Administration is verifying your identity against your clinic registration before unlocking appointments, approved prescriptions, and invoices.
                  </p>
                  {latestRequest && (
                    <div className="pt-2 border-t border-blue-200/70 dark:border-blue-800/70 font-mono text-[11px] space-y-0.5">
                      <div>Claimed Name: {latestRequest.claimedName}</div>
                      <div>Phone: {latestRequest.claimedPhone}</div>
                      {latestRequest.claimedPatientCode && (
                        <div>Patient ID Claimed: {latestRequest.claimedPatientCode}</div>
                      )}
                      <div>Submitted: {formatDateTime(latestRequest.createdAt)}</div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isLiveOffline || busy}
                  onClick={handleRefresh}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>Refresh Approval Status</span>
                </button>
              </div>
            )}

            {/* Gate 4: Unlinked or Rejected Claim Form */}
            {showClaimForm && (
              <form onSubmit={handleSubmitClaim} className="space-y-3.5">
                {status === 'rejected' && (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200">
                    <span className="font-semibold block">Previous Request Declined:</span>
                    <span>
                      {patientAccount?.rejectionReason ||
                        latestRequest?.reviewNotes ||
                        'Submitted details did not match a clinic registration. You may update your claim details below and resubmit.'}
                    </span>
                  </div>
                )}

                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Enter the details recorded at the clinic reception desk. Once a receptionist or administrator approves your claim, your portal will unlock automatically.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Registered Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={claimedName}
                      onChange={(e) => setClaimedName(e.target.value)}
                      placeholder="e.g. Aarav Mehta"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Registered Mobile Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={claimedPhone}
                      onChange={(e) => setClaimedPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Clinic Patient ID (if known)
                    </label>
                    <input
                      type="text"
                      value={claimedPatientCode}
                      onChange={(e) => setClaimedPatientCode(e.target.value)}
                      placeholder="SC-2026-1042"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Age or Date of Birth
                    </label>
                    <input
                      type="text"
                      value={claimedDobOrAge}
                      onChange={(e) => setClaimedDobOrAge(e.target.value)}
                      placeholder="e.g. 34 or 1992-05-14"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Additional Notes for Front Desk
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note to help reception verify your visit"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLiveOffline || busy}
                  className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Verification Request...</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" />
                      <span>Submit Linking Request to Clinic</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 text-center text-[11px] text-slate-400">
        SmartCare Clinic Patient Portal · Protected records require email verification & clinic staff linking approval
      </footer>
    </div>
  );
};
