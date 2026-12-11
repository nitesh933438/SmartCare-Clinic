import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  canActorApproveOrCloseAudit,
  canActorConfigureIndicators,
  canActorCreateAudit,
  canActorCreateImprovementPlan,
  canActorEditAuditRecord,
  canActorExportQualityReport,
  canActorReviewAudit,
  canActorUpdateImprovementPlan,
  canActorVerifyOrCloseImprovementPlan,
  canActorViewImprovementPlans,
  canActorViewQualityAudits,
  canRoleAccessClinicalQualityModule,
  computeChecklistCompliancePct,
  CQI_INDICATOR_CATEGORIES,
  DEFAULT_CHECKLIST_TEMPLATES_BY_TYPE,
  isImprovementPlanDueSoon,
  isImprovementPlanOverdue,
  PDSA_STAGES,
  QUALITY_AUDIT_TYPES,
  ClinicalQualityActorContext,
  buildClinicalQualityDashboardSummary,
} from '../lib/clinicalQualityIndicators';
import {
  AuditChecklistResponse,
  AuditFindingSeverity,
  ClinicalQualityAuditChecklistItem,
  ClinicalQualityAuditFinding,
  ClinicalQualityAuditRecord,
  ClinicalQualityAuditType,
  ClinicalQualityImprovementPlan,
  ClinicalQualityIndicatorCategory,
  ClinicalQualityIndicatorComputedResult,
  ClinicalQualityIndicatorDefinition,
  ImprovementClosureDecision,
  PdsaStage,
} from '../types/clinic';
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  GitBranch,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';

type CqiTab = 'dashboard' | 'indicators' | 'audits' | 'improvement' | 'reports';

const CLOSURE_DECISIONS: ImprovementClosureDecision[] = [
  'Sustained & Closed',
  'Standardized Across Branch',
  'Closed - Partial Target',
  'Closed - Superseded',
];

const FINDING_SEVERITIES: AuditFindingSeverity[] = [
  'Observation',
  'Minor',
  'Major',
  'Critical',
];

const CHECKLIST_RESPONSES: AuditChecklistResponse[] = [
  'Pending',
  'Compliant',
  'Partial',
  'Non-Compliant',
  'N/A',
];

function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function parseKeysInput(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const ClinicalQualityIndicatorsPage: React.FC = () => {
  const { currentUser, firebaseUser } = useAuth();
  const {
    staff,
    branches,
    departments,
    activeBranchId,
    consultations,
    appointments,
    prescriptions,
    patients,
    patientAllergies,
    adverseDrugReactions,
    followUps,
    diagnosticResults,
    imagingReports,
    clinicalHandovers,
    ipcCleaningTasks,
    ipcAudits,
    patientComplaints,
    patientFeedback,
    patientSafetyCapas,
    qualityCapaPlans,
    doctors,
    clinicalQualityIndicatorDefs,
    clinicalQualityAudits,
    clinicalQualityImprovementPlans,
    computeClinicalQualityIndicatorsForFilter,
    createClinicalQualityIndicatorDef,
    updateClinicalQualityIndicatorDef,
    createClinicalQualityAudit,
    updateClinicalQualityAuditExecution,
    submitClinicalQualityAuditForReview,
    reviewClinicalQualityAudit,
    approveClinicalQualityAudit,
    closeClinicalQualityAudit,
    createClinicalQualityImprovementPlan,
    advanceClinicalQualityPlanStage,
    addClinicalQualityPlanProgress,
    amendClinicalQualityPlanVersion,
    verifyAndCloseClinicalQualityPlan,
    dispatchClinicalQualityOverdueReminders,
    exportClinicalQualityIndicatorsCsv,
    exportClinicalQualityAuditsCsv,
    exportClinicalQualityPlansCsv,
    canPerform,
    formatDate,
    formatDateTime,
  } = useData();
  const { t } = useLanguage();

  const todayYmd = new Date().toISOString().slice(0, 10);

  const actor: ClinicalQualityActorContext | null = useMemo(() => {
    if (!currentUser) return null;
    const matchedStaff = staff.find(
      (s) => s.uid === (currentUser.uid || currentUser.id) || s.id === currentUser.id
    );
    return {
      uid: firebaseUser?.uid || currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId || matchedStaff?.branchId || activeBranchId,
      branchIds: currentUser.branchIds || matchedStaff?.branchIds,
      department: currentUser.department || matchedStaff?.department,
      isPatientSession: false,
    };
  }, [currentUser, firebaseUser?.uid, staff, activeBranchId]);

  const isAccountant = actor?.role === 'Accountant';
  const canViewAudits = canActorViewQualityAudits(actor);
  const canViewPlans = canActorViewImprovementPlans(actor);
  const canConfigureIndicators =
    canActorConfigureIndicators(actor) && canPerform('clinicalQualityIndicators', 'manage');
  const allowedAuditTypes = useMemo(
    () => QUALITY_AUDIT_TYPES.filter((type) => canActorCreateAudit(actor, type)),
    [actor]
  );
  const canCreateAnyAudit =
    allowedAuditTypes.length > 0 && canPerform('clinicalQualityIndicators', 'create');
  const canCreatePlan =
    canActorCreateImprovementPlan(actor) && canPerform('clinicalQualityIndicators', 'create');

  const [activeTab, setActiveTab] = useState<CqiTab>('dashboard');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Live indicator & dashboard scope filters
  const [periodStart, setPeriodStart] = useState('2026-01-01');
  const [periodEnd, setPeriodEnd] = useState('2026-12-31');
  const [filterBranchId, setFilterBranchId] = useState<string>(
    actor?.role === 'Admin' ? 'all' : activeBranchId || 'all'
  );
  const [filterDepartment, setFilterDepartment] = useState<string>('all');

  // Search & tab filters
  const [indicatorSearch, setIndicatorSearch] = useState('');
  const [indicatorCategoryFilter, setIndicatorCategoryFilter] = useState<string>('ALL');

  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState<string>('ALL');
  const [auditStatusFilter, setAuditStatusFilter] = useState<string>('ALL');

  const [planSearch, setPlanSearch] = useState('');
  const [planStageFilter, setPlanStageFilter] = useState<string>('ALL');
  const [planStatusFilter, setPlanStatusFilter] = useState<string>('ALL');
  const [planOverdueOnly, setPlanOverdueOnly] = useState(false);

  // Indicator modals
  const [isCreateIndicatorOpen, setIsCreateIndicatorOpen] = useState(false);
  const [createIndicatorForm, setCreateIndicatorForm] = useState<{
    name: string;
    description: string;
    category: ClinicalQualityIndicatorCategory;
    measurementDefinition: string;
    numeratorDefinition: string;
    denominatorDefinition: string;
    unit: '%' | 'count';
    targetValue: string;
    targetDirection: 'higher_is_better' | 'lower_is_better';
    targetRationale: string;
    branchId: string;
    department: string;
    dataSource: string;
  }>({
    name: '',
    description: '',
    category: 'Clinical Documentation',
    measurementDefinition: '',
    numeratorDefinition: '',
    denominatorDefinition: '',
    unit: '%',
    targetValue: '90',
    targetDirection: 'higher_is_better',
    targetRationale:
      'Clinic-defined operational target configured by administration (not an external clinical benchmark).',
    branchId: 'all',
    department: 'all',
    dataSource: 'Manual / Quality Audits',
  });

  const [editingIndicator, setEditingIndicator] =
    useState<ClinicalQualityIndicatorDefinition | null>(null);
  const [editIndicatorForm, setEditIndicatorForm] = useState<{
    targetValue: string;
    targetRationale: string;
    measurementDefinition: string;
    numeratorDefinition: string;
    denominatorDefinition: string;
    branchId: string;
    department: string;
    active: boolean;
    reason: string;
  }>({
    targetValue: '90',
    targetRationale: '',
    measurementDefinition: '',
    numeratorDefinition: '',
    denominatorDefinition: '',
    branchId: 'all',
    department: 'all',
    active: true,
    reason: '',
  });
  const [detailIndicator, setDetailIndicator] =
    useState<ClinicalQualityIndicatorComputedResult | null>(null);

  // Audit modals
  const [isCreateAuditOpen, setIsCreateAuditOpen] = useState(false);
  const [createAuditForm, setCreateAuditForm] = useState<{
    title: string;
    auditType: ClinicalQualityAuditType;
    branchId: string;
    department: string;
    scheduledDate: string;
    periodStart: string;
    periodEnd: string;
    scopeSummary: string;
    auditorUid: string;
    reviewerUid: string;
    evidenceKeysText: string;
    checklistItems: Array<{
      section: string;
      criterion: string;
      guidance: string;
      required: boolean;
    }>;
  }>({
    title: '',
    auditType: allowedAuditTypes[0] || 'Operational quality audits',
    branchId: activeBranchId || branches[0]?.id || 'branch-main',
    department: 'General Medicine',
    scheduledDate: todayYmd,
    periodStart: '2026-12-01',
    periodEnd: todayYmd,
    scopeSummary: '',
    auditorUid: actor?.uid || '',
    reviewerUid: '',
    evidenceKeysText: '',
    checklistItems: DEFAULT_CHECKLIST_TEMPLATES_BY_TYPE[
      allowedAuditTypes[0] || 'Operational quality audits'
    ].map((item) => ({
      section: item.section,
      criterion: item.criterion,
      guidance: item.guidance,
      required: item.required,
    })),
  });
  const [newAuditTemplateCriterion, setNewAuditTemplateCriterion] = useState('');

  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [draftChecklist, setDraftChecklist] = useState<ClinicalQualityAuditChecklistItem[]>([]);
  const [draftFindings, setDraftFindings] = useState<ClinicalQualityAuditFinding[]>([]);
  const [draftAuditEvidenceText, setDraftAuditEvidenceText] = useState('');
  const [auditExecutionNotes, setAuditExecutionNotes] = useState('');
  const [auditSubmitReviewerUid, setAuditSubmitReviewerUid] = useState('');
  const [auditReviewDecision, setAuditReviewDecision] = useState<'Reviewed' | 'Returned for Revision'>(
    'Reviewed'
  );
  const [auditReviewComments, setAuditReviewComments] = useState('');
  const [auditApprovalNotes, setAuditApprovalNotes] = useState('');
  const [auditClosureNotes, setAuditClosureNotes] = useState('');
  const [newFindingForm, setNewFindingForm] = useState<{
    severity: AuditFindingSeverity;
    summary: string;
    affectedProcess: string;
    requiresCorrectiveAction: boolean;
    linkedCapaId: string;
  }>({
    severity: 'Minor',
    summary: '',
    affectedProcess: '',
    requiresCorrectiveAction: true,
    linkedCapaId: '',
  });

  // Improvement Plan (PDSA) modals
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [createPlanForm, setCreatePlanForm] = useState<{
    title: string;
    sourceType: 'Quality Audit Finding' | 'Quality Indicator' | 'Combined';
    linkedAuditId: string;
    linkedFindingId: string;
    linkedIndicatorId: string;
    branchId: string;
    department: string;
    identifiedOpportunity: string;
    objective: string;
    plannedAction: string;
    responsibleUid: string;
    dueDate: string;
    successMeasurement: string;
    planStageNotes: string;
  }>({
    title: '',
    sourceType: 'Quality Indicator',
    linkedAuditId: '',
    linkedFindingId: '',
    linkedIndicatorId: clinicalQualityIndicatorDefs[0]?.id || '',
    branchId: activeBranchId || branches[0]?.id || 'branch-main',
    department: 'General Medicine',
    identifiedOpportunity: '',
    objective: '',
    plannedAction: '',
    responsibleUid: staff[0]?.uid || staff[0]?.id || '',
    dueDate: todayYmd,
    successMeasurement: '',
    planStageNotes: '',
  });

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [stageNextValue, setStageNextValue] = useState<PdsaStage>('Do');
  const [stageAssessmentNotes, setStageAssessmentNotes] = useState('');
  const [progressPctInput, setProgressPctInput] = useState('50');
  const [progressSummaryInput, setProgressSummaryInput] = useState('');
  const [progressEvidenceInput, setProgressEvidenceInput] = useState('');
  const [isAmendPlanOpen, setIsAmendPlanOpen] = useState(false);
  const [amendPlanForm, setAmendPlanForm] = useState<{
    amendmentReason: string;
    title: string;
    identifiedOpportunity: string;
    objective: string;
    plannedAction: string;
    dueDate: string;
    successMeasurement: string;
    responsibleUid: string;
  }>({
    amendmentReason: '',
    title: '',
    identifiedOpportunity: '',
    objective: '',
    plannedAction: '',
    dueDate: '',
    successMeasurement: '',
    responsibleUid: '',
  });
  const [verifyDecision, setVerifyDecision] =
    useState<ImprovementClosureDecision>('Sustained & Closed');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyEvidenceText, setVerifyEvidenceText] = useState('');
  const [verifyClosureNotes, setVerifyClosureNotes] = useState('');

  // Derived option lists
  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) {
      map.set(b.id, b.name);
    }
    return map;
  }, [branches]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>([
      'General Medicine',
      'Pharmacy',
      'Diagnostics / Laboratory',
      'Radiology & Imaging',
      'Front Desk',
      'Operations',
    ]);
    for (const d of departments) {
      if (d.name) set.add(d.name);
    }
    for (const doc of doctors) {
      if (doc.department) set.add(doc.department);
    }
    return Array.from(set).sort();
  }, [departments, doctors]);

  const availableCapas = useMemo(() => {
    const safety = patientSafetyCapas.map((c) => ({
      id: c.id,
      label: `${c.capaReference} (${c.status}) · ${c.department}`,
    }));
    const quality = qualityCapaPlans.map((c) => ({
      id: c.id,
      label: `${c.capaCode} (${c.status}) · ${c.department}`,
    }));
    return [...safety, ...quality];
  }, [patientSafetyCapas, qualityCapaPlans]);

  // Live computed indicators & dashboard for chosen filter window
  const filteredComputedIndicators = useMemo(() => {
    return computeClinicalQualityIndicatorsForFilter({
      periodStart,
      periodEnd,
      branchId: filterBranchId,
      department: filterDepartment,
    });
  }, [computeClinicalQualityIndicatorsForFilter, periodStart, periodEnd, filterBranchId, filterDepartment]);

  const scopedDashboardSummary = useMemo(() => {
    return buildClinicalQualityDashboardSummary({
      actor,
      indicatorResults: filteredComputedIndicators,
      definitions: clinicalQualityIndicatorDefs,
      audits: clinicalQualityAudits,
      improvementPlans: clinicalQualityImprovementPlans,
      branches,
      calculateForBranchInput: {
        periodStart,
        periodEnd,
        department: filterDepartment,
        consultations,
        appointments,
        prescriptions,
        patients,
        patientAllergies,
        adverseDrugReactions,
        followUps,
        diagnosticResults,
        imagingReports,
        clinicalHandovers,
        cleaningTasks: ipcCleaningTasks,
        infectionControlAudits: ipcAudits,
        patientComplaints,
        patientFeedback,
        patientSafetyCapas,
        qualityCapas: qualityCapaPlans,
        doctors,
        qualityAudits: clinicalQualityAudits,
      },
      todayIso: todayYmd,
    });
  }, [
    actor,
    filteredComputedIndicators,
    clinicalQualityIndicatorDefs,
    clinicalQualityAudits,
    clinicalQualityImprovementPlans,
    branches,
    periodStart,
    periodEnd,
    filterDepartment,
    consultations,
    appointments,
    prescriptions,
    patients,
    patientAllergies,
    adverseDrugReactions,
    followUps,
    diagnosticResults,
    imagingReports,
    clinicalHandovers,
    ipcCleaningTasks,
    ipcAudits,
    patientComplaints,
    patientFeedback,
    patientSafetyCapas,
    qualityCapaPlans,
    doctors,
    todayYmd,
  ]);

  const displayedIndicators = useMemo(() => {
    const q = indicatorSearch.trim().toLowerCase();
    return filteredComputedIndicators.filter((ind) => {
      if (indicatorCategoryFilter !== 'ALL' && ind.category !== indicatorCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ind.indicatorCode.toLowerCase().includes(q) ||
        ind.name.toLowerCase().includes(q) ||
        ind.category.toLowerCase().includes(q) ||
        ind.dataSource.toLowerCase().includes(q)
      );
    });
  }, [filteredComputedIndicators, indicatorSearch, indicatorCategoryFilter]);

  const displayedAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return clinicalQualityAudits.filter((a) => {
      if (auditTypeFilter !== 'ALL' && a.auditType !== auditTypeFilter) return false;
      if (auditStatusFilter !== 'ALL' && a.status !== auditStatusFilter) return false;
      if (!q) return true;
      return (
        a.auditCode.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        a.auditorName.toLowerCase().includes(q)
      );
    });
  }, [clinicalQualityAudits, auditSearch, auditTypeFilter, auditStatusFilter]);

  const displayedPlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    return clinicalQualityImprovementPlans.filter((p) => {
      if (planStageFilter !== 'ALL' && p.pdsaStage !== planStageFilter) return false;
      if (planStatusFilter !== 'ALL' && p.status !== planStatusFilter) return false;
      if (planOverdueOnly && !isImprovementPlanOverdue(p, todayYmd)) return false;
      if (!q) return true;
      return (
        p.planCode.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.responsibleName.toLowerCase().includes(q) ||
        (p.linkedAuditCode || '').toLowerCase().includes(q) ||
        (p.linkedIndicatorCode || '').toLowerCase().includes(q)
      );
    });
  }, [
    clinicalQualityImprovementPlans,
    planSearch,
    planStageFilter,
    planStatusFilter,
    planOverdueOnly,
    todayYmd,
  ]);

  const selectedAudit = useMemo(
    () => clinicalQualityAudits.find((a) => a.id === selectedAuditId) || null,
    [clinicalQualityAudits, selectedAuditId]
  );

  const selectedPlan = useMemo(
    () => clinicalQualityImprovementPlans.find((p) => p.id === selectedPlanId) || null,
    [clinicalQualityImprovementPlans, selectedPlanId]
  );

  if (
    !actor ||
    !canRoleAccessClinicalQualityModule(actor) ||
    !canPerform('clinicalQualityIndicators', 'view')
  ) {
    return (
      <div className="max-w-xl mx-auto mt-10 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Clinical Quality Indicators Access Restricted
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Only authorized clinic personnel may view quality indicators, audits, and improvement cycles.
        </p>
      </div>
    );
  }

  // Helpers to open detail drawers with local draft hydration
  const openAuditDrawer = (audit: ClinicalQualityAuditRecord) => {
    setSelectedAuditId(audit.id);
    setDraftChecklist(audit.checklistItems.map((i) => ({ ...i })));
    setDraftFindings(audit.findings.map((f) => ({ ...f })));
    setDraftAuditEvidenceText((audit.evidenceStorageKeys || []).join('\n'));
    setAuditExecutionNotes('');
    setAuditSubmitReviewerUid(audit.reviewerUid || '');
    setAuditReviewDecision('Reviewed');
    setAuditReviewComments('');
    setAuditApprovalNotes('');
    setAuditClosureNotes('');
  };

  const openPlanDrawer = (plan: ClinicalQualityImprovementPlan) => {
    setSelectedPlanId(plan.id);
    const nextIdx = Math.min(PDSA_STAGES.indexOf(plan.pdsaStage) + 1, PDSA_STAGES.length - 1);
    setStageNextValue(PDSA_STAGES[nextIdx]);
    setStageAssessmentNotes('');
    setProgressPctInput(
      String(plan.progressUpdates[plan.progressUpdates.length - 1]?.progressPct ?? 25)
    );
    setProgressSummaryInput('');
    setProgressEvidenceInput('');
    setVerifyDecision('Sustained & Closed');
    setVerifyNotes('');
    setVerifyEvidenceText('');
    setVerifyClosureNotes('');
  };

  const openEditIndicatorModal = (indicatorId: string) => {
    const def = clinicalQualityIndicatorDefs.find((d) => d.id === indicatorId);
    if (!def) return;
    setEditingIndicator(def);
    setEditIndicatorForm({
      targetValue: String(def.targetValue),
      targetRationale: def.targetRationale,
      measurementDefinition: def.measurementDefinition,
      numeratorDefinition: def.numeratorDefinition,
      denominatorDefinition: def.denominatorDefinition,
      branchId: def.branchId,
      department: def.department,
      active: def.active,
      reason: '',
    });
  };

  const openCreatePlanFromSource = (opts: {
    sourceType: 'Quality Audit Finding' | 'Quality Indicator';
    audit?: ClinicalQualityAuditRecord;
    finding?: ClinicalQualityAuditFinding;
    indicator?: ClinicalQualityIndicatorComputedResult;
  }) => {
    const defaultResp =
      staff.find(
        (s) =>
          s.status !== 'Inactive' &&
          (s.role === 'Doctor' || s.role === 'Admin' || s.role === 'Pharmacist')
      ) || staff[0];
    setCreatePlanForm({
      title: opts.finding
        ? `Address ${opts.audit?.auditCode} ${opts.finding.findingCode}: ${opts.finding.affectedProcess}`
        : opts.indicator
          ? `Improve ${opts.indicator.name}`
          : '',
      sourceType: opts.sourceType,
      linkedAuditId: opts.audit?.id || '',
      linkedFindingId: opts.finding?.id || '',
      linkedIndicatorId: opts.indicator?.indicatorId || clinicalQualityIndicatorDefs[0]?.id || '',
      branchId:
        opts.audit?.branchId ||
        (opts.indicator?.branchId && opts.indicator.branchId !== 'all'
          ? opts.indicator.branchId
          : activeBranchId || branches[0]?.id || 'branch-main'),
      department:
        opts.audit?.department ||
        (opts.indicator?.department && opts.indicator.department !== 'all'
          ? opts.indicator.department
          : 'General Medicine'),
      identifiedOpportunity: opts.finding?.summary || opts.indicator?.description || '',
      objective: opts.indicator
        ? `Attain clinic-defined operational target of ${opts.indicator.targetValue}${opts.indicator.unit}`
        : 'Eliminate identified process gap and verify sustained compliance',
      plannedAction: '',
      responsibleUid: defaultResp?.uid || defaultResp?.id || '',
      dueDate: todayYmd,
      successMeasurement: opts.indicator
        ? `${opts.indicator.name} >= ${opts.indicator.targetValue}${opts.indicator.unit}`
        : 'Zero recurrence in follow-up audit verification',
      planStageNotes: '',
    });
    setIsCreatePlanOpen(true);
  };

  // Action handlers
  const handleCreateIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createClinicalQualityIndicatorDef({
        name: createIndicatorForm.name,
        description: createIndicatorForm.description,
        category: createIndicatorForm.category,
        measurementDefinition: createIndicatorForm.measurementDefinition,
        numeratorDefinition: createIndicatorForm.numeratorDefinition,
        denominatorDefinition: createIndicatorForm.denominatorDefinition,
        unit: createIndicatorForm.unit,
        targetValue: Number(createIndicatorForm.targetValue),
        targetDirection: createIndicatorForm.targetDirection,
        targetRationale: createIndicatorForm.targetRationale,
        branchId: createIndicatorForm.branchId,
        department: createIndicatorForm.department,
        dataSource: createIndicatorForm.dataSource,
      });
      setIsCreateIndicatorOpen(false);
      setCreateIndicatorForm((prev) => ({
        ...prev,
        name: '',
        description: '',
        measurementDefinition: '',
        numeratorDefinition: '',
        denominatorDefinition: '',
      }));
      setFeedbackBanner({
        type: 'success',
        message: `Configured custom indicator ${created.indicatorCode} (${created.name}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to configure indicator.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveIndicatorEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIndicator) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await updateClinicalQualityIndicatorDef({
        indicatorId: editingIndicator.id,
        targetValue: Number(editIndicatorForm.targetValue),
        targetRationale: editIndicatorForm.targetRationale,
        measurementDefinition: editIndicatorForm.measurementDefinition,
        numeratorDefinition: editIndicatorForm.numeratorDefinition,
        denominatorDefinition: editIndicatorForm.denominatorDefinition,
        branchId: editIndicatorForm.branchId,
        department: editIndicatorForm.department,
        active: editIndicatorForm.active,
        reason: editIndicatorForm.reason,
      });
      setEditingIndicator(null);
      setFeedbackBanner({
        type: 'success',
        message: `Updated ${updated.indicatorCode} to v${updated.version} (target ${updated.targetValue}${updated.unit}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update indicator definition.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createClinicalQualityAudit({
        title: createAuditForm.title,
        auditType: createAuditForm.auditType,
        branchId: createAuditForm.branchId,
        department: createAuditForm.department,
        scheduledDate: createAuditForm.scheduledDate,
        periodStart: createAuditForm.periodStart,
        periodEnd: createAuditForm.periodEnd,
        scopeSummary: createAuditForm.scopeSummary,
        auditorUid: createAuditForm.auditorUid || undefined,
        reviewerUid: createAuditForm.reviewerUid || undefined,
        checklistItems: createAuditForm.checklistItems,
        evidenceStorageKeys: parseKeysInput(createAuditForm.evidenceKeysText),
      });
      setIsCreateAuditOpen(false);
      setCreateAuditForm((prev) => ({
        ...prev,
        title: '',
        scopeSummary: '',
        evidenceKeysText: '',
      }));
      setFeedbackBanner({
        type: 'success',
        message: `Planned quality audit ${created.auditCode} (${created.auditType}).`,
      });
      setActiveTab('audits');
      openAuditDrawer(created);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to plan quality audit.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveAuditExecution = async () => {
    if (!selectedAudit) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await updateClinicalQualityAuditExecution({
        auditId: selectedAudit.id,
        checklistItems: draftChecklist,
        findings: draftFindings.map((f) => ({
          id: f.id,
          findingCode: f.findingCode,
          severity: f.severity,
          summary: f.summary,
          affectedProcess: f.affectedProcess,
          requiresCorrectiveAction: f.requiresCorrectiveAction,
          linkedCapaId: f.linkedCapaId,
          linkedImprovementPlanId: f.linkedImprovementPlanId,
        })),
        evidenceStorageKeys: parseKeysInput(draftAuditEvidenceText),
        notes: auditExecutionNotes || undefined,
      });
      openAuditDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Saved checklist and findings for ${updated.auditCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save audit execution.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddDraftFinding = () => {
    if (!newFindingForm.summary.trim()) return;
    const nextIdx = draftFindings.length + 1;
    const matchedCapa = availableCapas.find((c) => c.id === newFindingForm.linkedCapaId);
    setDraftFindings((prev) => [
      ...prev,
      {
        id: `fnd_draft_${Date.now()}_${nextIdx}`,
        findingCode: `FND-${String(nextIdx).padStart(2, '0')}`,
        severity: newFindingForm.severity,
        summary: newFindingForm.summary.trim(),
        affectedProcess: newFindingForm.affectedProcess.trim() || selectedAudit?.department || 'General',
        requiresCorrectiveAction: newFindingForm.requiresCorrectiveAction,
        linkedCapaId: newFindingForm.linkedCapaId || undefined,
        linkedCapaCode: matchedCapa ? matchedCapa.label.split(' ')[0] : undefined,
      },
    ]);
    setNewFindingForm({
      severity: 'Minor',
      summary: '',
      affectedProcess: '',
      requiresCorrectiveAction: true,
      linkedCapaId: '',
    });
  };

  const handleSubmitAudit = async () => {
    if (!selectedAudit) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await submitClinicalQualityAuditForReview({
        auditId: selectedAudit.id,
        reviewerUid: auditSubmitReviewerUid || undefined,
        notes: auditExecutionNotes || undefined,
      });
      openAuditDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Submitted ${updated.auditCode} for independent review.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit quality audit.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReviewAudit = async () => {
    if (!selectedAudit) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await reviewClinicalQualityAudit({
        auditId: selectedAudit.id,
        decision: auditReviewDecision,
        reviewerComments: auditReviewComments,
      });
      openAuditDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Recorded independent review (${auditReviewDecision}) for ${updated.auditCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to record review.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleApproveAudit = async () => {
    if (!selectedAudit) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await approveClinicalQualityAudit({
        auditId: selectedAudit.id,
        approvalNotes: auditApprovalNotes || 'Approved after independent quality review.',
      });
      openAuditDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Approved quality audit ${updated.auditCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to approve audit.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCloseAudit = async () => {
    if (!selectedAudit) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await closeClinicalQualityAudit({
        auditId: selectedAudit.id,
        closureNotes: auditClosureNotes || 'Audit completed and permanently archived.',
      });
      openAuditDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Closed quality audit ${updated.auditCode} — record is now immutable.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to close audit.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createClinicalQualityImprovementPlan({
        title: createPlanForm.title,
        sourceType: createPlanForm.sourceType,
        linkedAuditId:
          createPlanForm.sourceType !== 'Quality Indicator'
            ? createPlanForm.linkedAuditId || undefined
            : undefined,
        linkedFindingId:
          createPlanForm.sourceType !== 'Quality Indicator'
            ? createPlanForm.linkedFindingId || undefined
            : undefined,
        linkedIndicatorId:
          createPlanForm.sourceType !== 'Quality Audit Finding'
            ? createPlanForm.linkedIndicatorId || undefined
            : undefined,
        branchId: createPlanForm.branchId,
        department: createPlanForm.department,
        identifiedOpportunity: createPlanForm.identifiedOpportunity,
        objective: createPlanForm.objective,
        plannedAction: createPlanForm.plannedAction,
        responsibleUid: createPlanForm.responsibleUid,
        dueDate: createPlanForm.dueDate,
        successMeasurement: createPlanForm.successMeasurement,
        planStageNotes: createPlanForm.planStageNotes || undefined,
      });
      setIsCreatePlanOpen(false);
      setFeedbackBanner({
        type: 'success',
        message: `Created PDSA Improvement Plan ${created.planCode}.`,
      });
      setActiveTab('improvement');
      openPlanDrawer(created);
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create PDSA plan.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAdvancePdsa = async () => {
    if (!selectedPlan) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await advanceClinicalQualityPlanStage({
        planId: selectedPlan.id,
        nextStage: stageNextValue,
        stageNotes: stageAssessmentNotes,
      });
      openPlanDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Updated ${updated.planCode} to PDSA stage ${updated.pdsaStage}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to advance PDSA stage.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleLogProgress = async () => {
    if (!selectedPlan) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await addClinicalQualityPlanProgress({
        planId: selectedPlan.id,
        progressPct: Number(progressPctInput),
        summary: progressSummaryInput,
        evidenceStorageKeys: parseKeysInput(progressEvidenceInput),
      });
      openPlanDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Logged progress update on ${updated.planCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to log progress.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const openAmendPlanModal = (plan: ClinicalQualityImprovementPlan) => {
    setAmendPlanForm({
      amendmentReason: '',
      title: plan.title,
      identifiedOpportunity: plan.identifiedOpportunity,
      objective: plan.objective,
      plannedAction: plan.plannedAction,
      dueDate: plan.dueDate,
      successMeasurement: plan.successMeasurement,
      responsibleUid: plan.responsibleUid,
    });
    setIsAmendPlanOpen(true);
  };

  const handleSubmitAmendPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await amendClinicalQualityPlanVersion({
        planId: selectedPlan.id,
        amendmentReason: amendPlanForm.amendmentReason,
        title: amendPlanForm.title,
        identifiedOpportunity: amendPlanForm.identifiedOpportunity,
        objective: amendPlanForm.objective,
        plannedAction: amendPlanForm.plannedAction,
        dueDate: amendPlanForm.dueDate,
        successMeasurement: amendPlanForm.successMeasurement,
        responsibleUid: amendPlanForm.responsibleUid,
      });
      setIsAmendPlanOpen(false);
      openPlanDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Issued revision v${updated.versionNumber} for ${updated.planCode}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to amend improvement plan.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleVerifyClosePlan = async () => {
    if (!selectedPlan) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const updated = await verifyAndCloseClinicalQualityPlan({
        planId: selectedPlan.id,
        closureDecision: verifyDecision,
        verificationNotes: verifyNotes,
        verificationEvidenceRefs: parseKeysInput(verifyEvidenceText),
        closureNotes: verifyClosureNotes || undefined,
      });
      openPlanDrawer(updated);
      setFeedbackBanner({
        type: 'success',
        message: `Verified and closed ${updated.planCode} (${updated.closureDecision}).`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to close improvement plan.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDispatchReminders = async () => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const count = await dispatchClinicalQualityOverdueReminders();
      setFeedbackBanner({
        type: 'success',
        message:
          count > 0
            ? `Dispatched ${count} deduplicated due/overdue improvement reminders.`
            : 'No overdue or due-soon PDSA improvement plans require new reminders today.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to dispatch reminders.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsv = async (kind: 'indicators' | 'audits' | 'plans') => {
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      if (kind === 'indicators') {
        const csv = await exportClinicalQualityIndicatorsCsv(filteredComputedIndicators);
        downloadCsvFile(`cqi_indicators_zero_pii_${todayYmd}.csv`, csv);
      } else if (kind === 'audits') {
        const csv = await exportClinicalQualityAuditsCsv();
        downloadCsvFile(`cqi_audit_summaries_zero_pii_${todayYmd}.csv`, csv);
      } else {
        const csv = await exportClinicalQualityPlansCsv();
        downloadCsvFile(`cqi_improvement_plans_zero_pii_${todayYmd}.csv`, csv);
      }
      setFeedbackBanner({
        type: 'success',
        message: `Downloaded zero-PII ${kind} CSV report.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Export failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const draftAuditCompliance = computeChecklistCompliancePct(draftChecklist);
  const selectedPlanLinkedAudit = clinicalQualityAudits.find(
    (a) => a.id === createPlanForm.linkedAuditId
  );

  return (
    <div className="space-y-6">
      {/* Header Zone */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1 max-w-3xl">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.clinicalQualityIndicators.title}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t.clinicalQualityIndicators.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canViewPlans && (
            <button
              type="button"
              disabled={busyAction}
              onClick={handleDispatchReminders}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-600" />
              {t.clinicalQualityIndicators.sendRemindersBtn}
            </button>
          )}
          {canCreateAnyAudit && (
            <button
              type="button"
              onClick={() => setIsCreateAuditOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.clinicalQualityIndicators.newAuditBtn}
            </button>
          )}
        </div>
      </div>

      {/* Governance & Accountant Notices */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <span>{t.clinicalQualityIndicators.governanceNotice}</span>
      </div>

      {isAccountant && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{t.clinicalQualityIndicators.accountantRestrictedBanner}</span>
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackBanner.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {(
          [
            { id: 'dashboard', label: t.clinicalQualityIndicators.dashboardTab, visible: true },
            { id: 'indicators', label: t.clinicalQualityIndicators.indicatorsTab, visible: true },
            { id: 'audits', label: t.clinicalQualityIndicators.auditsTab, visible: canViewAudits },
            {
              id: 'improvement',
              label: t.clinicalQualityIndicators.improvementTab,
              visible: canViewPlans,
            },
            { id: 'reports', label: t.clinicalQualityIndicators.reportsTab, visible: true },
          ] as Array<{ id: CqiTab; label: string; visible: boolean }>
        )
          .filter((tab) => tab.visible)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
      </div>

      {/* Shared Live Measurement Period / Branch / Department Filter Bar for Dashboard & Indicators */}
      {(activeTab === 'dashboard' || activeTab === 'indicators' || activeTab === 'reports') && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Reporting Period Start
              </label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Reporting Period End
              </label>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Branch Scope
              </label>
              <select
                value={filterBranchId}
                onChange={(e) => setFilterBranchId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Authorized Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Department Scope
              </label>
              <select
                value={filterDepartment}
                onChange={(e) => setFilterDepartment(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">All Departments</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 1: QUALITY DASHBOARD
         =================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* 4-column summary metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Active Quality Indicators
              </div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {scopedDashboardSummary.totalActiveIndicators}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {scopedDashboardSummary.indicatorsMeetingTarget} meeting ·{' '}
                {scopedDashboardSummary.indicatorsBelowTarget} below ·{' '}
                {scopedDashboardSummary.indicatorsZeroDenominator} N/A
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Indicators Meeting Clinic Target
              </div>
              <div className="text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {scopedDashboardSummary.indicatorsMeetingTarget}
                <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
                  {' '}
                  / {scopedDashboardSummary.totalActiveIndicators - scopedDashboardSummary.indicatorsZeroDenominator}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                Evaluated against clinic-defined targets
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Quality Audits</div>
              {isAccountant ? (
                <div className="text-sm font-medium text-amber-700 dark:text-amber-300 pt-1">
                  Restricted (Aggregate KPIs Only)
                </div>
              ) : (
                <>
                  <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                    {scopedDashboardSummary.openAuditsCount}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                      open
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    {scopedDashboardSummary.pendingAuditReviewsCount} pending review ·{' '}
                    {scopedDashboardSummary.completedAuditsCount} completed
                  </div>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                PDSA Improvement Plans
              </div>
              {isAccountant ? (
                <div className="text-sm font-medium text-amber-700 dark:text-amber-300 pt-1">
                  Restricted (Aggregate KPIs Only)
                </div>
              ) : (
                <>
                  <div className="text-2xl font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                    {scopedDashboardSummary.openImprovementPlansCount}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                      active
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span
                      className={
                        scopedDashboardSummary.overdueImprovementPlansCount > 0
                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                          : ''
                      }
                    >
                      {scopedDashboardSummary.overdueImprovementPlansCount} overdue
                    </span>{' '}
                    · {scopedDashboardSummary.closedImprovementPlansCount} closed
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Indicator Performance vs Clinic-Defined Targets */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Indicator Actuals vs. Clinic-Defined Operational Targets
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('indicators')}
                className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                Inspect All Indicators
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Indicator</th>
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="px-4 py-2.5 font-medium text-right">Numerator / Denom</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actual</th>
                    <th className="px-4 py-2.5 font-medium text-right">Clinic Target</th>
                    <th className="px-4 py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredComputedIndicators
                    .filter((r) => r.active)
                    .map((r) => (
                      <tr
                        key={r.indicatorId}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {r.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            {r.indicatorCode} · {r.dataSource}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                          {r.category}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {r.numeratorCount} / {r.denominatorCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {r.zeroDenominator
                            ? t.clinicalQualityIndicators.zeroDenominatorLabel
                            : `${r.actualValue}${r.unit === '%' ? '%' : ''}`}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {r.targetValue}
                          {r.unit === '%' ? '%' : ''}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {r.zeroDenominator ? (
                            <span className="text-slate-500 dark:text-slate-400">
                              Not Calculated (0 Denom)
                            </span>
                          ) : r.targetMet ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              Target Met
                            </span>
                          ) : (
                            <span className="text-rose-700 dark:text-rose-400 font-medium">
                              Below Target ({r.varianceFromTarget}
                              {r.unit === '%' ? '%' : ''})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Category & Branch Comparisons */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Category Performance Summary
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total</th>
                      <th className="px-4 py-2.5 font-medium text-right">Met</th>
                      <th className="px-4 py-2.5 font-medium text-right">Below</th>
                      <th className="px-4 py-2.5 font-medium text-right">0 Denom</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scopedDashboardSummary.byCategory.map((cat) => (
                      <tr key={cat.category}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {cat.category}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {cat.indicatorCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {cat.meetingTarget}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400">
                          {cat.belowTarget}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {cat.zeroDenominator}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Branch Comparison
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Branch</th>
                      <th className="px-4 py-2.5 font-medium text-right">Met / Below</th>
                      {!isAccountant && (
                        <>
                          <th className="px-4 py-2.5 font-medium text-right">Open / Done Audits</th>
                          <th className="px-4 py-2.5 font-medium text-right">Open / Overdue PDSA</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scopedDashboardSummary.byBranch.map((br) => (
                      <tr key={br.branchId}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {br.branchName}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {br.indicatorsMeetingTarget}
                          </span>{' '}
                          /{' '}
                          <span className="text-rose-700 dark:text-rose-400">
                            {br.indicatorsBelowTarget}
                          </span>
                        </td>
                        {!isAccountant && (
                          <>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {br.openAudits} / {br.completedAudits}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                              {br.openPlans} /{' '}
                              <span
                                className={
                                  br.overduePlans > 0 ? 'text-rose-600 dark:text-rose-400 font-medium' : ''
                                }
                              >
                                {br.overduePlans}
                              </span>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Completed Audit Summaries (Strictly hidden for Accountant) */}
          {!isAccountant && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Completed Audit Summaries
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('audits')}
                  className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Quality Audits
                </button>
              </div>
              {scopedDashboardSummary.completedAuditSummaries.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No approved or closed audits in your authorized scope yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Audit</th>
                        <th className="px-4 py-2.5 font-medium">Type & Scope</th>
                        <th className="px-4 py-2.5 font-medium text-right">Checklist %</th>
                        <th className="px-4 py-2.5 font-medium text-right">Findings</th>
                        <th className="px-4 py-2.5 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {scopedDashboardSummary.completedAuditSummaries.map((sum) => (
                        <tr key={sum.auditId}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {sum.title}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {sum.auditCode}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                            {sum.auditType} · {branchNameMap.get(sum.branchId) || sum.branchId} ·{' '}
                            {sum.department}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {sum.checklistCompliancePct === null
                              ? 'N/A'
                              : `${sum.checklistCompliancePct}%`}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {sum.findingsCount}
                          </td>
                          <td className="px-4 py-2.5 text-right text-emerald-700 dark:text-emerald-400 font-medium">
                            {sum.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          TAB 2: CLINICAL INDICATORS
         =================================================================== */}
      {activeTab === 'indicators' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={indicatorSearch}
                  onChange={(e) => setIndicatorSearch(e.target.value)}
                  placeholder="Search indicator code, name, or data source..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={indicatorCategoryFilter}
                onChange={(e) => setIndicatorCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Categories</option>
                {CQI_INDICATOR_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            {canConfigureIndicators && (
              <button
                type="button"
                onClick={() => setIsCreateIndicatorOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.clinicalQualityIndicators.newIndicatorBtn}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {displayedIndicators.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No quality indicators match your filter criteria.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {displayedIndicators.map((ind) => {
                  const def = clinicalQualityIndicatorDefs.find((d) => d.id === ind.indicatorId);
                  return (
                    <div
                      key={ind.indicatorId}
                      className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <div className="space-y-1.5 max-w-3xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                            {ind.indicatorCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ind.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {ind.branchId === 'all'
                              ? 'All Branches'
                              : branchNameMap.get(ind.branchId) || ind.branchId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ind.department === 'all' ? 'All Departments' : ind.department}</span>
                          {!ind.active && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                Inactive
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {ind.name}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {ind.description}
                        </p>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          <div>
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Formula:
                            </span>{' '}
                            {ind.measurementDefinition}
                          </div>
                          <div>
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Source:
                            </span>{' '}
                            <span className="font-mono">{ind.dataSource}</span> · Updated{' '}
                            <span className="font-mono">{formatDateTime(ind.lastCalculatedAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-4 shrink-0">
                        <div className="text-left sm:text-right space-y-0.5">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Numerator / Denominator
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {ind.numeratorCount} / {ind.denominatorCount}
                          </div>
                          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                            {ind.zeroDenominator
                              ? t.clinicalQualityIndicators.zeroDenominatorLabel
                              : `${ind.actualValue}${ind.unit === '%' ? '%' : ''}`}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t.clinicalQualityIndicators.clinicDefinedTargetLabel}:{' '}
                              {ind.targetValue}
                              {ind.unit === '%' ? '%' : ''}
                            </span>
                            {!ind.zeroDenominator && (
                              <>
                                {' · '}
                                <span
                                  className={
                                    ind.targetMet
                                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                      : 'text-rose-700 dark:text-rose-400 font-medium'
                                  }
                                >
                                  {ind.targetMet ? 'Met' : 'Below Target'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailIndicator(ind)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            <History className="w-3.5 h-3.5" />
                            History ({def?.version || 1})
                          </button>
                          {canConfigureIndicators && (
                            <button
                              type="button"
                              onClick={() => openEditIndicatorModal(ind.indicatorId)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Configure Target
                            </button>
                          )}
                          {canCreatePlan && (
                            <button
                              type="button"
                              onClick={() =>
                                openCreatePlanFromSource({
                                  sourceType: 'Quality Indicator',
                                  indicator: ind,
                                })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-700 cursor-pointer whitespace-nowrap"
                            >
                              <TrendingUp className="w-3.5 h-3.5" />
                              Start PDSA
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 3: QUALITY AUDITS (Hidden for Accountant)
         =================================================================== */}
      {activeTab === 'audits' && canViewAudits && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search audit code, title, department, or auditor..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={auditTypeFilter}
                onChange={(e) => setAuditTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Audit Types</option>
                {QUALITY_AUDIT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <select
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Statuses</option>
                {[
                  'Planned',
                  'Checklist Ready',
                  'In Progress',
                  'Submitted for Review',
                  'Returned for Revision',
                  'Reviewed',
                  'Approved',
                  'Closed',
                ].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            {canCreateAnyAudit && (
              <button
                type="button"
                onClick={() => setIsCreateAuditOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.clinicalQualityIndicators.newAuditBtn}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {displayedAudits.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <p>No quality audits match your filters.</p>
                {canCreateAnyAudit && (
                  <button
                    type="button"
                    onClick={() => setIsCreateAuditOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-medium cursor-pointer"
                  >
                    Plan First Audit
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Audit</th>
                      <th className="px-4 py-2.5 font-medium">Type & Scope</th>
                      <th className="px-4 py-2.5 font-medium">Auditor / Reviewer</th>
                      <th className="px-4 py-2.5 font-medium text-right">Checklist %</th>
                      <th className="px-4 py-2.5 font-medium text-right">Findings</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedAudits.map((a) => (
                      <tr
                        key={a.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {a.title}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {a.auditCode} · {formatDate(a.scheduledDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          <div>{a.auditType}</div>
                          <div className="text-[11px] text-slate-500">
                            {branchNameMap.get(a.branchId) || a.branchId} · {a.department}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          <div>{a.auditorName}</div>
                          <div className="text-[11px] text-slate-500">
                            Rev: {a.reviewerName || 'Unassigned'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                          {a.checklistCompliancePct === null
                            ? 'Pending'
                            : `${a.checklistCompliancePct}%`}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {a.findings.length}
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1 font-medium">
                            {a.immutableClosed && (
                              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            )}
                            <span
                              className={
                                a.status === 'Closed'
                                  ? 'text-slate-700 dark:text-slate-300'
                                  : a.status === 'Approved'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : a.status === 'Submitted for Review'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : a.status === 'Returned for Revision'
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-teal-700 dark:text-teal-400'
                              }
                            >
                              {a.status}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openAuditDrawer(a)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {a.immutableClosed ? 'Inspect Archive' : 'Open Workflow'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          TAB 4: IMPROVEMENT PLANS (PDSA) (Hidden for Accountant)
         =================================================================== */}
      {activeTab === 'improvement' && canViewPlans && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                  placeholder="Search plan code, title, linked ref, or owner..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={planStageFilter}
                onChange={(e) => setPlanStageFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All PDSA Stages</option>
                {PDSA_STAGES.map((st) => (
                  <option key={st} value={st}>
                    Stage: {st}
                  </option>
                ))}
              </select>
              <select
                value={planStatusFilter}
                onChange={(e) => setPlanStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Statuses</option>
                {['Draft', 'Active', 'Verification Pending', 'On Hold', 'Closed'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={planOverdueOnly}
                  onChange={(e) => setPlanOverdueOnly(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700"
                />
                Overdue Only
              </label>
            </div>
            {canCreatePlan && (
              <button
                type="button"
                onClick={() => openCreatePlanFromSource({ sourceType: 'Quality Indicator' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.clinicalQualityIndicators.newPlanBtn}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {displayedPlans.length === 0 ? (
              <div className="p-8 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <p>No continuous improvement plans match your filters.</p>
                {canCreatePlan && (
                  <button
                    type="button"
                    onClick={() => openCreatePlanFromSource({ sourceType: 'Quality Indicator' })}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-medium cursor-pointer"
                  >
                    Create First PDSA Plan
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Plan & Link</th>
                      <th className="px-4 py-2.5 font-medium">Scope & Owner</th>
                      <th className="px-4 py-2.5 font-medium">PDSA Stage</th>
                      <th className="px-4 py-2.5 font-medium">Due Date</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedPlans.map((plan) => {
                      const overdue = isImprovementPlanOverdue(plan, todayYmd);
                      const dueSoon = isImprovementPlanDueSoon(plan, todayYmd, 7);
                      return (
                        <tr
                          key={plan.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {plan.title}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {plan.planCode} · v{plan.versionNumber} ·{' '}
                              {plan.linkedAuditCode || plan.linkedIndicatorCode || plan.sourceType}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            <div>
                              {branchNameMap.get(plan.branchId) || plan.branchId} · {plan.department}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Owner: {plan.responsibleName}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-teal-700 dark:text-teal-400">
                            {plan.pdsaStage}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            <div>{formatDate(plan.dueDate)}</div>
                            {overdue && (
                              <div className="text-[11px] font-sans font-medium text-rose-600 dark:text-rose-400">
                                Overdue
                              </div>
                            )}
                            {!overdue && dueSoon && (
                              <div className="text-[11px] font-sans font-medium text-amber-600 dark:text-amber-400">
                                Due Soon
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 font-medium">
                            <span
                              className={
                                plan.status === 'Closed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : plan.status === 'Verification Pending'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-800 dark:text-slate-200'
                              }
                            >
                              {plan.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openPlanDrawer(plan)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              Manage PDSA
                            </button>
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

      {/* ===================================================================
          TAB 5: REPORTS & EXPORTS (Zero PII, Role-Gated)
         =================================================================== */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <BarChart3 className="w-4 h-4 text-teal-600" />
                  Clinical Quality Indicator Report
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Aggregated indicator counts, numerators, denominators, clinic-defined targets, and target status for the selected filter window. Zero patient PII.
                </p>
              </div>
              {canActorExportQualityReport(actor, 'indicators') &&
              canPerform('clinicalQualityIndicators', 'export') ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleExportCsv('indicators')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.clinicalQualityIndicators.exportIndicatorsCsv}
                </button>
              ) : (
                <div className="text-xs text-slate-500">Export permission restricted</div>
              )}
            </div>

            {!isAccountant && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <ClipboardCheck className="w-4 h-4 text-teal-600" />
                    Quality Audit Summary Report
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Scrubbed audit register covering checklist compliance percentages, finding counts, CAPA requirements, and reviewer sign-off metadata.
                  </p>
                </div>
                {canActorExportQualityReport(actor, 'audits') &&
                canPerform('clinicalQualityIndicators', 'export') ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleExportCsv('audits')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t.clinicalQualityIndicators.exportAuditsCsv}
                  </button>
                ) : (
                  <div className="text-xs text-slate-500">Export permission restricted</div>
                )}
              </div>
            )}

            {!isAccountant && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FileSpreadsheet className="w-4 h-4 text-teal-600" />
                    PDSA Improvement Plan Report
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Continuous improvement cycles, current PDSA stages, due dates, overdue status, responsible owners, and verified closure outcomes.
                  </p>
                </div>
                {canActorExportQualityReport(actor, 'plans') &&
                canPerform('clinicalQualityIndicators', 'export') ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleExportCsv('plans')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t.clinicalQualityIndicators.exportPlansCsv}
                  </button>
                ) : (
                  <div className="text-xs text-slate-500">Export permission restricted</div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Export Governance & Privacy Scrubbing
            </div>
            <p>
              All exports exclude patient names, phone numbers, email addresses, patient codes, and private credentials. Zero-denominator metrics export explicitly as{' '}
              <span className="font-mono">{t.clinicalQualityIndicators.zeroDenominatorLabel}</span>.
            </p>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: CREATE CUSTOM INDICATOR (ADMIN ONLY)
         =================================================================== */}
      {isCreateIndicatorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Configure Custom Clinical Quality Indicator
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateIndicatorOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateIndicator} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Indicator Name *
                </label>
                <input
                  type="text"
                  required
                  value={createIndicatorForm.name}
                  onChange={(e) =>
                    setCreateIndicatorForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={createIndicatorForm.category}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({
                        ...prev,
                        category: e.target.value as ClinicalQualityIndicatorCategory,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {CQI_INDICATOR_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Clinic-Defined Target Value ({createIndicatorForm.unit}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={createIndicatorForm.unit === '%' ? '100' : undefined}
                    step="0.1"
                    required
                    value={createIndicatorForm.targetValue}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({ ...prev, targetValue: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={createIndicatorForm.description}
                  onChange={(e) =>
                    setCreateIndicatorForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Measurement Formula Definition *
                </label>
                <input
                  type="text"
                  required
                  value={createIndicatorForm.measurementDefinition}
                  onChange={(e) =>
                    setCreateIndicatorForm((prev) => ({
                      ...prev,
                      measurementDefinition: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Numerator Definition
                  </label>
                  <input
                    type="text"
                    value={createIndicatorForm.numeratorDefinition}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({
                        ...prev,
                        numeratorDefinition: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Denominator Definition
                  </label>
                  <input
                    type="text"
                    value={createIndicatorForm.denominatorDefinition}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({
                        ...prev,
                        denominatorDefinition: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Branch Scope
                  </label>
                  <select
                    value={createIndicatorForm.branchId}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({ ...prev, branchId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department Scope
                  </label>
                  <select
                    value={createIndicatorForm.department}
                    onChange={(e) =>
                      setCreateIndicatorForm((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="all">All Departments</option>
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Rationale (Clinic-Defined Notice)
                </label>
                <input
                  type="text"
                  value={createIndicatorForm.targetRationale}
                  onChange={(e) =>
                    setCreateIndicatorForm((prev) => ({
                      ...prev,
                      targetRationale: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateIndicatorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Save Indicator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: EDIT INDICATOR TARGET & DEFINITION (ADMIN ONLY)
         =================================================================== */}
      {editingIndicator && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Configure {editingIndicator.indicatorCode} Target & Definition
                </h2>
                <p className="text-[11px] text-slate-500">{editingIndicator.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingIndicator(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveIndicatorEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Clinic-Defined Target ({editingIndicator.unit}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={editingIndicator.unit === '%' ? '100' : undefined}
                    step="0.1"
                    required
                    value={editIndicatorForm.targetValue}
                    onChange={(e) =>
                      setEditIndicatorForm((prev) => ({ ...prev, targetValue: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIndicatorForm.active}
                      onChange={(e) =>
                        setEditIndicatorForm((prev) => ({ ...prev, active: e.target.checked }))
                      }
                    />
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Indicator Active
                    </span>
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Rationale *
                </label>
                <input
                  type="text"
                  required
                  value={editIndicatorForm.targetRationale}
                  onChange={(e) =>
                    setEditIndicatorForm((prev) => ({ ...prev, targetRationale: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Measurement Definition
                </label>
                <textarea
                  rows={2}
                  value={editIndicatorForm.measurementDefinition}
                  onChange={(e) =>
                    setEditIndicatorForm((prev) => ({
                      ...prev,
                      measurementDefinition: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Governance Reason for Change *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Quarterly clinic quality committee target calibration"
                  value={editIndicatorForm.reason}
                  onChange={(e) =>
                    setEditIndicatorForm((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingIndicator(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Save Revision (v{editingIndicator.version + 1})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: INDICATOR DETAILS & DEFINITION REVISION HISTORY
         =================================================================== */}
      {detailIndicator && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="font-mono text-[11px] text-slate-500">
                  {detailIndicator.indicatorCode} · {detailIndicator.category}
                </div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {detailIndicator.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailIndicator(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-slate-700 dark:text-slate-300">
              <p>{detailIndicator.description}</p>
              <div>
                <span className="font-semibold">Numerator:</span>{' '}
                {detailIndicator.numeratorDefinition} ({detailIndicator.numeratorCount})
              </div>
              <div>
                <span className="font-semibold">Denominator:</span>{' '}
                {detailIndicator.denominatorDefinition} ({detailIndicator.denominatorCount})
              </div>
              <div>
                <span className="font-semibold">Clinic-Defined Target Rationale:</span>{' '}
                {detailIndicator.targetRationale}
              </div>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Definition & Target Revision History
              </h3>
              {(() => {
                const def = clinicalQualityIndicatorDefs.find(
                  (d) => d.id === detailIndicator.indicatorId
                );
                if (!def || def.definitionHistory.length === 0) {
                  return (
                    <p className="text-slate-500">
                      Initial clinic baseline configuration (v1) — no target changes recorded yet.
                    </p>
                  );
                }
                return (
                  <div className="space-y-2">
                    {def.definitionHistory.map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                          <span>
                            {h.changedByName} ({h.changedByRole})
                          </span>
                          <span>{formatDateTime(h.changedAt)}</span>
                        </div>
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          Target: {h.previousTargetValue} -&gt; {h.newTargetValue} · {h.reason}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: PLAN QUALITY AUDIT
         =================================================================== */}
      {isCreateAuditOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Plan Structured Quality Audit
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateAuditOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAudit} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Audit Title *
                </label>
                <input
                  type="text"
                  required
                  value={createAuditForm.title}
                  onChange={(e) =>
                    setCreateAuditForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="e.g. Monthly OPD Clinical Documentation Audit"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Audit Type *
                  </label>
                  <select
                    value={createAuditForm.auditType}
                    onChange={(e) => {
                      const nextType = e.target.value as ClinicalQualityAuditType;
                      setCreateAuditForm((prev) => ({
                        ...prev,
                        auditType: nextType,
                        checklistItems: DEFAULT_CHECKLIST_TEMPLATES_BY_TYPE[nextType].map((i) => ({
                          section: i.section,
                          criterion: i.criterion,
                          guidance: i.guidance,
                          required: i.required,
                        })),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {allowedAuditTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Branch *
                  </label>
                  <select
                    value={createAuditForm.branchId}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, branchId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department *
                  </label>
                  <select
                    value={createAuditForm.department}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Scheduled Date
                  </label>
                  <input
                    type="date"
                    value={createAuditForm.scheduledDate}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, scheduledDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Period Start
                  </label>
                  <input
                    type="date"
                    value={createAuditForm.periodStart}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, periodStart: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Period End
                  </label>
                  <input
                    type="date"
                    value={createAuditForm.periodEnd}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, periodEnd: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Assigned Auditor
                  </label>
                  <select
                    value={createAuditForm.auditorUid}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, auditorUid: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {staff
                      .filter((s) => s.status !== 'Inactive' && s.role !== 'Accountant')
                      .map((s) => (
                        <option key={s.id} value={s.uid || s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Independent Reviewer (Admin / Doctor)
                  </label>
                  <select
                    value={createAuditForm.reviewerUid}
                    onChange={(e) =>
                      setCreateAuditForm((prev) => ({ ...prev, reviewerUid: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="">Assign later before submission</option>
                    {staff
                      .filter(
                        (s) =>
                          s.status !== 'Inactive' &&
                          (s.role === 'Admin' || s.role === 'Doctor') &&
                          (s.uid || s.id) !== createAuditForm.auditorUid
                      )
                      .map((s) => (
                        <option key={s.id} value={s.uid || s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Scope Summary *
                </label>
                <textarea
                  rows={2}
                  required
                  value={createAuditForm.scopeSummary}
                  onChange={(e) =>
                    setCreateAuditForm((prev) => ({ ...prev, scopeSummary: e.target.value }))
                  }
                  placeholder="Describe sampling scope without entering patient names, emails, or phone numbers..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Checklist Criteria ({createAuditForm.checklistItems.length})
                </label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  {createAuditForm.checklistItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-700 dark:text-slate-300">
                        {item.section}: {item.criterion}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCreateAuditForm((prev) => ({
                            ...prev,
                            checklistItems: prev.checklistItems.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-600 hover:underline text-[11px] shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={newAuditTemplateCriterion}
                    onChange={(e) => setNewAuditTemplateCriterion(e.target.value)}
                    placeholder="Add custom checklist criterion..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAuditTemplateCriterion.trim()) return;
                      setCreateAuditForm((prev) => ({
                        ...prev,
                        checklistItems: [
                          ...prev.checklistItems,
                          {
                            section: 'Custom Criterion',
                            criterion: newAuditTemplateCriterion.trim(),
                            guidance: '',
                            required: true,
                          },
                        ],
                      }));
                      setNewAuditTemplateCriterion('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium cursor-pointer"
                  >
                    Add Criterion
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Private Evidence Storage Keys (optional, zero PII/secrets)
                </label>
                <input
                  type="text"
                  value={createAuditForm.evidenceKeysText}
                  onChange={(e) =>
                    setCreateAuditForm((prev) => ({ ...prev, evidenceKeysText: e.target.value }))
                  }
                  placeholder="quality-audits/2026-12/sample_log.pdf"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateAuditOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Create Audit Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: QUALITY AUDIT EXECUTION & GOVERNANCE WORKFLOW
         =================================================================== */}
      {selectedAudit && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="space-y-1">
                <div className="font-mono text-[11px] text-slate-500">
                  {selectedAudit.auditCode} · {selectedAudit.auditType} ·{' '}
                  {branchNameMap.get(selectedAudit.branchId) || selectedAudit.branchId} ·{' '}
                  {selectedAudit.department}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {selectedAudit.title}
                </h2>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Auditor: {selectedAudit.auditorName} · Reviewer:{' '}
                  {selectedAudit.reviewerName || 'Pending assignment'} · Status:{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedAudit.status}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAuditId(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedAudit.immutableClosed && (
              <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-4 py-2.5 flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  Closed quality audit archive locked permanently ({formatDateTime(selectedAudit.closedAt || selectedAudit.updatedAt)}). No edits or resubmissions permitted.
                </span>
              </div>
            )}

            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold">Scope:</span> {selectedAudit.scopeSummary}
            </div>

            {/* Checklist Evaluation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Audit Checklist Evaluation
                </h3>
                <span className="font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-teal-400">
                  Compliance:{' '}
                  {draftAuditCompliance === null ? 'Pending / 0 scored' : `${draftAuditCompliance}%`}
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {draftChecklist.map((item, idx) => {
                  const canEdit =
                    canActorEditAuditRecord(actor, selectedAudit) &&
                    canPerform('clinicalQualityIndicators', 'edit');
                  return (
                    <div key={item.id} className="p-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {item.section} {item.required ? '(Required)' : '(Optional)'}
                          </div>
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {item.criterion}
                          </div>
                        </div>
                        <select
                          disabled={!canEdit}
                          value={item.response}
                          onChange={(e) => {
                            const val = e.target.value as AuditChecklistResponse;
                            setDraftChecklist((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, response: val } : c))
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs disabled:opacity-60"
                        >
                          {CHECKLIST_RESPONSES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={item.evidenceNote || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftChecklist((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, evidenceNote: val } : c))
                          );
                        }}
                        placeholder="Evidence observation note (no patient PII)..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs disabled:opacity-60"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Findings & CAPA / PDSA Linkage */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Audit Findings & CAPA / PDSA Links ({draftFindings.length})
              </h3>
              {draftFindings.length === 0 ? (
                <p className="text-slate-500">No findings recorded for this audit.</p>
              ) : (
                <div className="space-y-2">
                  {draftFindings.map((f, idx) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="font-mono text-[11px] text-slate-500">
                          {f.findingCode} · {f.severity} · {f.affectedProcess}
                          {f.requiresCorrectiveAction ? ' · CAPA/PDSA Required' : ''}
                        </div>
                        <div className="text-slate-900 dark:text-slate-100">{f.summary}</div>
                        <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                          {f.linkedCapaCode ? `Linked CAPA: ${f.linkedCapaCode} ` : ''}
                          {f.linkedImprovementPlanCode
                            ? `Linked PDSA: ${f.linkedImprovementPlanCode}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canCreatePlan && !f.linkedImprovementPlanId && (
                          <button
                            type="button"
                            onClick={() =>
                              openCreatePlanFromSource({
                                sourceType: 'Quality Audit Finding',
                                audit: selectedAudit,
                                finding: f,
                              })
                            }
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium hover:bg-slate-50 cursor-pointer"
                          >
                            Link PDSA Plan
                          </button>
                        )}
                        {canActorEditAuditRecord(actor, selectedAudit) && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftFindings((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-600 text-[11px] hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canActorEditAuditRecord(actor, selectedAudit) &&
                canPerform('clinicalQualityIndicators', 'edit') && (
                  <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
                    <div className="font-medium text-slate-700 dark:text-slate-300">
                      Add Finding
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newFindingForm.severity}
                        onChange={(e) =>
                          setNewFindingForm((prev) => ({
                            ...prev,
                            severity: e.target.value as AuditFindingSeverity,
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        {FINDING_SEVERITIES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={newFindingForm.affectedProcess}
                        onChange={(e) =>
                          setNewFindingForm((prev) => ({
                            ...prev,
                            affectedProcess: e.target.value,
                          }))
                        }
                        placeholder="Affected process (e.g. Lab Labeling)"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                      <select
                        value={newFindingForm.linkedCapaId}
                        onChange={(e) =>
                          setNewFindingForm((prev) => ({ ...prev, linkedCapaId: e.target.value }))
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="">Optional: Link Existing CAPA</option>
                        {availableCapas.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newFindingForm.summary}
                        onChange={(e) =>
                          setNewFindingForm((prev) => ({ ...prev, summary: e.target.value }))
                        }
                        placeholder="Finding summary (zero patient PII)..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                      <label className="inline-flex items-center gap-1.5 px-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newFindingForm.requiresCorrectiveAction}
                          onChange={(e) =>
                            setNewFindingForm((prev) => ({
                              ...prev,
                              requiresCorrectiveAction: e.target.checked,
                            }))
                          }
                        />
                        <span>Requires CAPA/PDSA</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleAddDraftFinding}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-medium cursor-pointer"
                      >
                        Add Finding
                      </button>
                    </div>
                  </div>
                )}
            </div>

            {/* Evidence Keys & Save Execution */}
            {canActorEditAuditRecord(actor, selectedAudit) &&
              canPerform('clinicalQualityIndicators', 'edit') && (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Private Evidence Storage Keys (zero PII/secrets)
                      </label>
                      <textarea
                        rows={2}
                        value={draftAuditEvidenceText}
                        onChange={(e) => setDraftAuditEvidenceText(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Execution / Submission Notes
                      </label>
                      <textarea
                        rows={2}
                        value={auditExecutionNotes}
                        onChange={(e) => setAuditExecutionNotes(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleSaveAuditExecution}
                      className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      Save Checklist & Findings
                    </button>

                    {selectedAudit.status !== 'Submitted for Review' &&
                      selectedAudit.status !== 'Reviewed' &&
                      selectedAudit.status !== 'Approved' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={auditSubmitReviewerUid}
                            onChange={(e) => setAuditSubmitReviewerUid(e.target.value)}
                            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          >
                            <option value="">Independent Reviewer (Any Admin/Doctor)</option>
                            {staff
                              .filter(
                                (s) =>
                                  s.status !== 'Inactive' &&
                                  (s.role === 'Admin' || s.role === 'Doctor') &&
                                  (s.uid || s.id) !== selectedAudit.auditorUid
                              )
                              .map((s) => (
                                <option key={s.id} value={s.uid || s.id}>
                                  {s.name} ({s.role})
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={handleSubmitAudit}
                            className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                          >
                            Submit for Independent Review
                          </button>
                        </div>
                      )}
                  </div>
                </div>
              )}

            {/* Independent Review / Approval / Closure Actions */}
            {selectedAudit.status === 'Submitted for Review' &&
              canActorReviewAudit(actor, selectedAudit) && (
                <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/20 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Independent Review Action (Separation of Duties Enforced)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={auditReviewDecision}
                      onChange={(e) =>
                        setAuditReviewDecision(
                          e.target.value as 'Reviewed' | 'Returned for Revision'
                        )
                      }
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="Reviewed">Mark Reviewed (Ready for Approval)</option>
                      <option value="Returned for Revision">Return for Revision</option>
                    </select>
                    <input
                      type="text"
                      value={auditReviewComments}
                      onChange={(e) => setAuditReviewComments(e.target.value)}
                      placeholder="Mandatory independent reviewer comments..."
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleReviewAudit}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium cursor-pointer disabled:opacity-50"
                  >
                    Record Review Decision
                  </button>
                </div>
              )}

            {selectedAudit.status === 'Reviewed' &&
              canActorApproveOrCloseAudit(actor, selectedAudit) &&
              canPerform('clinicalQualityIndicators', 'approve') && (
                <div className="p-4 rounded-lg border border-teal-200 dark:border-teal-900 bg-teal-50/50 dark:bg-teal-950/20 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Approve Quality Audit
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={auditApprovalNotes}
                      onChange={(e) => setAuditApprovalNotes(e.target.value)}
                      placeholder="Approval notes..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleApproveAudit}
                      className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                    >
                      Approve Audit
                    </button>
                  </div>
                </div>
              )}

            {selectedAudit.status === 'Approved' &&
              canActorApproveOrCloseAudit(actor, selectedAudit) &&
              canPerform('clinicalQualityIndicators', 'approve') && (
                <div className="p-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Close & Permanently Lock Audit Archive
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    All findings requiring corrective action must link to an active CAPA or PDSA plan before permanent closure.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={auditClosureNotes}
                      onChange={(e) => setAuditClosureNotes(e.target.value)}
                      placeholder="Final closure archive notes..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleCloseAudit}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      Close & Lock Immutable
                    </button>
                  </div>
                </div>
              )}

            {/* Append-Only Audit History */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Audit History ({selectedAudit.auditHistory.length})
              </h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {selectedAudit.auditHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {h.action}
                      </span>{' '}
                      · <span className="text-slate-600 dark:text-slate-400">{h.details}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 shrink-0">
                      {h.actorName} · {formatDateTime(h.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: CREATE PDSA IMPROVEMENT PLAN
         =================================================================== */}
      {isCreatePlanOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                New Continuous Improvement Plan (PDSA)
              </h2>
              <button
                type="button"
                onClick={() => setIsCreatePlanOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePlan} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Source Type *
                  </label>
                  <select
                    value={createPlanForm.sourceType}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({
                        ...prev,
                        sourceType: e.target.value as
                          | 'Quality Audit Finding'
                          | 'Quality Indicator'
                          | 'Combined',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="Quality Indicator">Quality Indicator</option>
                    <option value="Quality Audit Finding">Quality Audit Finding</option>
                    <option value="Combined">Combined (Audit + Indicator)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Branch *
                  </label>
                  <select
                    value={createPlanForm.branchId}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, branchId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department *
                  </label>
                  <select
                    value={createPlanForm.department}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {createPlanForm.sourceType !== 'Quality Indicator' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Linked Quality Audit *
                    </label>
                    <select
                      value={createPlanForm.linkedAuditId}
                      onChange={(e) =>
                        setCreatePlanForm((prev) => ({
                          ...prev,
                          linkedAuditId: e.target.value,
                          linkedFindingId: '',
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="">Select Audit...</option>
                      {clinicalQualityAudits.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.auditCode} · {a.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Linked Audit Finding
                    </label>
                    <select
                      value={createPlanForm.linkedFindingId}
                      onChange={(e) =>
                        setCreatePlanForm((prev) => ({ ...prev, linkedFindingId: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="">General Audit Follow-Up</option>
                      {(selectedPlanLinkedAudit?.findings || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.findingCode} ({f.severity}) · {f.summary.slice(0, 48)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {createPlanForm.sourceType !== 'Quality Audit Finding' && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Linked Quality Indicator *
                  </label>
                  <select
                    value={createPlanForm.linkedIndicatorId}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, linkedIndicatorId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {clinicalQualityIndicatorDefs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.indicatorCode} · {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Plan Title *
                </label>
                <input
                  type="text"
                  required
                  value={createPlanForm.title}
                  onChange={(e) =>
                    setCreatePlanForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Identified Opportunity *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={createPlanForm.identifiedOpportunity}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({
                        ...prev,
                        identifiedOpportunity: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Objective *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={createPlanForm.objective}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, objective: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Planned Action (Plan Stage) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={createPlanForm.plannedAction}
                  onChange={(e) =>
                    setCreatePlanForm((prev) => ({ ...prev, plannedAction: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Responsible Person *
                  </label>
                  <select
                    value={createPlanForm.responsibleUid}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, responsibleUid: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {staff
                      .filter((s) => s.status !== 'Inactive' && s.role !== 'Accountant')
                      .map((s) => (
                        <option key={s.id} value={s.uid || s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={createPlanForm.dueDate}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({ ...prev, dueDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Success Measurement *
                  </label>
                  <input
                    type="text"
                    required
                    value={createPlanForm.successMeasurement}
                    onChange={(e) =>
                      setCreatePlanForm((prev) => ({
                        ...prev,
                        successMeasurement: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatePlanOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Launch PDSA Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: PDSA PLAN DETAIL & CYCLE EXECUTION
         =================================================================== */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="space-y-1">
                <div className="font-mono text-[11px] text-slate-500">
                  {selectedPlan.planCode} · v{selectedPlan.versionNumber} ·{' '}
                  {selectedPlan.linkedAuditCode || selectedPlan.linkedIndicatorCode || selectedPlan.sourceType}
                </div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {selectedPlan.title}
                </h2>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {branchNameMap.get(selectedPlan.branchId) || selectedPlan.branchId} ·{' '}
                  {selectedPlan.department} · Owner: {selectedPlan.responsibleName} · Due{' '}
                  <span className="font-mono">{formatDate(selectedPlan.dueDate)}</span> · Status:{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedPlan.status}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canCreatePlan && selectedPlan.status !== 'Closed' && (
                  <button
                    type="button"
                    onClick={() => openAmendPlanModal(selectedPlan)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Amend Plan Version
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPlanId(null)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-slate-700 dark:text-slate-300">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <div className="font-semibold mb-1">Opportunity</div>
                <div>{selectedPlan.identifiedOpportunity}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <div className="font-semibold mb-1">Objective</div>
                <div>{selectedPlan.objective}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <div className="font-semibold mb-1">Success Measurement</div>
                <div>{selectedPlan.successMeasurement}</div>
              </div>
            </div>

            {/* PDSA Cycle Tracker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Plan-Do-Study-Act (PDSA) Cycle Progress
                </h3>
                <span className="text-[11px] text-slate-500">
                  Human-assessed transitions only (no automated clinical scoring)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {PDSA_STAGES.map((stage) => {
                  const key = stage.toLowerCase() as 'plan' | 'do' | 'study' | 'act';
                  const isCurrent = selectedPlan.pdsaStage === stage;
                  return (
                    <div
                      key={stage}
                      className={`p-3 rounded-lg border space-y-1 ${
                        isCurrent
                          ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {stage}
                        </span>
                        {isCurrent && (
                          <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {selectedPlan.pdsaNotes[key] || 'Pending stage assessment'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {canActorUpdateImprovementPlan(actor, selectedPlan) && (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex flex-col sm:flex-row gap-2">
                  <select
                    value={stageNextValue}
                    onChange={(e) => setStageNextValue(e.target.value as PdsaStage)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {PDSA_STAGES.map((st) => (
                      <option key={st} value={st}>
                        Transition to: {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={stageAssessmentNotes}
                    onChange={(e) => setStageAssessmentNotes(e.target.value)}
                    placeholder="Mandatory human assessment notes for stage update..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleAdvancePdsa}
                    className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Update Stage
                  </button>
                </div>
              )}
            </div>

            {/* Progress Log */}
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                Progress Tracking & Evidence ({selectedPlan.progressUpdates.length})
              </h3>
              {canActorUpdateImprovementPlan(actor, selectedPlan) && (
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={progressPctInput}
                    onChange={(e) => setProgressPctInput(e.target.value)}
                    placeholder="%"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <input
                    type="text"
                    value={progressSummaryInput}
                    onChange={(e) => setProgressSummaryInput(e.target.value)}
                    placeholder="Progress update summary..."
                    className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={progressEvidenceInput}
                    onChange={(e) => setProgressEvidenceInput(e.target.value)}
                    placeholder="Private storage key (optional)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handleLogProgress}
                    className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-medium cursor-pointer disabled:opacity-50"
                  >
                    Log Progress
                  </button>
                </div>
              )}
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {selectedPlan.progressUpdates.map((upd) => (
                  <div
                    key={upd.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        {upd.progressPct}% ({upd.pdsaStage})
                      </span>{' '}
                      · <span>{upd.summary}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 shrink-0">
                      {upd.recordedByName} · {formatDateTime(upd.recordedAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Verify & Close Section (Admin/Doctor) */}
            {selectedPlan.status !== 'Closed' &&
              canActorVerifyOrCloseImprovementPlan(actor, selectedPlan) &&
              canPerform('clinicalQualityIndicators', 'approve') && (
                <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Verify Improvement & Close Plan (Admin / Doctor)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={verifyDecision}
                      onChange={(e) =>
                        setVerifyDecision(e.target.value as ImprovementClosureDecision)
                      }
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {CLOSURE_DECISIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={verifyNotes}
                      onChange={(e) => setVerifyNotes(e.target.value)}
                      placeholder="Mandatory verification notes..."
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={verifyEvidenceText}
                      onChange={(e) => setVerifyEvidenceText(e.target.value)}
                      placeholder="Verification evidence storage keys (optional, comma-separated)"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleVerifyClosePlan}
                      className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer disabled:opacity-50"
                    >
                      Verify & Close Plan
                    </button>
                  </div>
                </div>
              )}

            {/* Version History & Audit History */}
            {selectedPlan.versionHistory.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Plan Revision History ({selectedPlan.versionHistory.length})
                </h3>
                {selectedPlan.versionHistory.map((vh) => (
                  <div
                    key={vh.versionNumber}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50"
                  >
                    <div className="font-mono text-[11px] text-slate-500">
                      Superseded v{vh.versionNumber} · {vh.amendedByName} ·{' '}
                      {formatDateTime(vh.amendedAt)}
                    </div>
                    <div className="text-slate-800 dark:text-slate-200">
                      Reason: {vh.amendmentReason} (Prior due {vh.snapshot.dueDate})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL: AMEND PDSA PLAN VERSION
         =================================================================== */}
      {isAmendPlanOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Amend {selectedPlan.planCode} (Creates v{selectedPlan.versionNumber + 1})
              </h2>
              <button
                type="button"
                onClick={() => setIsAmendPlanOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitAmendPlan} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Amendment Reason *
                </label>
                <input
                  type="text"
                  required
                  value={amendPlanForm.amendmentReason}
                  onChange={(e) =>
                    setAmendPlanForm((prev) => ({ ...prev, amendmentReason: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Planned Action
                </label>
                <textarea
                  rows={2}
                  value={amendPlanForm.plannedAction}
                  onChange={(e) =>
                    setAmendPlanForm((prev) => ({ ...prev, plannedAction: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={amendPlanForm.dueDate}
                    onChange={(e) =>
                      setAmendPlanForm((prev) => ({ ...prev, dueDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Success Measurement
                  </label>
                  <input
                    type="text"
                    value={amendPlanForm.successMeasurement}
                    onChange={(e) =>
                      setAmendPlanForm((prev) => ({
                        ...prev,
                        successMeasurement: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAmendPlanOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 cursor-pointer disabled:opacity-50"
                >
                  Save Revision v{selectedPlan.versionNumber + 1}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
