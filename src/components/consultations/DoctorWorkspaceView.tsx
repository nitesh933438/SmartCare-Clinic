import React, { useMemo, useState } from 'react';
import {
  Appointment,
  ClinicalDocumentationTemplate,
  ClinicalDocumentationTemplateField,
  ClinicalTemplateCategory,
  Consultation,
} from '../../types/clinic';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { CLINICAL_TEMPLATE_CATEGORIES } from '../../lib/doctorWorkspace';
import { PatientSafetyAlertBanner } from '../safety/PatientSafetyAlertBanner';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  FlaskConical,
  History,
  Layers,
  Loader2,
  PackageCheck,
  Pill,
  Plus,
  Scan,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';

export type DoctorWorkspaceSubView = 'workspace' | 'templates' | 'investigations' | 'productivity';

interface DoctorWorkspaceViewProps {
  activeSubView: DoctorWorkspaceSubView;
  onStartConsultationFromAppointment: (apt: Appointment) => void;
  onStartConsultationWithTemplate: (template: ClinicalDocumentationTemplate) => void;
  onOpenConsultationInEmr: (cons: Consultation) => void;
  onAmendConsultation: (cons: Consultation) => void;
}

export const DoctorWorkspaceView: React.FC<DoctorWorkspaceViewProps> = ({
  activeSubView,
  onStartConsultationFromAppointment,
  onStartConsultationWithTemplate,
  onOpenConsultationInEmr,
  onAmendConsultation,
}) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const {
    doctors,
    consultations,
    branches,
    activeBranchId,
    getClinicToday,
    formatDate,
    getDoctorWorkspaceSnapshot,
    getDoctorProductivityMetrics,
    getRxPharmacyAvailability,
    clinicalDocTemplates,
    createClinicalTemplate,
    updateClinicalTemplate,
    setConsultationApprovalStatus,
    rejectConsultationPrescription,
    verifyDiagnosticResult,
    acknowledgeCriticalResult,
    verifyImagingReport,
    diagnosticResults,
    imagingReports,
  } = useData();

  const isDoctor = currentUser?.role === 'Doctor' && currentUser?.status === 'active';
  const isAdmin = currentUser?.role === 'Admin' && currentUser?.status === 'active';
  const todayStr = getClinicToday();

  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>('all');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>(activeBranchId || 'all');
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Rx Rejection modal state
  const [rejectTargetCons, setRejectTargetCons] = useState<Consultation | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSaving, setRejectSaving] = useState(false);

  // Critical alert acknowledgement modal state
  const [ackAlertId, setAckAlertId] = useState<string | null>(null);
  const [ackAlertNotes, setAckAlertNotes] = useState('');

  // Template management modal state (Admin)
  const [tmplModalOpen, setTmplModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ClinicalDocumentationTemplate | null>(null);
  const [tmplCategoryFilter, setTmplCategoryFilter] = useState<string>('all');
  const [expandedHistoryTemplateId, setExpandedHistoryTemplateId] = useState<string | null>(null);
  const [tmplName, setTmplName] = useState('');
  const [tmplCategory, setTmplCategory] = useState<ClinicalTemplateCategory>('General consultation');
  const [tmplDesc, setTmplDesc] = useState('');
  const [tmplOptionalStr, setTmplOptionalStr] = useState('');
  const [tmplChangeNote, setTmplChangeNote] = useState('');
  const [tmplFields, setTmplFields] = useState<ClinicalDocumentationTemplateField[]>([
    {
      key: 'clinical_findings',
      label: 'Clinical Examination Findings',
      placeholder: 'Document objective physician examination findings...',
      required: true,
      sectionType: 'examination',
    },
  ]);
  const [tmplSaving, setTmplSaving] = useState(false);

  // Productivity date filter
  const [prodStartDate, setProdStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [prodEndDate, setProdEndDate] = useState<string>(todayStr);

  const workspace = useMemo(
    () =>
      getDoctorWorkspaceSnapshot({
        selectedBranchId: selectedBranchFilter,
        filterDoctorName: isAdmin ? selectedDoctorFilter : undefined,
        date: todayStr,
      }),
    [getDoctorWorkspaceSnapshot, selectedBranchFilter, isAdmin, selectedDoctorFilter, todayStr]
  );

  const productivity = useMemo(
    () =>
      getDoctorProductivityMetrics({
        startDate: prodStartDate,
        endDate: prodEndDate,
        selectedBranchId: selectedBranchFilter,
        doctorName: isAdmin ? selectedDoctorFilter : undefined,
      }),
    [getDoctorProductivityMetrics, prodStartDate, prodEndDate, selectedBranchFilter, isAdmin, selectedDoctorFilter]
  );

  const filteredTemplates = useMemo(() => {
    return clinicalDocTemplates.filter(
      (tmpl) => tmplCategoryFilter === 'all' || tmpl.category === tmplCategoryFilter
    );
  }, [clinicalDocTemplates, tmplCategoryFilter]);

  const handleApproveDraftRx = async (cons: Consultation) => {
    setActionMessage(null);
    setBusyId(cons.id);
    try {
      await setConsultationApprovalStatus(cons.id, 'Approved');
      setActionMessage({
        type: 'success',
        text: `Prescription RX-${cons.id.toUpperCase()} approved by ${currentUser?.name}.`,
      });
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'Unable to approve prescription (verify allergy alerts in EMR).',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRejectRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTargetCons || rejectSaving) return;
    setRejectSaving(true);
    setActionMessage(null);
    try {
      await rejectConsultationPrescription({
        consultationId: rejectTargetCons.id,
        rejectionReason: rejectReason,
      });
      setActionMessage({
        type: 'success',
        text: `Draft Rx for ${rejectTargetCons.patientName} marked Rejected with documented clinical reason.`,
      });
      setRejectTargetCons(null);
      setRejectReason('');
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'Unable to reject draft prescription.',
      });
    } finally {
      setRejectSaving(false);
    }
  };

  const handleVerifyLabOrImg = async (item: typeof workspace.pendingDiagnosticReviews[number]) => {
    setBusyId(item.id);
    setActionMessage(null);
    try {
      if (item.modality === 'Laboratory') {
        await verifyDiagnosticResult({ resultId: item.id, releaseToPatient: false });
        setActionMessage({ type: 'success', text: `Laboratory result ${item.orderNumber} verified by physician.` });
      } else {
        await verifyImagingReport({ reportId: item.id, releaseToPatient: false });
        setActionMessage({ type: 'success', text: `Imaging report ${item.orderNumber} verified by physician.` });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Verification failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledgeCritical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackAlertId) return;
    setBusyId(ackAlertId);
    setActionMessage(null);
    try {
      await acknowledgeCriticalResult({
        alertId: ackAlertId,
        acknowledgementNotes: ackAlertNotes.trim() || 'Reviewed and acknowledged by attending physician.',
      });
      setActionMessage({ type: 'success', text: 'Critical result alert acknowledged in audit log.' });
      setAckAlertId(null);
      setAckAlertNotes('');
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Failed to acknowledge critical alert.' });
    } finally {
      setBusyId(null);
    }
  };

  const openCreateTemplateModal = () => {
    setEditingTemplate(null);
    setTmplName('');
    setTmplCategory('General consultation');
    setTmplDesc('');
    setTmplOptionalStr('Allergy Re-verification, Follow-up Instructions');
    setTmplChangeNote('');
    setTmplFields([
      {
        key: 'history_of_present_illness',
        label: 'History of Present Illness',
        placeholder: 'Document symptom timeline reported by patient...',
        required: true,
        sectionType: 'examination',
      },
      {
        key: 'physical_exam_findings',
        label: 'Physical Examination Findings',
        placeholder: 'Document doctor-observed physical findings...',
        required: true,
        sectionType: 'examination',
      },
    ]);
    setTmplModalOpen(true);
  };

  const openEditTemplateModal = (tmpl: ClinicalDocumentationTemplate) => {
    setEditingTemplate(tmpl);
    setTmplName(tmpl.name);
    setTmplCategory(tmpl.category);
    setTmplDesc(tmpl.description);
    setTmplOptionalStr(tmpl.optionalSections.join(', '));
    setTmplChangeNote('');
    setTmplFields(tmpl.fields.map((f) => ({ ...f })));
    setTmplModalOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tmplSaving) return;
    setTmplSaving(true);
    setActionMessage(null);
    try {
      const optSections = tmplOptionalStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (editingTemplate) {
        await updateClinicalTemplate({
          templateId: editingTemplate.id,
          name: tmplName,
          description: tmplDesc,
          fields: tmplFields,
          optionalSections: optSections,
          changeNote: tmplChangeNote,
        });
        setActionMessage({
          type: 'success',
          text: `Template ${editingTemplate.code} updated with new immutable version.`,
        });
      } else {
        const created = await createClinicalTemplate({
          name: tmplName,
          category: tmplCategory,
          description: tmplDesc,
          branchId: selectedBranchFilter !== 'all' ? selectedBranchFilter : undefined,
          fields: tmplFields,
          optionalSections: optSections,
        });
        setActionMessage({
          type: 'success',
          text: `Created clinical template ${created.code} (v${created.version}).`,
        });
      }
      setTmplModalOpen(false);
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Unable to save template.' });
    } finally {
      setTmplSaving(false);
    }
  };

  const recentVerifiedResultsCount = useMemo(() => {
    const labVerified = diagnosticResults.filter((r) => r.verificationStatus === 'Verified').length;
    const imgVerified = imagingReports.filter((r) => r.verificationStatus === 'Verified').length;
    return labVerified + imgVerified;
  }, [diagnosticResults, imagingReports]);

  return (
    <div className="space-y-5">
      {/* Scope Filters & Status Alerts */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              {workspace.doctorName || currentUser?.name} · {formatDate(todayStr)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Branch-isolated clinical queue · Physician-controlled documentation &amp; approvals
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Branch scope filter"
            value={selectedBranchFilter}
            onChange={(e) => setSelectedBranchFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Authorized Branches</option>
            {branches
              .filter((b) => b.active)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
          </select>

          {isAdmin && (
            <select
              aria-label="Doctor filter"
              value={selectedDoctorFilter}
              onChange={(e) => setSelectedDoctorFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Doctors (Admin Oversight)</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} ({d.department})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {actionMessage && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBVIEW 1: UNIFIED DOCTOR WORKSPACE                                 */}
      {/* =================================================================== */}
      {activeSubView === 'workspace' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              {
                label: t.doctorWorkspace.todaysAppointments,
                value: workspace.workloadSummary.todaysAppointmentsCount,
                tone: 'border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white',
              },
              {
                label: t.doctorWorkspace.awaitingConsultation,
                value: workspace.workloadSummary.awaitingConsultationCount,
                tone: 'border-teal-200 dark:border-teal-800/70 text-teal-700 dark:text-teal-300',
              },
              {
                label: t.doctorWorkspace.inConsultation,
                value: workspace.workloadSummary.inConsultationCount,
                tone: 'border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300',
              },
              {
                label: t.doctorWorkspace.pendingDocumentation,
                value: workspace.workloadSummary.pendingDocumentationCount,
                tone: 'border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300',
              },
              {
                label: t.doctorWorkspace.draftRxReview,
                value: workspace.workloadSummary.draftRxReviewCount,
                tone: 'border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300',
              },
              {
                label: t.doctorWorkspace.pendingResults,
                value: workspace.workloadSummary.pendingResultReviewCount,
                tone:
                  workspace.workloadSummary.criticalAlertsPendingCount > 0
                    ? 'border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white',
              },
              {
                label: t.doctorWorkspace.dueFollowUps,
                value: workspace.workloadSummary.dueFollowUpsCount,
                tone: 'border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white',
              },
              {
                label: t.doctorWorkspace.incompleteClosures,
                value: workspace.workloadSummary.incompleteClosuresCount,
                tone: 'border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white',
              },
            ].map((kpi, idx) => (
              <div
                key={idx}
                className={`bg-white dark:bg-slate-900 border rounded-xl p-3 flex flex-col justify-between ${kpi.tone}`}
              >
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide leading-tight">
                  {kpi.label}
                </span>
                <span className="text-xl font-bold font-mono tabular-nums mt-1.5">{kpi.value}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Checked-In Awaiting & In-Consultation OPD Queue */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    OPD Patient Queue ({workspace.awaitingConsultation.length + workspace.inConsultation.length} active)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  {workspace.todaysAppointments.length} total scheduled today
                </span>
              </div>

              {workspace.inConsultation.length === 0 &&
              workspace.awaitingConsultation.length === 0 &&
              workspace.todaysAppointments.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No appointments scheduled for today in your authorized scope.
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {[...workspace.inConsultation, ...workspace.awaitingConsultation, ...workspace.todaysAppointments.filter((a) => !['Checked In', 'Waiting', 'Called', 'In Consultation'].includes(a.status))].map((apt) => {
                    const existingCons = consultations.find((c) => c.appointmentId === apt.id);
                    const isAwaitingOrActive = ['Checked In', 'Waiting', 'Called', 'In Consultation'].includes(apt.status);
                    return (
                      <div
                        key={apt.id}
                        className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                          apt.status === 'In Consultation'
                            ? 'bg-teal-50/60 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              Token #{apt.tokenNumber || '—'}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white">{apt.patientName}</span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              {apt.status}
                            </span>
                            {apt.assignedRoomNumber && (
                              <span className="text-[10px] font-mono text-teal-700 dark:text-teal-300">
                                Room {apt.assignedRoomNumber}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {apt.time} · {apt.department} · {apt.type}
                            {apt.symptoms ? ` · Symptoms: ${apt.symptoms}` : ''}
                          </div>
                          {isAwaitingOrActive && (
                            <div className="mt-2">
                              <PatientSafetyAlertBanner
                                patientId={apt.patientId}
                                encounterReference={apt.id}
                                contextLabel="OPD Queue"
                                compact
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {existingCons ? (
                            <button
                              type="button"
                              onClick={() => onOpenConsultationInEmr(existingCons)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold hover:opacity-90 cursor-pointer"
                            >
                              Open Visit Note
                            </button>
                          ) : isAwaitingOrActive || apt.confirmationStatus === 'Confirmed' || apt.status === 'Scheduled' ? (
                            <button
                              type="button"
                              onClick={() => onStartConsultationFromAppointment(apt)}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Start Consultation</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Draft Prescriptions Awaiting Doctor Review */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <Pill className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Draft Prescriptions Review ({workspace.draftPrescriptionsAwaitingReview.length})
                  </h3>
                </div>
              </div>

              {workspace.draftPrescriptionsAwaitingReview.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  All active consultation prescriptions have been reviewed.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {workspace.draftPrescriptionsAwaitingReview.map((cons) => {
                    const availability = getRxPharmacyAvailability({
                      items: cons.prescriptions,
                      branchId: cons.branchId,
                    });
                    const isRejected = cons.rxReviewStatus === 'Rejected' && cons.rxRejection?.rejected;
                    return (
                      <div
                        key={cons.id}
                        className="p-3 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {cons.patientName}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">
                                RX-{cons.id.toUpperCase()}
                              </span>
                              {isRejected ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-semibold">
                                  Rejected
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200 text-[10px] font-semibold">
                                  Draft Review
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400">
                              Dx: {cons.diagnosis} · {formatDate(cons.date)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenConsultationInEmr(cons)}
                            className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                          >
                            View EMR
                          </button>
                        </div>

                        {isRejected && cons.rxRejection && (
                          <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200">
                            <strong>Rejected by {cons.rxRejection.rejectedByName}:</strong>{' '}
                            {cons.rxRejection.reason}
                          </div>
                        )}

                        <PatientSafetyAlertBanner
                          patientId={cons.patientId}
                          encounterReference={`RX-${cons.id.toUpperCase()}`}
                          contextLabel="Draft Rx Review"
                          compact
                        />

                        <div className="space-y-1">
                          {cons.prescriptions.map((item, idx) => {
                            const hint = availability[idx];
                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-2 text-[11px] bg-white/80 dark:bg-slate-900 px-2 py-1 rounded border border-slate-200/70 dark:border-slate-800"
                              >
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {item.medicineName} ({item.dosage})
                                </span>
                                {hint && (
                                  <span
                                    className={`font-mono text-[10px] font-semibold ${
                                      hint.status === 'In Stock'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : hint.status === 'Low Stock'
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-rose-700 dark:text-rose-400'
                                    }`}
                                  >
                                    {hint.status} ({hint.availableStock})
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {isDoctor ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={busyId === cons.id}
                              onClick={() => handleApproveDraftRx(cons)}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer flex items-center gap-1 disabled:opacity-50"
                            >
                              {busyId === cons.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <ShieldCheck className="w-3 h-3" />
                              )}
                              <span>Approve &amp; Sign Rx</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectTargetCons(cons);
                                setRejectReason('');
                              }}
                              className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer flex items-center gap-1"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>{t.doctorWorkspace.rejectDraftRx}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAmendConsultation(cons)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                            >
                              Edit Rx
                            </button>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500 italic">
                            Doctor-only approval/rejection enforced.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Pending Documentation, Pending Results, Due Follow-ups & Incomplete Closures */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Pending Documentation */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  <span>Pending Documentation ({workspace.pendingDocumentation.length})</span>
                </h4>
              </div>
              {workspace.pendingDocumentation.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-4 text-center">No pending documentation.</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {workspace.pendingDocumentation.map((item) => (
                    <div
                      key={`${item.sourceType}-${item.id}`}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.patientName}
                        </div>
                        <div className="text-amber-700 dark:text-amber-300">{item.reason}</div>
                      </div>
                      {item.consultationId && (
                        <button
                          type="button"
                          onClick={() => {
                            const cons = consultations.find((c) => c.id === item.consultationId);
                            if (cons) onAmendConsultation(cons);
                          }}
                          className="px-2 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white font-semibold shrink-0 cursor-pointer"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Due Follow-Up Tasks */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CalendarCheck2 className="w-3.5 h-3.5 text-teal-600" />
                  <span>Follow-Ups Due ({workspace.dueFollowUps.length})</span>
                </h4>
              </div>
              {workspace.dueFollowUps.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-4 text-center">No follow-up tasks currently due.</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {workspace.dueFollowUps.map((fu) => (
                    <div
                      key={fu.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {fu.patientName} · <span className="font-mono">{formatDate(fu.recommendedDate)}</span>
                        </div>
                        <div className="text-slate-500">{fu.reason}</div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                        {fu.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Incomplete Visit Closures */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ClipboardCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>Incomplete Visit Closures ({workspace.incompleteVisitClosures.length})</span>
                </h4>
              </div>
              {workspace.incompleteVisitClosures.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-4 text-center">All consultations have closed visit summaries.</p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {workspace.incompleteVisitClosures.map((cons) => (
                    <div
                      key={cons.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {cons.patientName}
                        </div>
                        <div className="text-slate-500">
                          {cons.diagnosis} · {formatDate(cons.date)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenConsultationInEmr(cons)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        Closure Check
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBVIEW 2: CLINICAL DOCUMENTATION TEMPLATES                         */}
      {/* =================================================================== */}
      {activeSubView === 'templates' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-teal-900 dark:text-teal-200">
              <ShieldAlert className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Structured Prompt Governance (Zero Fabricated Clinical Findings)</div>
                <p className="text-[11px] text-teal-800 dark:text-teal-300 mt-0.5">
                  Templates organize structured encounter headings and blank prompt placeholders only. They never pre-fill fabricated exam findings, diagnoses, or prescriptions.
                </p>
              </div>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateTemplateModal}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold hover:opacity-90 flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Template</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setTmplCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                tmplCategoryFilter === 'all'
                  ? 'bg-slate-900 dark:bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              All Categories ({clinicalDocTemplates.length})
            </button>
            {CLINICAL_TEMPLATE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTmplCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  tmplCategoryFilter === cat
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTemplates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-teal-600 dark:text-teal-400">
                          {tmpl.code}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold">
                          {tmpl.category}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">v{tmpl.version}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {tmpl.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tmpl.description}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Structured Fields ({tmpl.fields.length})
                    </div>
                    {tmpl.fields.map((f) => (
                      <div
                        key={f.key}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {f.label}
                          {f.required ? ' *' : ''}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{f.sectionType}</span>
                      </div>
                    ))}
                  </div>

                  {tmpl.optionalSections.length > 0 && (
                    <div className="text-[11px] text-slate-500">
                      <strong>Optional Checklists:</strong> {tmpl.optionalSections.join(' · ')}
                    </div>
                  )}

                  {expandedHistoryTemplateId === tmpl.id && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5 text-[11px]">
                      <div className="font-bold text-slate-700 dark:text-slate-300">
                        Template Version History
                      </div>
                      {tmpl.versionHistory.length === 0 ? (
                        <div className="text-slate-400">Baseline version v{tmpl.version}</div>
                      ) : (
                        tmpl.versionHistory.map((vh) => (
                          <div key={vh.version} className="border-t border-slate-200/60 dark:border-slate-700 pt-1">
                            <span className="font-mono font-bold">v{vh.version}</span> · {vh.updatedByName} ·{' '}
                            {formatDate(vh.updatedAt.slice(0, 10))} — {vh.changeNote}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedHistoryTemplateId((prev) => (prev === tmpl.id ? null : tmpl.id))
                    }
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Versions ({tmpl.versionHistory.length || 1})</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openEditTemplateModal(tmpl)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        New Version
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartConsultationWithTemplate(tmpl)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold hover:opacity-90 cursor-pointer flex items-center gap-1"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Use in New Consultation</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBVIEW 3: INVESTIGATION & RESULT REVIEW                            */}
      {/* =================================================================== */}
      {activeSubView === 'investigations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Pending Doctor Review</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {workspace.pendingDiagnosticReviews.length}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800/70 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                Critical Alerts Unacknowledged
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-300 mt-1">
                {workspace.workloadSummary.criticalAlertsPendingCount}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-3.5">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Verified Lab &amp; Imaging Reports
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {recentVerifiedResultsCount}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-teal-600" />
                <span>Pending Lab &amp; Radiology Reports Requiring Physician Sign-Off</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                Uses existing reference ranges only — no synthetic AI interpretations
              </span>
            </div>

            {workspace.pendingDiagnosticReviews.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No pending diagnostic or imaging reports awaiting doctor review in your branch scope.
              </div>
            ) : (
              <div className="space-y-2.5">
                {workspace.pendingDiagnosticReviews.map((item) => {
                  const linkedCons = item.consultationId
                    ? consultations.find((c) => c.id === item.consultationId)
                    : undefined;
                  return (
                    <div
                      key={`${item.modality}-${item.id}`}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                        item.isCritical && !item.criticalAcknowledged
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                          : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-[10px]">
                            {item.modality === 'Laboratory' ? (
                              <FlaskConical className="w-3 h-3 text-teal-600" />
                            ) : (
                              <Scan className="w-3 h-3 text-blue-600" />
                            )}
                            {item.modality}
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {item.orderNumber}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {item.patientName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            {item.verificationStatus}
                          </span>
                          {item.isCritical && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                              {item.criticalAcknowledged ? 'Critical Ack' : 'CRITICAL ALERT'}
                            </span>
                          )}
                          {item.revisionCount > 0 && (
                            <span className="text-[10px] font-mono text-slate-500">
                              Amendments: {item.revisionCount}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 font-medium">{item.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.consultationId ? `Ordering Consultation: #${item.consultationId}` : 'Direct Order'}
                          {item.recordedAt ? ` · Recorded: ${formatDate(item.recordedAt.slice(0, 10))}` : ''}
                        </div>
                        <div className="pt-1.5">
                          <PatientSafetyAlertBanner
                            patientId={item.patientId}
                            encounterReference={item.orderNumber}
                            contextLabel="Investigation Review"
                            compact
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {linkedCons && (
                          <button
                            type="button"
                            onClick={() => onOpenConsultationInEmr(linkedCons)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                          >
                            Open Consultation
                          </button>
                        )}
                        {isDoctor && item.isCritical && !item.criticalAcknowledged && item.criticalAlertId && (
                          <button
                            type="button"
                            onClick={() => {
                              setAckAlertId(item.criticalAlertId!);
                              setAckAlertNotes('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Acknowledge Critical</span>
                          </button>
                        )}
                        {isDoctor && item.verificationStatus !== 'Verified' && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleVerifyLabOrImg(item)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold hover:opacity-90 cursor-pointer flex items-center gap-1 disabled:opacity-50"
                          >
                            {busyId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5" />
                            )}
                            <span>Verify Result</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBVIEW 4: DOCTOR PRODUCTIVITY OPERATIONAL ANALYTICS                */}
      {/* =================================================================== */}
      {activeSubView === 'productivity' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <BarChart3 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Operational Workload Summary Disclaimer
              </div>
              <p className="text-[11px] mt-0.5">{productivity.methodologyDisclaimer}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
              <span>From</span>
              <input
                type="date"
                value={prodStartDate}
                onChange={(e) => setProdStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
              <span>To</span>
              <input
                type="date"
                value={prodEndDate}
                onChange={(e) => setProdEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Consultations Completed</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {productivity.consultationsCompleted}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Documentation Pending</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {productivity.documentationPending}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Avg. Consultation Time</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {productivity.averageConsultationMinutes !== null
                  ? `${productivity.averageConsultationMinutes} min`
                  : 'Not available'}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {productivity.durationSampleCount} timed · {productivity.durationUnavailableCount} missing timestamps
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Follow-Up Completion</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-teal-600 dark:text-teal-400 mt-1">
                {productivity.followUpCompletionRatePct}%
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {productivity.followUpCompletedOrScheduledCount} / {productivity.followUpTotalCount} follow-ups
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Pending Result Reviews</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {productivity.pendingResultReviewsCount}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-600" />
              <span>Daily Workload Trend ({productivity.startDate} to {productivity.endDate})</span>
            </h4>
            {productivity.workloadTrend.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                No consultations or completed visits recorded in this date window.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Consultations Documented</th>
                      <th className="py-2 px-3">Appointments Completed</th>
                      <th className="py-2 px-3">Workload Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {productivity.workloadTrend.map((row) => {
                      const maxVal = Math.max(
                        1,
                        ...productivity.workloadTrend.map((r) =>
                          Math.max(r.consultationsCount, r.completedAppointmentsCount)
                        )
                      );
                      const pct = Math.min(100, Math.round((row.consultationsCount / maxVal) * 100));
                      return (
                        <tr key={row.date}>
                          <td className="py-2 px-3 font-mono">{formatDate(row.date)}</td>
                          <td className="py-2 px-3 font-mono font-bold tabular-nums">
                            {row.consultationsCount}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums">
                            {row.completedAppointmentsCount}
                          </td>
                          <td className="py-2 px-3 w-48">
                            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-teal-600 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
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
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS: RX REJECTION, CRITICAL ACK, TEMPLATE GOVERNANCE             */}
      {/* =================================================================== */}
      {rejectTargetCons && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Reject Draft Prescription (Doctor Review)
              </h3>
              <button
                type="button"
                onClick={() => setRejectTargetCons(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Patient: <strong>{rejectTargetCons.patientName}</strong> · Prescription will remain{' '}
              <strong>Draft (Rejected)</strong> and excluded from dispensing and patient portal release.
            </p>
            <form onSubmit={handleConfirmRejectRx} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">
                  {t.doctorWorkspace.rejectionReasonLabel} *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Specify clinical reason for rejecting or holding draft prescription..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRejectTargetCons(null)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejectSaving || rejectReason.trim().length < 4}
                  className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                >
                  {rejectSaving ? 'Recording...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {ackAlertId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                Acknowledge Critical Diagnostic Alert
              </h3>
              <button
                type="button"
                onClick={() => setAckAlertId(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAcknowledgeCritical} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Clinical Action / Acknowledgement Note *</label>
                <textarea
                  rows={3}
                  required
                  value={ackAlertNotes}
                  onChange={(e) => setAckAlertNotes(e.target.value)}
                  placeholder="Record clinical review notes and patient notification plan..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAckAlertId(null)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Record Acknowledgement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tmplModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-5 text-xs space-y-3 my-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingTemplate
                  ? `Publish New Version: ${editingTemplate.code} (Current v${editingTemplate.version})`
                  : 'Create Clinical Documentation Template'}
              </h3>
              <button
                type="button"
                onClick={() => setTmplModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Template Name *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={tmplName}
                    onChange={(e) => setTmplName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    disabled={Boolean(editingTemplate)}
                    value={tmplCategory}
                    onChange={(e) => setTmplCategory(e.target.value as ClinicalTemplateCategory)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {CLINICAL_TEMPLATE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={tmplDesc}
                  onChange={(e) => setTmplDesc(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {editingTemplate && (
                <div>
                  <label className="block font-semibold mb-1">Version Change Note *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={tmplChangeNote}
                    onChange={(e) => setTmplChangeNote(e.target.value)}
                    placeholder="e.g. Added targeted red-flag review prompt"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Optional Sections (comma-separated)</label>
                <input
                  type="text"
                  value={tmplOptionalStr}
                  onChange={(e) => setTmplOptionalStr(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Structured Prompt Fields (Blank Prompts Only)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTmplFields((prev) => [
                        ...prev,
                        {
                          key: `section_${prev.length + 1}`,
                          label: '',
                          placeholder: '',
                          sectionType: 'examination',
                        },
                      ])
                    }
                    className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                  >
                    + Add Field
                  </button>
                </div>
                {tmplFields.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Field Label *"
                      value={f.label}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTmplFields((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  label: v,
                                  key: v.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32) || item.key,
                                }
                              : item
                          )
                        );
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      placeholder="Placeholder prompt"
                      value={f.placeholder || ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTmplFields((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, placeholder: v } : item))
                        );
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <select
                      value={f.sectionType}
                      onChange={(e) => {
                        const v = e.target.value as ClinicalDocumentationTemplateField['sectionType'];
                        setTmplFields((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, sectionType: v } : item))
                        );
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="examination">Examination</option>
                      <option value="diagnosis_context">Assessment Context</option>
                      <option value="treatment_plan">Treatment Plan</option>
                      <option value="follow_up">Follow-Up</option>
                      <option value="procedure_notes">Procedure Notes</option>
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTmplModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tmplSaving}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer flex items-center gap-1"
                >
                  {tmplSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{editingTemplate ? 'Publish Version' : 'Save Template'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
