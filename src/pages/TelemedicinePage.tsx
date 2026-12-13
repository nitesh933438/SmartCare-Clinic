import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  TelemedicineSessionRecord,
  TelemedicineSessionStatus,
} from '../types/clinic';
import {
  TELEMEDICINE_VIDEO_LIMITATION_NOTICE,
  canAccessTelemedicineBranch,
  validateAndCreateTelemedicineConsent,
  buildTelemedicineAppointment,
  createTelemedicineSession,
  transitionTelemedicineSessionStatus,
  validateTelemedicineBilling,
} from '../lib/telemedicine';

export function TelemedicinePage() {
  const { currentUser } = useAuth();
  const {
    patients,
    doctors,
    appointments,
    telemedicineSessions,
    telemedicineConsents,
    invoices,
    branches,
    bookAppointment,
    addTelemedicineConsent,
    addTelemedicineSession,
    updateTelemedicineSession,
    addInvoice,
    logAction,
  } = useData();

  const currentActor = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
          }
        : null,
    [currentUser]
  );

  const authorizedBranches = useMemo(() => {
    if (!currentActor) return branches;
    const allowed = branches.filter((b) => canAccessTelemedicineBranch(currentActor, b.id));
    return allowed.length > 0 ? allowed : branches;
  }, [branches, currentActor]);

  const [activeTab, setActiveTab] = useState<'sessions' | 'consents'>('sessions');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    currentUser?.branchId || authorizedBranches[0]?.id || 'branch-main'
  );
  const [pageSuccess, setPageSuccess] = useState('');

  useEffect(() => {
    if (
      authorizedBranches.length > 0 &&
      !authorizedBranches.some((b) => b.id === selectedBranchId)
    ) {
      setSelectedBranchId(authorizedBranches[0].id);
    }
  }, [authorizedBranches, selectedBranchId]);

  // New Consent Modal
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentPatientId, setConsentPatientId] = useState('');
  const [consentPurpose, setConsentPurpose] = useState('Remote Clinical Consultation & Follow-up');
  const [limitationsAcknowledged, setLimitationsAcknowledged] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [consentBusy, setConsentBusy] = useState(false);

  // New Session / Schedule Appointment Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedPatientId, setSchedPatientId] = useState('');
  const [schedDoctorId, setSchedDoctorId] = useState('');
  const [schedDate, setSchedDate] = useState(new Date().toISOString().split('T')[0]);
  const [schedTime, setSchedTime] = useState('10:00');
  const [schedFee, setSchedFee] = useState(500);
  const [schedSymptoms, setSchedSymptoms] = useState('Virtual consultation request');
  const [schedError, setSchedError] = useState('');
  const [schedBusy, setSchedBusy] = useState(false);

  // Active Session Detail / Workspace Modal
  const [activeSession, setActiveSession] = useState<TelemedicineSessionRecord | null>(null);
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [sessionBusy, setSessionBusy] = useState(false);

  // Billing Modal State for Session
  const [billingSession, setBillingSession] = useState<TelemedicineSessionRecord | null>(null);
  const [billingFee, setBillingFee] = useState<number>(500);
  const [billingError, setBillingError] = useState('');
  const [billingBusy, setBillingBusy] = useState(false);

  const handleCreateConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (consentBusy) return;
    setConsentError('');
    setPageSuccess('');
    setConsentBusy(true);
    try {
      if (!currentActor) throw new Error('Not authenticated.');
      const patient = patients.find((p) => p.id === consentPatientId);
      if (!patient) throw new Error('Select a valid patient.');

      const record = validateAndCreateTelemedicineConsent({
        actor: currentActor,
        patient,
        purpose: consentPurpose,
        limitationsAcknowledged,
        branchId: selectedBranchId,
        existingConsents: telemedicineConsents,
      });

      await addTelemedicineConsent(record);
      await logAction(
        'CREATE_TELEMEDICINE_CONSENT',
        'telemedicine',
        `Recorded telemedicine consent for patient ${patient.name} (Purpose: ${consentPurpose})`,
        currentActor.name
      );

      setShowConsentModal(false);
      setConsentPatientId('');
      setLimitationsAcknowledged(false);
      setPageSuccess(`Recorded informed telemedicine consent for ${patient.name}.`);
    } catch (err: any) {
      setConsentError(err.message || 'Failed to create consent.');
    } finally {
      setConsentBusy(false);
    }
  };

  const handleScheduleTelemedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schedBusy) return;
    setSchedError('');
    setPageSuccess('');
    setSchedBusy(true);
    try {
      if (!currentActor) throw new Error('Not authenticated.');
      const patient = patients.find((p) => p.id === schedPatientId);
      if (!patient) throw new Error('Select a valid patient.');
      const doctor = doctors.find((d) => d.id === schedDoctorId);
      if (!doctor) throw new Error('Select an assigned doctor.');

      const validConsent = telemedicineConsents.find(
        (c) => c.patientId === patient.id && c.status === 'Granted'
      );
      if (!validConsent) {
        throw new Error(
          `Patient ${patient.name} does not have an active granted telemedicine consent record. Please record consent first.`
        );
      }

      const aptNumber = `APT-TELE-${Date.now().toString().slice(-4)}`;
      const tokenNum = appointments.length + 1;

      const appointment = buildTelemedicineAppointment({
        actor: currentActor,
        appointmentNumber: aptNumber,
        tokenNumber: tokenNum,
        patient,
        doctorId: doctor.id,
        doctorName: doctor.name,
        department: doctor.department || 'General Medicine',
        date: schedDate,
        time: schedTime,
        fee: schedFee,
        branchId: selectedBranchId,
        symptoms: schedSymptoms,
        existingAppointments: appointments,
      });

      await bookAppointment(appointment);

      const sessNumber = `TELE-${Date.now().toString().slice(-5)}`;
      const session = createTelemedicineSession({
        actor: currentActor,
        sessionNumber: sessNumber,
        appointment,
        patient,
        doctorId: doctor.id,
        doctorName: doctor.name,
        branchId: selectedBranchId,
        scheduledDate: schedDate,
        scheduledTime: schedTime,
        consent: validConsent,
        existingSessions: telemedicineSessions,
      });

      await addTelemedicineSession(session);
      await logAction(
        'SCHEDULE_TELEMEDICINE',
        'telemedicine',
        `Scheduled telemedicine appointment #${appointment.tokenNumber} and session ${session.sessionNumber} for patient ${patient.name} with Dr. ${doctor.name}`,
        currentActor.name
      );

      setShowScheduleModal(false);
      setSchedPatientId('');
      setSchedDoctorId('');
      setSchedSymptoms('Virtual consultation request');
      setPageSuccess(`Scheduled virtual session ${session.sessionNumber} for ${patient.name}.`);
    } catch (err: any) {
      setSchedError(err.message || 'Failed to schedule telemedicine session.');
    } finally {
      setSchedBusy(false);
    }
  };

  const handleStatusTransition = async (
    session: TelemedicineSessionRecord,
    nextStatus: TelemedicineSessionStatus
  ) => {
    if (sessionBusy) return;
    setSessionError('');
    setSessionBusy(true);
    try {
      if (!currentActor) throw new Error('Not authenticated.');
      const updated = transitionTelemedicineSessionStatus({
        actor: currentActor,
        session,
        nextStatus,
        notes: sessionNotes,
      });

      await updateTelemedicineSession(updated);
      setActiveSession(updated);
      setSessionNotes('');

      await logAction(
        'TRANSITION_TELEMEDICINE_SESSION',
        'telemedicine',
        `Transitioned virtual session ${updated.sessionNumber} status to ${nextStatus}`,
        currentActor.name
      );
    } catch (err: any) {
      setSessionError(err.message || 'Failed to transition session status.');
    } finally {
      setSessionBusy(false);
    }
  };

  const handleGenerateInvoiceForSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (billingBusy) return;
    setBillingError('');
    setPageSuccess('');
    setBillingBusy(true);
    try {
      if (!currentActor) throw new Error('Not authenticated.');
      if (!billingSession) throw new Error('No session selected for billing.');

      const validation = validateTelemedicineBilling({
        session: billingSession,
        feeInr: billingFee,
        existingInvoices: invoices,
        billingBranchId: selectedBranchId,
      });

      if (!validation.valid) {
        throw new Error(validation.reason || 'Billing validation failed.');
      }

      const invNumber = `INV-TELE-${Date.now().toString().slice(-6)}`;
      const patient = patients.find((p) => p.id === billingSession.patientId);

      const newInvoice = {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        invoiceNumber: invNumber,
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString(),
        type: 'consultation_only' as const,
        patientId: billingSession.patientId,
        patientName: billingSession.patientName,
        patientPhone: patient?.phone || '9999999999',
        doctorName: billingSession.doctorName,
        consultationFee: billingFee,
        items: [],
        subtotal: billingFee,
        taxAmount: 0,
        grandTotal: billingFee,
        paidAmount: billingFee,
        paymentMode: 'UPI' as const,
        paymentStatus: 'Paid' as const,
        status: 'Active' as const,
        billedBy: currentActor.name,
        notes: `Telemedicine Virtual Session ${billingSession.sessionNumber} - Dr. ${billingSession.doctorName}`,
        branchId: selectedBranchId,
      };

      await addInvoice(newInvoice);

      const updatedSession: TelemedicineSessionRecord = {
        ...billingSession,
        billingStatus: 'Billed',
        billedInvoiceId: newInvoice.id,
        billedInvoiceNumber: newInvoice.invoiceNumber,
        updatedAt: new Date().toISOString(),
      };
      await updateTelemedicineSession(updatedSession);

      await logAction(
        'BILL_TELEMEDICINE_SESSION',
        'telemedicine',
        `Generated invoice ${newInvoice.invoiceNumber} for telemedicine session ${updatedSession.sessionNumber} (Amount: INR ${billingFee})`,
        currentActor.name
      );

      setPageSuccess(
        `Generated invoice ${newInvoice.invoiceNumber} for session ${updatedSession.sessionNumber}.`
      );
      setBillingSession(null);
    } catch (err: any) {
      setBillingError(err.message || 'Failed to generate invoice.');
    } finally {
      setBillingBusy(false);
    }
  };

  const filteredSessions = telemedicineSessions.filter((s) => {
    const matchesSearch =
      s.sessionNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.doctorName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const matchesBranch = s.branchId === selectedBranchId;
    return matchesSearch && matchesStatus && matchesBranch;
  });

  const filteredConsents = telemedicineConsents.filter((c) => {
    const matchesBranch = !c.branchId || c.branchId === selectedBranchId;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      c.patientName.toLowerCase().includes(term) ||
      c.purpose.toLowerCase().includes(term) ||
      c.responsibleName.toLowerCase().includes(term);
    return matchesBranch && matchesSearch;
  });

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header & Branch Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Telemedicine & Virtual Consultation Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Secure provider-independent virtual sessions, appointment scheduling, mandatory consent safeguards, and integrated billing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            aria-label="Select Clinic Branch"
            className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {authorizedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setConsentError('');
              setShowConsentModal(true);
            }}
            className="px-4 py-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl text-sm font-semibold transition"
          >
            + Record Consent
          </button>
          <button
            type="button"
            onClick={() => {
              setSchedError('');
              setShowScheduleModal(true);
            }}
            className="px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl text-sm font-semibold shadow-sm transition"
          >
            + Schedule Virtual Visit
          </button>
        </div>
      </div>

      {/* Video Limitation Notice Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-4 flex items-start gap-3">
        <span className="text-amber-600 dark:text-amber-400 font-bold text-lg mt-0.5">ℹ</span>
        <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <strong className="font-semibold text-amber-950 dark:text-amber-100">
            Provider-Independent Telemedicine Architecture:{' '}
          </strong>
          {TELEMEDICINE_VIDEO_LIMITATION_NOTICE}
        </div>
      </div>

      {pageSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
          <span>{pageSuccess}</span>
          <button
            type="button"
            onClick={() => setPageSuccess('')}
            className="text-emerald-700 dark:text-emerald-300 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`pb-3 text-sm font-semibold transition border-b-2 ${
            activeTab === 'sessions'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
        >
          Virtual Sessions ({filteredSessions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('consents')}
          className={`pb-3 text-sm font-semibold transition border-b-2 ${
            activeTab === 'consents'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
        >
          Telemedicine Consents ({filteredConsents.length})
        </button>
      </div>

      {/* Sessions Tab */}
      {activeTab === 'sessions' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
            <input
              type="text"
              placeholder="Search session #, patient or doctor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full sm:w-80 px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter Sessions by Status"
                className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Statuses</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Waiting for Doctor">Waiting for Doctor</option>
                <option value="Doctor Joined">Doctor Joined</option>
                <option value="Patient Joined">Patient Joined</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
                <option value="No-Show">No-Show</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-100 dark:border-slate-800">
                  <th className="p-4">Session #</th>
                  <th className="p-4">Patient</th>
                  <th className="p-4">Doctor</th>
                  <th className="p-4">Scheduled Date & Time</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Billing</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 dark:text-slate-500">
                      No telemedicine sessions match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((session) => (
                    <tr
                      key={session.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">
                        {session.sessionNumber}
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {session.patientName}
                        </div>
                        <div className="text-xs text-slate-400 dark:text-slate-500">
                          {session.patientPhone}
                        </div>
                      </td>
                      <td className="p-4 font-medium text-slate-800 dark:text-slate-200">
                        Dr. {session.doctorName}
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-400">
                        {session.scheduledDate} at {session.scheduledTime}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            session.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : session.status === 'In Progress'
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                              : session.status === 'Cancelled'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {session.status}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            session.billingStatus === 'Billed'
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {session.billingStatus}
                        </span>
                      </td>
                      <td className="p-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSessionError('');
                            setActiveSession(session);
                          }}
                          className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg font-medium text-xs transition"
                        >
                          Session Workspace
                        </button>
                        {session.billingStatus === 'Unbilled' && session.status === 'Completed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setBillingError('');
                              setBillingSession(session);
                            }}
                            className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg font-medium text-xs transition"
                          >
                            Bill Session
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Consents Tab */}
      {activeTab === 'consents' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-semibold text-slate-800 dark:text-slate-100">
              Active Telemedicine Consents
            </h3>
            <button
              type="button"
              onClick={() => {
                setConsentError('');
                setShowConsentModal(true);
              }}
              className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-semibold shadow-sm hover:bg-indigo-700 transition"
            >
              + Record New Consent
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-100 dark:border-slate-800">
                  <th className="p-4">Patient</th>
                  <th className="p-4">Purpose</th>
                  <th className="p-4">Limitations Acknowledged</th>
                  <th className="p-4">Recording Consent</th>
                  <th className="p-4">Recorded By</th>
                  <th className="p-4">Granted At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredConsents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 dark:text-slate-500">
                      No telemedicine consent records found for this branch.
                    </td>
                  </tr>
                ) : (
                  filteredConsents.map((consent) => (
                    <tr
                      key={consent.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">
                        {consent.patientName}
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">{consent.purpose}</td>
                      <td className="p-4 text-emerald-600 dark:text-emerald-400 font-medium">
                        Yes (Acknowledged)
                      </td>
                      <td className="p-4 text-rose-600 dark:text-rose-400 font-medium">
                        No (Strictly Disabled)
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {consent.responsibleName}
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400 text-xs">
                        {new Date(consent.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Consent Modal */}
      {showConsentModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Record Telemedicine Informed Consent
            </h3>
            {consentError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs rounded-xl">
                {consentError}
              </div>
            )}
            <form onSubmit={handleCreateConsent} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Patient *
                </label>
                <select
                  required
                  value={consentPatientId}
                  onChange={(e) => setConsentPatientId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Choose patient --</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.patientId}) - {p.phone}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Consent Purpose *
                </label>
                <input
                  type="text"
                  required
                  value={consentPurpose}
                  onChange={(e) => setConsentPurpose(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl space-y-2 border border-slate-200 dark:border-slate-700">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={limitationsAcknowledged}
                    onChange={(e) => setLimitationsAcknowledged(e.target.checked)}
                    className="mt-1 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    Patient acknowledges remote consultation limitations (emergency limitations, internet/connectivity reliance, physical examination restrictions).
                  </span>
                </label>
                <div className="text-xs text-rose-600 dark:text-rose-400 font-medium pl-5">
                  Note: Automatic audio/video call recording is strictly disabled by system privacy architecture.
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={consentBusy}
                  onClick={() => setShowConsentModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={consentBusy}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-indigo-700 transition disabled:opacity-50"
                >
                  {consentBusy ? 'Saving...' : 'Save Consent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Virtual Visit Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Schedule Telemedicine Virtual Consultation
            </h3>
            {schedError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs rounded-xl">
                {schedError}
              </div>
            )}
            <form onSubmit={handleScheduleTelemedicine} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Patient *
                </label>
                <select
                  required
                  value={schedPatientId}
                  onChange={(e) => setSchedPatientId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Choose patient with consent --</option>
                  {patients.map((p) => {
                    const hasConsent = telemedicineConsents.some(
                      (c) => c.patientId === p.id && c.status === 'Granted'
                    );
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId}) {hasConsent ? '✓ Consent Verified' : '⚠ No Consent'}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Assign Doctor *
                </label>
                <select
                  required
                  value={schedDoctorId}
                  onChange={(e) => setSchedDoctorId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Choose doctor --</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.name} ({d.specialization || d.department})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Consultation Fee (INR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={schedFee}
                    onChange={(e) => setSchedFee(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Branch *
                  </label>
                  <select
                    value={selectedBranchId}
                    disabled
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-xl text-sm text-slate-600 dark:text-slate-400"
                  >
                    {authorizedBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Chief Complaints / Symptoms
                </label>
                <textarea
                  rows={2}
                  value={schedSymptoms}
                  onChange={(e) => setSchedSymptoms(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={schedBusy}
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={schedBusy}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-indigo-700 transition disabled:opacity-50"
                >
                  {schedBusy ? 'Booking...' : 'Book & Initialize Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Active Session Workspace Modal */}
      {activeSession && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Virtual Consultation Session: {activeSession.sessionNumber}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Patient:{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {activeSession.patientName}
                  </span>{' '}
                  | Doctor:{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Dr. {activeSession.doctorName}
                  </span>
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  activeSession.status === 'Completed'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                }`}
              >
                {activeSession.status}
              </span>
            </div>

            {/* Video Limitation Banner */}
            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 rounded-xl space-y-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Session Connection Notice
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeSession.videoProviderNotice}
              </p>
            </div>

            {sessionError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs rounded-xl">
                {sessionError}
              </div>
            )}

            {/* Status Transition Actions */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Transition Session Lifecycle State
              </label>
              <div className="flex flex-wrap gap-2">
                {activeSession.status === 'Scheduled' && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'Waiting for Doctor')}
                    className="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition disabled:opacity-50"
                  >
                    Mark Waiting for Doctor
                  </button>
                )}
                {['Scheduled', 'Waiting for Doctor'].includes(activeSession.status) && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'Doctor Joined')}
                    className="px-3 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 transition disabled:opacity-50"
                  >
                    Doctor Joined
                  </button>
                )}
                {['Doctor Joined'].includes(activeSession.status) && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'Patient Joined')}
                    className="px-3 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 transition disabled:opacity-50"
                  >
                    Patient Joined
                  </button>
                )}
                {['Doctor Joined', 'Patient Joined'].includes(activeSession.status) && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'In Progress')}
                    className="px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    Start Consultation (In Progress)
                  </button>
                )}
                {activeSession.status === 'In Progress' && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'Completed')}
                    className="px-3 py-2 bg-emerald-700 text-white rounded-xl text-xs font-semibold hover:bg-emerald-800 transition disabled:opacity-50"
                  >
                    Complete Consultation
                  </button>
                )}
                {activeSession.status !== 'Completed' && activeSession.status !== 'Cancelled' && (
                  <button
                    type="button"
                    disabled={sessionBusy}
                    onClick={() => handleStatusTransition(activeSession, 'Cancelled')}
                    className="px-3 py-2 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/60 transition disabled:opacity-50"
                  >
                    Cancel Session
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Session Notes / Clinical Observation
              </label>
              <textarea
                rows={3}
                placeholder="Record virtual encounter notes..."
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Workflow History Audit Trail */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Audit History & Timeline
              </h4>
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-100 dark:border-slate-800 max-h-40 overflow-y-auto space-y-2">
                {activeSession.workflowHistory.map((ev, idx) => (
                  <div
                    key={idx}
                    className="text-xs flex items-start justify-between border-b border-slate-200 dark:border-slate-700 pb-1 last:border-0"
                  >
                    <div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {ev.status}
                      </span>
                      {ev.notes && (
                        <span className="text-slate-500 dark:text-slate-400 ml-2">
                          ({ev.notes})
                        </span>
                      )}
                    </div>
                    <div className="text-slate-400 dark:text-slate-500 text-[11px]">
                      {ev.actorName} • {new Date(ev.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveSession(null)}
                className="px-5 py-2 bg-slate-900 dark:bg-slate-700 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-600 transition"
              >
                Close Workspace
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bill Session Modal */}
      {billingSession && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Generate Invoice for Telemedicine Session
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Session:{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {billingSession.sessionNumber}
              </span>{' '}
              ({billingSession.patientName})
            </p>
            {billingError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs rounded-xl">
                {billingError}
              </div>
            )}
            <form onSubmit={handleGenerateInvoiceForSession} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Consultation Fee (INR) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={billingFee}
                  onChange={(e) => setBillingFee(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={billingBusy}
                  onClick={() => setBillingSession(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-sm font-semibold transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={billingBusy}
                  className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  {billingBusy ? 'Generating...' : 'Issue Invoice & Complete Billing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
