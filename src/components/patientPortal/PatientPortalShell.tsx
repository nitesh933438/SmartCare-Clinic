import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Appointment,
  Consultation,
  CorrectionField,
  Invoice,
  PatientPortalNavTab,
} from '../../types/clinic';
import {
  computeDoctorAvailableSlots,
  detectUrlCrossPatientSpoof,
  evaluateAppointmentCancellation,
} from '../../lib/patientPortal';
import { PrescriptionPrintModal } from '../consultations/PrescriptionPrintModal';
import { InvoiceModal } from '../billing/InvoiceModal';
import { useNetwork } from '../../context/NetworkContext';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { NetworkStatusBanner, NetworkStatusPill } from '../pwa/NetworkStatusIndicator';
import { OfflineScreen } from '../pwa/OfflineScreen';
import {
  Activity,
  LayoutDashboard,
  Calendar,
  Stethoscope,
  FileText,
  Receipt,
  User,
  Bell,
  LogOut,
  Sun,
  Moon,
  RefreshCw,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Printer,
  Eye,
  Plus,
  X,
  Phone,
  MapPin,
  HeartPulse,
  Send,
  Loader2,
  Menu,
} from 'lucide-react';

const NAV_ITEMS: { id: PatientPortalNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'consultations', label: 'Consultations', icon: Stethoscope },
  { id: 'prescriptions', label: 'Prescriptions', icon: FileText },
  { id: 'billing', label: 'Invoices & Payments', icon: Receipt },
  { id: 'profile', label: 'Profile & Corrections', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

export const PatientPortalShell: React.FC = () => {
  const {
    patientAccount,
    firebaseUser,
    isDemoPatient,
    logout,
  } = useAuth();
  const {
    clinicSettings,
    doctors,
    appointments,
    appointmentSlots,
    myPatientRecord,
    patientScopedAppointments,
    patientScopedConsultations,
    patientScopedInvoices,
    patientScopedPayments,
    patientScopedRefunds,
    patientScopedNotifications,
    patientCorrectionRequests,
    patientLoading,
    refreshPatientWorkspace,
    bookPatientPortalAppointment,
    requestPatientAppointmentCancellation,
    updateOwnPatientContact,
    submitPatientCorrectionRequest,
    markPatientNotificationRead,
    markAllPatientNotificationsRead,
    formatDate,
    formatDateTime,
    formatCurrency,
    getClinicToday,
  } = useData();
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const { isOffline } = useNetwork();
  const isLiveOffline = !(isDemoPatient || !firebaseUser) && isOffline;

  const [activeTab, setActiveTab] = useState<PatientPortalNavTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals
  const [selectedRxConsultation, setSelectedRxConsultation] = useState<Consultation | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  // Booking form state
  const activeDoctors = useMemo(() => doctors.filter((d) => d.active), [doctors]);
  const [bookDoctor, setBookDoctor] = useState(activeDoctors[0]?.name || '');
  const [bookDate, setBookDate] = useState(() => getClinicToday());
  const [bookTime, setBookTime] = useState('');
  const [bookType, setBookType] = useState<Appointment['type']>('Consultation');
  const [bookSymptoms, setBookSymptoms] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const portalBookingSubmittingRef = useRef(false);
  const portalBookingIdempotencyKeyRef = useRef<string>(
    `portal_apt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );
  const [bookingNotice, setBookingNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Cancellation request state
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  // Contact edit state
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editEcName, setEditEcName] = useState('');
  const [editEcRel, setEditEcRel] = useState('');
  const [editEcPhone, setEditEcPhone] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactNotice, setContactNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Correction request state
  const [corrField, setCorrField] = useState<CorrectionField>('allergies');
  const [corrValue, setCorrValue] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [corrBusy, setCorrBusy] = useState(false);
  const [corrNotice, setCorrNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sync contact inputs when patient record loads
  useEffect(() => {
    if (myPatientRecord) {
      setEditPhone(myPatientRecord.phone || '');
      setEditAddress(myPatientRecord.address || '');
      setEditEcName(myPatientRecord.emergencyContact?.name || '');
      setEditEcRel(myPatientRecord.emergencyContact?.relationship || '');
      setEditEcPhone(myPatientRecord.emergencyContact?.phone || '');
    }
  }, [myPatientRecord]);

  useEffect(() => {
    if (!bookDoctor && activeDoctors.length > 0) {
      setBookDoctor(activeDoctors[0].name);
    }
  }, [activeDoctors, bookDoctor]);

  const spoofCheck = useMemo(() => {
    if (typeof window === 'undefined') return { spoofed: false };
    return detectUrlCrossPatientSpoof(
      window.location.search,
      myPatientRecord?.id,
      myPatientRecord?.patientId
    );
  }, [myPatientRecord?.id, myPatientRecord?.patientId]);

  const selectedDocObj = useMemo(
    () => activeDoctors.find((d) => d.name === bookDoctor) || activeDoctors[0],
    [activeDoctors, bookDoctor]
  );

  const slotComputation = useMemo(() => {
    return computeDoctorAvailableSlots({
      doctor: selectedDocObj,
      date: bookDate,
      clinicSettings,
      appointments: isDemoPatient ? appointments : patientScopedAppointments,
      slotLocks: appointmentSlots,
    });
  }, [
    selectedDocObj,
    bookDate,
    clinicSettings,
    isDemoPatient,
    appointments,
    patientScopedAppointments,
    appointmentSlots,
  ]);

  const unreadNotifsCount = useMemo(() => {
    const uid = patientAccount?.uid;
    if (!uid) return 0;
    return patientScopedNotifications.filter((n) => !n.readByUids.includes(uid)).length;
  }, [patientScopedNotifications, patientAccount?.uid]);

  const clinicToday = getClinicToday();
  const upcomingAppointments = useMemo(
    () =>
      patientScopedAppointments.filter(
        (a) => a.status !== 'Cancelled' && a.status !== 'Completed' && a.date >= clinicToday
      ),
    [patientScopedAppointments, clinicToday]
  );

  const billingTotals = useMemo(() => {
    const billed = patientScopedInvoices
      .filter((inv) => inv.status !== 'Cancelled' && inv.paymentStatus !== 'Cancelled')
      .reduce((sum, inv) => sum + inv.grandTotal, 0);
    const paid = patientScopedInvoices
      .filter((inv) => inv.status !== 'Cancelled' && inv.paymentStatus !== 'Cancelled')
      .reduce(
        (sum, inv) =>
          sum +
          (inv.paidAmount !== undefined
            ? inv.paidAmount
            : inv.paymentStatus === 'Paid'
            ? inv.grandTotal
            : 0),
        0
      );
    const refunded = patientScopedRefunds
      .filter((r) => r.status === 'Approved')
      .reduce((sum, r) => sum + r.amount, 0);
    return {
      billed,
      paid,
      due: Math.max(0, billed - paid),
      refunded,
    };
  }, [patientScopedInvoices, patientScopedRefunds]);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (portalBookingSubmittingRef.current || bookingBusy) return;
    if (!selectedDocObj || !bookTime) {
      setBookingNotice({ type: 'err', text: 'Please select an available time slot.' });
      return;
    }
    portalBookingSubmittingRef.current = true;
    setBookingBusy(true);
    setBookingNotice(null);
    try {
      const created = await bookPatientPortalAppointment({
        doctorName: selectedDocObj.name,
        department: selectedDocObj.department,
        date: bookDate,
        time: bookTime,
        type: bookType,
        symptoms: bookSymptoms,
        idempotencyKey: portalBookingIdempotencyKeyRef.current,
      });
      portalBookingIdempotencyKeyRef.current = `portal_apt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      setBookingNotice({
        type: 'ok',
        text: `Appointment booked with ${created.doctorName} on ${formatDate(created.date)} at ${created.time} (Token #${created.tokenNumber}).`,
      });
      setBookTime('');
      setBookSymptoms('');
    } catch (err: any) {
      setBookingNotice({ type: 'err', text: err?.message || 'Unable to book appointment.' });
    } finally {
      portalBookingSubmittingRef.current = false;
      setBookingBusy(false);
    }
  };

  const handleConfirmCancel = async (appointmentId: string) => {
    setCancelBusy(true);
    setBookingNotice(null);
    try {
      await requestPatientAppointmentCancellation(appointmentId, cancelReason);
      setCancelTargetId(null);
      setCancelReason('');
      setBookingNotice({
        type: 'ok',
        text: 'Cancellation request sent to clinic reception for confirmation.',
      });
    } catch (err: any) {
      setBookingNotice({ type: 'err', text: err?.message || 'Cancellation failed.' });
    } finally {
      setCancelBusy(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactBusy(true);
    setContactNotice(null);
    try {
      await updateOwnPatientContact({
        phone: editPhone,
        address: editAddress,
        emergencyContact: {
          name: editEcName,
          relationship: editEcRel,
          phone: editEcPhone,
        },
      });
      setContactNotice({ type: 'ok', text: 'Your contact & emergency details have been updated.' });
    } catch (err: any) {
      setContactNotice({ type: 'err', text: err?.message || 'Unable to update contact details.' });
    } finally {
      setContactBusy(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCorrBusy(true);
    setCorrNotice(null);
    try {
      const currentVal =
        corrField === 'name'
          ? myPatientRecord?.name
          : corrField === 'age'
          ? String(myPatientRecord?.age ?? '')
          : corrField === 'gender'
          ? myPatientRecord?.gender
          : corrField === 'bloodGroup'
          ? myPatientRecord?.bloodGroup
          : corrField === 'allergies'
          ? myPatientRecord?.allergies.join(', ')
          : corrField === 'chronicConditions'
          ? (myPatientRecord?.chronicConditions || []).join(', ')
          : '';
      await submitPatientCorrectionRequest({
        fieldName: corrField,
        currentValue: currentVal,
        requestedValue: corrValue,
        reason: corrReason,
      });
      setCorrValue('');
      setCorrReason('');
      setCorrNotice({
        type: 'ok',
        text: 'Correction request submitted to clinic reception for verification.',
      });
    } catch (err: any) {
      setCorrNotice({ type: 'err', text: err?.message || 'Failed to submit correction request.' });
    } finally {
      setCorrBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row transition-colors">
      {/* Patient-Only Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                {clinicSettings.clinicName}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Patient Portal
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-600"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {myPatientRecord?.name || patientAccount?.name}
          </div>
          <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400 mt-0.5">
            ID: {myPatientRecord?.patientId || patientAccount?.linkedPatientId || 'Verified'}
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      isActive ? 'bg-white text-teal-700' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {unreadNotifsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-[10px] text-slate-500 dark:text-slate-400">
            {isDemoPatient || !firebaseUser
              ? 'Demo Patient Sandbox (Local Only)'
              : 'Verified Firebase Patient Session'}
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Patient Portal'}
            </h1>
            {isDemoPatient || !firebaseUser ? (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                Demo Sandbox (Local Only)
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300">
                Own-Record Protected
              </span>
            )}
            <NetworkStatusPill isDemoMode={isDemoPatient || !firebaseUser} />
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => refreshPatientWorkspace()}
              disabled={patientLoading || isLiveOffline}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              title="Refresh records"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${patientLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <select
              aria-label="Language selector"
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <option value="en">EN</option>
              <option value="hi">हिंदी</option>
            </select>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-5">
          <NetworkStatusBanner isDemoMode={isDemoPatient || !firebaseUser} />

          {isLiveOffline && !myPatientRecord && !patientLoading && (
            <OfflineScreen
              title="Internet Connection Required for Patient Portal"
              subtitle="Live appointments, approved prescriptions, and billing statements require an active internet connection."
              onRetry={() => void refreshPatientWorkspace()}
              onSignOut={() => void logout()}
            />
          )}

          {spoofCheck.spoofed && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Cross-Patient Access Blocked</span>
                <span>
                  Request for external patient identifier ({spoofCheck.attemptedId}) was denied. Only records linked to your verified Patient ID ({myPatientRecord?.patientId}) are accessible.
                </span>
              </div>
            </div>
          )}

          {/* DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                    Welcome Back
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {myPatientRecord?.name || patientAccount?.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Patient ID: <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{myPatientRecord?.patientId}</span> · Age {myPatientRecord?.age}y ({myPatientRecord?.gender}) · Blood Group <span className="font-mono font-bold">{myPatientRecord?.bloodGroup}</span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('appointments')}
                    className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Book Appointment</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('prescriptions')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    View Prescriptions
                  </button>
                </div>
              </div>

              {myPatientRecord && myPatientRecord.allergies.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>Recorded Allergies:</strong> {myPatientRecord.allergies.join(', ')}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Upcoming Visits</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">
                    {upcomingAppointments.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {upcomingAppointments[0]
                      ? `Next: ${formatDate(upcomingAppointments[0].date)} (${upcomingAppointments[0].time})`
                      : 'No upcoming visits'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Approved Prescriptions</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-teal-600 dark:text-teal-400">
                    {patientScopedConsultations.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Doctor-signed prescriptions only
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Invoices Total</div>
                  <div className="text-2xl font-bold font-mono mt-1 text-slate-900 dark:text-white">
                    {formatCurrency(billingTotals.billed)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Paid: {formatCurrency(billingTotals.paid)}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">Balance Due</div>
                  <div
                    className={`text-2xl font-bold font-mono mt-1 ${
                      billingTotals.due > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(billingTotals.due)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {patientScopedPayments.length} payment receipt(s)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Recent Approved Consultations */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Latest Approved Prescriptions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('prescriptions')}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {patientScopedConsultations.slice(0, 3).map((con) => (
                    <div
                      key={con.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {con.diagnosis}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {con.doctorName} · {formatDate(con.date)} · {con.prescriptions.length} medication(s)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedRxConsultation(con)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View Rx</span>
                      </button>
                    </div>
                  ))}
                  {patientScopedConsultations.length === 0 && (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No approved prescriptions on file yet. Draft consultation notes stay hidden until signed by your doctor.
                    </p>
                  )}
                </div>

                {/* Recent Invoices */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Recent Invoices
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('billing')}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  {patientScopedInvoices.slice(0, 3).map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDate(inv.date)} · {inv.paymentStatus}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {formatCurrency(inv.grandTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Invoice</span>
                        </button>
                      </div>
                    </div>
                  ))}
                  {patientScopedInvoices.length === 0 && (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No invoices recorded for your patient profile yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* APPOINTMENTS TAB */}
          {activeTab === 'appointments' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              {/* Book New Appointment */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Book New Appointment
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Live clinic schedule & zero-double-booking slot lock
                  </p>
                </div>

                {bookingNotice && (
                  <div
                    className={`p-3 rounded-lg text-xs border ${
                      bookingNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {bookingNotice.text}
                  </div>
                )}

                <form onSubmit={handleBookAppointment} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Attending Doctor</label>
                    <select
                      value={bookDoctor}
                      onChange={(e) => {
                        setBookDoctor(e.target.value);
                        setBookTime('');
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {activeDoctors.map((docItem) => (
                        <option key={docItem.id} value={docItem.name}>
                          {docItem.name} — {docItem.department} ({formatCurrency(docItem.consultationFee)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Date</label>
                      <input
                        type="date"
                        min={clinicToday}
                        value={bookDate}
                        onChange={(e) => {
                          setBookDate(e.target.value);
                          setBookTime('');
                        }}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Visit Type</label>
                      <select
                        value={bookType}
                        onChange={(e) => setBookType(e.target.value as Appointment['type'])}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="Consultation">Consultation</option>
                        <option value="General Checkup">General Checkup</option>
                        <option value="Follow-up">Follow-up</option>
                        <option value="Vaccination">Vaccination</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1.5">Available Time Slots</label>
                    {slotComputation.closedReason ? (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px]">
                        {slotComputation.closedReason}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-1">
                        {slotComputation.slots.map((slot) => (
                          <button
                            key={slot.slotId}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setBookTime(slot.time)}
                            className={`py-1.5 px-2 rounded-md border font-mono text-[11px] transition-colors ${
                              !slot.available
                                ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 line-through cursor-not-allowed'
                                : bookTime === slot.time
                                ? 'bg-teal-600 border-teal-600 text-white font-bold cursor-pointer'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer'
                            }`}
                          >
                            {slot.time}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Reason / Symptoms</label>
                    <textarea
                      rows={2}
                      value={bookSymptoms}
                      onChange={(e) => setBookSymptoms(e.target.value)}
                      placeholder="Brief reason for your visit"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || bookingBusy || !bookTime || Boolean(slotComputation.closedReason)}
                    className="w-full py-2.5 px-4 bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white rounded-lg font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {bookingBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                    <span>Confirm Appointment Slot</span>
                  </button>
                </form>
              </div>

              {/* My Appointments List */}
              <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  My Appointments ({patientScopedAppointments.length})
                </h2>

                <div className="space-y-3">
                  {patientScopedAppointments.map((apt) => {
                    const policy = evaluateAppointmentCancellation(apt, clinicToday);
                    return (
                      <div
                        key={apt.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {apt.doctorName} · <span className="text-teal-600 dark:text-teal-400">{apt.department}</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {formatDate(apt.date)} at {apt.time} · Token #{apt.tokenNumber} · {apt.type}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {apt.cancellationRequested && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                Cancellation Requested
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                apt.status === 'Completed'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : apt.status === 'Cancelled'
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              }`}
                            >
                              {apt.status}
                            </span>
                          </div>
                        </div>

                        {apt.symptoms && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            Reason: {apt.symptoms}
                          </div>
                        )}

                        {policy.allowed && cancelTargetId !== apt.id && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={isLiveOffline}
                              onClick={() => {
                                setCancelTargetId(apt.id);
                                setCancelReason('');
                              }}
                              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Request Cancellation
                            </button>
                          </div>
                        )}

                        {cancelTargetId === apt.id && (
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                            <input
                              type="text"
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              placeholder="Reason for cancellation request"
                              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-xs"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setCancelTargetId(null)}
                                className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={isLiveOffline || cancelBusy}
                                onClick={() => handleConfirmCancel(apt.id)}
                                className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                {cancelBusy ? 'Submitting...' : 'Submit Cancellation Request'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {patientScopedAppointments.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No appointments found for your patient record yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* CONSULTATIONS TAB */}
          {activeTab === 'consultations' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Approved Consultation History ({patientScopedConsultations.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing finalized consultations signed & approved by your attending physician.
                </p>
              </div>

              {patientScopedConsultations.map((con) => (
                <div
                  key={con.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {con.diagnosis}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Doctor Approved
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {con.doctorName} · Visit Date: <span className="font-mono">{formatDate(con.date)}</span> · Follow-up: {con.followUpDays} days
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRxConsultation(con)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Open Prescription</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 block">BP</span>
                      <span className="font-bold">{con.vitals.bloodPressure}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Pulse</span>
                      <span className="font-bold">{con.vitals.pulse} bpm</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Temp</span>
                      <span className="font-bold">{con.vitals.temperature}°F</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Weight</span>
                      <span className="font-bold">{con.vitals.weight} kg</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">SpO₂</span>
                      <span className="font-bold text-teal-600 dark:text-teal-400">{con.vitals.spo2}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Chief Complaints
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">{con.chiefComplaints}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-0.5">
                        Doctor Advice
                      </span>
                      <p className="text-slate-700 dark:text-slate-300">{con.clinicalNotes}</p>
                    </div>
                  </div>
                </div>
              ))}

              {patientScopedConsultations.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No approved consultation summaries are available for your record yet.
                </div>
              )}
            </div>
          )}

          {/* PRESCRIPTIONS TAB */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Doctor-Approved Prescriptions ({patientScopedConsultations.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Draft or unapproved prescriptions remain locked until signed by your attending physician.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientScopedConsultations.map((con) => (
                  <div
                    key={con.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                            Rx #{con.id} · {formatDate(con.date)}
                          </div>
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                            {con.diagnosis}
                          </h3>
                          <div className="text-[11px] text-slate-500">{con.doctorName}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Approved
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {con.prescriptions.map((rx, idx) => (
                          <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {rx.medicineName} <span className="font-mono text-slate-400">({rx.dosage})</span>
                              </div>
                              <div className="text-[11px] text-slate-500">{rx.instructions}</div>
                            </div>
                            <div className="text-right font-mono text-[11px] text-teal-700 dark:text-teal-400 shrink-0">
                              {rx.frequency} · {rx.duration}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRxConsultation(con)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Preview & Print Prescription (A4)</span>
                    </button>
                  </div>
                ))}
              </div>

              {patientScopedConsultations.length === 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
                  No doctor-approved prescriptions found yet.
                </div>
              )}
            </div>
          )}

          {/* BILLING / INVOICES / PAYMENTS / REFUNDS TAB */}
          {activeTab === 'billing' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Billed</div>
                  <div className="text-xl font-bold font-mono mt-1">{formatCurrency(billingTotals.billed)}</div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Paid</div>
                  <div className="text-xl font-bold font-mono mt-1 text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(billingTotals.paid)}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Outstanding Balance</div>
                  <div className="text-xl font-bold font-mono mt-1 text-amber-600 dark:text-amber-400">
                    {formatCurrency(billingTotals.due)}
                  </div>
                </div>
              </div>

              {/* Invoices Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
                  My Invoices ({patientScopedInvoices.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                        <th className="py-2.5 px-4">Invoice #</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Total</th>
                        <th className="py-2.5 px-4">Paid</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {patientScopedInvoices.map((inv) => {
                        const paidAmt =
                          inv.paidAmount !== undefined
                            ? inv.paidAmount
                            : inv.paymentStatus === 'Paid'
                            ? inv.grandTotal
                            : 0;
                        return (
                          <tr key={inv.id}>
                            <td className="py-2.5 px-4 font-mono font-bold">{inv.invoiceNumber}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-500">{formatDate(inv.date)}</td>
                            <td className="py-2.5 px-4 font-mono font-semibold">{formatCurrency(inv.grandTotal)}</td>
                            <td className="py-2.5 px-4 font-mono text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(paidAmt)}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                                {inv.paymentStatus} ({inv.paymentMode})
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(inv)}
                                className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Print</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {patientScopedInvoices.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No invoices recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Payment History & Refunds */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">Payment Receipts ({patientScopedPayments.length})</h3>
                  {patientScopedPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono font-semibold">{pay.paymentId}</div>
                        <div className="text-[11px] text-slate-500">
                          {pay.invoiceNumber || pay.invoiceId} · {pay.paymentMode} · {formatDateTime(pay.timestamp)}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(pay.amount)}
                      </div>
                    </div>
                  ))}
                  {patientScopedPayments.length === 0 && (
                    <p className="text-slate-500 py-4 text-center">No payments recorded yet.</p>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">Refunds & Credit Notes ({patientScopedRefunds.length})</h3>
                  {patientScopedRefunds.map((ref) => (
                    <div
                      key={ref.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono font-semibold">{ref.refundNumber}</div>
                        <div className="text-[11px] text-slate-500">
                          {ref.invoiceNumber} · {ref.reason}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold">{formatCurrency(ref.amount)}</div>
                        <span className="text-[10px] font-semibold text-slate-500">{ref.status}</span>
                      </div>
                    </div>
                  ))}
                  {patientScopedRefunds.length === 0 && (
                    <p className="text-slate-500 py-4 text-center">No refund records on file.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PROFILE & CORRECTIONS TAB */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Verified Clinical Summary + Editable Contact */}
              <div className="space-y-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Verified Clinical Demographics
                      </h2>
                      <p className="text-[11px] text-slate-500">Read-only fields verified by SmartCare Clinic</p>
                    </div>
                    <HeartPulse className="w-5 h-5 text-teal-600" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Patient ID</span>
                      <span className="font-mono font-bold">{myPatientRecord?.patientId}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Full Name</span>
                      <span className="font-semibold">{myPatientRecord?.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Age / Gender</span>
                      <span>{myPatientRecord?.age}y / {myPatientRecord?.gender}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block">Blood Group</span>
                      <span className="font-mono font-bold">{myPatientRecord?.bloodGroup}</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Recorded Allergies</span>
                    <span>
                      {myPatientRecord?.allergies.length
                        ? myPatientRecord.allergies.join(', ')
                        : 'None recorded'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Chronic Conditions</span>
                    <span>
                      {myPatientRecord?.chronicConditions?.length
                        ? myPatientRecord.chronicConditions.join(', ')
                        : 'None recorded'}
                    </span>
                  </div>
                </div>

                {/* Permitted Contact Update Form */}
                <form
                  onSubmit={handleSaveContact}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Update Permitted Contact Information
                  </h3>

                  {contactNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        contactNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {contactNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" /> Mobile Phone *
                    </label>
                    <input
                      type="text"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> Residential Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Emergency Contact *</label>
                      <input
                        type="text"
                        required
                        value={editEcName}
                        onChange={(e) => setEditEcName(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Relationship</label>
                      <input
                        type="text"
                        value={editEcRel}
                        onChange={(e) => setEditEcRel(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Emergency Phone *</label>
                      <input
                        type="text"
                        required
                        value={editEcPhone}
                        onChange={(e) => setEditEcPhone(e.target.value)}
                        className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || contactBusy}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {contactBusy ? 'Saving...' : 'Save Contact Details'}
                  </button>
                </form>
              </div>

              {/* Correction Request Form + History */}
              <div className="space-y-4">
                <form
                  onSubmit={handleSubmitCorrection}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
                >
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Request Protected Field Correction
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Clinical & identity fields require clinic staff verification before changing.
                    </p>
                  </div>

                  {corrNotice && (
                    <div
                      className={`p-2.5 rounded-lg border ${
                        corrNotice.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {corrNotice.text}
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">Field to Correct</label>
                    <select
                      value={corrField}
                      onChange={(e) => setCorrField(e.target.value as CorrectionField)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="name">Legal Name</option>
                      <option value="age">Age</option>
                      <option value="gender">Gender</option>
                      <option value="bloodGroup">Blood Group</option>
                      <option value="allergies">Allergies (comma-separated)</option>
                      <option value="chronicConditions">Chronic Conditions (comma-separated)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Corrected Value *</label>
                    <input
                      type="text"
                      required
                      value={corrValue}
                      onChange={(e) => setCorrValue(e.target.value)}
                      placeholder="Enter accurate value"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Supporting Reason *</label>
                    <textarea
                      rows={2}
                      required
                      value={corrReason}
                      onChange={(e) => setCorrReason(e.target.value)}
                      placeholder="Briefly explain why this record needs updating"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLiveOffline || corrBusy}
                    className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{corrBusy ? 'Submitting...' : 'Submit Correction Request'}</span>
                  </button>
                </form>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs">
                  <h3 className="font-bold text-sm">
                    Submitted Correction Requests ({patientCorrectionRequests.length})
                  </h3>
                  {patientCorrectionRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold capitalize">{req.fieldName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            req.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-700'
                              : req.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Requested: <strong>{req.requestedValue}</strong>
                      </div>
                      {req.reviewNotes && (
                        <div className="text-[11px] text-slate-500">Staff note: {req.reviewNotes}</div>
                      )}
                    </div>
                  ))}
                  {patientCorrectionRequests.length === 0 && (
                    <p className="text-slate-500 py-3 text-center">No correction requests submitted.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Portal Notifications ({patientScopedNotifications.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Privacy-safe appointment, prescription-readiness, and billing updates.
                  </p>
                </div>
                {unreadNotifsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllPatientNotificationsRead()}
                    className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Mark all read ({unreadNotifsCount})
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {patientScopedNotifications.map((notif) => {
                  const isRead = patientAccount?.uid
                    ? notif.readByUids.includes(patientAccount.uid)
                    : true;
                  return (
                    <div
                      key={notif.id}
                      onClick={() => markPatientNotificationRead(notif.id)}
                      className={`py-3 px-2 rounded-lg cursor-pointer transition-colors ${
                        isRead ? 'opacity-75' : 'bg-teal-50/40 dark:bg-teal-950/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {!isRead && <span className="w-2 h-2 rounded-full bg-teal-500" />}
                          {notif.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDateTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {notif.message}
                      </p>
                    </div>
                  );
                })}
                {patientScopedNotifications.length === 0 && (
                  <div className="py-10 text-center text-xs text-slate-500">
                    <CheckCircle2 className="w-6 h-6 text-teal-500 mx-auto mb-1" />
                    No portal notifications yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Read-only Printable A4 Prescription Modal */}
      <PrescriptionPrintModal
        consultation={selectedRxConsultation}
        patient={myPatientRecord}
        isOpen={!!selectedRxConsultation}
        onClose={() => setSelectedRxConsultation(null)}
      />

      {/* Read-only Printable Tax Invoice Modal */}
      <InvoiceModal
        invoice={selectedInvoice}
        isOpen={!!selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />
    </div>
  );
};
