import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  ClinicalQaChecklistFieldCheck,
  ClinicalQaChecklistItemConfig,
  ClinicalQaChecklistTemplate,
  ClinicalQaFindingCategory,
  ClinicalQaRecordType,
  ClinicalQaResolutionStatus,
  ClinicalQaReviewCase,
  ClinicalQaReviewCategory,
} from '../types/clinic';
import {
  DEFAULT_QA_CHECKLIST_TEMPLATES,
  QA_FINDING_CATEGORIES,
  QA_RECORD_TYPE_LABELS,
  QA_REVIEW_CATEGORIES,
  aggregateClinicalQaDashboardSummary,
  auditPrescriptionDocumentation,
  canAccessQaCase,
  canAuditorAccessBranch,
  canConfigureQaChecklists,
  canCreateQaReviewCase,
  canExecuteClinicalCorrectionForRecordType,
  canManageQaWorkflow,
  canSubmitQaClarification,
  canViewClinicalQaModule,
  evaluateRecordDocumentationChecklist,
  isClinicalAuditorStaff,
  isQaCaseActive,
  isQaCaseOverdue,
  mapRecordSnapshotForChecklist,
} from '../lib/clinicalQa';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  History,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';

type QaTab = 'cases' | 'scanner' | 'metrics' | 'checklists';

const CHECKLIST_FIELD_OPTIONS: Array<{ value: ClinicalQaChecklistFieldCheck; label: string }> = [
  { value: 'chief_complaints', label: 'Chief Complaints Recorded' },
  { value: 'vitals_recorded', label: 'Baseline Vitals Recorded' },
  { value: 'diagnosis_documented', label: 'Diagnosis Documented' },
  { value: 'clinical_notes', label: 'Clinical Notes Present' },
  { value: 'prescription_approved', label: 'Prescription Doctor Approved' },
  { value: 'prescription_items', label: 'Prescription Medication Fields Complete' },
  { value: 'allergy_warning_acknowledged', label: 'Allergy Warning Acknowledgement' },
  { value: 'dispensing_linked', label: 'Dispensing Linkage Consistent' },
  { value: 'consent_recorded', label: 'Informed Consent Recorded' },
  { value: 'pre_procedure_checklist', label: 'Pre-Procedure Safety Checklist' },
  { value: 'outcome_documented', label: 'Procedure Outcome Documented' },
  { value: 'doctor_verified', label: 'Doctor Verification / Attribution' },
  { value: 'ordered_branch_linked', label: 'Ordering & Performing Branch Linked' },
  { value: 'findings_documented', label: 'Imaging Findings Documented' },
  { value: 'impression_documented', label: 'Imaging Impression Documented' },
  { value: 'care_objectives', label: 'Care Plan Objectives Recorded' },
  { value: 'planned_review_date', label: 'Care Plan Planned Review Date' },
  { value: 'batch_recorded', label: 'Vaccination Batch / Lot Recorded' },
  { value: 'route_site_recorded', label: 'Vaccination Route & Site Recorded' },
  { value: 'certificate_approved', label: 'Certificate Doctor Approved' },
  { value: 'clinical_statement', label: 'Certificate Clinical Statement' },
  { value: 'patient_linkage', label: 'Permanent Patient ID Linkage' },
  { value: 'custom_manual', label: 'Manual Auditor Review Item' },
];

export const ClinicalQaPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    patients,
    consultations,
    prescriptions,
    dispensings,
    procedures,
    diagnosticResults,
    imagingReports,
    carePlans,
    vaccinationRecords,
    medicalCertificates,
    staff,
    branches,
    activeBranchId,
    qaChecklistTemplates,
    clinicalQaCases,
    canPerform,
    getClinicToday,
    formatDate,
    formatDateTime,
    saveQaChecklistTemplate,
    createQaReviewCase,
    assignQaReviewer,
    recordQaFinding,
    requestQaClarification,
    submitQaClarification,
    requestQaCorrection,
    recordQaVersionedCorrection,
    approveQaCorrection,
    resolveQaCase,
    closeQaCase,
  } = useData();

  const todayIso = getClinicToday();

  const actor = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
            clinicalAuditorAuthorized: currentUser.clinicalAuditorAuthorized,
            auditScopeBranchIds: currentUser.auditScopeBranchIds,
          }
        : null,
    [currentUser]
  );

  const canView = canPerform('clinicalQa', 'view') && canViewClinicalQaModule(actor);
  const canConfigure = canConfigureQaChecklists(actor);
  const isAuditor = isClinicalAuditorStaff(actor);

  const [activeTab, setActiveTab] = useState<QaTab>('cases');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [branchFilter, setBranchFilter] = useState<string>(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  // Create Case Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createRecordType, setCreateRecordType] = useState<ClinicalQaRecordType>('consultation');
  const [createRecordId, setCreateRecordId] = useState<string>('');
  const [createCategory, setCreateCategory] = useState<ClinicalQaReviewCategory>(
    'Documentation Completeness'
  );
  const [createReviewerUid, setCreateReviewerUid] = useState<string>('');
  const [createDueDate, setCreateDueDate] = useState<string>('');
  const [createFindingNote, setCreateFindingNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Case Detail Inline Forms
  const [assignReviewerUid, setAssignReviewerUid] = useState<string>('');
  const [assignDueDate, setAssignDueDate] = useState<string>('');
  const [newFindingCategory, setNewFindingCategory] =
    useState<ClinicalQaFindingCategory>('Missing Documentation');
  const [newFindingLabel, setNewFindingLabel] = useState<string>('');
  const [newFindingDesc, setNewFindingDesc] = useState<string>('');
  const [clarificationReason, setClarificationReason] = useState<string>('');
  const [clarificationReply, setClarificationReply] = useState<string>('');
  const [correctionRequestReason, setCorrectionRequestReason] = useState<string>('');
  const [corrReason, setCorrReason] = useState<string>('');
  const [corrSummary, setCorrSummary] = useState<string>('');
  const [corrPrevSnapshot, setCorrPrevSnapshot] = useState<string>('');
  const [corrUpdatedDiagnosis, setCorrUpdatedDiagnosis] = useState<string>('');
  const [corrUpdatedNotes, setCorrUpdatedNotes] = useState<string>('');
  const [resolutionStatus, setResolutionStatus] =
    useState<ClinicalQaResolutionStatus>('Versioned Correction Verified');
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [closingNotes, setClosingNotes] = useState<string>('');

  // Scanner Tab State
  const [scannerRecordType, setScannerRecordType] =
    useState<ClinicalQaRecordType>('consultation');

  // Checklist Tab State
  const [editingTemplate, setEditingTemplate] = useState<ClinicalQaChecklistTemplate | null>(null);
  const [newChecklistItemLabel, setNewChecklistItemLabel] = useState('');
  const [newChecklistItemField, setNewChecklistItemField] =
    useState<ClinicalQaChecklistFieldCheck>('custom_manual');
  const [newChecklistItemReq, setNewChecklistItemReq] = useState(true);

  const effectiveTemplates = useMemo(
    () =>
      qaChecklistTemplates.length > 0 ? qaChecklistTemplates : DEFAULT_QA_CHECKLIST_TEMPLATES,
    [qaChecklistTemplates]
  );

  const visibleCases = useMemo(() => {
    return clinicalQaCases
      .filter((c) => canAccessQaCase(actor, c))
      .filter((c) => branchFilter === 'all' || c.branchId === branchFilter)
      .filter((c) => recordTypeFilter === 'all' || c.recordType === recordTypeFilter)
      .filter((c) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'open') return isQaCaseActive(c.status);
        if (statusFilter === 'overdue') return isQaCaseOverdue(c, todayIso);
        return c.status === statusFilter;
      })
      .filter((c) => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
          c.caseReference.toLowerCase().includes(q) ||
          c.recordReference.toLowerCase().includes(q) ||
          c.patientName.toLowerCase().includes(q) ||
          c.patientCode.toLowerCase().includes(q) ||
          c.reviewCategory.toLowerCase().includes(q)
        );
      });
  }, [clinicalQaCases, actor, branchFilter, recordTypeFilter, statusFilter, searchTerm, todayIso]);

  const selectedCase: ClinicalQaReviewCase | null = useMemo(
    () =>
      visibleCases.find((c) => c.id === selectedCaseId) ||
      visibleCases[0] ||
      null,
    [visibleCases, selectedCaseId]
  );

  const branchNameById = useMemo(() => {
    const m = new Map<string, string>();
    branches.forEach((b) => m.set(b.id, b.name));
    return m;
  }, [branches]);

  const eligibleReviewers = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.employmentStatus === 'Active' &&
          s.role !== 'Accountant' &&
          (s.role === 'Admin' || s.role === 'Doctor' || Boolean(s.clinicalAuditorAuthorized))
      ),
    [staff]
  );

  // Record candidates for selected recordType (scoped by branch permissions)
  const getRecordCandidates = (recordType: ClinicalQaRecordType) => {
    const list: Array<{
      id: string;
      reference: string;
      patientId: string;
      patientName: string;
      branchId: string;
      subtitle: string;
    }> = [];

    const addIfAllowed = (item: {
      id: string;
      reference: string;
      patientId: string;
      patientName: string;
      branchId: string;
      subtitle: string;
    }) => {
      if (canAuditorAccessBranch(actor, item.branchId)) {
        list.push(item);
      }
    };

    switch (recordType) {
      case 'consultation':
      case 'diagnosis':
        consultations.forEach((c) =>
          addIfAllowed({
            id: c.id,
            reference: `CON-${c.id.toUpperCase()}`,
            patientId: c.patientId,
            patientName: c.patientName,
            branchId: c.branchId || 'branch-main',
            subtitle: `${c.date} · Dr. ${c.doctorName} · ${c.diagnosis || '(Diagnosis blank)'}`,
          })
        );
        break;
      case 'prescription':
        prescriptions.forEach((rx) => {
          const con = consultations.find(
            (c) => c.id === (rx.consultationId || rx.visitId || rx.id)
          );
          addIfAllowed({
            id: rx.id,
            reference: rx.rxNumber,
            patientId: rx.patientId,
            patientName: rx.patientName,
            branchId: con?.branchId || 'branch-main',
            subtitle: `${rx.date} · ${rx.prescriptionStatus || 'Draft'} · ${rx.items.length} item(s)`,
          });
        });
        break;
      case 'procedure':
        procedures.forEach((p) =>
          addIfAllowed({
            id: p.id,
            reference: p.procedureNumber,
            patientId: p.patientId,
            patientName: p.patientName,
            branchId: p.branchId,
            subtitle: `${p.procedureName} · ${p.status}`,
          })
        );
        break;
      case 'lab_report':
        diagnosticResults.forEach((r) =>
          addIfAllowed({
            id: r.id,
            reference: r.reportNumber,
            patientId: r.patientId,
            patientName: r.patientName,
            branchId: r.performingBranchId || r.orderingBranchId,
            subtitle: `${r.orderNumber} · ${r.verificationStatus}`,
          })
        );
        break;
      case 'radiology_report':
        imagingReports.forEach((r) =>
          addIfAllowed({
            id: r.id,
            reference: r.reportNumber,
            patientId: r.patientId,
            patientName: r.patientName,
            branchId: r.performingBranchId || r.orderingBranchId,
            subtitle: `${r.studySummary} · ${r.verificationStatus}`,
          })
        );
        break;
      case 'care_plan':
        carePlans.forEach((c) =>
          addIfAllowed({
            id: c.id,
            reference: c.carePlanNumber,
            patientId: c.patientId,
            patientName: c.patientName,
            branchId: c.branchId,
            subtitle: `${c.department} · ${c.status}`,
          })
        );
        break;
      case 'vaccination':
        vaccinationRecords.forEach((v) =>
          addIfAllowed({
            id: v.id,
            reference: v.vaccinationNumber,
            patientId: v.patientId,
            patientName: v.patientName,
            branchId: v.branchId,
            subtitle: `${v.vaccineName} Dose ${v.doseNumber} · ${v.status}`,
          })
        );
        break;
      case 'medical_certificate':
        medicalCertificates.forEach((m) =>
          addIfAllowed({
            id: m.id,
            reference: m.certificateReference,
            patientId: m.patientId,
            patientName: m.patientName,
            branchId: m.branchId,
            subtitle: `${m.certificateType} · ${m.status}`,
          })
        );
        break;
    }
    return list;
  };

  const createCandidates = useMemo(
    () => getRecordCandidates(createRecordType),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      createRecordType,
      consultations,
      prescriptions,
      procedures,
      diagnosticResults,
      imagingReports,
      carePlans,
      vaccinationRecords,
      medicalCertificates,
      actor,
    ]
  );

  const selectedCreateEvaluation = useMemo(() => {
    if (!createRecordId) return null;
    const snap = mapRecordSnapshotForChecklist({
      recordType: createRecordType,
      recordId: createRecordId,
      consultations,
      prescriptions,
      procedures,
      diagnosticResults,
      imagingReports,
      carePlans,
      vaccinationRecords,
      medicalCertificates,
    });
    if (!snap) return null;
    const tpl =
      effectiveTemplates.find((t) => t.recordType === createRecordType && t.active) ||
      DEFAULT_QA_CHECKLIST_TEMPLATES.find((t) => t.recordType === createRecordType)!;
    const pat = patients.find((p) => p.id === snap.patientId) || null;
    return {
      snap,
      tpl,
      evalResult: evaluateRecordDocumentationChecklist({
        recordType: createRecordType,
        recordId: createRecordId,
        recordReference: snap.recordReference,
        template: tpl,
        recordData: snap.data,
        dispensingRecords: dispensings,
        patient: pat,
      }),
    };
  }, [
    createRecordId,
    createRecordType,
    consultations,
    prescriptions,
    procedures,
    diagnosticResults,
    imagingReports,
    carePlans,
    vaccinationRecords,
    medicalCertificates,
    effectiveTemplates,
    patients,
    dispensings,
  ]);

  const scannerRows = useMemo(() => {
    const candidates = getRecordCandidates(scannerRecordType);
    const tpl =
      effectiveTemplates.find((t) => t.recordType === scannerRecordType && t.active) ||
      DEFAULT_QA_CHECKLIST_TEMPLATES.find((t) => t.recordType === scannerRecordType)!;

    return candidates.map((cand) => {
      const snap = mapRecordSnapshotForChecklist({
        recordType: scannerRecordType,
        recordId: cand.id,
        consultations,
        prescriptions,
        procedures,
        diagnosticResults,
        imagingReports,
        carePlans,
        vaccinationRecords,
        medicalCertificates,
      });
      const pat = patients.find((p) => p.id === cand.patientId) || null;
      const evalResult = snap
        ? evaluateRecordDocumentationChecklist({
            recordType: scannerRecordType,
            recordId: cand.id,
            recordReference: cand.reference,
            template: tpl,
            recordData: snap.data,
            dispensingRecords: dispensings,
            patient: pat,
          })
        : null;
      const existingActive = clinicalQaCases.find(
        (c) =>
          isQaCaseActive(c.status) &&
          c.recordType === scannerRecordType &&
          c.recordId === cand.id
      );
      return { cand, evalResult, existingActive, tpl };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scannerRecordType,
    effectiveTemplates,
    consultations,
    prescriptions,
    procedures,
    diagnosticResults,
    imagingReports,
    carePlans,
    vaccinationRecords,
    medicalCertificates,
    patients,
    dispensings,
    clinicalQaCases,
    actor,
  ]);

  const prescriptionAuditRows = useMemo(() => {
    return prescriptions
      .map((rx) =>
        auditPrescriptionDocumentation({
          prescription: rx,
          dispensingRecords: dispensings,
          patients,
        })
      )
      .filter((row) => canAuditorAccessBranch(actor, row.branchId));
  }, [prescriptions, dispensings, patients, actor]);

  const dashboardSummary = useMemo(
    () =>
      aggregateClinicalQaDashboardSummary({
        cases: clinicalQaCases,
        branches,
        actor,
        referenceDateIso: todayIso,
      }),
    [clinicalQaCases, branches, actor, todayIso]
  );

  if (!canView) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Clinical Quality Assurance Access Restricted
        </h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Clinical quality review records and documentation audits are restricted to authorized clinic staff. Billing accountants and patients cannot access this workspace.
        </p>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setNotice(null);
    setSubmitting(true);
    try {
      await fn();
      setNotice({ type: 'ok', text: successText });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Action could not be completed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCreateEvaluation) {
      setNotice({ type: 'err', text: 'Please select a clinical record to audit.' });
      return;
    }
    const { snap, tpl, evalResult } = selectedCreateEvaluation;
    const autoFindings: Array<{
      category: ClinicalQaFindingCategory;
      customCategoryLabel?: string;
      checklistItemId?: string;
      fieldLabel?: string;
      description: string;
    }> = evalResult.missingDocumentationIssues.map((iss) => ({
      category: iss.category,
      checklistItemId: iss.checklistItemId,
      fieldLabel: iss.fieldLabel,
      description: iss.description,
    }));
    if (createFindingNote.trim().length >= 5) {
      autoFindings.push({
        category: 'Clinic-Defined Documentation Finding',
        checklistItemId: undefined,
        fieldLabel: 'Auditor Note',
        description: createFindingNote.trim(),
      });
    }

    await runAction(async () => {
      const created = await createQaReviewCase({
        patientId: snap.patientId,
        branchId: snap.branchId,
        recordType: createRecordType,
        recordId: createRecordId,
        recordReference: snap.recordReference,
        reviewCategory: createCategory,
        checklistTemplateId: tpl.id,
        dueDate: createDueDate || undefined,
        assignedReviewerUid: createReviewerUid || undefined,
        initialFindings: autoFindings,
      });
      setSelectedCaseId(created.id);
      setIsCreateOpen(false);
      setCreateRecordId('');
      setCreateFindingNote('');
    }, 'Clinical QA review case opened successfully.');
  };

  const statusBadgeClass = (status: ClinicalQaReviewCase['status']) => {
    switch (status) {
      case 'Pending':
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      case 'Assigned':
      case 'In Review':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
      case 'Clarification Required':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
      case 'Correction Required':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
      case 'Resolved':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
      case 'Closed':
        return 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
    }
  };

  const selectedCorrectionAuth = selectedCase
    ? canExecuteClinicalCorrectionForRecordType(actor, selectedCase.recordType)
    : { allowed: false };
  const canManageSelected = selectedCase ? canManageQaWorkflow(actor, selectedCase) : false;
  const canClarifySelected = selectedCase ? canSubmitQaClarification(actor, selectedCase) : false;
  const selectedIsActive = selectedCase ? isQaCaseActive(selectedCase.status) : false;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-teal-600" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Clinical Quality Assurance &amp; Medical Record Audit
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Structured documentation completeness reviews, prescription traceability audits, and immutable versioned clinician corrections. Missing fields are flagged strictly as documentation issues.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAuditor && canPerform('clinicalQa', 'create') && (
            <button
              type="button"
              onClick={() => {
                setCreateRecordId('');
                setIsCreateOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Open QA Review Case</span>
            </button>
          )}
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {[
          { id: 'cases' as QaTab, label: 'Review Cases', icon: ClipboardCheck },
          { id: 'scanner' as QaTab, label: 'Checklist & Rx Audit', icon: FileSearch },
          { id: 'metrics' as QaTab, label: 'Branch Quality Metrics', icon: BarChart3 },
          { id: 'checklists' as QaTab, label: 'Configurable Checklists', icon: Settings2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: REVIEW CASES WORKBENCH */}
      {activeTab === 'cases' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search QA ref, record #, patient..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Accessible Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={recordTypeFilter}
              onChange={(e) => setRecordTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Record Types</option>
              {(Object.keys(QA_RECORD_TYPE_LABELS) as ClinicalQaRecordType[]).map((rt) => (
                <option key={rt} value={rt}>
                  {QA_RECORD_TYPE_LABELS[rt]}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="open">Active / Open Cases</option>
              <option value="overdue">Overdue Active Cases</option>
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Assigned">Assigned</option>
              <option value="In Review">In Review</option>
              <option value="Clarification Required">Clarification Required</option>
              <option value="Correction Required">Correction Required</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Case Table */}
            <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>Authorized Review Queue ({visibleCases.length})</span>
                <span className="text-[11px] font-normal text-slate-400">
                  {isAuditor ? 'Auditor Access' : 'Scoped Clarification Access'}
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
                {visibleCases.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No matching clinical quality review cases in your authorized scope.
                  </div>
                ) : (
                  visibleCases.map((c) => {
                    const overdue = isQaCaseOverdue(c, todayIso);
                    const isSel = selectedCase?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCaseId(c.id)}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                          isSel
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-l-4 border-teal-600'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {c.caseReference} · {c.recordReference}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${statusBadgeClass(
                              c.status
                            )}`}
                          >
                            {c.status}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-1">
                          {QA_RECORD_TYPE_LABELS[c.recordType]} · {c.reviewCategory}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500">
                          <span>
                            {c.patientName} ({c.patientCode}) · {branchNameById.get(c.branchId) || c.branchId}
                          </span>
                          <span className="font-mono tabular-nums">
                            {c.findings.length} finding(s)
                            {overdue && (
                              <span className="ml-1.5 text-rose-600 font-semibold">OVERDUE</span>
                            )}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Selected Case Detail Panel */}
            <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-5">
              {!selectedCase ? (
                <div className="py-16 text-center text-xs text-slate-500">
                  Select a clinical QA review case to inspect documentation findings, clarification dialogue, or versioned clinical corrections.
                </div>
              ) : (
                <>
                  {/* Detail Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                          {selectedCase.caseReference}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${statusBadgeClass(
                            selectedCase.status
                          )}`}
                        >
                          {selectedCase.status}
                        </span>
                        {isQaCaseOverdue(selectedCase, todayIso) && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200">
                            Overdue (Due {formatDate(selectedCase.dueDate || '')})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {QA_RECORD_TYPE_LABELS[selectedCase.recordType]} · Record{' '}
                        <span className="font-mono font-semibold">{selectedCase.recordReference}</span> · Patient{' '}
                        <strong>{selectedCase.patientName}</strong> ({selectedCase.patientCode})
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Branch: {branchNameById.get(selectedCase.branchId) || selectedCase.branchId} · Category:{' '}
                        {selectedCase.reviewCategory} · Reviewer:{' '}
                        {selectedCase.assignedReviewerName
                          ? `${selectedCase.assignedReviewerName} (${selectedCase.assignedReviewerRole})`
                          : 'Unassigned'}
                      </p>
                    </div>
                  </div>

                  {/* Governance Notice */}
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Documentation Integrity Notice:</strong> QA findings identify missing documentation fields, missing clinician approvals, or cross-record traceability issues only — never autonomous clinical verdicts. Finalized medical records cannot be overwritten by auditors.
                    </span>
                  </div>

                  {/* Assign Reviewer */}
                  {canManageSelected && selectedIsActive && (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                        <span>Assign Reviewer &amp; Due Date</span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <select
                          value={assignReviewerUid}
                          onChange={(e) => setAssignReviewerUid(e.target.value)}
                          className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <option value="">Select authorized reviewer...</option>
                          {eligibleReviewers.map((r) => (
                            <option key={r.id} value={r.uid || r.id}>
                              {r.name} ({r.role}
                              {r.clinicalAuditorAuthorized ? ' · Auditor' : ''})
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={assignDueDate}
                          onChange={(e) => setAssignDueDate(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          disabled={submitting || !assignReviewerUid}
                          onClick={() =>
                            runAction(async () => {
                              await assignQaReviewer({
                                caseId: selectedCase.id,
                                reviewerUid: assignReviewerUid,
                                dueDate: assignDueDate || undefined,
                              });
                              setAssignReviewerUid('');
                            }, 'Reviewer assigned.')
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                        >
                          Assign
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Documentation Findings */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Documentation Findings ({selectedCase.findings.length})
                    </h3>
                    {selectedCase.findings.length === 0 ? (
                      <p className="text-xs text-slate-500">No documentation findings logged yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedCase.findings.map((f) => (
                          <div
                            key={f.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {f.category}
                                {f.fieldLabel ? ` · ${f.fieldLabel}` : ''}
                              </span>
                              <div className="flex items-center gap-1.5 text-[10px]">
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-semibold">
                                  {f.issueType}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold">
                                  {f.status}
                                </span>
                              </div>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300">{f.description}</p>
                            <div className="text-[11px] text-slate-400">
                              Recorded by {f.recordedByName} ({f.recordedByRole}) ·{' '}
                              {formatDateTime(f.recordedAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {canManageSelected && selectedIsActive && (
                      <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 space-y-2 text-xs">
                        <div className="font-semibold text-slate-700 dark:text-slate-300">
                          Log Documentation Issue Finding
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={newFindingCategory}
                            onChange={(e) =>
                              setNewFindingCategory(e.target.value as ClinicalQaFindingCategory)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            {QA_FINDING_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={newFindingLabel}
                            onChange={(e) => setNewFindingLabel(e.target.value)}
                            placeholder="Optional field label (e.g. Consent Form)"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newFindingDesc}
                            onChange={(e) => setNewFindingDesc(e.target.value)}
                            placeholder="Describe missing documentation or traceability gap..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            disabled={submitting || newFindingDesc.trim().length < 5}
                            onClick={() =>
                              runAction(async () => {
                                await recordQaFinding({
                                  caseId: selectedCase.id,
                                  category: newFindingCategory,
                                  fieldLabel: newFindingLabel || undefined,
                                  description: newFindingDesc,
                                });
                                setNewFindingDesc('');
                                setNewFindingLabel('');
                              }, 'Documentation finding recorded.')
                            }
                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                          >
                            Add Finding
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Clarifications Workflow */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Clarifications ({selectedCase.clarifications.length})</span>
                    </h3>
                    {selectedCase.clarifications.map((cl) => (
                      <div
                        key={cl.id}
                        className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800 text-xs space-y-1"
                      >
                        <p className="text-slate-800 dark:text-slate-200">{cl.responseText}</p>
                        <div className="text-[11px] text-slate-500">
                          {cl.respondedByName} ({cl.respondedByRole}) · {formatDateTime(cl.respondedAt)}
                        </div>
                      </div>
                    ))}
                    {selectedIsActive && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                        {canManageSelected && (
                          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="font-semibold text-slate-700 dark:text-slate-300">
                              Request Clarification
                            </div>
                            <input
                              type="text"
                              value={clarificationReason}
                              onChange={(e) => setClarificationReason(e.target.value)}
                              placeholder="Clarification needed (min 5 chars)..."
                              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            <button
                              type="button"
                              disabled={submitting || clarificationReason.trim().length < 5}
                              onClick={() =>
                                runAction(async () => {
                                  await requestQaClarification({
                                    caseId: selectedCase.id,
                                    reason: clarificationReason,
                                  });
                                  setClarificationReason('');
                                }, 'Clarification requested.')
                              }
                              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                            >
                              Request Clarification
                            </button>
                          </div>
                        )}
                        {canClarifySelected && (
                          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="font-semibold text-slate-700 dark:text-slate-300">
                              Submit Clarification Response
                            </div>
                            <input
                              type="text"
                              value={clarificationReply}
                              onChange={(e) => setClarificationReply(e.target.value)}
                              placeholder="Document clarification explanation..."
                              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            <button
                              type="button"
                              disabled={submitting || clarificationReply.trim().length < 5}
                              onClick={() =>
                                runAction(async () => {
                                  await submitQaClarification({
                                    caseId: selectedCase.id,
                                    responseText: clarificationReply,
                                  });
                                  setClarificationReply('');
                                }, 'Clarification response submitted.')
                              }
                              className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                            >
                              Submit Response
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Versioned Corrections & Doctor Approval */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>
                        Versioned Clinical Corrections &amp; Sign-Off (
                        {selectedCase.correctionReferences.length})
                      </span>
                    </h3>

                    {selectedCase.correctionReferences.map((corr) => (
                      <div
                        key={corr.id}
                        className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {corr.recordReference}
                            {corr.revisionNumber ? ` · Revision #${corr.revisionNumber}` : ''}
                          </span>
                          {corr.approvedByDoctorUid ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 text-[10px] font-semibold">
                              Signed Off by Dr. {corr.approvedByDoctorName}
                            </span>
                          ) : corr.doctorApprovalRequired ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              Pending Doctor Sign-Off
                            </span>
                          ) : null}
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong>Amendment:</strong> {corr.amendmentSummary}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          <strong>Reason:</strong> {corr.correctionReason} ·{' '}
                          <strong>Preserved Prior Snapshot:</strong> {corr.previousSnapshotSummary}
                        </p>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            By {corr.correctedByName} ({corr.correctedByRole}) ·{' '}
                            {formatDateTime(corr.correctedAt)}
                          </span>
                          {!corr.approvedByDoctorUid &&
                            corr.doctorApprovalRequired &&
                            actor?.role === 'Doctor' && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  runAction(async () => {
                                    await approveQaCorrection({
                                      caseId: selectedCase.id,
                                      correctionId: corr.id,
                                    });
                                  }, 'Doctor correction sign-off recorded.')
                                }
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                              >
                                Approve Correction (Doctor Sign-Off)
                              </button>
                            )}
                        </div>
                      </div>
                    ))}

                    {canManageSelected && selectedIsActive && (
                      <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 text-xs items-center">
                        <input
                          type="text"
                          value={correctionRequestReason}
                          onChange={(e) => setCorrectionRequestReason(e.target.value)}
                          placeholder="Reason for formal clinical record correction..."
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          disabled={submitting || correctionRequestReason.trim().length < 5}
                          onClick={() =>
                            runAction(async () => {
                              await requestQaCorrection({
                                caseId: selectedCase.id,
                                reason: correctionRequestReason,
                              });
                              setCorrectionRequestReason('');
                            }, 'Correction requested from authorized clinician.')
                          }
                          className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                        >
                          Request Correction
                        </button>
                      </div>
                    )}

                    {/* Strictly restricted clinician-only correction form */}
                    {selectedIsActive && (
                      <>
                        {!selectedCorrectionAuth.allowed ? (
                          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <span>{selectedCorrectionAuth.reason}</span>
                          </div>
                        ) : (
                          <div className="p-3 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/30 dark:bg-teal-950/20 space-y-2 text-xs">
                            <div className="font-semibold text-teal-900 dark:text-teal-200">
                              Execute Versioned Clinical Correction (Authorized Clinician)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={corrReason}
                                onChange={(e) => setCorrReason(e.target.value)}
                                placeholder="Correction reason (min 5 chars)..."
                                className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                              <input
                                type="text"
                                value={corrPrevSnapshot}
                                onChange={(e) => setCorrPrevSnapshot(e.target.value)}
                                placeholder="Preserved prior snapshot summary..."
                                className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                            </div>
                            <input
                              type="text"
                              value={corrSummary}
                              onChange={(e) => setCorrSummary(e.target.value)}
                              placeholder="Versioned amendment summary (min 5 chars)..."
                              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            {(selectedCase.recordType === 'consultation' ||
                              selectedCase.recordType === 'diagnosis') &&
                              actor?.role === 'Doctor' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={corrUpdatedDiagnosis}
                                    onChange={(e) => setCorrUpdatedDiagnosis(e.target.value)}
                                    placeholder="Optional amended diagnosis..."
                                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                  />
                                  <input
                                    type="text"
                                    value={corrUpdatedNotes}
                                    onChange={(e) => setCorrUpdatedNotes(e.target.value)}
                                    placeholder="Optional amended clinical notes..."
                                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                  />
                                </div>
                              )}
                            <button
                              type="button"
                              disabled={
                                submitting ||
                                corrReason.trim().length < 5 ||
                                corrSummary.trim().length < 5 ||
                                corrPrevSnapshot.trim().length < 3
                              }
                              onClick={() =>
                                runAction(async () => {
                                  const hasConsultChanges =
                                    corrUpdatedDiagnosis.trim() || corrUpdatedNotes.trim();
                                  await recordQaVersionedCorrection({
                                    caseId: selectedCase.id,
                                    correctionReason: corrReason,
                                    amendmentSummary: corrSummary,
                                    previousSnapshotSummary: corrPrevSnapshot,
                                    consultationUpdates: hasConsultChanges
                                      ? {
                                          ...(corrUpdatedDiagnosis.trim()
                                            ? { diagnosis: corrUpdatedDiagnosis.trim() }
                                            : {}),
                                          ...(corrUpdatedNotes.trim()
                                            ? { clinicalNotes: corrUpdatedNotes.trim() }
                                            : {}),
                                        }
                                      : undefined,
                                  });
                                  setCorrReason('');
                                  setCorrSummary('');
                                  setCorrPrevSnapshot('');
                                  setCorrUpdatedDiagnosis('');
                                  setCorrUpdatedNotes('');
                                }, 'Versioned clinical correction linked with immutable history.')
                              }
                              className="px-3 py-1.5 rounded bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                            >
                              Record Versioned Amendment
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Resolution & Closure */}
                  {canManageSelected && (selectedIsActive || selectedCase.status === 'Resolved') && (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                      {selectedIsActive ? (
                        <>
                          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Resolve QA Review Case</span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={resolutionStatus}
                              onChange={(e) =>
                                setResolutionStatus(e.target.value as ClinicalQaResolutionStatus)
                              }
                              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            >
                              <option value="Versioned Correction Verified">
                                Versioned Correction Verified
                              </option>
                              <option value="Documentation Clarified">
                                Documentation Clarified
                              </option>
                              <option value="No Documentation Issue">
                                No Documentation Issue
                              </option>
                              <option value="Administrative Exception Noted">
                                Administrative Exception Noted
                              </option>
                            </select>
                            <input
                              type="text"
                              value={resolutionNotes}
                              onChange={(e) => setResolutionNotes(e.target.value)}
                              placeholder="Resolution summary (min 5 chars)..."
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                            <button
                              type="button"
                              disabled={submitting || resolutionNotes.trim().length < 5}
                              onClick={() =>
                                runAction(async () => {
                                  await resolveQaCase({
                                    caseId: selectedCase.id,
                                    resolutionStatus,
                                    resolutionNotes,
                                  });
                                  setResolutionNotes('');
                                }, 'Clinical QA review case marked Resolved.')
                              }
                              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                            >
                              Resolve Case
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-wrap gap-2 items-center">
                          <input
                            type="text"
                            value={closingNotes}
                            onChange={(e) => setClosingNotes(e.target.value)}
                            placeholder="Optional formal closure notes..."
                            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              runAction(async () => {
                                await closeQaCase({
                                  caseId: selectedCase.id,
                                  closingNotes: closingNotes || undefined,
                                });
                                setClosingNotes('');
                              }, 'QA case formally archived as Closed.')
                            }
                            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer"
                          >
                            Close Resolved Case
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Audit Trail History */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      <span>Case Lifecycle Audit Trail ({selectedCase.history.length})</span>
                    </h3>
                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {selectedCase.history.map((h) => (
                        <div
                          key={h.id}
                          className="p-2 rounded bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-200">
                            <span>
                              {h.action} ({h.newStatus})
                            </span>
                            <span className="text-slate-400 font-normal">
                              {formatDateTime(h.performedAt)}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {h.performedByName} ({h.performedByRole})
                            {h.reason ? ` · Reason: ${h.reason}` : ''}
                            {h.notes ? ` · ${h.notes}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHECKLIST & PRESCRIPTION AUDIT SCANNER */}
      {activeTab === 'scanner' && (
        <div className="space-y-5">
          {/* Section A: Record Documentation Completeness Scanner */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Documentation Completeness Scanner
                </h2>
                <p className="text-xs text-slate-500">
                  Evaluates clinic records strictly against configurable documentation checklists. Missing fields are flagged as documentation issues only.
                </p>
              </div>
              <select
                value={scannerRecordType}
                onChange={(e) => setScannerRecordType(e.target.value as ClinicalQaRecordType)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              >
                {(Object.keys(QA_RECORD_TYPE_LABELS) as ClinicalQaRecordType[]).map((rt) => (
                  <option key={rt} value={rt}>
                    {QA_RECORD_TYPE_LABELS[rt]}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Record Ref</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Checklist Status</th>
                    <th className="py-2 pr-3">Missing Documentation Fields</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {scannerRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No {QA_RECORD_TYPE_LABELS[scannerRecordType]} records found in your accessible branches.
                      </td>
                    </tr>
                  ) : (
                    scannerRows.map(({ cand, evalResult, existingActive, tpl }) => (
                      <tr key={cand.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                          {cand.reference}
                        </td>
                        <td className="py-2.5 pr-3">{cand.patientName}</td>
                        <td className="py-2.5 pr-3">
                          {branchNameById.get(cand.branchId) || cand.branchId}
                        </td>
                        <td className="py-2.5 pr-3">
                          {evalResult?.passesChecklist ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold">
                              Complete ({evalResult.checkedCount} checks)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-semibold">
                              {evalResult?.missingDocumentationIssues.length || 0} Documentation Issue(s)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                          {evalResult?.missingDocumentationIssues.length
                            ? evalResult.missingDocumentationIssues
                                .map((m) => m.fieldLabel)
                                .join(', ')
                            : 'All required documentation items present'}
                        </td>
                        <td className="py-2.5 text-right">
                          {existingActive ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCaseId(existingActive.id);
                                setActiveTab('cases');
                              }}
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                            >
                              View {existingActive.caseReference}
                            </button>
                          ) : (
                            isAuditor &&
                            canCreateQaReviewCase(actor, cand.branchId) && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  runAction(async () => {
                                    const created = await createQaReviewCase({
                                      patientId: cand.patientId,
                                      branchId: cand.branchId,
                                      recordType: scannerRecordType,
                                      recordId: cand.id,
                                      recordReference: cand.reference,
                                      reviewCategory: 'Documentation Completeness',
                                      checklistTemplateId: tpl.id,
                                      initialFindings:
                                        evalResult?.missingDocumentationIssues.map((iss) => ({
                                          category: iss.category,
                                          checklistItemId: iss.checklistItemId,
                                          fieldLabel: iss.fieldLabel,
                                          description: iss.description,
                                        })) || [],
                                    });
                                    setSelectedCaseId(created.id);
                                    setActiveTab('cases');
                                  }, `Opened QA case for ${cand.reference}.`)
                                }
                                className="px-2.5 py-1 rounded bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer"
                              >
                                Open QA Case
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section B: Prescription & Medication Documentation Audit */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Prescription &amp; Medication Documentation Audit
              </h2>
              <p className="text-xs text-slate-500">
                Audits Doctor authorization sign-off, permanent patient linkage, structured medication fields, allergy-warning acknowledgement, and dispensing linkage — does not judge clinical prescribing appropriateness.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Rx Number</th>
                    <th className="py-2 pr-3">Doctor Auth</th>
                    <th className="py-2 pr-3">Patient Link</th>
                    <th className="py-2 pr-3">Medication Fields</th>
                    <th className="py-2 pr-3">Allergy Ack</th>
                    <th className="py-2 pr-3">Dispense Link</th>
                    <th className="py-2 text-right">Audit Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {prescriptionAuditRows.map((row) => {
                    const activeRxCase = clinicalQaCases.find(
                      (c) =>
                        isQaCaseActive(c.status) &&
                        c.recordType === 'prescription' &&
                        c.recordId === row.prescriptionId &&
                        c.reviewCategory === 'Prescription & Medication Audit'
                    );
                    const rxObj = prescriptions.find((p) => p.id === row.prescriptionId);
                    return (
                      <tr key={row.prescriptionId}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{row.rxNumber}</td>
                        <td className="py-2.5 pr-3">
                          {row.doctorAuthorized ? 'Approved' : 'Missing Sign-Off'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.patientLinked ? 'Linked' : 'Unlinked'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.hasMedicationDocumentation ? 'Complete' : 'Incomplete'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.allergyAcknowledgementRecorded ? 'Acknowledged / N/A' : 'Missing Ack'}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.dispensingLinked ? row.dispensingStatus || 'Consistent' : 'Unlinked'}
                        </td>
                        <td className="py-2.5 text-right">
                          {row.passesDocumentationAudit ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold">
                              Pass
                            </span>
                          ) : activeRxCase ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCaseId(activeRxCase.id);
                                setActiveTab('cases');
                              }}
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                            >
                              {activeRxCase.caseReference}
                            </button>
                          ) : (
                            isAuditor &&
                            rxObj &&
                            canCreateQaReviewCase(actor, row.branchId) && (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  runAction(async () => {
                                    const created = await createQaReviewCase({
                                      patientId: rxObj.patientId,
                                      branchId: row.branchId,
                                      recordType: 'prescription',
                                      recordId: rxObj.id,
                                      recordReference: rxObj.rxNumber,
                                      reviewCategory: 'Prescription & Medication Audit',
                                      initialFindings: row.documentationIssues.map((iss) => ({
                                        category: iss.category,
                                        fieldLabel: iss.label,
                                        description: iss.detail,
                                      })),
                                    });
                                    setSelectedCaseId(created.id);
                                    setActiveTab('cases');
                                  }, `Opened Rx documentation QA case for ${rxObj.rxNumber}.`)
                                }
                                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
                              >
                                Flag Issues ({row.documentationIssues.length})
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BRANCH-WISE QUALITY METRICS (ZERO PII, ZERO STAFF RANKINGS) */}
      {activeTab === 'metrics' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
            <span>
              <strong>De-Identified Quality Summary:</strong> Displays strictly branch-scoped aggregate counts. Excludes patient identifiers and never generates doctor or staff quality rankings.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            {[
              { label: 'Total Cases', val: dashboardSummary.totalCases, cls: 'text-slate-900 dark:text-white' },
              { label: 'Pending', val: dashboardSummary.pendingCount, cls: 'text-slate-700 dark:text-slate-300' },
              { label: 'In Review', val: dashboardSummary.assignedOrInReviewCount, cls: 'text-sky-600 dark:text-sky-400' },
              {
                label: 'Clarify / Correct',
                val: dashboardSummary.clarificationOrCorrectionCount,
                cls: 'text-amber-600 dark:text-amber-400',
              },
              { label: 'Overdue', val: dashboardSummary.overdueCount, cls: 'text-rose-600 dark:text-rose-400' },
              { label: 'Resolved', val: dashboardSummary.resolvedCount, cls: 'text-emerald-600 dark:text-emerald-400' },
              { label: 'Closed', val: dashboardSummary.closedCount, cls: 'text-slate-500' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5"
              >
                <div className="text-[11px] text-slate-500">{kpi.label}</div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${kpi.cls}`}>
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Branch-Wise Quality Summary
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2">Branch</th>
                      <th className="py-2 text-right">Open</th>
                      <th className="py-2 text-right">Overdue</th>
                      <th className="py-2 text-right">Resolved / Closed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                    {dashboardSummary.byBranch.map((b) => (
                      <tr key={b.branchId}>
                        <td className="py-2 font-sans font-semibold text-slate-800 dark:text-slate-200">
                          {b.branchName}
                        </td>
                        <td className="py-2 text-right">{b.openCount}</td>
                        <td className="py-2 text-right text-rose-600">{b.overdueCount}</td>
                        <td className="py-2 text-right text-emerald-600">{b.resolvedOrClosedCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                By Clinical Record Type
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2">Record Category</th>
                      <th className="py-2 text-right">Open</th>
                      <th className="py-2 text-right">Resolved / Closed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums">
                    {dashboardSummary.byRecordType.map((row) => (
                      <tr key={row.recordType}>
                        <td className="py-2 font-sans font-semibold text-slate-800 dark:text-slate-200">
                          {row.label}
                        </td>
                        <td className="py-2 text-right">{row.openCount}</td>
                        <td className="py-2 text-right text-emerald-600">
                          {row.resolvedOrClosedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CONFIGURABLE REVIEW CHECKLISTS */}
      {activeTab === 'checklists' && (
        <div className="space-y-4">
          {!canConfigure && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-500" />
              <span>
                Only Clinic Administrators and active Doctors can customize documentation review checklists.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {effectiveTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-600">
                        {QA_RECORD_TYPE_LABELS[tpl.recordType]}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {tpl.title}
                      </h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        tpl.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {tpl.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{tpl.description}</p>
                  <ul className="space-y-1 text-xs">
                    {tpl.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                      >
                        <span className={!item.active ? 'line-through text-slate-400' : ''}>
                          {item.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {item.required ? 'Required' : 'Optional'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {canConfigure && (
                  <button
                    type="button"
                    onClick={() => setEditingTemplate(JSON.parse(JSON.stringify(tpl)))}
                    className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    Configure Checklist
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: CREATE QA REVIEW CASE */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCase}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Open Clinical Quality Review Case
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Clinical Record Type</label>
                <select
                  value={createRecordType}
                  onChange={(e) => {
                    setCreateRecordType(e.target.value as ClinicalQaRecordType);
                    setCreateRecordId('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {(Object.keys(QA_RECORD_TYPE_LABELS) as ClinicalQaRecordType[]).map((rt) => (
                    <option key={rt} value={rt}>
                      {QA_RECORD_TYPE_LABELS[rt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Review Category</label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value as ClinicalQaReviewCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {QA_REVIEW_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Target Clinical Record</label>
              <select
                required
                value={createRecordId}
                onChange={(e) => setCreateRecordId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Select record in your authorized branch scope...</option>
                {createCandidates.map((cand) => (
                  <option key={cand.id} value={cand.id}>
                    {cand.reference} · {cand.patientName} ({cand.subtitle})
                  </option>
                ))}
              </select>
            </div>

            {selectedCreateEvaluation && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Pre-Audit Checklist Scan ({selectedCreateEvaluation.tpl.title})
                </div>
                {selectedCreateEvaluation.evalResult.missingDocumentationIssues.length === 0 ? (
                  <p className="text-emerald-700 dark:text-emerald-300">
                    All required documentation items checked out complete. You may still log a manual review note below.
                  </p>
                ) : (
                  <ul className="space-y-1 text-amber-800 dark:text-amber-300">
                    {selectedCreateEvaluation.evalResult.missingDocumentationIssues.map((iss) => (
                      <li key={iss.checklistItemId} className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          <strong>{iss.fieldLabel}</strong> (Documentation Issue): {iss.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Assign Reviewer (Optional)</label>
                <select
                  value={createReviewerUid}
                  onChange={(e) => setCreateReviewerUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Leave Pending / Unassigned</option>
                  {eligibleReviewers.map((r) => (
                    <option key={r.id} value={r.uid || r.id}>
                      {r.name} ({r.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Due Date (Optional)</label>
                <input
                  type="date"
                  value={createDueDate}
                  onChange={(e) => setCreateDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Additional Auditor Finding Note (Optional)</label>
              <textarea
                rows={2}
                value={createFindingNote}
                onChange={(e) => setCreateFindingNote(e.target.value)}
                placeholder="Optional documentation issue or traceability observation..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !createRecordId}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                Create QA Review Case
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT CHECKLIST TEMPLATE */}
      {editingTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Configure {QA_RECORD_TYPE_LABELS[editingTemplate.recordType]} Checklist
              </h2>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Checklist Title</label>
                <input
                  type="text"
                  value={editingTemplate.title}
                  onChange={(e) =>
                    setEditingTemplate({ ...editingTemplate, title: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTemplate.active}
                    onChange={(e) =>
                      setEditingTemplate({ ...editingTemplate, active: e.target.checked })
                    }
                  />
                  <span>Checklist Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTemplate.requireDoctorSignOffOnCorrection}
                    onChange={(e) =>
                      setEditingTemplate({
                        ...editingTemplate,
                        requireDoctorSignOffOnCorrection: e.target.checked,
                      })
                    }
                  />
                  <span>Require Doctor Sign-Off on Corrections</span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="font-semibold">Checklist Items ({editingTemplate.items.length})</div>
                {editingTemplate.items.map((it) => (
                  <div
                    key={it.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold">{it.label}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{it.fieldKey}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={it.required}
                          onChange={(e) =>
                            setEditingTemplate({
                              ...editingTemplate,
                              items: editingTemplate.items.map((x) =>
                                x.id === it.id ? { ...x, required: e.target.checked } : x
                              ),
                            })
                          }
                        />
                        <span>Req</span>
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={it.active}
                          onChange={(e) =>
                            setEditingTemplate({
                              ...editingTemplate,
                              items: editingTemplate.items.map((x) =>
                                x.id === it.id ? { ...x, active: e.target.checked } : x
                              ),
                            })
                          }
                        />
                        <span>On</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                <div className="font-semibold">Add Checklist Item</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newChecklistItemLabel}
                    onChange={(e) => setNewChecklistItemLabel(e.target.value)}
                    placeholder="Item label..."
                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <select
                    value={newChecklistItemField}
                    onChange={(e) =>
                      setNewChecklistItemField(e.target.value as ClinicalQaChecklistFieldCheck)
                    }
                    className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {CHECKLIST_FIELD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newChecklistItemReq}
                      onChange={(e) => setNewChecklistItemReq(e.target.checked)}
                    />
                    <span>Required for documentation completeness</span>
                  </label>
                  <button
                    type="button"
                    disabled={newChecklistItemLabel.trim().length < 3}
                    onClick={() => {
                      const nextItem: ClinicalQaChecklistItemConfig = {
                        id: `chk-${Date.now()}`,
                        label: newChecklistItemLabel.trim(),
                        description: newChecklistItemLabel.trim(),
                        fieldKey: newChecklistItemField,
                        required: newChecklistItemReq,
                        active: true,
                      };
                      setEditingTemplate({
                        ...editingTemplate,
                        items: [...editingTemplate.items, nextItem],
                      });
                      setNewChecklistItemLabel('');
                    }}
                    className="px-3 py-1 rounded bg-slate-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Add Item
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || editingTemplate.title.trim().length < 3}
                onClick={() =>
                  runAction(async () => {
                    await saveQaChecklistTemplate(editingTemplate);
                    setEditingTemplate(null);
                  }, 'Checklist template saved.')
                }
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer"
              >
                Save Checklist
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
