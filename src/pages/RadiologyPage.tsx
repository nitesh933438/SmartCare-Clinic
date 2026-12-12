import React, { useMemo, useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ImagingAppointment,
  ImagingModality,
  ImagingOrder,
  ImagingReportRecord,
  ImagingTestCatalogItem,
  ImagingWorkflowStatus,
} from '../types/clinic';
import {
  IMAGING_MODALITIES,
  IMAGING_STORAGE_LIMITATIONS_NOTE,
  IMAGING_WORKFLOW_STAGES,
  RadiologyActor,
  canAuthorImagingReport,
  canManageImagingCatalog,
  canOperateImagingWorkflow,
  canScheduleImagingAppointments,
  canVerifyImagingReport,
  canViewImagingClinicalDetails,
} from '../lib/radiology';
import { resolveRecordBranchId, DEFAULT_BRANCH_ID } from '../lib/branchIsolation';
import { formatBytesCompact, validateDocumentUploadCandidate } from '../lib/patientDocuments';
import { ImagingReportPrintModal } from '../components/radiology/ImagingReportPrintModal';
import { PatientSafetyAlertBanner } from '../components/safety/PatientSafetyAlertBanner';
import { EquipmentSafetyWarningBanner } from '../components/biomedical/BiomedicalCompliancePanels';
import {
  Scan,
  Calendar,
  FileText,
  ListChecks,
  Search,
  Plus,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Printer,
  Edit3,
  Paperclip,
  Download,
  Loader2,
  Info,
  RefreshCw,
} from 'lucide-react';

type RadiologyTab = 'orders' | 'scheduler' | 'reports' | 'catalogue';

export const RadiologyPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    canPerform,
    branches,
    activeBranchId,
    patients,
    imagingTests,
    imagingOrders,
    imagingAppointments,
    imagingReports,
    documentStorageStatus,
    saveImagingTest,
    cancelImagingOrder,
    scheduleImagingAppointment,
    rescheduleImagingAppointment,
    updateImagingAppointmentStatus,
    advanceImagingWorkflow,
    saveImagingReportDraft,
    verifyImagingReport,
    amendImagingReport,
    attachImagingReportDocument,
    downloadPatientDocument,
    formatDate,
    formatDateTime,
    formatCurrency,
    getClinicToday,
  } = useData();

  const actor: RadiologyActor | null = currentUser
    ? {
        uid: currentUser.uid || currentUser.id,
        name: currentUser.name,
        role: currentUser.role,
        status: currentUser.status,
        branchId: currentUser.branchId,
        branchIds: currentUser.branchIds,
        labAuthorized: currentUser.labAuthorized,
      }
    : null;

  const canManageCatalog = canManageImagingCatalog(actor);
  const canSchedule = canScheduleImagingAppointments(actor);
  const canOperateWorkflow = canOperateImagingWorkflow(actor);
  const canAuthorReport = canAuthorImagingReport(actor);
  const canVerifyReport = canVerifyImagingReport(actor);
  const canViewClinical = canViewImagingClinicalDetails(actor);
  const isDoctorOrAdmin =
    currentUser?.status === 'active' &&
    (currentUser.role === 'Doctor' || currentUser.role === 'Admin');

  const [activeTab, setActiveTab] = useState<RadiologyTab>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [modalityFilter, setModalityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Schedule Modal State
  const [scheduleTargetOrder, setScheduleTargetOrder] = useState<ImagingOrder | null>(null);
  const [schedDate, setSchedDate] = useState(() => getClinicToday());
  const [schedTime, setSchedTime] = useState('10:30');
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedRoom, setSchedRoom] = useState('');
  const [schedConfirmNow, setSchedConfirmNow] = useState(true);
  const [schedNotes, setSchedNotes] = useState('');
  const schedIdemRef = useRef<string>(`img_sch_${Date.now()}`);

  // Reschedule Modal State
  const [rescheduleTarget, setRescheduleTarget] = useState<ImagingAppointment | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');
  const [reschedDuration, setReschedDuration] = useState(30);
  const [reschedRoom, setReschedRoom] = useState('');
  const [reschedReason, setReschedReason] = useState('');

  // Appointment Cancel Modal State
  const [cancelAptTarget, setCancelAptTarget] = useState<ImagingAppointment | null>(null);
  const [cancelAptReason, setCancelAptReason] = useState('');

  // Order Cancel Modal State
  const [cancelOrderTarget, setCancelOrderTarget] = useState<ImagingOrder | null>(null);
  const [cancelOrderReason, setCancelOrderReason] = useState('');

  // Draft Report Modal State
  const [draftOrderTarget, setDraftOrderTarget] = useState<ImagingOrder | null>(null);
  const [draftFindings, setDraftFindings] = useState('');
  const [draftImpression, setDraftImpression] = useState('');
  const [draftTechNotes, setDraftTechNotes] = useState('');

  // Verify Report Modal State
  const [verifyTarget, setVerifyTarget] = useState<ImagingReportRecord | null>(null);
  const [verifyReleaseToPatient, setVerifyReleaseToPatient] = useState(true);

  // Amend Report Modal State
  const [amendTarget, setAmendTarget] = useState<ImagingReportRecord | null>(null);
  const [amendFindings, setAmendFindings] = useState('');
  const [amendImpression, setAmendImpression] = useState('');
  const [amendReason, setAmendReason] = useState('');
  const [amendReverify, setAmendReverify] = useState(true);

  // Print Modal State
  const [printReportTarget, setPrintReportTarget] = useState<{
    report: ImagingReportRecord;
    order?: ImagingOrder | null;
  } | null>(null);

  // Attachment Modal State
  const [attachTarget, setAttachTarget] = useState<ImagingReportRecord | null>(null);
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachPatientApproved, setAttachPatientApproved] = useState(false);
  const [attachNotes, setAttachNotes] = useState('');

  // Catalogue Modal State
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [editingTestId, setEditingTestId] = useState<string | undefined>(undefined);
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catModality, setCatModality] = useState<ImagingModality>('X-Ray');
  const [catCustomCategory, setCatCustomCategory] = useState('');
  const [catBodyRegion, setCatBodyRegion] = useState('');
  const [catPrep, setCatPrep] = useState('No special preparation required.');
  const [catTatHours, setCatTatHours] = useState(4);
  const [catPrice, setCatPrice] = useState(650);
  const [catTaxPercent, setCatTaxPercent] = useState(0);
  const [catBranchIds, setCatBranchIds] = useState<string[]>(() => [
    activeBranchId || DEFAULT_BRANCH_ID,
  ]);
  const [catActive, setCatActive] = useState(true);
  const [catNotes, setCatNotes] = useState('');

  const getBranchName = (branchId: string) =>
    branches.find((b) => b.id === resolveRecordBranchId(branchId))?.name || branchId;

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return imagingOrders.filter((ord) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(ord.performingBranchId) !== branchFilter) {
        return false;
      }
      if (
        modalityFilter !== 'all' &&
        !ord.studies.some((s) => s.modality === modalityFilter)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && ord.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.patientName.toLowerCase().includes(q) ||
        (ord.patientCode || '').toLowerCase().includes(q) ||
        ord.doctorName.toLowerCase().includes(q) ||
        ord.studies.some(
          (s) =>
            s.testName.toLowerCase().includes(q) || s.testCode.toLowerCase().includes(q)
        )
      );
    });
  }, [imagingOrders, branchFilter, modalityFilter, statusFilter, searchQuery]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return imagingAppointments.filter((apt) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(apt.branchId) !== branchFilter) {
        return false;
      }
      if (modalityFilter !== 'all' && apt.modality !== modalityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        apt.appointmentNumber.toLowerCase().includes(q) ||
        apt.orderNumber.toLowerCase().includes(q) ||
        apt.patientName.toLowerCase().includes(q) ||
        apt.studySummary.toLowerCase().includes(q)
      );
    });
  }, [imagingAppointments, branchFilter, modalityFilter, searchQuery]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return imagingReports.filter((rpt) => {
      if (
        branchFilter !== 'all' &&
        resolveRecordBranchId(rpt.performingBranchId) !== branchFilter
      ) {
        return false;
      }
      if (modalityFilter !== 'all' && rpt.modality !== modalityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rpt.reportNumber.toLowerCase().includes(q) ||
        rpt.orderNumber.toLowerCase().includes(q) ||
        rpt.patientName.toLowerCase().includes(q) ||
        rpt.studySummary.toLowerCase().includes(q)
      );
    });
  }, [imagingReports, branchFilter, modalityFilter, searchQuery]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return imagingTests.filter((item) => {
      if (branchFilter !== 'all' && !item.branchIds.includes(branchFilter)) {
        return false;
      }
      if (modalityFilter !== 'all' && item.modality !== modalityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.testCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.bodyRegion.toLowerCase().includes(q)
      );
    });
  }, [imagingTests, branchFilter, modalityFilter, searchQuery]);

  const unscheduledActiveOrders = useMemo(
    () =>
      imagingOrders.filter(
        (o) =>
          o.status === 'Ordered' &&
          !imagingAppointments.some((a) => a.orderId === o.id && a.status !== 'Cancelled')
      ),
    [imagingOrders, imagingAppointments]
  );

  if (!canPerform('radiology', 'view')) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Radiology &amp; Imaging Access Restricted
        </h2>
        <p className="text-xs text-slate-500">
          Your role ({currentUser?.role}) is not authorized to access radiology workflows.
        </p>
      </div>
    );
  }

  const openNewCatalogModal = () => {
    setEditingTestId(undefined);
    setCatCode('');
    setCatName('');
    setCatModality('X-Ray');
    setCatCustomCategory('');
    setCatBodyRegion('');
    setCatPrep('No special preparation required.');
    setCatTatHours(4);
    setCatPrice(650);
    setCatTaxPercent(0);
    setCatBranchIds([activeBranchId || DEFAULT_BRANCH_ID]);
    setCatActive(true);
    setCatNotes('');
    setCatalogModalOpen(true);
  };

  const openEditCatalogModal = (test: ImagingTestCatalogItem) => {
    setEditingTestId(test.id);
    setCatCode(test.testCode);
    setCatName(test.name);
    setCatModality(test.modality);
    setCatCustomCategory(test.customCategory || '');
    setCatBodyRegion(test.bodyRegion);
    setCatPrep(test.preparationInstructions);
    setCatTatHours(test.turnaroundHours);
    setCatPrice(test.price);
    setCatTaxPercent(test.taxPercent);
    setCatBranchIds(test.branchIds);
    setCatActive(test.active);
    setCatNotes(test.notes || '');
    setCatalogModalOpen(true);
  };

  const openDraftModalForOrder = (ord: ImagingOrder) => {
    const existing = imagingReports.find((r) => r.orderId === ord.id);
    setDraftOrderTarget(ord);
    setDraftFindings(existing?.findings || '');
    setDraftImpression(existing?.impression || '');
    setDraftTechNotes(existing?.internalTechnologistNotes || '');
  };

  const handleAdvanceStatus = async (ord: ImagingOrder, nextStatus: ImagingWorkflowStatus) => {
    setFeedback(null);
    setBusyAction(true);
    try {
      await advanceImagingWorkflow({ orderId: ord.id, nextStatus });
      setFeedback({
        type: 'ok',
        text: `${ord.orderNumber} updated to "${nextStatus}".`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || `Unable to move ${ord.orderNumber} to ${nextStatus}.`,
      });
    } finally {
      setBusyAction(false);
    }
  };

  const statusBadgeClass = (status: ImagingWorkflowStatus) => {
    switch (status) {
      case 'Released to Patient':
      case 'Report Verified':
        return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Report Drafted':
      case 'Reporting Pending':
        return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      case 'Images Acquired':
      case 'Procedure In Progress':
      case 'Patient Checked In':
        return 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'Cancelled':
        return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
  };

  const getNextManualActions = (ord: ImagingOrder) => {
    const actions: Array<{ label: string; next: ImagingWorkflowStatus; allowed: boolean }> = [];
    if (ord.status === 'Ordered' || ord.status === 'Scheduled') {
      actions.push({ label: 'Check In Patient', next: 'Patient Checked In', allowed: canSchedule });
    }
    if (ord.status === 'Patient Checked In') {
      actions.push({ label: 'Start Procedure', next: 'Procedure In Progress', allowed: canOperateWorkflow });
    }
    if (ord.status === 'Procedure In Progress') {
      actions.push({ label: 'Mark Images Acquired', next: 'Images Acquired', allowed: canOperateWorkflow });
    }
    if (ord.status === 'Images Acquired') {
      actions.push({ label: 'Queue for Reporting', next: 'Reporting Pending', allowed: canOperateWorkflow });
    }
    return actions.filter((a) => a.allowed);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                Radiology &amp; Imaging Management
              </h1>
              <p className="text-xs text-slate-500">
                10-stage imaging workflow, modality scheduling, doctor verification &amp; integrated billing
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] text-slate-500 uppercase font-semibold">Active Orders</div>
            <div className="font-mono font-bold text-base text-slate-900 dark:text-white">
              {imagingOrders.filter((o) => o.status !== 'Cancelled').length}
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] text-slate-500 uppercase font-semibold">Scheduled Slots</div>
            <div className="font-mono font-bold text-base text-blue-600 dark:text-blue-400">
              {
                imagingAppointments.filter(
                  (a) => a.status !== 'Cancelled' && a.status !== 'Completed'
                ).length
              }
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] text-slate-500 uppercase font-semibold">Pending Verify</div>
            <div className="font-mono font-bold text-base text-amber-600 dark:text-amber-400">
              {imagingReports.filter((r) => r.verificationStatus === 'Draft').length}
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] text-slate-500 uppercase font-semibold">Catalogue Studies</div>
            <div className="font-mono font-bold text-base text-teal-600 dark:text-teal-400">
              {imagingTests.filter((t) => t.active).length}
            </div>
          </div>
        </div>
      </div>

      {/* Phase 94: Radiology & Imaging Equipment Calibration & Safety Warnings */}
      <EquipmentSafetyWarningBanner
        departmentKeywords={['radiol', 'ultrasound', 'x-ray', 'imaging', 'ct', 'mri']}
        departmentLabel="Radiology & Imaging"
      />

      {/* Honest Hardware / DICOM Limitations Banner */}
      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <span>
          <strong>Workflow &amp; Storage Scope:</strong> {IMAGING_STORAGE_LIMITATIONS_NOTE}{' '}
          Doctors issue clinical imaging orders directly from Consultations; modalities shown are strictly constrained to branch configuration.
        </span>
      </div>

      {/* Tab Switcher + Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'orders', label: 'Orders & 10-Stage Workflow', icon: ListChecks, show: true },
                { id: 'scheduler', label: 'Modality Scheduler', icon: Calendar, show: true },
                {
                  id: 'reports',
                  label: 'Reports & Attachments',
                  icon: FileText,
                  show: canViewClinical,
                },
                { id: 'catalogue', label: 'Imaging Catalogue', icon: Scan, show: true },
              ] as Array<{
                id: RadiologyTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                show: boolean;
              }>
            )
              .filter((tab) => tab.show)
              .map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
          </div>

          {activeTab === 'catalogue' && canManageCatalog && (
            <button
              type="button"
              onClick={openNewCatalogModal}
              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Imaging Study</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, patient name/ID, test code or study..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by modality"
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="all">All Modalities</option>
            {IMAGING_MODALITIES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {activeTab === 'orders' && (
            <select
              aria-label="Filter by workflow status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Workflow Stages</option>
              {IMAGING_WORKFLOW_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: ORDERS & WORKFLOW */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const linkedApt = imagingAppointments.find(
              (a) => a.orderId === ord.id && a.status !== 'Cancelled'
            );
            const linkedReport = imagingReports.find((r) => r.orderId === ord.id);
            const nextActions = getNextManualActions(ord);
            const canDraftThis =
              canAuthorReport &&
              ['Images Acquired', 'Reporting Pending', 'Report Drafted'].includes(ord.status) &&
              (!linkedReport || linkedReport.verificationStatus === 'Draft');
            const canCancelThis =
              isDoctorOrAdmin &&
              ord.status !== 'Cancelled' &&
              ord.status !== 'Report Verified' &&
              ord.status !== 'Released to Patient' &&
              ord.billingStatus !== 'Billed';

            return (
              <div
                key={ord.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(
                          ord.status
                        )}`}
                      >
                        {ord.status}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono">
                        {ord.priority}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          ord.billingStatus === 'Billed'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : ord.billingStatus === 'Refunded'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Billing: {ord.billingStatus}
                        {ord.billedInvoiceNumber ? ` (${ord.billedInvoiceNumber})` : ''}
                      </span>
                    </div>

                    <div className="text-slate-700 dark:text-slate-200 font-semibold">
                      {ord.patientName}{' '}
                      <span className="font-mono text-slate-500">({ord.patientCode || ord.patientId})</span> · Ordered by {ord.doctorName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Branch: {getBranchName(ord.performingBranchId)}
                      {ord.assignedFacility ? ` · Facility: ${ord.assignedFacility}` : ''} · Created:{' '}
                      {formatDateTime(ord.createdAt)}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canSchedule && !linkedApt && ord.status !== 'Cancelled' && (
                      <button
                        type="button"
                        onClick={() => {
                          setScheduleTargetOrder(ord);
                          setSchedDate(getClinicToday());
                          setSchedTime('10:30');
                          setSchedDuration(30);
                          setSchedRoom('');
                          setSchedConfirmNow(true);
                          setSchedNotes('');
                          schedIdemRef.current = `img_sch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Schedule Slot</span>
                      </button>
                    )}

                    {nextActions.map((act) => (
                      <button
                        key={act.next}
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleAdvanceStatus(ord, act.next)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {act.label}
                      </button>
                    ))}

                    {canDraftThis && (
                      <button
                        type="button"
                        onClick={() => openDraftModalForOrder(ord)}
                        className="px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{linkedReport ? 'Edit Draft Report' : 'Draft Report'}</span>
                      </button>
                    )}

                    {canVerifyReport &&
                      linkedReport &&
                      linkedReport.verificationStatus === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => {
                            setVerifyTarget(linkedReport);
                            setVerifyReleaseToPatient(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verify Report</span>
                        </button>
                      )}

                    {canViewClinical && linkedReport && (
                      <button
                        type="button"
                        onClick={() => setPrintReportTarget({ report: linkedReport, order: ord })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View Report</span>
                      </button>
                    )}

                    {canCancelThis && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelOrderTarget(ord);
                          setCancelOrderReason('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>

                {/* Studies & Clinical Indication */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Ordered Studies
                    </div>
                    <div className="space-y-1">
                      {ord.studies.map((s) => (
                        <div key={s.testId} className="flex items-center justify-between gap-2">
                          <span>
                            <strong className="font-mono">{s.testCode}</strong> · {s.testName} ({s.modality} · {s.bodyRegion})
                          </span>
                          <span className="font-mono text-slate-600 dark:text-slate-300">
                            {formatCurrency(s.unitPrice)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Clinical Indication &amp; Schedule
                    </div>
                    <div className="text-slate-700 dark:text-slate-300">
                      {ord.clinicalIndication}
                    </div>
                    {linkedApt && (
                      <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                        Slot: {linkedApt.appointmentNumber} · {formatDate(linkedApt.scheduledDate)}{' '}
                        {linkedApt.scheduledTime} ({linkedApt.status})
                      </div>
                    )}
                    {ord.cancellationReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        Cancelled: {ord.cancellationReason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Active Patient Safety Alerts */}
                <PatientSafetyAlertBanner
                  patientId={ord.patientId}
                  encounterReference={ord.orderNumber}
                  contextLabel="Imaging Order"
                  compact
                />

                {/* Audit Timeline Preview */}
                {ord.workflowHistory && ord.workflowHistory.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">Audit Trail:</span>
                    {ord.workflowHistory.slice(-4).map((ev, idx) => (
                      <span
                        key={`${ev.timestamp}-${idx}`}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono"
                      >
                        {ev.status} ({ev.actorName})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {filteredOrders.length === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              No imaging orders match the current filters. Doctors create imaging orders from Consultations.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MODALITY SCHEDULER */}
      {activeTab === 'scheduler' && (
        <div className="space-y-4">
          {canSchedule && unscheduledActiveOrders.length > 0 && (
            <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 space-y-2 text-xs">
              <div className="font-bold text-amber-900 dark:text-amber-200">
                Unscheduled Imaging Orders ({unscheduledActiveOrders.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {unscheduledActiveOrders.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => {
                      setScheduleTargetOrder(ord);
                      setSchedDate(getClinicToday());
                      setSchedTime('10:30');
                      setSchedDuration(30);
                      setSchedRoom('');
                      setSchedConfirmNow(true);
                      setSchedNotes('');
                      schedIdemRef.current = `img_sch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-semibold hover:border-teal-500 cursor-pointer"
                  >
                    {ord.orderNumber} · {ord.patientName} ({ord.studies[0]?.modality}) — Schedule
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAppointments.map((apt) => {
              const canEditApt =
                canSchedule && apt.status !== 'Cancelled' && apt.status !== 'Completed';
              return (
                <div
                  key={apt.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                          {apt.appointmentNumber} · {apt.modality}
                        </div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          {apt.patientName}{' '}
                          <span className="font-mono text-slate-500">({apt.orderNumber})</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {getBranchName(apt.branchId)}
                          {apt.roomOrUnit ? ` · Unit: ${apt.roomOrUnit}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          apt.status === 'Cancelled'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : apt.status === 'Completed' || apt.status === 'Confirmed'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 font-mono flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        <Clock className="w-3.5 h-3.5 text-teal-600" />
                        {formatDate(apt.scheduledDate)} · {apt.scheduledTime}
                      </span>
                      <span className="text-slate-500">{apt.durationMinutes} min</span>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">Studies</div>
                      <div className="text-slate-700 dark:text-slate-300">{apt.studySummary}</div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-800/60">
                      <div className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-400">
                        Preparation Instructions
                      </div>
                      <div className="text-slate-700 dark:text-slate-200 mt-0.5">
                        {apt.preparationInstructions}
                      </div>
                    </div>
                  </div>

                  {canEditApt && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {apt.status !== 'Confirmed' && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={async () => {
                            setFeedback(null);
                            setBusyAction(true);
                            try {
                              await updateImagingAppointmentStatus({
                                appointmentId: apt.id,
                                nextStatus: 'Confirmed',
                              });
                              setFeedback({
                                type: 'ok',
                                text: `Confirmed ${apt.appointmentNumber}.`,
                              });
                            } catch (err: any) {
                              setFeedback({
                                type: 'err',
                                text: err?.message || 'Unable to confirm appointment.',
                              });
                            } finally {
                              setBusyAction(false);
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                        >
                          Confirm Slot
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(apt);
                          setReschedDate(apt.scheduledDate);
                          setReschedTime(apt.scheduledTime);
                          setReschedDuration(apt.durationMinutes);
                          setReschedRoom(apt.roomOrUnit || '');
                          setReschedReason('');
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Reschedule</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCancelAptTarget(apt);
                          setCancelAptReason('');
                        }}
                        className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {filteredAppointments.length === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              No imaging appointments scheduled for this filter.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REPORTS & FILES */}
      {activeTab === 'reports' && canViewClinical && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                Attachment Storage: <strong>{documentStorageStatus.providerLabel}</strong> · PDF / PNG / JPG / WEBP up to 10 MB (SHA-256 checksum verified).
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Patient Portal shows only Doctor-Verified &amp; Released reports.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredReports.map((rpt) => {
              const linkedOrder = imagingOrders.find((o) => o.id === rpt.orderId) || null;
              return (
                <div
                  key={rpt.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                          {rpt.reportNumber} · {rpt.modality}
                        </div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          {rpt.patientName} ({rpt.orderNumber})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rpt.studySummary} · {getBranchName(rpt.performingBranchId)}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${
                          rpt.verificationStatus === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {rpt.verificationStatus}
                        {rpt.releasedToPatient ? ' · Released' : ''}
                        {(rpt.revisionNumber || 1) > 1 ? ` · Rev #${rpt.revisionNumber}` : ''}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
                      <div>
                        <strong className="text-slate-600 dark:text-slate-300">Impression:</strong>{' '}
                        <span className="text-slate-900 dark:text-white">{rpt.impression}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Authored by {rpt.authoredByName} · {formatDateTime(rpt.authoredAt)}
                        {rpt.verifiedByName ? ` · Verified by ${rpt.verifiedByName}` : ''}
                      </div>
                    </div>

                    <PatientSafetyAlertBanner
                      patientId={rpt.patientId}
                      encounterReference={rpt.orderNumber}
                      contextLabel="Radiology Report"
                      compact
                    />

                    {(rpt.attachments?.length || 0) > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Attachments ({(rpt.attachments || []).length})
                        </div>
                        {(rpt.attachments || []).map((att) => (
                          <div
                            key={att.documentId}
                            className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30"
                          >
                            <span className="truncate font-mono text-[11px]">
                              {att.originalFilename} ({formatBytesCompact(att.fileSizeBytes)}) ·{' '}
                              {att.patientApproved ? 'Patient-Approved' : 'Staff Only'}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await downloadPatientDocument(att.documentId);
                                  const copy = new Uint8Array(res.bytes.byteLength);
                                  copy.set(res.bytes);
                                  const url = URL.createObjectURL(
                                    new Blob([copy], { type: res.mimeType })
                                  );
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = res.filename;
                                  document.body.appendChild(a);
                                  a.click();
                                  a.remove();
                                  URL.revokeObjectURL(url);
                                } catch (err: any) {
                                  setFeedback({
                                    type: 'err',
                                    text: err?.message || 'Unable to download attachment.',
                                  });
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Download className="w-3 h-3" />
                              <span>Get</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPrintReportTarget({ report: rpt, order: linkedOrder })}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Preview / Print</span>
                    </button>

                    {canAuthorReport && rpt.verificationStatus === 'Draft' && linkedOrder && (
                      <button
                        type="button"
                        onClick={() => openDraftModalForOrder(linkedOrder)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                      >
                        Edit Draft
                      </button>
                    )}

                    {canVerifyReport && rpt.verificationStatus === 'Draft' && (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyTarget(rpt);
                          setVerifyReleaseToPatient(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Verify &amp; Release</span>
                      </button>
                    )}

                    {canVerifyReport && rpt.verificationStatus === 'Verified' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAmendTarget(rpt);
                          setAmendFindings(rpt.findings);
                          setAmendImpression(rpt.impression);
                          setAmendReason('');
                          setAmendReverify(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer"
                      >
                        Amend Verified
                      </button>
                    )}

                    {canAuthorReport && (
                      <button
                        type="button"
                        onClick={() => {
                          setAttachTarget(rpt);
                          setAttachFile(null);
                          setAttachPatientApproved(rpt.releasedToPatient && canVerifyReport);
                          setAttachNotes('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Attach File</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filteredReports.length === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              No radiology reports match the current filters.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: IMAGING CATALOGUE */}
      {activeTab === 'catalogue' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                  <th className="py-3 px-4">Code &amp; Study</th>
                  <th className="py-3 px-4">Modality / Body Region</th>
                  <th className="py-3 px-4">Preparation &amp; TAT</th>
                  <th className="py-3 px-4">Configured Branches</th>
                  <th className="py-3 px-4 text-right">Fee / GST</th>
                  <th className="py-3 px-4">Status</th>
                  {canManageCatalog && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCatalog.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">
                        {item.testCode}
                      </div>
                      <div className="font-medium text-slate-700 dark:text-slate-300">
                        {item.name}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold">
                        {item.modality}
                        {item.customCategory ? ` (${item.customCategory})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.bodyRegion}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {item.preparationInstructions}
                      </div>
                      <div className="text-[10px] font-mono text-teal-600 dark:text-teal-400 mt-0.5">
                        Est. TAT: {item.turnaroundHours}h
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {item.branchIds.map((bid) => (
                          <span
                            key={bid}
                            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono"
                          >
                            {branches.find((b) => b.id === bid)?.code || bid}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(item.price)}
                      </div>
                      <div className="text-[10px] text-slate-500">GST {item.taxPercent}%</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          item.active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManageCatalog && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditCatalogModal(item)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE IMAGING APPOINTMENT */}
      {scheduleTargetOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Schedule Imaging Slot · {scheduleTargetOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {scheduleTargetOrder.patientName} · {scheduleTargetOrder.studies[0]?.modality} ·{' '}
                  {getBranchName(scheduleTargetOrder.performingBranchId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !busyAction && setScheduleTargetOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  const created = await scheduleImagingAppointment({
                    orderId: scheduleTargetOrder.id,
                    scheduledDate: schedDate,
                    scheduledTime: schedTime,
                    durationMinutes: schedDuration,
                    roomOrUnit: schedRoom || undefined,
                    confirmImmediately: schedConfirmNow,
                    notes: schedNotes || undefined,
                    idempotencyKey: schedIdemRef.current,
                  });
                  setScheduleTargetOrder(null);
                  setFeedback({
                    type: 'ok',
                    text: `Scheduled ${created.appointmentNumber} for ${created.scheduledDate} ${created.scheduledTime}.`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to schedule imaging slot.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                Conflict protection: Overlapping slots on the same modality/room at this branch are blocked. Existing appointments are never automatically moved.
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Scheduled Date *</label>
                  <input
                    type="date"
                    required
                    min={getClinicToday()}
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Time (24h HH:mm) *</label>
                  <input
                    type="time"
                    required
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    value={schedDuration}
                    onChange={(e) => setSchedDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Modality Room / Unit (Optional)</label>
                  <input
                    type="text"
                    value={schedRoom}
                    onChange={(e) => setSchedRoom(e.target.value)}
                    placeholder="e.g. X-Ray Bay 1"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedConfirmNow}
                  onChange={(e) => setSchedConfirmNow(e.target.checked)}
                />
                <span>Mark appointment as Confirmed immediately</span>
              </label>
              <div>
                <label className="block font-semibold mb-1">Scheduling Notes (Optional)</label>
                <input
                  type="text"
                  value={schedNotes}
                  onChange={(e) => setSchedNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setScheduleTargetOrder(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Appointment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RESCHEDULE IMAGING APPOINTMENT */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Reschedule {rescheduleTarget.appointmentNumber}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  await rescheduleImagingAppointment({
                    appointmentId: rescheduleTarget.id,
                    newDate: reschedDate,
                    newTime: reschedTime,
                    durationMinutes: reschedDuration,
                    roomOrUnit: reschedRoom || undefined,
                    reason: reschedReason,
                  });
                  setRescheduleTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Rescheduled ${rescheduleTarget.appointmentNumber} to ${reschedDate} ${reschedTime}.`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to reschedule appointment.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">New Date *</label>
                  <input
                    type="date"
                    required
                    min={getClinicToday()}
                    value={reschedDate}
                    onChange={(e) => setReschedDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">New Time *</label>
                  <input
                    type="time"
                    required
                    value={reschedTime}
                    onChange={(e) => setReschedTime(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason for Reschedule *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reschedReason}
                  onChange={(e) => setReschedReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Confirm Reschedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CANCEL IMAGING APPOINTMENT */}
      {cancelAptTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">
                Cancel Appointment · {cancelAptTarget.appointmentNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancelAptTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  await updateImagingAppointmentStatus({
                    appointmentId: cancelAptTarget.id,
                    nextStatus: 'Cancelled',
                    reason: cancelAptReason,
                  });
                  setCancelAptTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Cancelled appointment ${cancelAptTarget.appointmentNumber}.`,
                  });
                } catch (err: any) {
                  setFeedback({ type: 'err', text: err?.message || 'Unable to cancel slot.' });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Cancellation Reason *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={cancelAptReason}
                  onChange={(e) => setCancelAptReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCancelAptTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Confirm Cancellation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CANCEL IMAGING ORDER */}
      {cancelOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">
                Cancel Imaging Order · {cancelOrderTarget.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancelOrderTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  await cancelImagingOrder({
                    orderId: cancelOrderTarget.id,
                    reason: cancelOrderReason,
                  });
                  setCancelOrderTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Cancelled imaging order ${cancelOrderTarget.orderNumber}.`,
                  });
                } catch (err: any) {
                  setFeedback({ type: 'err', text: err?.message || 'Cancellation blocked.' });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">
                  Mandatory Cancellation Reason (min 5 chars) *
                </label>
                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={cancelOrderReason}
                  onChange={(e) => setCancelOrderReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCancelOrderTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Cancel Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DRAFT IMAGING REPORT */}
      {draftOrderTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  Author Draft Imaging Report · {draftOrderTarget.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {draftOrderTarget.patientName} ·{' '}
                  {draftOrderTarget.studies.map((s) => s.testName).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDraftOrderTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  const saved = await saveImagingReportDraft({
                    orderId: draftOrderTarget.id,
                    findings: draftFindings,
                    impression: draftImpression,
                    internalTechnologistNotes: draftTechNotes || undefined,
                  });
                  setDraftOrderTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Saved draft ${saved.reportNumber}. Doctor verification is required before patient release.`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to save draft report.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <PatientSafetyAlertBanner
                patientId={draftOrderTarget.patientId}
                encounterReference={draftOrderTarget.orderNumber}
                contextLabel="Imaging Report Composer"
                compact
              />

              <div>
                <label className="block font-semibold mb-1">Findings (Manual Entry) *</label>
                <textarea
                  rows={4}
                  required
                  minLength={3}
                  value={draftFindings}
                  onChange={(e) => setDraftFindings(e.target.value)}
                  placeholder="Enter clinical radiology findings observed by authorized professional..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Impression (Manual Entry) *</label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={draftImpression}
                  onChange={(e) => setDraftImpression(e.target.value)}
                  placeholder="Enter clinical impression..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Internal Technologist Notes (Staff-Only · Hidden from Patient Portal)
                </label>
                <textarea
                  rows={2}
                  value={draftTechNotes}
                  onChange={(e) => setDraftTechNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDraftOrderTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-slate-900 dark:bg-teal-600 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Draft Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY IMAGING REPORT (DOCTOR ONLY) */}
      {verifyTarget && canVerifyReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Verify Imaging Report · {verifyTarget.reportNumber}</span>
              </h3>
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="font-semibold">
                  {verifyTarget.patientName} · {verifyTarget.studySummary}
                </div>
                <div>
                  <strong>Findings:</strong> {verifyTarget.findings}
                </div>
                <div>
                  <strong>Impression:</strong> {verifyTarget.impression}
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyReleaseToPatient}
                  onChange={(e) => setVerifyReleaseToPatient(e.target.checked)}
                />
                <span>
                  Release verified report to Patient Portal immediately upon verification
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    if (busyAction) return;
                    setBusyAction(true);
                    setFeedback(null);
                    try {
                      await verifyImagingReport({
                        reportId: verifyTarget.id,
                        releaseToPatient: verifyReleaseToPatient,
                      });
                      setVerifyTarget(null);
                      setFeedback({
                        type: 'ok',
                        text: `Verified ${verifyTarget.reportNumber}${
                          verifyReleaseToPatient ? ' and released to Patient Portal.' : '.'
                        }`,
                      });
                    } catch (err: any) {
                      setFeedback({
                        type: 'err',
                        text: err?.message || 'Unable to verify report.',
                      });
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Confirm Doctor Verification
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AMEND VERIFIED IMAGING REPORT */}
      {amendTarget && canVerifyReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-indigo-700 dark:text-indigo-400">
                  Amend Verified Report · {amendTarget.reportNumber} (Current Rev #
                  {amendTarget.revisionNumber || 1})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Previous verified text and reviewer history will be archived automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAmendTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  const amended = await amendImagingReport({
                    reportId: amendTarget.id,
                    findings: amendFindings,
                    impression: amendImpression,
                    amendmentReason: amendReason,
                    reverifyAndKeepRelease: amendReverify,
                  });
                  setAmendTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Amended ${amended.reportNumber} to Rev #${amended.revisionNumber} with audit trail preserved.`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to amend verified report.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">
                  Mandatory Amendment Reason (min 5 chars) *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={amendReason}
                  onChange={(e) => setAmendReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Amended Findings *</label>
                <textarea
                  rows={4}
                  required
                  minLength={3}
                  value={amendFindings}
                  onChange={(e) => setAmendFindings(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Amended Impression *</label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={amendImpression}
                  onChange={(e) => setAmendImpression(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={amendReverify}
                  onChange={(e) => setAmendReverify(e.target.checked)}
                />
                <span>
                  Re-verify amended revision immediately and preserve Patient Portal release status
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAmendTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Amended Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ATTACH DOCUMENT TO IMAGING REPORT */}
      {attachTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Attach Imaging File · {attachTarget.reportNumber}
              </h3>
              <button
                type="button"
                onClick={() => setAttachTarget(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction || !attachFile) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  const targetPat = patients.find((p) => p.id === attachTarget.patientId);
                  const validation = validateDocumentUploadCandidate({
                    filename: attachFile.name,
                    mimeType: attachFile.type,
                    sizeBytes: attachFile.size,
                    category: 'Diagnostic Report',
                    accessClassification:
                      attachPatientApproved && canVerifyReport
                        ? 'Patient Portal Approved'
                        : 'Clinical Staff Only',
                    actorRole: currentUser?.role,
                    patient: targetPat,
                  });
                  if (!validation.valid) {
                    throw new Error(validation.error || 'Invalid attachment file.');
                  }
                  await attachImagingReportDocument({
                    reportId: attachTarget.id,
                    file: attachFile,
                    patientApproved: attachPatientApproved,
                    notes: attachNotes || undefined,
                  });
                  setAttachTarget(null);
                  setFeedback({
                    type: 'ok',
                    text: `Attached "${attachFile.name}" with SHA-256 checksum to ${attachTarget.reportNumber}.`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to upload imaging file attachment.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                Supported formats: PDF, PNG, JPG, JPEG, WEBP (max 10 MB). DICOM (.dcm) is not supported in this build.
              </div>
              <div>
                <label className="block font-semibold mb-1">Select Report / Image File *</label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  required
                  onChange={(e) => setAttachFile(e.target.files?.[0] || null)}
                  className="w-full text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Attachment Note (Optional)</label>
                <input
                  type="text"
                  value={attachNotes}
                  onChange={(e) => setAttachNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {canVerifyReport && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachPatientApproved}
                    onChange={(e) => setAttachPatientApproved(e.target.checked)}
                  />
                  <span>Approve this attachment for Patient Portal download</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAttachTarget(null)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction || !attachFile}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Upload &amp; Link File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT IMAGING CATALOGUE STUDY */}
      {catalogModalOpen && canManageCatalog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden text-xs my-6">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingTestId ? 'Edit Imaging Catalogue Study' : 'Add Imaging Study'}
              </h3>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyAction) return;
                setBusyAction(true);
                setFeedback(null);
                try {
                  const saved = await saveImagingTest({
                    id: editingTestId,
                    testCode: catCode,
                    name: catName,
                    modality: catModality,
                    customCategory: catModality === 'Other' ? catCustomCategory : undefined,
                    bodyRegion: catBodyRegion,
                    preparationInstructions: catPrep,
                    turnaroundHours: catTatHours,
                    price: catPrice,
                    taxPercent: catTaxPercent,
                    branchIds: catBranchIds,
                    active: catActive,
                    notes: catNotes || undefined,
                  });
                  setCatalogModalOpen(false);
                  setFeedback({
                    type: 'ok',
                    text: `Saved imaging study ${saved.testCode} (${saved.name}).`,
                  });
                } catch (err: any) {
                  setFeedback({
                    type: 'err',
                    text: err?.message || 'Unable to save imaging study.',
                  });
                } finally {
                  setBusyAction(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Unique Study Code *</label>
                  <input
                    type="text"
                    required
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value.toUpperCase())}
                    placeholder="e.g. XRAY-CHEST-PA"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Modality Category *</label>
                  <select
                    value={catModality}
                    onChange={(e) => setCatModality(e.target.value as ImagingModality)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {IMAGING_MODALITIES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {catModality === 'Other' && (
                <div>
                  <label className="block font-semibold mb-1">Custom Category Label *</label>
                  <input
                    type="text"
                    required
                    value={catCustomCategory}
                    onChange={(e) => setCatCustomCategory(e.target.value)}
                    placeholder="e.g. Mammography / DEXA"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Procedure Name *</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Body Region *</label>
                  <input
                    type="text"
                    required
                    value={catBodyRegion}
                    onChange={(e) => setCatBodyRegion(e.target.value)}
                    placeholder="e.g. Chest / Abdomen / Brain"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Preparation Instructions *</label>
                <textarea
                  rows={2}
                  required
                  value={catPrep}
                  onChange={(e) => setCatPrep(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Est. TAT (Hours) *</label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={catTatHours}
                    onChange={(e) => setCatTatHours(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Price (INR) *</label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    required
                    value={catPrice}
                    onChange={(e) => setCatPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">GST Tax (%) *</label>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    required
                    value={catTaxPercent}
                    onChange={(e) => setCatTaxPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Configured Branch Availability *
                </label>
                <div className="flex flex-wrap gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  {branches.map((b) => {
                    const checked = catBranchIds.includes(b.id);
                    return (
                      <label key={b.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setCatBranchIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                            )
                          }
                        />
                        <span>
                          {b.name} ({b.code})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                />
                <span>Active for new orders</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCatalogModalOpen(false)}
                  className="px-4 py-2 text-slate-600 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Save Study
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Report Modal */}
      <ImagingReportPrintModal
        report={printReportTarget?.report || null}
        order={printReportTarget?.order || null}
        isOpen={Boolean(printReportTarget)}
        onClose={() => setPrintReportTarget(null)}
      />
    </div>
  );
};
