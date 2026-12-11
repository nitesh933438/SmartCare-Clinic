import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  calculateDefaultReviewDueDate,
  canActorAcknowledgeAlert,
  canActorAmendAlert,
  canActorResolveOrArchive,
  canActorVerifyAlert,
  isAlertReviewDueSoon,
  isAlertReviewOverdue,
  PHARMACIST_ALLOWED_CATEGORIES,
  PSA_CATEGORIES,
  PSA_SEVERITIES,
  PSA_SOURCES,
  SafetyAlertActorContext,
} from '../lib/patientSafetyAlerts';
import {
  PatientSafetyAlert,
  PatientSafetyAlertCategory,
  PatientSafetyAlertReviewDecision,
  PatientSafetyAlertSeverity,
  PatientSafetyAlertSource,
} from '../types/clinic';
import {
  AlertTriangle,
  Archive,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';

type PsaTab = 'overview' | 'active' | 'verification' | 'reviews' | 'history';

export const PatientSafetyAlertsPage: React.FC = () => {
  const { currentUser, firebaseUser } = useAuth();
  const {
    patients,
    staff,
    branches,
    activeBranchId,
    patientSafetyAlerts,
    patientSafetyAlertDashboard,
    createPatientSafetyAlert,
    submitPatientSafetyAlertForVerification,
    verifyPatientSafetyAlert,
    rejectPatientSafetyAlert,
    acknowledgePatientSafetyAlertAction,
    amendPatientSafetyAlert,
    resolvePatientSafetyAlert,
    archivePatientSafetyAlert,
    recordPatientSafetyAlertPeriodicReview,
    dispatchSafetyAlertReviewReminders,
    exportScrubbedPatientSafetyAlertsCsvReport,
    canPerform,
    formatDate,
    formatDateTime,
  } = useData();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<PsaTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<{
    patientId: string;
    category: PatientSafetyAlertCategory;
    title: string;
    description: string;
    clinicalNotes: string;
    severity: PatientSafetyAlertSeverity;
    source: PatientSafetyAlertSource;
    supportingReference: string;
    isBranchRestricted: boolean;
    assignedReviewerUid: string;
    reviewDueDate: string;
    patientPortalApproved: boolean;
    patientFacingSummary: string;
    submissionMode: 'Draft' | 'Submitted' | 'ImmediateVerify';
    verificationNotes: string;
  }>({
    patientId: patients[0]?.id || '',
    category: 'Known allergies',
    title: '',
    description: '',
    clinicalNotes: '',
    severity: 'High',
    source: 'Doctor Verified',
    supportingReference: '',
    isBranchRestricted: false,
    assignedReviewerUid: '',
    reviewDueDate: calculateDefaultReviewDueDate('High'),
    patientPortalApproved: false,
    patientFacingSummary: '',
    submissionMode: 'Submitted',
    verificationNotes: '',
  });

  // Action modals
  const [detailAlertId, setDetailAlertId] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    alert: PatientSafetyAlert;
    mode: 'verify' | 'reject';
    notes: string;
  } | null>(null);
  const [amendTarget, setAmendTarget] = useState<{
    alert: PatientSafetyAlert;
    title: string;
    category: PatientSafetyAlertCategory;
    severity: PatientSafetyAlertSeverity;
    description: string;
    clinicalNotes: string;
    isBranchRestricted: boolean;
    reviewDueDate: string;
    assignedReviewerUid: string;
    patientPortalApproved: boolean;
    patientFacingSummary: string;
    amendmentReason: string;
    requireReverification: boolean;
  } | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    alert: PatientSafetyAlert;
    decision: PatientSafetyAlertReviewDecision;
    comments: string;
    nextReviewDueDate: string;
    assignedReviewerStaffId: string;
  } | null>(null);
  const [closeTarget, setCloseTarget] = useState<{
    alert: PatientSafetyAlert;
    mode: 'resolve' | 'archive';
    reason: string;
  } | null>(null);

  const actor: SafetyAlertActorContext | null = useMemo(() => {
    if (!currentUser) return null;
    return {
      uid: firebaseUser?.uid || currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      branchId: currentUser.branchId || activeBranchId,
      branchIds: currentUser.branchIds,
      status: currentUser.status,
    };
  }, [currentUser, firebaseUser?.uid, activeBranchId]);

  const isDoctorOrAdmin = currentUser?.role === 'Doctor' || currentUser?.role === 'Admin';
  const isPharmacist = currentUser?.role === 'Pharmacist';
  const canCreate = isDoctorOrAdmin || isPharmacist;

  const verifierDoctors = useMemo(
    () =>
      staff.filter(
        (s) =>
          (s.role === 'Doctor' || s.role === 'Admin') &&
          s.employmentStatus !== 'Inactive'
      ),
    [staff]
  );

  const allowedCreateCategories = useMemo(
    () =>
      isPharmacist
        ? PSA_CATEGORIES.filter((c) => PHARMACIST_ALLOWED_CATEGORIES.has(c))
        : PSA_CATEGORIES,
    [isPharmacist]
  );

  // Strictly block Accountant
  if (!currentUser || currentUser.role === 'Accountant' || !patientSafetyAlertDashboard.authorized) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-xl p-6 text-center space-y-2">
        <Lock className="w-7 h-7 text-rose-500 mx-auto" />
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.patientSafetyAlerts.restrictedTitle}
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {t.patientSafetyAlerts.restrictedDesc}
        </p>
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesFilters = (alert: PatientSafetyAlert) => {
    if (filterCategory !== 'ALL' && alert.category !== filterCategory) return false;
    if (filterSeverity !== 'ALL' && alert.severity !== filterSeverity) return false;
    if (!normalizedQuery) return true;
    return (
      alert.alertReference.toLowerCase().includes(normalizedQuery) ||
      alert.title.toLowerCase().includes(normalizedQuery) ||
      alert.description.toLowerCase().includes(normalizedQuery) ||
      alert.patientName.toLowerCase().includes(normalizedQuery) ||
      (alert.patientCode || '').toLowerCase().includes(normalizedQuery) ||
      alert.category.toLowerCase().includes(normalizedQuery)
    );
  };

  const activeAlerts = patientSafetyAlerts.filter(
    (a) =>
      (a.status === 'Active' || a.status === 'Verified' || a.status === 'Review Required') &&
      matchesFilters(a)
  );

  const verificationQueueAlerts = patientSafetyAlerts.filter(
    (a) =>
      (a.status === 'Draft' || a.status === 'Submitted for Verification') &&
      matchesFilters(a)
  );

  const reviewScheduleAlerts = patientSafetyAlerts
    .filter(
      (a) =>
        a.status === 'Active' ||
        a.status === 'Verified' ||
        a.status === 'Review Required'
    )
    .filter(matchesFilters)
    .sort((a, b) => (a.reviewDueDate || '9999-12-31').localeCompare(b.reviewDueDate || '9999-12-31'));

  const historicalAlerts = patientSafetyAlerts.filter(
    (a) =>
      (a.status === 'Resolved' || a.status === 'Archived' || a.status === 'Rejected') &&
      matchesFilters(a)
  );

  const detailAlert = detailAlertId
    ? patientSafetyAlerts.find((a) => a.id === detailAlertId) || null
    : null;

  const getSeverityTextStyle = (severity: PatientSafetyAlertSeverity) => {
    if (severity === 'Critical / STAT') return 'text-rose-700 dark:text-rose-300 font-bold';
    if (severity === 'High') return 'text-amber-700 dark:text-amber-300 font-semibold';
    if (severity === 'Moderate') return 'text-sky-700 dark:text-sky-300 font-semibold';
    return 'text-slate-600 dark:text-slate-400 font-medium';
  };

  const getStatusTextStyle = (status: PatientSafetyAlert['status']) => {
    if (status === 'Active' || status === 'Verified') return 'text-emerald-700 dark:text-emerald-400 font-semibold';
    if (status === 'Submitted for Verification') return 'text-amber-700 dark:text-amber-400 font-semibold';
    if (status === 'Review Required') return 'text-rose-700 dark:text-rose-400 font-semibold';
    if (status === 'Rejected') return 'text-rose-600 dark:text-rose-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createPatientSafetyAlert({
        patientId: createForm.patientId,
        category: createForm.category,
        title: createForm.title,
        description: createForm.description,
        clinicalNotes: createForm.clinicalNotes,
        severity: createForm.severity,
        source: createForm.source,
        supportingReference: createForm.supportingReference || undefined,
        branchId: activeBranchId,
        isBranchRestricted: createForm.isBranchRestricted,
        reviewDueDate: createForm.reviewDueDate || undefined,
        requiresVerification: createForm.submissionMode !== 'Draft',
        verifyImmediately: createForm.submissionMode === 'ImmediateVerify',
        verificationNotes: createForm.verificationNotes || undefined,
        assignedReviewerUid: createForm.assignedReviewerUid || undefined,
        patientPortalApproved: createForm.patientPortalApproved,
        patientFacingSummary: createForm.patientFacingSummary || undefined,
      });
      setIsCreateOpen(false);
      setCreateForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        clinicalNotes: '',
        supportingReference: '',
        patientFacingSummary: '',
        verificationNotes: '',
      }));
      setFeedbackBanner({
        type: 'success',
        message: `Created ${created.alertReference} (${created.status}).`,
      });
      if (created.status === 'Draft' || created.status === 'Submitted for Verification') {
        setActiveTab('verification');
      } else {
        setActiveTab('active');
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create safety alert.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitDraft = async (alertId: string) => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await submitPatientSafetyAlertForVerification(alertId);
      setFeedbackBanner({
        type: 'success',
        message: `${updated.alertReference} submitted for doctor verification.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to submit alert.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyOrRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      if (verifyTarget.mode === 'verify') {
        const updated = await verifyPatientSafetyAlert(verifyTarget.alert.id, verifyTarget.notes);
        setFeedbackBanner({
          type: 'success',
          message: `Verified and activated ${updated.alertReference}.`,
        });
      } else {
        const updated = await rejectPatientSafetyAlert(verifyTarget.alert.id, verifyTarget.notes);
        setFeedbackBanner({
          type: 'success',
          message: `Rejected ${updated.alertReference} (audit record preserved).`,
        });
      }
      setVerifyTarget(null);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcknowledge = async (alert: PatientSafetyAlert) => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const res = await acknowledgePatientSafetyAlertAction({
        alertId: alert.id,
        acknowledgementNotes: 'Acknowledged from Safety Alerts Console',
      });
      setFeedbackBanner({
        type: 'success',
        message: res.duplicateIgnored
          ? `${alert.alertReference} v${alert.version} is already acknowledged by you.`
          : `Acknowledged ${alert.alertReference} v${alert.version}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Acknowledgement failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendTarget) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await amendPatientSafetyAlert({
        alertId: amendTarget.alert.id,
        amendmentReason: amendTarget.amendmentReason,
        title: amendTarget.title,
        category: amendTarget.category,
        severity: amendTarget.severity,
        description: amendTarget.description,
        clinicalNotes: amendTarget.clinicalNotes,
        isBranchRestricted: amendTarget.isBranchRestricted,
        reviewDueDate: amendTarget.reviewDueDate || undefined,
        assignedReviewerUid: amendTarget.assignedReviewerUid || undefined,
        patientPortalApproved: amendTarget.patientPortalApproved,
        patientFacingSummary: amendTarget.patientFacingSummary,
        requireReverification: amendTarget.requireReverification,
      });
      setAmendTarget(null);
      setFeedbackBanner({
        type: 'success',
        message: `Amended ${updated.alertReference} to v${updated.version} (${updated.status}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Amendment failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await recordPatientSafetyAlertPeriodicReview({
        alertId: reviewTarget.alert.id,
        decision: reviewTarget.decision,
        comments: reviewTarget.comments,
        nextReviewDueDate: reviewTarget.nextReviewDueDate || undefined,
        assignedReviewerStaffId: reviewTarget.assignedReviewerStaffId || undefined,
      });
      setReviewTarget(null);
      setFeedbackBanner({
        type: 'success',
        message: `Recorded periodic review (${reviewTarget.decision}) for ${updated.alertReference}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Review submission failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleResolveOrArchiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeTarget) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated =
        closeTarget.mode === 'resolve'
          ? await resolvePatientSafetyAlert(closeTarget.alert.id, closeTarget.reason)
          : await archivePatientSafetyAlert(closeTarget.alert.id, closeTarget.reason);
      setCloseTarget(null);
      setFeedbackBanner({
        type: 'success',
        message: `${updated.alertReference} marked as ${updated.status}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to complete status change.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsv = async () => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const csv = await exportScrubbedPatientSafetyAlertsCsvReport();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `patient-safety-alerts-summary-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedbackBanner({
        type: 'success',
        message: 'Exported scrubbed zero-PII safety alert governance summary CSV.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'CSV export failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendReminders = async () => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const count = await dispatchSafetyAlertReviewReminders();
      setFeedbackBanner({
        type: 'success',
        message:
          count > 0
            ? `Dispatched ${count} deduplicated review reminder notification(s).`
            : 'No due or overdue alerts currently require reminder notifications.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Reminder dispatch failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const openAmendModal = (alert: PatientSafetyAlert) => {
    setAmendTarget({
      alert,
      title: alert.title,
      category: alert.category,
      severity: alert.severity,
      description: alert.description,
      clinicalNotes: alert.clinicalRationale || '',
      isBranchRestricted: alert.branchVisibility === 'Single Branch',
      reviewDueDate: alert.reviewDueDate || '',
      assignedReviewerUid: alert.assignedReviewerUid || '',
      patientPortalApproved: Boolean(alert.patientPortalApproved),
      patientFacingSummary: alert.patientFacingSummary || '',
      amendmentReason: '',
      requireReverification: isPharmacist,
    });
  };

  const openReviewModal = (alert: PatientSafetyAlert) => {
    setReviewTarget({
      alert,
      decision: 'Maintained',
      comments: '',
      nextReviewDueDate: calculateDefaultReviewDueDate(alert.severity),
      assignedReviewerStaffId: alert.assignedReviewerUid || '',
    });
  };

  const renderAlertRow = (alert: PatientSafetyAlert, section: 'active' | 'queue' | 'reviews' | 'history') => {
    const overdue = isAlertReviewOverdue(alert);
    const dueSoon = !overdue && isAlertReviewDueSoon(alert, undefined, 14);
    const verifyAllowed = actor ? canActorVerifyAlert(actor, alert).allowed : false;
    const ackAllowed = actor ? canActorAcknowledgeAlert(actor, alert).allowed : false;
    const amendAllowed = actor ? canActorAmendAlert(actor, alert).allowed : false;
    const resolveAllowed = actor ? canActorResolveOrArchive(actor).allowed : false;
    const alreadyAcked = actor
      ? alert.acknowledgements.some(
          (k) => k.staffUid === actor.uid && k.alertVersion === alert.version
        )
      : false;
    const branchObj = branches.find((b) => b.id === alert.branchId);

    return (
      <div
        key={alert.id}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className={`uppercase tracking-wide ${getSeverityTextStyle(alert.severity)}`}>
                {alert.severity}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-semibold text-slate-900 dark:text-white">{alert.title}</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {alert.alertReference} v{alert.version}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className={getStatusTextStyle(alert.status)}>{alert.status}</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Patient: {alert.patientName} ({alert.patientCode || alert.patientId})
              </span>
              {alert.patientAgeGender && (
                <>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span>{alert.patientAgeGender}</span>
                </>
              )}
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{alert.category}</span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>
                {alert.branchVisibility === 'All Branches'
                  ? 'All Branches'
                  : `Branch: ${branchObj?.code || alert.branchId}`}
              </span>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {alert.description}
            </p>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Source: {alert.source}</span>
              <span>·</span>
              <span>Created by {alert.createdByName}</span>
              {alert.verifiedAt && (
                <>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Verified {formatDate(alert.verifiedAt)} by {alert.verifiedByName}
                  </span>
                </>
              )}
              {alert.reviewDueDate && (
                <>
                  <span>·</span>
                  <span
                    className={`tabular-nums ${
                      overdue
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : dueSoon
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : ''
                    }`}
                  >
                    Review Due: {formatDate(alert.reviewDueDate)}
                    {overdue ? ' (Overdue)' : dueSoon ? ' (Due Soon)' : ''}
                  </span>
                </>
              )}
              {alert.assignedReviewerName && (
                <>
                  <span>·</span>
                  <span>Reviewer: {alert.assignedReviewerName}</span>
                </>
              )}
              <span>·</span>
              <span className="tabular-nums">
                Acknowledgements: {alert.acknowledgements.length}
              </span>
              {alert.patientPortalApproved && (
                <>
                  <span>·</span>
                  <span className="text-teal-700 dark:text-teal-400 font-medium">
                    Portal Approved
                  </span>
                </>
              )}
            </div>

            {(alert.rejectionReason || alert.resolutionReason || alert.archivalReason) && (
              <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                {alert.rejectionReason && `Rejection Reason: ${alert.rejectionReason}`}
                {alert.resolutionReason && `Resolution Reason: ${alert.resolutionReason}`}
                {alert.archivalReason && `Archival Reason: ${alert.archivalReason}`}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDetailAlertId(alert.id)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Details
            </button>

            {section === 'queue' && alert.status === 'Draft' && amendAllowed && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleSubmitDraft(alert.id)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-teal-500 cursor-pointer disabled:opacity-50"
              >
                Submit for Verification
              </button>
            )}

            {verifyAllowed &&
              (alert.status === 'Draft' ||
                alert.status === 'Submitted for Verification' ||
                alert.status === 'Review Required') && (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      setVerifyTarget({ alert, mode: 'verify', notes: '' })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      setVerifyTarget({ alert, mode: 'reject', notes: '' })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </>
              )}

            {ackAllowed && !alreadyAcked && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleAcknowledge(alert)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-teal-500 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Acknowledge
              </button>
            )}
            {ackAllowed && alreadyAcked && (
              <span className="px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Acked v{alert.version}
              </span>
            )}

            {amendAllowed &&
              alert.status !== 'Resolved' &&
              alert.status !== 'Archived' &&
              alert.status !== 'Rejected' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => openAmendModal(alert)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Amend
                </button>
              )}

            {isDoctorOrAdmin &&
              (alert.status === 'Active' ||
                alert.status === 'Verified' ||
                alert.status === 'Review Required') && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => openReviewModal(alert)}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Review
                </button>
              )}

            {resolveAllowed &&
              alert.status !== 'Resolved' &&
              alert.status !== 'Archived' &&
              alert.status !== 'Rejected' && (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      setCloseTarget({ alert, mode: 'resolve', reason: '' })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    Resolve
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      setCloseTarget({ alert, mode: 'archive', reason: '' })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Archive
                  </button>
                </>
              )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                {t.patientSafetyAlerts.title}
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
              {t.patientSafetyAlerts.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isDoctorOrAdmin && (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleSendReminders}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Clock className="w-3.5 h-3.5" />
                {t.patientSafetyAlerts.sendRemindersBtn}
              </button>
            )}
            {canPerform('patientSafetyAlerts', 'export') && (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleExportCsv}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {t.patientSafetyAlerts.exportCsvBtn}
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setCreateForm((prev) => ({
                    ...prev,
                    patientId: prev.patientId || patients[0]?.id || '',
                    category: allowedCreateCategories[0],
                    source: isPharmacist ? 'Pharmacy Clinical Review' : 'Doctor Verified',
                  }));
                  setIsCreateOpen(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.patientSafetyAlerts.newAlertBtn}
              </button>
            )}
          </div>
        </div>

        {/* Clinical Boundary Banner */}
        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>{t.patientSafetyAlerts.safetyBoundary}</span>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackBanner.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
        {(
          [
            { id: 'overview', label: t.patientSafetyAlerts.overviewTab },
            {
              id: 'active',
              label: `${t.patientSafetyAlerts.activeAlertsTab} (${activeAlerts.length})`,
            },
            {
              id: 'verification',
              label: `${t.patientSafetyAlerts.verificationQueueTab} (${verificationQueueAlerts.length})`,
            },
            {
              id: 'reviews',
              label: `${t.patientSafetyAlerts.reviewsTab} (${patientSafetyAlertDashboard.totalOverdueReview} Overdue)`,
            },
            {
              id: 'history',
              label: `${t.patientSafetyAlerts.historyTab} (${historicalAlerts.length})`,
            },
          ] as { id: PsaTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
              activeTab === tab.id
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Active Verified',
                value: patientSafetyAlertDashboard.totalActive,
                accent: 'text-emerald-700 dark:text-emerald-400',
              },
              {
                label: 'Critical / STAT',
                value: patientSafetyAlertDashboard.totalCritical,
                accent: 'text-rose-700 dark:text-rose-400',
              },
              {
                label: 'Awaiting Verification',
                value: patientSafetyAlertDashboard.totalAwaitingVerification,
                accent: 'text-amber-700 dark:text-amber-400',
              },
              {
                label: 'Review Required',
                value: patientSafetyAlertDashboard.totalReviewRequired,
                accent: 'text-amber-700 dark:text-amber-400',
              },
              {
                label: 'Overdue Reviews',
                value: patientSafetyAlertDashboard.totalOverdueReview,
                accent: 'text-rose-700 dark:text-rose-400',
              },
              {
                label: 'Amended (v2+)',
                value: patientSafetyAlertDashboard.recentlyAmendedCount,
                accent: 'text-slate-900 dark:text-white',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`text-2xl font-bold mt-1 tabular-nums ${kpi.accent}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  Category Distribution (Non-PII Aggregates)
                </h2>
                <span className="text-[11px] text-slate-400">Current Versions</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {patientSafetyAlertDashboard.byCategory.map((item) => (
                  <div
                    key={item.category}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-700 dark:text-slate-300">{item.category}</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      {item.criticalCount > 0 && (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          {item.criticalCount} High/Crit
                        </span>
                      )}
                      <span className="font-bold text-slate-900 dark:text-white w-8 text-right">
                        {item.count}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  Branch Governance Summary
                </h2>
                <span className="text-[11px] text-slate-400">Branch Scope</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {patientSafetyAlertDashboard.byBranch.map((b) => (
                  <div
                    key={b.branchId}
                    className="py-2.5 flex items-center justify-between text-xs gap-2"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {b.branchName}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums text-[11px]">
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Active: {b.activeCount}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-amber-700 dark:text-amber-400">
                        Pending: {b.pendingVerificationCount}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-rose-700 dark:text-rose-400">
                        Overdue: {b.overdueReviewCount}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filters for list tabs */}
      {activeTab !== 'overview' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.patientSafetyAlerts.searchPlaceholder}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          >
            <option value="ALL">All Categories</option>
            {PSA_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          >
            <option value="ALL">All Severities</option>
            {PSA_SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* List Tabs */}
      {activeTab === 'active' && (
        <div className="space-y-2.5">
          {activeAlerts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No active or verified safety alerts match the current filter.
            </div>
          ) : (
            activeAlerts.map((a) => renderAlertRow(a, 'active'))
          )}
        </div>
      )}

      {activeTab === 'verification' && (
        <div className="space-y-2.5">
          {verificationQueueAlerts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No draft or pending verification safety alerts in the queue.
            </div>
          ) : (
            verificationQueueAlerts.map((a) => renderAlertRow(a, 'queue'))
          )}
        </div>
      )}

      {activeTab === 'reviews' && (
        <div className="space-y-2.5">
          {reviewScheduleAlerts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No active alerts scheduled for periodic review.
            </div>
          ) : (
            reviewScheduleAlerts.map((a) => renderAlertRow(a, 'reviews'))
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-2.5">
          {historicalAlerts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No resolved, rejected, or archived safety alerts recorded yet.
            </div>
          ) : (
            historicalAlerts.map((a) => renderAlertRow(a, 'history'))
          )}
        </div>
      )}

      {/* Create Safety Alert Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Record Patient Safety Alert
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPharmacist && (
              <div className="text-[11px] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded-lg px-3 py-2">
                Pharmacist Scope: You may record medication, allergy, and ADR warnings. Clinical activation requires Doctor or Admin verification.
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Patient *
                  </label>
                  <select
                    required
                    value={createForm.patientId}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, patientId: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Select patient...</option>
                    {patients.map((pat) => (
                      <option key={pat.id} value={pat.id}>
                        {pat.name} ({pat.patientId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Alert Category *
                  </label>
                  <select
                    required
                    value={createForm.category}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        category: e.target.value as PatientSafetyAlertCategory,
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {allowedCreateCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Severity *
                  </label>
                  <select
                    required
                    value={createForm.severity}
                    onChange={(e) => {
                      const sev = e.target.value as PatientSafetyAlertSeverity;
                      setCreateForm((p) => ({
                        ...p,
                        severity: sev,
                        reviewDueDate: calculateDefaultReviewDueDate(sev),
                      }));
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PSA_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Source *
                  </label>
                  <select
                    required
                    value={createForm.source}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        source: e.target.value as PatientSafetyAlertSource,
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PSA_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Alert Headline / Title *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={createForm.title}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="e.g., Severe Sulfa Drug Hypersensitivity Precaution"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Clinical Warning Description *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={createForm.description}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Clear, actionable clinical safety precaution..."
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Clinical Rationale / Context
                  </label>
                  <input
                    type="text"
                    value={createForm.clinicalNotes}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, clinicalNotes: e.target.value }))
                    }
                    placeholder="Evidence or clinical mechanism..."
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Supporting Reference ID
                  </label>
                  <input
                    type="text"
                    value={createForm.supportingReference}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        supportingReference: e.target.value,
                      }))
                    }
                    placeholder="e.g., cons-001, lab-104, alg-2"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Reviewer
                  </label>
                  <select
                    value={createForm.assignedReviewerUid}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        assignedReviewerUid: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Any Attending Doctor / Admin</option>
                    {verifierDoctors.map((doc) => (
                      <option key={doc.id} value={doc.uid || doc.id}>
                        {doc.name} ({doc.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Review Due Date
                  </label>
                  <input
                    type="date"
                    value={createForm.reviewDueDate}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, reviewDueDate: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Workflow Action *
                  </label>
                  <select
                    value={createForm.submissionMode}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        submissionMode: e.target.value as 'Draft' | 'Submitted' | 'ImmediateVerify',
                      }))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Draft">Save as Draft</option>
                    <option value="Submitted">Submit for Verification</option>
                    {isDoctorOrAdmin && (
                      <option value="ImmediateVerify">Verify & Activate Immediately</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.isBranchRestricted}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        isBranchRestricted: e.target.checked,
                      }))
                    }
                  />
                  <span>Restrict visibility to current branch only</span>
                </label>

                {isDoctorOrAdmin && (
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.patientPortalApproved}
                      onChange={(e) =>
                        setCreateForm((p) => ({
                          ...p,
                          patientPortalApproved: e.target.checked,
                        }))
                      }
                    />
                    <span>Approve simplified summary for Patient Portal</span>
                  </label>
                )}
              </div>

              {isDoctorOrAdmin && createForm.patientPortalApproved && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Patient-Facing Safe Summary (Patient Portal Only)
                  </label>
                  <input
                    type="text"
                    value={createForm.patientFacingSummary}
                    onChange={(e) =>
                      setCreateForm((p) => ({
                        ...p,
                        patientFacingSummary: e.target.value,
                      }))
                    }
                    placeholder="Clear, non-alarming instruction for patient..."
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold hover:bg-slate-800 dark:hover:bg-teal-500 cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Saving...' : 'Save Safety Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify / Reject Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {verifyTarget.mode === 'verify'
                ? `Verify & Activate ${verifyTarget.alert.alertReference}`
                : `Reject Submission ${verifyTarget.alert.alertReference}`}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {verifyTarget.alert.title} — {verifyTarget.alert.patientName}
            </p>
            <form onSubmit={handleVerifyOrRejectSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {verifyTarget.mode === 'verify'
                    ? 'Clinical Verification Notes (Optional)'
                    : 'Mandatory Rejection Reason *'}
                </label>
                <textarea
                  required={verifyTarget.mode === 'reject'}
                  minLength={verifyTarget.mode === 'reject' ? 5 : 0}
                  rows={3}
                  value={verifyTarget.notes}
                  onChange={(e) =>
                    setVerifyTarget((prev) =>
                      prev ? { ...prev, notes: e.target.value } : null
                    )
                  }
                  placeholder={
                    verifyTarget.mode === 'verify'
                      ? 'Confirmed against patient clinical chart...'
                      : 'Document clinical reason for rejecting this draft alert...'
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className={`px-3.5 py-1.5 rounded-lg text-white font-semibold cursor-pointer disabled:opacity-50 ${
                    verifyTarget.mode === 'verify'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {verifyTarget.mode === 'verify' ? 'Verify & Activate' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Versioned Amendment Modal */}
      {amendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Amend {amendTarget.alert.alertReference} (v{amendTarget.alert.version} → v
                {amendTarget.alert.version + 1})
              </h3>
              <button
                type="button"
                onClick={() => setAmendTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAmendSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mandatory Amendment Reason *
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={amendTarget.amendmentReason}
                  onChange={(e) =>
                    setAmendTarget((p) => (p ? { ...p, amendmentReason: e.target.value } : null))
                  }
                  placeholder="Why is this clinical safety warning being revised?"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={amendTarget.category}
                    onChange={(e) =>
                      setAmendTarget((p) =>
                        p
                          ? { ...p, category: e.target.value as PatientSafetyAlertCategory }
                          : null
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {allowedCreateCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Severity
                  </label>
                  <select
                    value={amendTarget.severity}
                    onChange={(e) =>
                      setAmendTarget((p) =>
                        p
                          ? { ...p, severity: e.target.value as PatientSafetyAlertSeverity }
                          : null
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PSA_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={amendTarget.title}
                  onChange={(e) =>
                    setAmendTarget((p) => (p ? { ...p, title: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={amendTarget.description}
                  onChange={(e) =>
                    setAmendTarget((p) => (p ? { ...p, description: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Review Due Date
                  </label>
                  <input
                    type="date"
                    value={amendTarget.reviewDueDate}
                    onChange={(e) =>
                      setAmendTarget((p) => (p ? { ...p, reviewDueDate: e.target.value } : null))
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Reviewer
                  </label>
                  <select
                    value={amendTarget.assignedReviewerUid}
                    onChange={(e) =>
                      setAmendTarget((p) =>
                        p ? { ...p, assignedReviewerUid: e.target.value } : null
                      )
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="">Any Attending Doctor / Admin</option>
                    {verifierDoctors.map((doc) => (
                      <option key={doc.id} value={doc.uid || doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={amendTarget.requireReverification || isPharmacist}
                    disabled={isPharmacist}
                    onChange={(e) =>
                      setAmendTarget((p) =>
                        p ? { ...p, requireReverification: e.target.checked } : null
                      )
                    }
                  />
                  <span>Route amended version for Doctor re-verification</span>
                </label>

                {isDoctorOrAdmin && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={amendTarget.patientPortalApproved}
                      onChange={(e) =>
                        setAmendTarget((p) =>
                          p ? { ...p, patientPortalApproved: e.target.checked } : null
                        )
                      }
                    />
                    <span>Patient Portal Approved</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAmendTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save New Version (v{amendTarget.alert.version + 1})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Periodic Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Periodic Clinical Review — {reviewTarget.alert.alertReference}
            </h3>
            <form onSubmit={handleReviewSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Review Decision *
                </label>
                <select
                  value={reviewTarget.decision}
                  onChange={(e) =>
                    setReviewTarget((p) =>
                      p
                        ? { ...p, decision: e.target.value as PatientSafetyAlertReviewDecision }
                        : null
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Maintained">Confirmed Active (Maintained)</option>
                  <option value="Requires Re-Verification">Requires Re-Verification</option>
                  <option value="Resolved">Mark as Resolved</option>
                  <option value="Archived">Archive Alert</option>
                </select>
              </div>

              {(reviewTarget.decision === 'Maintained' ||
                reviewTarget.decision === 'Requires Re-Verification') && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Next Review Due Date
                    </label>
                    <input
                      type="date"
                      value={reviewTarget.nextReviewDueDate}
                      onChange={(e) =>
                        setReviewTarget((p) =>
                          p ? { ...p, nextReviewDueDate: e.target.value } : null
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Assigned Reviewer
                    </label>
                    <select
                      value={reviewTarget.assignedReviewerStaffId}
                      onChange={(e) =>
                        setReviewTarget((p) =>
                          p ? { ...p, assignedReviewerStaffId: e.target.value } : null
                        )
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">Keep Current / Unassigned</option>
                      {verifierDoctors.map((doc) => (
                        <option key={doc.id} value={doc.uid || doc.id}>
                          {doc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Review Comments / Justification *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={reviewTarget.comments}
                  onChange={(e) =>
                    setReviewTarget((p) => (p ? { ...p, comments: e.target.value } : null))
                  }
                  placeholder="Document clinical assessment during periodic review..."
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Record Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve / Archive Modal */}
      {closeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {closeTarget.mode === 'resolve'
                ? `Resolve Alert ${closeTarget.alert.alertReference}`
                : `Archive Alert ${closeTarget.alert.alertReference}`}
            </h3>
            <form onSubmit={handleResolveOrArchiveSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mandatory Reason *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={closeTarget.reason}
                  onChange={(e) =>
                    setCloseTarget((p) => (p ? { ...p, reason: e.target.value } : null))
                  }
                  placeholder="Document clinical basis for resolution or archival..."
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCloseTarget(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Confirm {closeTarget.mode === 'resolve' ? 'Resolution' : 'Archival'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail / Version & Audit Trail Drawer Modal */}
      {detailAlert && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {detailAlert.alertReference} — {detailAlert.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailAlert.patientName} ({detailAlert.patientCode || detailAlert.patientId}) · v
                  {detailAlert.version} · {detailAlert.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAlertId(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Clinical Warning Description
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                  {detailAlert.description}
                </p>
              </div>
              {detailAlert.clinicalRationale && (
                <div>
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Clinical Rationale
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                    {detailAlert.clinicalRationale}
                  </p>
                </div>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Encounter Acknowledgements ({detailAlert.acknowledgements.length})
                </div>
                {detailAlert.acknowledgements.length === 0 ? (
                  <p className="text-slate-500">No staff acknowledgements recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {detailAlert.acknowledgements.map((ack) => (
                      <div key={ack.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {ack.staffName} ({ack.staffRole})
                          </span>
                          <span className="text-slate-400"> · v{ack.alertVersion}</span>
                          {ack.encounterReference && (
                            <span className="text-slate-500">
                              {' '}
                              · Encounter {ack.encounterReference}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {formatDateTime(ack.acknowledgedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detailAlert.versionHistory.length > 0 && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-2">
                    <History className="w-3.5 h-3.5 text-amber-600" />
                    Version History ({detailAlert.versionHistory.length} prior version(s))
                  </div>
                  <div className="space-y-2">
                    {detailAlert.versionHistory.map((ver) => (
                      <div
                        key={ver.version}
                        className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span>
                            v{ver.version} ({ver.snapshot.severity} · {ver.snapshot.category})
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateTime(ver.amendedAt)}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-400">
                          {ver.snapshot.description}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Amendment Reason: {ver.amendmentReason} (by {ver.amendedByName})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-2">
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  Append-Only Audit Trail ({detailAlert.auditHistory.length})
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {detailAlert.auditHistory.map((entry) => (
                    <div key={entry.id} className="py-1.5 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {entry.action}
                        </span>
                        <span className="text-slate-500">
                          {' '}
                          — {entry.actorName} ({entry.actorRole}):{' '}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">{entry.details}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {formatDateTime(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
