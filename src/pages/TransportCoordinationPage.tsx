import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  EmergencyUrgencyLevel,
  MedicalTransferRecord,
  MobilityRequirement,
  TransferStatus,
  TransportLifecycleStatus,
  TransportPriority,
  TransportProviderCategory,
  TransportProviderRecord,
  TransportPurpose,
  TransportRequestRecord,
  VehicleStatus,
} from '../types/clinic';
import {
  ALLOWED_TRANSFER_TRANSITIONS,
  ALLOWED_TRANSPORT_TRANSITIONS,
  EMERGENCY_PROTOCOL_NOTICE,
  IN_APP_COMMUNICATION_NOTICE,
  MOBILITY_REQUIREMENTS,
  NO_LIVE_TRACKING_NOTICE,
  TRANSPORT_LIFECYCLE_STATUSES,
  TRANSPORT_PROVIDER_CATEGORIES,
  TRANSPORT_PURPOSES,
  formatPaiseToInr,
  isTransportTerminalStatus,
  rupeesToPaise,
  validateTransportAssignment,
} from '../lib/transportCoordination';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import {
  AlertTriangle,
  Ambulance,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileCheck2,
  History,
  Info,
  Lock,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Truck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';

type ActiveTab = 'overview' | 'requests' | 'providers' | 'transfers' | 'audit';

const STATUS_BADGE_MAP: Record<TransportLifecycleStatus, string> = {
  Requested: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'Under Review': 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  Approved: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  Assigned: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  'Ready for Pickup': 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
  'Patient Picked Up': 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
  'In Transit': 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  Arrived: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  'Handover Pending': 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  Completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  Cancelled: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  Failed: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

const VEHICLE_STATUS_BADGE: Record<VehicleStatus, string> = {
  Available: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  Dispatched: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  'In Maintenance': 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'Out of Service': 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

const PRIORITY_BADGE: Record<TransportPriority, string> = {
  Routine: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Urgent: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  Emergency: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

const TRANSFER_BADGE: Record<TransferStatus, string> = {
  Initiated: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'Checklist Pending': 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  'Authorized by Doctor': 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  'In Transit': 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  'Arrived at Receiving Facility': 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
  'Acknowledged by Receiver': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  Completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  Cancelled: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  Failed: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

export const TransportCoordinationPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    branches,
    activeBranchId,
    patients,
    emergencyIncidents,
    referrals,
    patientDocuments,
    transportProviders,
    transportRequests,
    medicalTransfers,
    transportAudits,
    transportAnalytics,
    canPerform,
    createTransportProvider,
    updateTransportProviderStatus,
    createTransportRequest,
    transitionTransportRequest,
    assignTransportProvider,
    rescheduleTransportRequestAction,
    confirmEmergencyTransportEscalationAction,
    acknowledgeTransportHandover,
    finalizeTransportChargeAction,
    linkTransportChargeToInvoice,
    initiateMedicalTransfer,
    verifyTransferConsentAction,
    attachTransferDocumentAction,
    transitionMedicalTransferAction,
    exportTransportZeroPiiCsvReport,
    formatDateTime,
  } = useData();

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modals
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [showNewProviderModal, setShowNewProviderModal] = useState(false);
  const [showNewTransferModal, setShowNewTransferModal] = useState(false);

  const [detailRequest, setDetailRequest] = useState<TransportRequestRecord | null>(null);
  const [assignTarget, setAssignTarget] = useState<TransportRequestRecord | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<TransportRequestRecord | null>(null);
  const [cancelFailTarget, setCancelFailTarget] = useState<{
    req: TransportRequestRecord;
    nextStatus: 'Cancelled' | 'Failed';
  } | null>(null);
  const [emergencyTarget, setEmergencyTarget] = useState<TransportRequestRecord | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<TransportRequestRecord | null>(null);
  const [billingTarget, setBillingTarget] = useState<TransportRequestRecord | null>(null);
  const [providerStatusTarget, setProviderStatusTarget] = useState<TransportProviderRecord | null>(null);
  const [detailTransfer, setDetailTransfer] = useState<MedicalTransferRecord | null>(null);

  // New Request Form
  const [reqPatientId, setReqPatientId] = useState('');
  const [reqBranchId, setReqBranchId] = useState(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'branch-main'
  );
  const [reqDepartment] = useState('General Medicine');
  const [reqPickup, setReqPickup] = useState('');
  const [reqDestination, setReqDestination] = useState('');
  const [reqDateTime, setReqDateTime] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [reqPurpose, setReqPurpose] = useState<TransportPurpose>('Outpatient Visit');
  const [reqPriority, setReqPriority] = useState<TransportPriority>('Routine');
  const [reqMobility, setReqMobility] = useState<MobilityRequirement>('Walking');
  const [reqWheelchair, setReqWheelchair] = useState(false);
  const [reqStretcher, setReqStretcher] = useState(false);
  const [reqOxygen, setReqOxygen] = useState(false);
  const [reqAttendant, setReqAttendant] = useState('');
  const [reqHandlingNotes, setReqHandlingNotes] = useState('');
  const [reqChargeable, setReqChargeable] = useState(true);
  const [reqEstimatedRupees, setReqEstimatedRupees] = useState('1200');
  const [reqEmergencyLinked, setReqEmergencyLinked] = useState(false);
  const [reqEmergencyIncidentId, setReqEmergencyIncidentId] = useState('');
  const [reqReferralId, setReqReferralId] = useState('');
  const [reqPortalVisible, setReqPortalVisible] = useState(true);

  // Assignment Form
  const [assignProviderId, setAssignProviderId] = useState('');
  const [assignReason, setAssignReason] = useState('');

  // Reschedule / Cancel / Emergency / Handover / Billing Forms
  const [rescheduleDateTime, setRescheduleDateTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [cancelFailReason, setCancelFailReason] = useState('');
  const [emergencyUrgency, setEmergencyUrgency] = useState<EmergencyUrgencyLevel>('Time-Critical Transfer');
  const [emergencyIncId, setEmergencyIncId] = useState('');
  const [emergencyNotes, setEmergencyNotes] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [finalChargeRupees, setFinalChargeRupees] = useState('');
  const [billingNotes, setBillingNotes] = useState('');

  // New Provider Form
  const [provName, setProvName] = useState('');
  const [provCategory, setProvCategory] = useState<TransportProviderCategory>('Clinic Owned Ambulance');
  const [provClinicOwned, setProvClinicOwned] = useState(true);
  const [provVehicleRef, setProvVehicleRef] = useState('');
  const [provBranchId, setProvBranchId] = useState(branches[0]?.id || 'branch-main');
  const [provDriverName, setProvDriverName] = useState('');
  const [provDriverPhone, setProvDriverPhone] = useState('');
  const [provCapacity, setProvCapacity] = useState('1 Stretcher + 2 Attendants');
  const [provOxygen, setProvOxygen] = useState(true);
  const [provWheelchair, setProvWheelchair] = useState(true);
  const [provStretcher, setProvStretcher] = useState(true);
  const [provContactPerson, setProvContactPerson] = useState('');
  const [provContactPhone, setProvContactPhone] = useState('');
  const [provNotes, setProvNotes] = useState('');

  // Provider Status Update Form
  const [editProvStatus, setEditProvStatus] = useState<VehicleStatus>('Available');
  const [editProvMaint, setEditProvMaint] = useState<TransportProviderRecord['maintenanceStatus']>('Operational');
  const [editProvMaintNotes, setEditProvMaintNotes] = useState('');

  // New Transfer Form
  const [trfPatientId, setTrfPatientId] = useState('');
  const [trfBranchId, setTrfBranchId] = useState(branches[0]?.id || 'branch-main');
  const [trfReceivingName, setTrfReceivingName] = useState('');
  const [trfReceivingContact, setTrfReceivingContact] = useState('');
  const [trfReason, setTrfReason] = useState('');
  const [trfAuthRef, setTrfAuthRef] = useState('');
  const [trfReferralId, setTrfReferralId] = useState('');
  const [trfTransportId, setTrfTransportId] = useState('');
  const [trfEmergencyId, setTrfEmergencyId] = useState('');
  const [trfConsentVerified, setTrfConsentVerified] = useState(false);

  // Transfer Detail Action Form
  const [trfDocId, setTrfDocId] = useState('');
  const [trfDocConsentConfirm, setTrfDocConsentConfirm] = useState(false);
  const [trfReceiverAckName, setTrfReceiverAckName] = useState('');
  const [trfTransitionNotes, setTrfTransitionNotes] = useState('');

  // Role flags
  const role = currentUser?.role;
  const isTransportStaffOnly = !!currentUser?.transportStaffAuthorized && role === 'Pharmacist';
  const hasModuleAccess =
    !!currentUser &&
    (canPerform('patientTransport', 'view') || !!currentUser.transportStaffAuthorized) &&
    (role !== 'Pharmacist' || !!currentUser.transportStaffAuthorized);

  const isAdmin = role === 'Admin';
  const isDoctor = role === 'Doctor';
  const isReceptionist = role === 'Receptionist';
  const isAccountant = role === 'Accountant';
  const canCreateRequest = (isAdmin || isDoctor || isReceptionist) && canPerform('patientTransport', 'create');
  const canAssignOrApprove = (isAdmin || isDoctor || isReceptionist) && canPerform('patientTransport', 'approve');
  const canEscalateEmergency = isAdmin || isDoctor;
  const canManageBilling = isAdmin || isAccountant;
  const canInitiateTransfer = isAdmin || isDoctor;
  const canViewTransfers = isAdmin || isDoctor || isReceptionist;
  const canViewAudit = isAdmin || isDoctor || isAccountant;
  const canExportCsv = canPerform('patientTransport', 'export') && !isTransportStaffOnly;

  const branchNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of branches) {
      map[b.id] = `${b.name} (${b.code})`;
    }
    return map;
  }, [branches]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transportRequests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && r.priority !== priorityFilter) return false;
      if (branchFilter !== 'ALL' && resolveRecordBranchId(r.branchId) !== branchFilter) return false;
      if (!q) return true;
      return (
        r.transportCode.toLowerCase().includes(q) ||
        r.patientName.toLowerCase().includes(q) ||
        (r.patientCode || '').toLowerCase().includes(q) ||
        r.pickupLocation.toLowerCase().includes(q) ||
        r.destinationLocation.toLowerCase().includes(q) ||
        (r.assignedVehicleRef || '').toLowerCase().includes(q) ||
        (r.assignedProviderName || '').toLowerCase().includes(q)
      );
    });
  }, [transportRequests, searchQuery, statusFilter, priorityFilter, branchFilter]);

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transportProviders.filter((p) => {
      if (branchFilter !== 'ALL' && resolveRecordBranchId(p.branchId) !== branchFilter) return false;
      if (!q) return true;
      return (
        p.providerCode.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.vehicleNumberOrRef.toLowerCase().includes(q) ||
        (p.driverName || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [transportProviders, searchQuery, branchFilter]);

  const filteredTransfers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return medicalTransfers.filter((mt) => {
      if (branchFilter !== 'ALL' && resolveRecordBranchId(mt.sendingBranchId) !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        mt.transferCode.toLowerCase().includes(q) ||
        mt.patientName.toLowerCase().includes(q) ||
        (mt.patientCode || '').toLowerCase().includes(q) ||
        mt.receivingFacilityName.toLowerCase().includes(q) ||
        mt.doctorAuthorizationName.toLowerCase().includes(q)
      );
    });
  }, [medicalTransfers, searchQuery, branchFilter]);

  const liveAssignValidation = useMemo(() => {
    if (!assignTarget || !assignProviderId) return null;
    const prov = transportProviders.find((p) => p.id === assignProviderId);
    if (!prov) return null;
    return validateTransportAssignment(assignTarget, prov, transportRequests);
  }, [assignTarget, assignProviderId, transportProviders, transportRequests]);

  const liveDetailTransfer = useMemo(
    () => (detailTransfer ? medicalTransfers.find((m) => m.id === detailTransfer.id) || detailTransfer : null),
    [detailTransfer, medicalTransfers]
  );

  const liveDetailRequest = useMemo(
    () => (detailRequest ? transportRequests.find((r) => r.id === detailRequest.id) || detailRequest : null),
    [detailRequest, transportRequests]
  );

  const docsForSelectedTransferPatient = useMemo(() => {
    if (!liveDetailTransfer) return [];
    return patientDocuments.filter(
      (d) =>
        d.status === 'Active' &&
        (d.patientId === liveDetailTransfer.patientId || d.patientCode === liveDetailTransfer.patientCode)
    );
  }, [liveDetailTransfer, patientDocuments]);

  const runAction = async (fn: () => Promise<string>) => {
    setBusy(true);
    setBanner(null);
    try {
      const msg = await fn();
      setBanner({ type: 'ok', text: msg });
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.message || 'Action failed. Please verify inputs and permissions.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    await runAction(async () => {
      const csv = await exportTransportZeroPiiCsvReport(
        branchFilter !== 'ALL' ? branchFilter : undefined
      );
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `smartcare-transport-zero-pii-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return 'Zero-PII transport coordination CSV report downloaded successfully.';
    });
  };

  if (!hasModuleAccess) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-2xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {t.patientTransport.accessDeniedTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t.patientTransport.accessDeniedDesc}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Ambulance className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
              {t.patientTransport.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.patientTransport.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreateRequest && (
            <button
              type="button"
              onClick={() => {
                setReqPatientId(patients[0]?.id || '');
                setShowNewRequestModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.patientTransport.newRequestBtn}</span>
            </button>
          )}
          {canInitiateTransfer && (
            <button
              type="button"
              onClick={() => {
                setTrfPatientId(patients[0]?.id || '');
                setShowNewTransferModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>{t.patientTransport.newTransferBtn}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowNewProviderModal(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-4 h-4 text-teal-600" />
              <span>{t.patientTransport.newProviderBtn}</span>
            </button>
          )}
          {canExportCsv && (
            <button
              type="button"
              disabled={busy}
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span>{t.patientTransport.exportCsvBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Safety & Non-Live Tracking Disclosures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
          <Siren className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <div>
            <div className="font-bold">Emergency Response Protocol Notice</div>
            <div className="text-[11px] mt-0.5 opacity-90">{EMERGENCY_PROTOCOL_NOTICE}</div>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
          <div className="text-[11px] space-y-1">
            <div>
              <strong>Manual Availability Only:</strong> {NO_LIVE_TRACKING_NOTICE}
            </div>
            <div>
              <strong>In-App Updates Only:</strong> {IN_APP_COMMUNICATION_NOTICE}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Status / Error Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="font-medium">{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Role Scope Notice */}
      {isAccountant && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            <strong>Accountant Billing View:</strong> Patient names and restricted clinical handling notes are masked. You may finalize transport charges, link approved charges to clinic invoices, and review transport billing audits.
          </span>
        </div>
      )}
      {isTransportStaffOnly && (
        <div className="px-4 py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-[11px] text-teal-900 dark:text-teal-200 flex items-center gap-2">
          <UserCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            <strong>Designated Transport Staff View:</strong> Showing only transport trips assigned to your profile with pickup, destination, mobility equipment, and operational transit controls.
          </span>
        </div>
      )}

      {/* Tabs + Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'overview', label: t.patientTransport.overviewTab, icon: ClipboardList, show: true },
              {
                id: 'requests',
                label: `${t.patientTransport.requestsTab} (${transportRequests.length})`,
                icon: Truck,
                show: true,
              },
              {
                id: 'providers',
                label: `${t.patientTransport.providersTab} (${transportProviders.length})`,
                icon: Ambulance,
                show: true,
              },
              {
                id: 'transfers',
                label: `${t.patientTransport.transfersTab} (${medicalTransfers.length})`,
                icon: ArrowRightLeft,
                show: canViewTransfers,
              },
              {
                id: 'audit',
                label: `${t.patientTransport.auditTab} (${transportAudits.length})`,
                icon: History,
                show: canViewAudit,
              },
            ] as const
          )
            .filter((tab) => tab.show)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 dark:bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, vehicle, facility..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white w-52"
            />
          </div>
          {branches.length > 1 && (
            <select
              aria-label="Filter by branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All Authorized Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pending Requests
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {transportAnalytics.pendingRequestsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Requested &amp; Under Review</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Approved &amp; Active Trips
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">
                {transportAnalytics.approvedAndAssignedCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Upcoming Scheduled: {transportAnalytics.upcomingScheduledCount}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Fleet Availability (Manual)
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {transportAnalytics.availableProviders} / {transportAnalytics.totalProviders}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Emergency Transfers: {transportAnalytics.emergencyTransfersCount}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Billed Transport Revenue
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {formatPaiseToInr(transportAnalytics.totalBilledTransportPaise)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Est: {formatPaiseToInr(transportAnalytics.totalEstimatedTransportPaise)} · Final:{' '}
                {formatPaiseToInr(transportAnalytics.totalFinalizedTransportPaise)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  12-State Transport Lifecycle Breakdown
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Total: {transportAnalytics.totalRequests}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {TRANSPORT_LIFECYCLE_STATUSES.map((st) => (
                  <div
                    key={st}
                    className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-center justify-between gap-2"
                  >
                    <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{st}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {transportAnalytics.statusCounts[st] || 0}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  <span>Branch-Wise Transport Utilization &amp; Billing</span>
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Completed: {transportAnalytics.completedTransfersCount} · Cancelled/Failed:{' '}
                  {transportAnalytics.cancelledOrFailedCount}
                </span>
              </div>
              {transportAnalytics.branchBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 italic">No branch transport metrics available.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                        <th className="py-2 pr-3">Branch</th>
                        <th className="py-2 px-2 text-right">Total</th>
                        <th className="py-2 px-2 text-right">Completed</th>
                        <th className="py-2 px-2 text-right">Emergency</th>
                        <th className="py-2 pl-2 text-right">Billed (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {transportAnalytics.branchBreakdown.map((row) => (
                        <tr key={row.branchId}>
                          <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">
                            {branchNameById[row.branchId] || row.branchId}
                          </td>
                          <td className="py-2 px-2 text-right font-mono">{row.requestsCount}</td>
                          <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                            {row.completedCount}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-rose-600 dark:text-rose-400">
                            {row.emergencyCount}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono font-semibold">
                            {formatPaiseToInr(row.billedPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRANSPORT REQUESTS */}
      {activeTab === 'requests' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ALL">All Statuses</option>
                {TRANSPORT_LIFECYCLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ALL">All Priorities</option>
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Showing {filteredRequests.length} request{filteredRequests.length === 1 ? '' : 's'}
            </span>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {t.patientTransport.noRecordsFound}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Ref / Schedule</th>
                    <th className="py-3 px-3">Patient &amp; Route</th>
                    <th className="py-3 px-3">Mobility &amp; Priority</th>
                    <th className="py-3 px-3">Assigned Vehicle</th>
                    <th className="py-3 px-3">Status &amp; Billing</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRequests.map((req) => {
                    const isTerminal = isTransportTerminalStatus(req.status);
                    const nextAllowed = ALLOWED_TRANSPORT_TRANSITIONS[req.status] || [];
                    const operationalProgressNext = nextAllowed.filter(
                      (s) =>
                        s !== 'Cancelled' &&
                        s !== 'Failed' &&
                        s !== 'Assigned' &&
                        s !== 'Completed'
                    );
                    const canTransitStep =
                      canAssignOrApprove ||
                      (isTransportStaffOnly &&
                        (req.assignedDriverUid === currentUser?.id ||
                          req.assignedDriverUid === currentUser?.uid));

                    return (
                      <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{req.transportCode}</span>
                            {req.completedLocked && (
                              <span title="Immutable completed record">
                                <Lock className="w-3 h-3 text-emerald-600" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {formatDateTime(req.scheduledDateTime)}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {branchNameById[resolveRecordBranchId(req.branchId)] || req.branchId}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top max-w-xs">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {req.patientName}{' '}
                            <span className="font-mono text-[10px] text-slate-500">
                              ({req.patientCode || req.patientId})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                            <span className="text-slate-400">From:</span> {req.pickupLocation}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            <span className="text-slate-400">To:</span> {req.destinationLocation}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top space-y-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${PRIORITY_BADGE[req.priority]}`}
                            >
                              {req.priority}
                            </span>
                            {req.emergencyLinked && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-600 text-white">
                                {req.emergencyEscalationConfirmed ? 'Escalated' : 'Emergency'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {req.purpose} · {req.mobilityRequirement}
                          </div>
                          <div className="flex flex-wrap gap-1 text-[10px] text-slate-500">
                            {req.requiresWheelchair && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                                Wheelchair
                              </span>
                            )}
                            {req.requiresStretcher && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                                Stretcher
                              </span>
                            )}
                            {req.requiresOxygen && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                                O₂ Support
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top">
                          {req.assignedProviderName ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {req.assignedProviderName}
                              </div>
                              <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                                {req.assignedVehicleRef || 'Ref Pending'}
                              </div>
                              {req.assignedDriverName && (
                                <div className="text-[11px] text-slate-500">
                                  Driver: {req.assignedDriverName}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Unassigned</span>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_BADGE_MAP[req.status]}`}
                          >
                            {req.status}
                          </span>
                          {req.chargeable ? (
                            <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {formatPaiseToInr(
                                req.finalCostPaise > 0 ? req.finalCostPaise : req.estimatedCostPaise
                              )}
                              <div className="text-[10px] text-slate-500">
                                {req.billingStatus}
                                {req.invoiceNumber ? ` · ${req.invoiceNumber}` : ''}
                              </div>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400">Non-Chargeable</div>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailRequest(req)}
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View</span>
                            </button>

                            {!isTerminal && canAssignOrApprove && (
                              <>
                                {(req.status === 'Approved' ||
                                  req.status === 'Assigned' ||
                                  req.status === 'Ready for Pickup') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAssignTarget(req);
                                      setAssignProviderId(req.assignedProviderId || '');
                                      setAssignReason('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    {req.assignedProviderId ? 'Replace Vehicle' : 'Assign Vehicle'}
                                  </button>
                                )}

                                {['Requested', 'Under Review', 'Approved', 'Assigned'].includes(
                                  req.status
                                ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRescheduleTarget(req);
                                      setRescheduleDateTime(req.scheduledDateTime.slice(0, 16));
                                      setRescheduleReason('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    Reschedule
                                  </button>
                                )}
                              </>
                            )}

                            {!isTerminal &&
                              canTransitStep &&
                              operationalProgressNext.map((nextSt) => (
                                <button
                                  key={nextSt}
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runAction(async () => {
                                      await transitionTransportRequest({
                                        requestId: req.id,
                                        nextStatus: nextSt,
                                      });
                                      return `${req.transportCode} transitioned to ${nextSt}.`;
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  -&gt; {nextSt}
                                </button>
                              ))}

                            {!isTerminal &&
                              canAssignOrApprove &&
                              (req.status === 'Arrived' || req.status === 'Handover Pending') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setHandoverTarget(req);
                                    setHandoverNotes('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Handover &amp; Complete
                                </button>
                              )}

                            {!isTerminal && canEscalateEmergency && !req.emergencyEscalationConfirmed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEmergencyTarget(req);
                                  setEmergencyUrgency('Time-Critical Transfer');
                                  setEmergencyIncId(req.emergencyIncidentId || '');
                                  setEmergencyNotes('');
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Escalate
                              </button>
                            )}

                            {canManageBilling &&
                              req.chargeable &&
                              req.status !== 'Cancelled' &&
                              req.status !== 'Failed' &&
                              req.billingStatus !== 'Invoiced' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBillingTarget(req);
                                    setFinalChargeRupees(
                                      String(
                                        (req.finalCostPaise > 0
                                          ? req.finalCostPaise
                                          : req.estimatedCostPaise) / 100
                                      )
                                    );
                                    setBillingNotes('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1"
                                >
                                  <Receipt className="w-3 h-3" />
                                  <span>Billing</span>
                                </button>
                              )}

                            {!isTerminal && canAssignOrApprove && (
                              <>
                                {nextAllowed.includes('Cancelled') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelFailTarget({ req, nextStatus: 'Cancelled' });
                                      setCancelFailReason('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                                {nextAllowed.includes('Failed') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelFailTarget({ req, nextStatus: 'Failed' });
                                      setCancelFailReason('');
                                    }}
                                    className="px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                                  >
                                    Mark Failed
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AMBULANCE & PROVIDERS */}
      {activeTab === 'providers' && (
        <div className="space-y-3">
          {filteredProviders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-500">
              No transport providers or ambulances configured in this scope.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProviders.map((prov) => (
                <div
                  key={prov.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
                        {prov.providerCode} · {prov.isClinicOwned ? 'Clinic-Owned' : 'External Partner'}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {prov.name}
                      </h3>
                      <div className="text-[11px] text-slate-500">{prov.category}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${VEHICLE_STATUS_BADGE[prov.status]}`}
                    >
                      {prov.status}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/70 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Vehicle / Ref:</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {prov.vehicleNumberOrRef}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Branch:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {branchNameById[resolveRecordBranchId(prov.branchId)] || prov.branchId}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Driver:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {prov.driverName || 'Unassigned'}
                        {prov.driverPhone ? ` (${prov.driverPhone})` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Maintenance:</span>
                      <span
                        className={`font-semibold ${
                          prov.maintenanceStatus === 'Operational'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {prov.maintenanceStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {prov.capacityDetails}
                    </span>
                    {prov.hasOxygenSupport && (
                      <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-semibold">
                        Oxygen Support
                      </span>
                    )}
                    {prov.hasWheelchairLift && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                        Wheelchair Lift
                      </span>
                    )}
                    {prov.hasStretcher && (
                      <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-semibold">
                        Stretcher
                      </span>
                    )}
                  </div>

                  {prov.maintenanceNotes && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
                      <Wrench className="w-3 h-3 inline mr-1" />
                      {prov.maintenanceNotes}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500">
                    <span>Manual Status · No Live GPS</span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setProviderStatusTarget(prov);
                          setEditProvStatus(prov.status);
                          setEditProvMaint(prov.maintenanceStatus);
                          setEditProvMaintNotes(prov.maintenanceNotes || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        Update Status
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INTER-FACILITY MEDICAL TRANSFERS */}
      {activeTab === 'transfers' && canViewTransfers && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {filteredTransfers.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No inter-facility medical transfers recorded.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Transfer Code</th>
                    <th className="py-3 px-3">Patient &amp; Receiving Facility</th>
                    <th className="py-3 px-3">Doctor Authorization</th>
                    <th className="py-3 px-3">Consent &amp; Docs</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTransfers.map((mt) => (
                    <tr key={mt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{mt.transferCode}</span>
                          {mt.completedLocked && <Lock className="w-3 h-3 text-emerald-600" />}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {branchNameById[resolveRecordBranchId(mt.sendingBranchId)] || mt.sendingBranchId}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {mt.patientName}{' '}
                          <span className="font-mono text-[10px] text-slate-500">
                            ({mt.patientCode || mt.patientId})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          To: <strong>{mt.receivingFacilityName}</strong>
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">{mt.transferReason}</div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {mt.doctorAuthorizationName}
                        </div>
                        {mt.doctorAuthorizationReference && (
                          <div className="font-mono text-[10px] text-slate-500">
                            Ref: {mt.doctorAuthorizationReference}
                          </div>
                        )}
                        {mt.transportRequestId && (
                          <div className="font-mono text-[10px] text-teal-700 dark:text-teal-400">
                            Transport Linked
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top space-y-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            mt.patientConsentVerified
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{mt.patientConsentVerified ? 'Consent Verified' : 'Consent Pending'}</span>
                        </span>
                        <div className="text-[11px] text-slate-500">
                          {mt.sharedDocumentRefs.length} shared doc
                          {mt.sharedDocumentRefs.length === 1 ? '' : 's'}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${TRANSFER_BADGE[mt.status]}`}
                        >
                          {mt.status}
                        </span>
                        {mt.receiverAcknowledgementName && (
                          <div className="text-[10px] text-slate-500 mt-1">
                            Ack: {mt.receiverAcknowledgementName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTransfer(mt);
                            setTrfDocId('');
                            setTrfDocConsentConfirm(mt.patientConsentVerified);
                            setTrfReceiverAckName(mt.receiverAcknowledgementName || '');
                            setTrfTransitionNotes('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Manage Transfer
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: APPEND-ONLY AUDIT TRAIL */}
      {activeTab === 'audit' && canViewAudit && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              Immutable Transport &amp; Transfer Audit Trail (Append-Only)
            </span>
            <span className="font-mono text-slate-500">{transportAudits.length} events</span>
          </div>
          {transportAudits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No transport audit entries recorded.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-3">Entity</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-4">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transportAudits.slice(0, 100).map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDateTime(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {ev.entityType} · {ev.referenceCode}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-teal-700 dark:text-teal-400">
                        {ev.action}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {ev.actorName} ({ev.actorRole})
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{ev.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL: NEW TRANSPORT REQUEST ==================== */}
      {showNewRequestModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Patient Transport Request
              </h3>
              <button
                type="button"
                onClick={() => setShowNewRequestModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const estPaise = reqChargeable ? rupeesToPaise(Number(reqEstimatedRupees || 0)) : 0;
                  const created = await createTransportRequest({
                    patientId: reqPatientId,
                    branchId: reqBranchId,
                    department: reqDepartment,
                    pickupLocation: reqPickup,
                    destinationLocation: reqDestination,
                    scheduledDateTime: new Date(reqDateTime).toISOString(),
                    purpose: reqPurpose,
                    priority: reqPriority,
                    mobilityRequirement: reqMobility,
                    requiresWheelchair: reqWheelchair,
                    requiresStretcher: reqStretcher,
                    requiresOxygen: reqOxygen,
                    attendantInfo: reqAttendant || undefined,
                    specialHandlingNotes: reqHandlingNotes || undefined,
                    chargeable: reqChargeable,
                    estimatedCostPaise: estPaise,
                    emergencyLinked: reqEmergencyLinked || reqPriority === 'Emergency',
                    emergencyIncidentId: reqEmergencyIncidentId || undefined,
                    referralId: reqReferralId || undefined,
                    patientPortalVisible: reqPortalVisible,
                  });
                  setShowNewRequestModal(false);
                  setReqPickup('');
                  setReqDestination('');
                  setReqHandlingNotes('');
                  setActiveTab('requests');
                  return `Transport request ${created.transportCode} created successfully.`;
                });
              }}
              className="p-5 space-y-3.5 max-h-[78vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select
                    required
                    value={reqPatientId}
                    onChange={(e) => setReqPatientId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Patient...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Branch *</label>
                  <select
                    required
                    value={reqBranchId}
                    onChange={(e) => setReqBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Pickup Location *</label>
                  <input
                    type="text"
                    required
                    value={reqPickup}
                    onChange={(e) => setReqPickup(e.target.value)}
                    placeholder="e.g., SmartCare Main Branch OPD Bay 1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Destination Location *</label>
                  <input
                    type="text"
                    required
                    value={reqDestination}
                    onChange={(e) => setReqDestination(e.target.value)}
                    placeholder="e.g., City Referral Hospital Emergency Wing"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Scheduled Date &amp; Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={reqDateTime}
                    onChange={(e) => setReqDateTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Purpose *</label>
                  <select
                    value={reqPurpose}
                    onChange={(e) => setReqPurpose(e.target.value as TransportPurpose)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {TRANSPORT_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Priority *</label>
                  <select
                    value={reqPriority}
                    onChange={(e) => setReqPriority(e.target.value as TransportPriority)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Mobility Assistance *</label>
                  <select
                    value={reqMobility}
                    onChange={(e) => setReqMobility(e.target.value as MobilityRequirement)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {MOBILITY_REQUIREMENTS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Accompanying Attendant</label>
                  <input
                    type="text"
                    value={reqAttendant}
                    onChange={(e) => setReqAttendant(e.target.value)}
                    placeholder="Optional family/staff attendant name"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 py-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqWheelchair}
                    onChange={(e) => setReqWheelchair(e.target.checked)}
                  />
                  <span>Wheelchair Required</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqStretcher}
                    onChange={(e) => setReqStretcher(e.target.checked)}
                  />
                  <span>Stretcher Required</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqOxygen}
                    onChange={(e) => setReqOxygen(e.target.checked)}
                  />
                  <span>Oxygen Support Required</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reqPortalVisible}
                    onChange={(e) => setReqPortalVisible(e.target.checked)}
                  />
                  <span>Visible in Patient Portal</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Linked Emergency Incident (Optional)</label>
                  <select
                    value={reqEmergencyIncidentId}
                    onChange={(e) => {
                      setReqEmergencyIncidentId(e.target.value);
                      if (e.target.value) setReqEmergencyLinked(true);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {emergencyIncidents.map((inc) => (
                      <option key={inc.id} value={inc.id}>
                        {inc.incidentCode} · {inc.category} ({inc.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Linked Clinical Referral (Optional)</label>
                  <select
                    value={reqReferralId}
                    onChange={(e) => setReqReferralId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {referrals.map((ref) => (
                      <option key={ref.id} value={ref.id}>
                        {ref.referralNumber} · {ref.destinationFacilityName || ref.destinationDepartment}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Restricted Special Handling Notes (Never shown on Patient Portal or Accountant view)
                </label>
                <textarea
                  rows={2}
                  value={reqHandlingNotes}
                  onChange={(e) => setReqHandlingNotes(e.target.value)}
                  placeholder="Optional restricted handling precautions..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={reqChargeable}
                    onChange={(e) => setReqChargeable(e.target.checked)}
                  />
                  <span>Chargeable Transport Service</span>
                </label>
                {reqChargeable && (
                  <div className="flex items-center gap-2">
                    <label className="font-semibold">Estimated Fee (INR):</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={reqEstimatedRupees}
                      onChange={(e) => setReqEstimatedRupees(e.target.value)}
                      className="w-28 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewRequestModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Create Transport Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MANUAL VEHICLE ASSIGNMENT / REPLACEMENT ==================== */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {assignTarget.assignedProviderId ? 'Replace Assigned Vehicle' : 'Manual Vehicle Assignment'} ·{' '}
                {assignTarget.transportCode}
              </h3>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const { request, warnings } = await assignTransportProvider({
                    requestId: assignTarget.id,
                    providerId: assignProviderId,
                    reason: assignReason.trim() || undefined,
                  });
                  setAssignTarget(null);
                  return warnings.length > 0
                    ? `${request.transportCode} assigned to ${request.assignedProviderName} (Notes: ${warnings.join(' | ')})`
                    : `${request.transportCode} manually assigned to ${request.assignedProviderName}.`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {assignTarget.patientName} · {formatDateTime(assignTarget.scheduledDateTime)}
                </div>
                <div className="text-[11px] text-slate-500">
                  Mobility: {assignTarget.mobilityRequirement}
                  {assignTarget.requiresWheelchair ? ' · Wheelchair' : ''}
                  {assignTarget.requiresStretcher ? ' · Stretcher' : ''}
                  {assignTarget.requiresOxygen ? ' · O₂ Support' : ''}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Select Vehicle / Transport Provider *</label>
                <select
                  required
                  value={assignProviderId}
                  onChange={(e) => setAssignProviderId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Choose provider...</option>
                  {transportProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.providerCode} · {p.name} ({p.vehicleNumberOrRef}) [{p.status} / {p.maintenanceStatus}]
                    </option>
                  ))}
                </select>
              </div>

              {liveAssignValidation && !liveAssignValidation.valid && liveAssignValidation.error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Assignment Conflict / Blocked</span>
                  </div>
                  <div>{liveAssignValidation.error}</div>
                </div>
              )}

              {liveAssignValidation &&
                liveAssignValidation.valid &&
                liveAssignValidation.warnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 space-y-1">
                    <div className="font-bold">Equipment Advisory</div>
                    {liveAssignValidation.warnings.map((w, i) => (
                      <div key={i}>• {w}</div>
                    ))}
                  </div>
                )}

              <div>
                <label className="block font-semibold mb-1">
                  {assignTarget.assignedProviderId ? 'Replacement Reason *' : 'Assignment Notes (Optional)'}
                </label>
                <input
                  type="text"
                  required={Boolean(assignTarget.assignedProviderId)}
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  placeholder="Manual scheduling or replacement reason..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    busy || !assignProviderId || Boolean(liveAssignValidation && !liveAssignValidation.valid)
                  }
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm Manual Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: RESCHEDULE ==================== */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-teal-600" />
                <span>Reschedule {rescheduleTarget.transportCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const updated = await rescheduleTransportRequestAction({
                    requestId: rescheduleTarget.id,
                    newScheduledDateTime: new Date(rescheduleDateTime).toISOString(),
                    reason: rescheduleReason,
                  });
                  setRescheduleTarget(null);
                  return `${updated.transportCode} rescheduled successfully.`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <div>
                <label className="block font-semibold mb-1">New Scheduled Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={rescheduleDateTime}
                  onChange={(e) => setRescheduleDateTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Mandatory Reschedule Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="Explain why pickup time changed..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CANCEL / MARK FAILED ==================== */}
      {cancelFailTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                {cancelFailTarget.nextStatus === 'Cancelled' ? 'Cancel Transport Request' : 'Mark Transport Failed'} ·{' '}
                {cancelFailTarget.req.transportCode}
              </h3>
              <button
                type="button"
                onClick={() => setCancelFailTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  await transitionTransportRequest({
                    requestId: cancelFailTarget.req.id,
                    nextStatus: cancelFailTarget.nextStatus,
                    reason: cancelFailReason,
                  });
                  const code = cancelFailTarget.req.transportCode;
                  const st = cancelFailTarget.nextStatus;
                  setCancelFailTarget(null);
                  return `${code} marked as ${st}.`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <div>
                <label className="block font-semibold mb-1">Mandatory Reason *</label>
                <textarea
                  rows={3}
                  required
                  value={cancelFailReason}
                  onChange={(e) => setCancelFailReason(e.target.value)}
                  placeholder="Provide detailed cancellation or failure reason..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCancelFailTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm {cancelFailTarget.nextStatus}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EMERGENCY ESCALATION CONFIRMATION ==================== */}
      {emergencyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-800 dark:text-rose-200 flex items-center gap-1.5">
                <Siren className="w-4 h-4" />
                <span>Human-Confirmed Emergency Transport Escalation</span>
              </h3>
              <button
                type="button"
                onClick={() => setEmergencyTarget(null)}
                className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const updated = await confirmEmergencyTransportEscalationAction({
                    requestId: emergencyTarget.id,
                    urgencyLevel: emergencyUrgency,
                    emergencyIncidentId: emergencyIncId || undefined,
                    confirmationNotes: emergencyNotes,
                  });
                  setEmergencyTarget(null);
                  return `Emergency escalation confirmed for ${updated.transportCode} (${emergencyUrgency}).`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-900 dark:text-rose-200">
                {EMERGENCY_PROTOCOL_NOTICE}
              </div>
              <div>
                <label className="block font-semibold mb-1">Emergency Urgency Classification *</label>
                <select
                  value={emergencyUrgency}
                  onChange={(e) => setEmergencyUrgency(e.target.value as EmergencyUrgencyLevel)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Time-Critical Transfer">Time-Critical Transfer</option>
                  <option value="Urgent Stabilization">Urgent Stabilization</option>
                  <option value="Immediate Life-Threatening">Immediate Life-Threatening</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Link to Existing Emergency Incident</label>
                <select
                  value={emergencyIncId}
                  onChange={(e) => setEmergencyIncId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">None / Direct Clinical Escalation</option>
                  {emergencyIncidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      {inc.incidentCode} · {inc.category} ({inc.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Clinician / Admin Confirmation Notes *</label>
                <textarea
                  rows={2}
                  required
                  value={emergencyNotes}
                  onChange={(e) => setEmergencyNotes(e.target.value)}
                  placeholder="Confirm manual coordination with receiving desk and local emergency protocol..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEmergencyTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm Escalation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: HANDOVER ACKNOWLEDGEMENT & COMPLETE ==================== */}
      {handoverTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Handover Acknowledgement · {handoverTarget.transportCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setHandoverTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const updated = await acknowledgeTransportHandover({
                    requestId: handoverTarget.id,
                    handoverNotes,
                  });
                  setHandoverTarget(null);
                  return `${updated.transportCode} handover acknowledged and locked as Completed.`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <p className="text-[11px] text-slate-500">
                Confirming handover will transition this transport record to <strong>Completed</strong> and permanently lock it against further operational edits.
              </p>
              <div>
                <label className="block font-semibold mb-1">Handover Confirmation Notes *</label>
                <textarea
                  rows={3}
                  required
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="Receiving desk / family member name and safe arrival confirmation..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setHandoverTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Acknowledge &amp; Lock Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TRANSPORT BILLING & INVOICE LINK ==================== */}
      {billingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-teal-600" />
                <span>Transport Billing · {billingTarget.transportCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setBillingTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Status:</span>
                  <span className="font-bold">{billingTarget.billingStatus}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Charge:</span>
                  <span>{formatPaiseToInr(billingTarget.estimatedCostPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Finalized Charge:</span>
                  <span>
                    {billingTarget.finalCostPaise > 0
                      ? formatPaiseToInr(billingTarget.finalCostPaise)
                      : 'Not finalized'}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block font-semibold mb-1">Finalized Transport Charge (INR) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={finalChargeRupees}
                    onChange={(e) => setFinalChargeRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Billing Notes</label>
                  <input
                    type="text"
                    value={billingNotes}
                    onChange={(e) => setBillingNotes(e.target.value)}
                    placeholder="Distance / oxygen surcharge verification note..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-500">
                Invoice generation creates a <strong>Pending</strong> clinic invoice using integer-paise math and prevents duplicate billing. No automatic payment collection occurs.
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setBillingTarget(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const updated = await finalizeTransportChargeAction({
                        requestId: billingTarget.id,
                        finalCostPaise: rupeesToPaise(Number(finalChargeRupees || 0)),
                        notes: billingNotes || undefined,
                      });
                      setBillingTarget(updated);
                      return `Finalized transport charge ${formatPaiseToInr(updated.finalCostPaise)} for ${updated.transportCode}.`;
                    })
                  }
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  1. Finalize Charge
                </button>
                <button
                  type="button"
                  disabled={busy || billingTarget.billingStatus === 'Invoiced'}
                  onClick={() =>
                    runAction(async () => {
                      const { invoice } = await linkTransportChargeToInvoice({
                        requestId: billingTarget.id,
                        notes: billingNotes || undefined,
                      });
                      setBillingTarget(null);
                      return `Linked transport charge to clinic invoice ${invoice.invoiceNumber} (Payment Status: Pending).`;
                    })
                  }
                  className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  2. Link Clinic Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: REQUEST DETAIL VIEW ==================== */}
      {liveDetailRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="font-mono font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{liveDetailRequest.transportCode}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${STATUS_BADGE_MAP[liveDetailRequest.status]}`}
                  >
                    {liveDetailRequest.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {liveDetailRequest.patientName} ({liveDetailRequest.patientCode || liveDetailRequest.patientId})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRequest(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Pickup</div>
                  <div className="font-medium mt-0.5 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                    <span>{liveDetailRequest.pickupLocation}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Destination</div>
                  <div className="font-medium mt-0.5 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{liveDetailRequest.destinationLocation}</span>
                  </div>
                </div>
              </div>

              {liveDetailRequest.specialHandlingNotes && !isAccountant && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                  <div className="font-bold">Restricted Special Handling Notes</div>
                  <div className="mt-0.5">{liveDetailRequest.specialHandlingNotes}</div>
                </div>
              )}

              {liveDetailRequest.handoverAcknowledgedAt && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                  <div className="font-bold">
                    Handover Acknowledged by {liveDetailRequest.handoverAcknowledgedByName} (
                    {formatDateTime(liveDetailRequest.handoverAcknowledgedAt)})
                  </div>
                  {liveDetailRequest.handoverNotes && (
                    <div className="mt-0.5">{liveDetailRequest.handoverNotes}</div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white">Status History</div>
                <div className="space-y-1.5">
                  {liveDetailRequest.statusHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-semibold text-teal-700 dark:text-teal-400">
                          {h.newStatus}
                        </span>{' '}
                        by {h.actorName} ({h.actorRole})
                        {h.reason ? ` — Reason: ${h.reason}` : ''}
                        {h.notes ? ` — ${h.notes}` : ''}
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatDateTime(h.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {liveDetailRequest.assignmentHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Vehicle Assignment &amp; Replacement History
                  </div>
                  <div className="space-y-1.5">
                    {liveDetailRequest.assignmentHistory.map((ah) => (
                      <div
                        key={ah.id}
                        className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold">
                            {ah.isReplacement ? 'Replaced' : 'Assigned'}: {ah.providerName} (
                            {ah.vehicleNumberOrRef || 'Ref'})
                          </span>
                          {ah.driverName ? ` · Driver: ${ah.driverName}` : ''}
                          {ah.reason ? ` — Reason: ${ah.reason}` : ''}
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatDateTime(ah.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD PROVIDER (ADMIN ONLY) ==================== */}
      {showNewProviderModal && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-6 text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Add Ambulance / Transport Provider
              </h3>
              <button
                type="button"
                onClick={() => setShowNewProviderModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const created = await createTransportProvider({
                    name: provName,
                    category: provCategory,
                    isClinicOwned: provClinicOwned,
                    vehicleNumberOrRef: provVehicleRef,
                    branchId: provBranchId,
                    driverName: provDriverName || undefined,
                    driverPhone: provDriverPhone || undefined,
                    capacityDetails: provCapacity,
                    hasOxygenSupport: provOxygen,
                    hasWheelchairLift: provWheelchair,
                    hasStretcher: provStretcher,
                    contactPerson: provContactPerson || undefined,
                    contactPhone: provContactPhone || undefined,
                    notes: provNotes || undefined,
                  });
                  setShowNewProviderModal(false);
                  setProvName('');
                  setProvVehicleRef('');
                  setActiveTab('providers');
                  return `Provider ${created.providerCode} (${created.name}) added to directory.`;
                });
              }}
              className="p-5 space-y-3.5 max-h-[78vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Provider / Ambulance Name *</label>
                  <input
                    type="text"
                    required
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    placeholder="e.g., SmartCare BLS Unit 03"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    value={provCategory}
                    onChange={(e) => setProvCategory(e.target.value as TransportProviderCategory)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {TRANSPORT_PROVIDER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Vehicle Registration / Reference *</label>
                  <input
                    type="text"
                    required
                    value={provVehicleRef}
                    onChange={(e) => setProvVehicleRef(e.target.value)}
                    placeholder="e.g., DL-01-SC-0903"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Branch *</label>
                  <select
                    value={provBranchId}
                    onChange={(e) => setProvBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Driver Name</label>
                  <input
                    type="text"
                    value={provDriverName}
                    onChange={(e) => setProvDriverName(e.target.value)}
                    placeholder="e.g., Rajesh Verma (Demo)"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Driver Contact Phone</label>
                  <input
                    type="text"
                    value={provDriverPhone}
                    onChange={(e) => setProvDriverPhone(e.target.value)}
                    placeholder="e.g., 9811000099"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Capacity Details *</label>
                  <input
                    type="text"
                    required
                    value={provCapacity}
                    onChange={(e) => setProvCapacity(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Dispatch Contact Person</label>
                  <input
                    type="text"
                    value={provContactPerson}
                    onChange={(e) => setProvContactPerson(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 py-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provClinicOwned}
                    onChange={(e) => setProvClinicOwned(e.target.checked)}
                  />
                  <span>Clinic-Owned Vehicle</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provOxygen}
                    onChange={(e) => setProvOxygen(e.target.checked)}
                  />
                  <span>Oxygen Support</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provWheelchair}
                    onChange={(e) => setProvWheelchair(e.target.checked)}
                  />
                  <span>Wheelchair Lift</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={provStretcher}
                    onChange={(e) => setProvStretcher(e.target.checked)}
                  />
                  <span>Stretcher Equipped</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Dispatch Contact Phone</label>
                  <input
                    type="text"
                    value={provContactPhone}
                    onChange={(e) => setProvContactPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Operational Notes</label>
                  <input
                    type="text"
                    value={provNotes}
                    onChange={(e) => setProvNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewProviderModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Provider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: UPDATE PROVIDER MANUAL STATUS ==================== */}
      {providerStatusTarget && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4 text-teal-600" />
                <span>Manual Vehicle Status · {providerStatusTarget.providerCode}</span>
              </h3>
              <button
                type="button"
                onClick={() => setProviderStatusTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const updated = await updateTransportProviderStatus({
                    providerId: providerStatusTarget.id,
                    status: editProvStatus,
                    maintenanceStatus: editProvMaint,
                    maintenanceNotes: editProvMaintNotes || undefined,
                  });
                  setProviderStatusTarget(null);
                  return `${updated.name} manually updated to ${updated.status} (${updated.maintenanceStatus}).`;
                });
              }}
              className="p-5 space-y-3.5"
            >
              <div>
                <label className="block font-semibold mb-1">Manual Availability Status</label>
                <select
                  value={editProvStatus}
                  onChange={(e) => setEditProvStatus(e.target.value as VehicleStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {(['Available', 'Dispatched', 'In Maintenance', 'Out of Service'] as VehicleStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Maintenance Status</label>
                <select
                  value={editProvMaint}
                  onChange={(e) =>
                    setEditProvMaint(e.target.value as TransportProviderRecord['maintenanceStatus'])
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Operational">Operational</option>
                  <option value="Scheduled Service">Scheduled Service</option>
                  <option value="Under Repair">Under Repair</option>
                  <option value="Out of Service">Out of Service</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Maintenance Notes</label>
                <input
                  type="text"
                  value={editProvMaintNotes}
                  onChange={(e) => setEditProvMaintNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProviderStatusTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: INITIATE INTER-FACILITY TRANSFER ==================== */}
      {showNewTransferModal && canInitiateTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-6 text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-teal-600" />
                <span>Initiate Inter-Facility Medical Transfer</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowNewTransferModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await runAction(async () => {
                  const created = await initiateMedicalTransfer({
                    patientId: trfPatientId,
                    sendingBranchId: trfBranchId,
                    receivingFacilityName: trfReceivingName,
                    receivingFacilityContact: trfReceivingContact || undefined,
                    transferReason: trfReason,
                    doctorAuthorizationReference: trfAuthRef || undefined,
                    referralId: trfReferralId || undefined,
                    transportRequestId: trfTransportId || undefined,
                    emergencyIncidentId: trfEmergencyId || undefined,
                    patientConsentVerified: trfConsentVerified,
                  });
                  setShowNewTransferModal(false);
                  setTrfReceivingName('');
                  setTrfReason('');
                  setActiveTab('transfers');
                  return `Medical transfer ${created.transferCode} initiated successfully.`;
                });
              }}
              className="p-5 space-y-3.5 max-h-[78vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select
                    required
                    value={trfPatientId}
                    onChange={(e) => setTrfPatientId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Patient...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Sending Branch *</label>
                  <select
                    value={trfBranchId}
                    onChange={(e) => setTrfBranchId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Receiving Hospital / Facility *</label>
                  <input
                    type="text"
                    required
                    value={trfReceivingName}
                    onChange={(e) => setTrfReceivingName(e.target.value)}
                    placeholder="e.g., Metro Tertiary Care Center"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Receiving Facility Desk Contact</label>
                  <input
                    type="text"
                    value={trfReceivingContact}
                    onChange={(e) => setTrfReceivingContact(e.target.value)}
                    placeholder="Desk name / phone"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Doctor Transfer Justification / Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={trfReason}
                  onChange={(e) => setTrfReason(e.target.value)}
                  placeholder="Clinical reason for inter-facility transfer..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Doctor Authorization Ref</label>
                  <input
                    type="text"
                    value={trfAuthRef}
                    onChange={(e) => setTrfAuthRef(e.target.value)}
                    placeholder="e.g., DR-AUTH-2026-08"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Link Transport Request (Optional)</label>
                  <select
                    value={trfTransportId}
                    onChange={(e) => setTrfTransportId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {transportRequests.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.transportCode} · {tr.patientName} ({tr.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Link Referral (Optional)</label>
                  <select
                    value={trfReferralId}
                    onChange={(e) => setTrfReferralId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {referrals.map((ref) => (
                      <option key={ref.id} value={ref.id}>
                        {ref.referralNumber} · {ref.destinationFacilityName || ref.destinationDepartment}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Link Emergency Incident (Optional)</label>
                  <select
                    value={trfEmergencyId}
                    onChange={(e) => setTrfEmergencyId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {emergencyIncidents.map((inc) => (
                      <option key={inc.id} value={inc.id}>
                        {inc.incidentCode} · {inc.category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <input
                  type="checkbox"
                  checked={trfConsentVerified}
                  onChange={(e) => setTrfConsentVerified(e.target.checked)}
                />
                <span>
                  Patient / Guardian consent verified for inter-facility document sharing (required before attaching private clinical files)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewTransferModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Initiate Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MANAGE MEDICAL TRANSFER ==================== */}
      {liveDetailTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="font-mono font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{liveDetailTransfer.transferCode}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${TRANSFER_BADGE[liveDetailTransfer.status]}`}
                  >
                    {liveDetailTransfer.status}
                  </span>
                  {liveDetailTransfer.completedLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {liveDetailTransfer.patientName} -&gt; {liveDetailTransfer.receivingFacilityName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailTransfer(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    <span>
                      Document Sharing Consent:{' '}
                      {liveDetailTransfer.patientConsentVerified ? 'Verified' : 'Not Yet Verified'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Private clinical records cannot be linked to this transfer without explicit consent verification.
                  </div>
                </div>
                {!liveDetailTransfer.patientConsentVerified &&
                  !liveDetailTransfer.completedLocked &&
                  canAssignOrApprove && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await verifyTransferConsentAction({ transferId: liveDetailTransfer.id });
                          setTrfDocConsentConfirm(true);
                          return `Patient consent verified for ${liveDetailTransfer.transferCode}.`;
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Verify Consent Now
                    </button>
                  )}
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-teal-600" />
                  <span>
                    Consent-Verified Transfer Documents ({liveDetailTransfer.sharedDocumentRefs.length})
                  </span>
                </div>
                {liveDetailTransfer.sharedDocumentRefs.length === 0 ? (
                  <p className="text-slate-400 italic">No clinical documents attached yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {liveDetailTransfer.sharedDocumentRefs.map((doc) => (
                      <div
                        key={doc.documentId}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {doc.documentName}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {doc.category} · Shared by {doc.sharedByName} · Consent Verified
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                          Verified
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {!liveDetailTransfer.completedLocked && canInitiateTransfer && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Attach Private Patient Document (Consent Required)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={trfDocId}
                        onChange={(e) => setTrfDocId(e.target.value)}
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="">Select patient document...</option>
                        {docsForSelectedTransferPatient.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.originalFilename} ({d.category})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy || !trfDocId}
                        onClick={() =>
                          runAction(async () => {
                            await attachTransferDocumentAction({
                              transferId: liveDetailTransfer.id,
                              documentId: trfDocId,
                              consentVerified: trfDocConsentConfirm,
                            });
                            setTrfDocId('');
                            return `Consent-verified document attached to ${liveDetailTransfer.transferCode}.`;
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Attach Document
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trfDocConsentConfirm}
                        onChange={(e) => setTrfDocConsentConfirm(e.target.checked)}
                      />
                      <span>Confirm patient/guardian consent is verified for sharing this document</span>
                    </label>
                  </div>
                )}
              </div>

              {!liveDetailTransfer.completedLocked &&
                (ALLOWED_TRANSFER_TRANSITIONS[liveDetailTransfer.status] || []).length > 0 &&
                canAssignOrApprove && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Advance Transfer Status &amp; Receiver Acknowledgement
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold mb-1">
                          Receiving Facility Representative (for Acknowledgement)
                        </label>
                        <input
                          type="text"
                          value={trfReceiverAckName}
                          onChange={(e) => setTrfReceiverAckName(e.target.value)}
                          placeholder="e.g., Dr. Kavita Rao (Receiving ER)"
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Transition Notes / Reason</label>
                        <input
                          type="text"
                          value={trfTransitionNotes}
                          onChange={(e) => setTrfTransitionNotes(e.target.value)}
                          placeholder="Optional handover or cancellation reason..."
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(ALLOWED_TRANSFER_TRANSITIONS[liveDetailTransfer.status] || []).map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(async () => {
                              await transitionMedicalTransferAction({
                                transferId: liveDetailTransfer.id,
                                nextStatus: nextSt,
                                receiverAcknowledgementName: trfReceiverAckName || undefined,
                                notes: trfTransitionNotes || undefined,
                                reason: trfTransitionNotes || undefined,
                              });
                              setTrfTransitionNotes('');
                              return `${liveDetailTransfer.transferCode} transitioned to ${nextSt}.`;
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer disabled:opacity-50 ${
                            nextSt === 'Cancelled' || nextSt === 'Failed'
                              ? 'bg-rose-600 hover:bg-rose-500'
                              : nextSt === 'Completed'
                              ? 'bg-emerald-600 hover:bg-emerald-500'
                              : 'bg-slate-900 dark:bg-teal-600 hover:opacity-90'
                          }`}
                        >
                          -&gt; {nextSt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
