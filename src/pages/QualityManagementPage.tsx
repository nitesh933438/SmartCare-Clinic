import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  QualityCapaLinkedType,
  QualityIndicatorCategory,
  QualityIndicatorComputedMetricKey,
  QualityIndicatorMeasurementMethod,
  QualityImprovementProjectStatus,
  QualityReportingPeriodType,
  QualityTargetDirection,
  RcaFishboneCategories,
  SafetyInvestigationCase,
  SafetyInvestigationCategory,
  SafetyInvestigationSeverity,
  SafetyInvestigationSourceModule,
} from '../types/clinic';
import {
  QUALITY_COMPUTED_METRICS,
  QUALITY_INDICATOR_CATEGORIES,
  QUALITY_NO_AUTO_LIABILITY_NOTICE,
  QUALITY_NON_ACCREDITATION_DISCLAIMER,
  SAFETY_INVESTIGATION_CATEGORIES,
  SAFETY_INVESTIGATION_SEVERITIES,
  canRoleAuthorRca,
  canRoleConfigureQualityIndicators,
  canRoleCreateOrAssignCapa,
  canRoleCreateOrAssignInvestigation,
  canRoleManageQips,
  canRoleManageReviews,
  canRoleRecordManualIndicatorResult,
  canRoleReviewQip,
  canRoleReviewRcaDecision,
  canRoleUpdateCapaProgress,
  canRoleVerifyCapa,
  canRoleViewConfidentialInvestigation,
  canRoleViewManagementReviews,
  canRoleViewQualityFinancialSummary,
  isCapaOverdue,
  isInvestigationOverdue,
} from '../lib/qualityManagement';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileText,
  FolderKanban,
  GitBranch,
  History,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';

type QualityTab =
  | 'dashboard'
  | 'indicators'
  | 'investigations'
  | 'capas'
  | 'projects'
  | 'reviews';

function formatRupeesFromPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const QualityManagementPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const isHi = language === 'hi';
  const {
    branches,
    activeBranchId,
    staff,
    isSyncing,
    patientComplaints,
    qualityIndicators,
    qualityIndicatorResults,
    safetyInvestigations,
    qualityCapaPlans,
    qualityProjects,
    qualityManagementReviews,
    createQualityIndicator,
    updateQualityIndicator,
    computeAndSnapshotQualityIndicator,
    recordManualQualityIndicatorResult,
    getLinkableIncidentsForQuality,
    openSafetyInvestigation,
    submitRcaVersion,
    reviewInvestigationRca,
    closeSafetyInvestigation,
    createQualityCapa,
    updateQualityCapaProgress,
    verifyOrRejectQualityCapa,
    escalateQualityCapa,
    createQualityImprovementProject,
    recordQipReview,
    createQualityManagementReview,
    updateOrFinalizeManagementReview,
    getQualityDashboardMetrics,
  } = useData();

  const role = currentUser?.role;
  const uid = currentUser?.uid || currentUser?.id || '';

  const [activeTab, setActiveTab] = useState<QualityTab>('dashboard');
  const [branchFilter, setBranchFilter] = useState<string>(activeBranchId || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // Branch access list
  const accessibleBranches = useMemo(
    () =>
      branches.filter(
        (b) =>
          b.active &&
          canStaffAccessBranch(
            {
              role: role || 'Receptionist',
              branchId: currentUser?.branchId,
              branchIds: currentUser?.branchIds,
            },
            b.id
          )
      ),
    [branches, role, currentUser?.branchId, currentUser?.branchIds]
  );

  const defaultBranchId =
    branchFilter !== 'ALL' ? branchFilter : accessibleBranches[0]?.id || 'branch-main';

  const matchesBranchScope = (itemBranchId: string): boolean => {
    if (branchFilter === 'ALL') {
      return (
        itemBranchId === 'ALL' ||
        canStaffAccessBranch(
          {
            role: role || 'Receptionist',
            branchId: currentUser?.branchId,
            branchIds: currentUser?.branchIds,
          },
          itemBranchId
        )
      );
    }
    return itemBranchId === 'ALL' || itemBranchId === branchFilter;
  };

  const todayIso = new Date().toISOString().split('T')[0];
  const currentMonthPeriod = todayIso.slice(0, 7);

  const metrics = useMemo(
    () =>
      getQualityDashboardMetrics({
        branchScope: branchFilter,
        referenceDate: todayIso,
      }),
    [getQualityDashboardMetrics, branchFilter, todayIso]
  );

  const canConfigureIndicators = canRoleConfigureQualityIndicators(role);
  const canRecordManual = canRoleRecordManualIndicatorResult(role);
  const canCreateInvestigation = canRoleCreateOrAssignInvestigation(role);
  const canReviewRca = canRoleReviewRcaDecision(role);
  const canViewConfidential = canRoleViewConfidentialInvestigation(role);
  const canCreateCapa = canRoleCreateOrAssignCapa(role);
  const canManageQips = canRoleManageQips(role);
  const canManageReviews = canRoleManageReviews(role);
  const canViewReviews = canRoleViewManagementReviews(role);
  const canViewExpenses = canRoleViewQualityFinancialSummary(role);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setFeedbackMsg({ type, text });
  };

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setSubmitting(true);
    setFeedbackMsg(null);
    try {
      await fn();
      showNotice('success', successMessage);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Unable to complete action.');
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------------------
  // Tab 2 State: Quality Indicators
  // -------------------------------------------------------------------------
  const [showNewIndicatorForm, setShowNewIndicatorForm] = useState(false);
  const [indName, setIndName] = useState('');
  const [indDesc, setIndDesc] = useState('');
  const [indBranch, setIndBranch] = useState(defaultBranchId);
  const [indCategory, setIndCategory] = useState<QualityIndicatorCategory>('Operational Flow');
  const [indMethod, setIndMethod] = useState<QualityIndicatorMeasurementMethod>('Computed');
  const [indMetricKey, setIndMetricKey] = useState<QualityIndicatorComputedMetricKey>(
    'appointment_wait_minutes'
  );
  const [indUnit, setIndUnit] = useState('min');
  const [indTarget, setIndTarget] = useState('20');
  const [indDir, setIndDir] = useState<QualityTargetDirection>('at_most');
  const [indPeriodType, setIndPeriodType] = useState<QualityReportingPeriodType>('Monthly');

  const [snapshotPeriod, setSnapshotPeriod] = useState(currentMonthPeriod);
  const [manualEntryIndicatorId, setManualEntryIndicatorId] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState('');
  const [manualSampleSize, setManualSampleSize] = useState('10');
  const [manualNotes, setManualNotes] = useState('');

  // -------------------------------------------------------------------------
  // Tab 3 State: Investigations & Root Cause Analysis
  // -------------------------------------------------------------------------
  const [showNewInvestigation, setShowNewInvestigation] = useState(false);
  const [invSourceModule, setInvSourceModule] =
    useState<SafetyInvestigationSourceModule>('infectionControl');
  const [invSourceRecordId, setInvSourceRecordId] = useState('');
  const [invCategory, setInvCategory] = useState<SafetyInvestigationCategory>(
    'Infection Prevention & Cleaning Breach'
  );
  const [invSeverity, setInvSeverity] = useState<SafetyInvestigationSeverity>('Medium');
  const [invBranch, setInvBranch] = useState(defaultBranchId);
  const [invTitle, setInvTitle] = useState('');
  const [invSummary, setInvSummary] = useState('');
  const [invRestrictedNote, setInvRestrictedNote] = useState('');
  const [invOwnerStaffId, setInvOwnerStaffId] = useState(
    staff.find((s) => s.role !== 'Accountant')?.id || ''
  );
  const [invIncidentDate, setInvIncidentDate] = useState(todayIso);
  const [invDueDate, setInvDueDate] = useState(todayIso);

  const [selectedInvestigationId, setSelectedInvestigationId] = useState<string | null>(
    safetyInvestigations[0]?.id || null
  );
  const [rcaMethodology, setRcaMethodology] = useState<'Five Whys' | 'Fishbone' | 'Combined'>(
    'Combined'
  );
  const [why1Q, setWhy1Q] = useState('Why did the operational variance occur?');
  const [why1A, setWhy1A] = useState('');
  const [why2Q, setWhy2Q] = useState('Why did the existing check miss it?');
  const [why2A, setWhy2A] = useState('');
  const [why3Q, setWhy3Q] = useState('What systemic process gap allowed it?');
  const [why3A, setWhy3A] = useState('');
  const [fbPeople, setFbPeople] = useState('');
  const [fbProcess, setFbProcess] = useState('');
  const [fbEquipment, setFbEquipment] = useState('');
  const [fbEnvironment, setFbEnvironment] = useState('');
  const [fbMaterials, setFbMaterials] = useState('');
  const [fbManagement, setFbManagement] = useState('');
  const [contribFactors, setContribFactors] = useState('');
  const [rcaFindings, setRcaFindings] = useState('');
  const [rcaConclusions, setRcaConclusions] = useState('');
  const [rcaEvidenceKey, setRcaEvidenceKey] = useState('');
  const [rcaDecisionComment, setRcaDecisionComment] = useState('');
  const [invClosureSummary, setInvClosureSummary] = useState('');

  // -------------------------------------------------------------------------
  // Tab 4 State: CAPA Tracking
  // -------------------------------------------------------------------------
  const [showNewCapa, setShowNewCapa] = useState(false);
  const [capaLinkedType, setCapaLinkedType] = useState<QualityCapaLinkedType>('Investigation');
  const [capaLinkedId, setCapaLinkedId] = useState(safetyInvestigations[0]?.id || '');
  const [capaBranch, setCapaBranch] = useState(defaultBranchId);
  const [capaDept, setCapaDept] = useState('OPD Operations');
  const [capaTitle, setCapaTitle] = useState('');
  const [capaDesc, setCapaDesc] = useState('');
  const [capaCriteria, setCapaCriteria] = useState('');
  const [capaPriority, setCapaPriority] = useState<SafetyInvestigationSeverity>('Medium');
  const [capaAssigneeId, setCapaAssigneeId] = useState(
    staff.find((s) => s.role !== 'Accountant')?.id || ''
  );
  const [capaTargetDate, setCapaTargetDate] = useState(todayIso);
  const [capaNoteById, setCapaNoteById] = useState<Record<string, string>>({});
  const [capaEvidenceById, setCapaEvidenceById] = useState<Record<string, string>>({});
  const [capaStatusFilter, setCapaStatusFilter] = useState<'ALL' | 'OVERDUE' | 'PENDING_VERIFY'>(
    'ALL'
  );

  // -------------------------------------------------------------------------
  // Tab 5 State: Quality Improvement Projects
  // -------------------------------------------------------------------------
  const [showNewQip, setShowNewQip] = useState(false);
  const [qipBranch, setQipBranch] = useState(defaultBranchId);
  const [qipTitle, setQipTitle] = useState('');
  const [qipObjective, setQipObjective] = useState('');
  const [qipIndicatorId, setQipIndicatorId] = useState(qualityIndicators[0]?.id || '');
  const [qipComplaintIds, setQipComplaintIds] = useState<string[]>([]);
  const [qipBaseline, setQipBaseline] = useState('25');
  const [qipTarget, setQipTarget] = useState('15');
  const [qipUnit, setQipUnit] = useState('min');
  const [qipOwnerId, setQipOwnerId] = useState(staff[0]?.id || '');
  const [qipStartDate, setQipStartDate] = useState(todayIso);
  const [qipTargetDate, setQipTargetDate] = useState(todayIso);
  const [qipNextReviewDate, setQipNextReviewDate] = useState(todayIso);
  const [qipMilestone1, setQipMilestone1] = useState('');

  const [reviewQipId, setReviewQipId] = useState<string | null>(null);
  const [qipReviewPct, setQipReviewPct] = useState('50');
  const [qipReviewOutcomeVal, setQipReviewOutcomeVal] = useState('');
  const [qipReviewSummary, setQipReviewSummary] = useState('');
  const [qipReviewStatus, setQipReviewStatus] =
    useState<QualityImprovementProjectStatus>('Active');
  const [qipReviewMilestoneId, setQipReviewMilestoneId] = useState('');

  // -------------------------------------------------------------------------
  // Tab 6 State: Management Reviews
  // -------------------------------------------------------------------------
  const [showNewReview, setShowNewReview] = useState(false);
  const [mrevBranch, setMrevBranch] = useState(defaultBranchId);
  const [mrevDate, setMrevDate] = useState(todayIso);
  const [mrevTitle, setMrevTitle] = useState('');
  const [mrevFindings, setMrevFindings] = useState('');
  const [mrevDecisions, setMrevDecisions] = useState('');
  const [mrevParticipantIds, setMrevParticipantIds] = useState<string[]>(
    staff.slice(0, 2).map((s) => s.id)
  );
  const [reviseReviewId, setReviseReviewId] = useState<string | null>(null);
  const [reviseFindings, setReviseFindings] = useState('');
  const [reviseDecisions, setReviseDecisions] = useState('');
  const [reviseChangeNote, setReviseChangeNote] = useState('');

  // Filtered Views
  const filteredIndicators = useMemo(
    () =>
      qualityIndicators.filter(
        (ind) =>
          matchesBranchScope(ind.branchId) &&
          (!searchQuery.trim() ||
            ind.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            ind.indicatorCode.toLowerCase().includes(searchQuery.toLowerCase()))
      ),
    [qualityIndicators, branchFilter, searchQuery]
  );

  const filteredSnapshots = useMemo(
    () =>
      qualityIndicatorResults
        .filter(
          (r) =>
            matchesBranchScope(r.branchId) &&
            (!searchQuery.trim() ||
              r.indicatorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
              r.indicatorCode.toLowerCase().includes(searchQuery.toLowerCase()))
        )
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [qualityIndicatorResults, branchFilter, searchQuery]
  );

  const filteredInvestigations = useMemo(() => {
    if (role === 'Accountant') return [];
    return safetyInvestigations.filter(
      (inv) =>
        matchesBranchScope(inv.branchId) &&
        (!searchQuery.trim() ||
          inv.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          inv.investigationCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (inv.sourceReferenceCode || '').toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [safetyInvestigations, role, branchFilter, searchQuery]);

  const selectedInvestigation: SafetyInvestigationCase | undefined = useMemo(
    () =>
      filteredInvestigations.find((i) => i.id === selectedInvestigationId) ||
      filteredInvestigations[0],
    [filteredInvestigations, selectedInvestigationId]
  );

  const linkableIncidents = useMemo(
    () => getLinkableIncidentsForQuality(invBranch),
    [getLinkableIncidentsForQuality, invBranch]
  );

  const filteredCapas = useMemo(() => {
    return qualityCapaPlans.filter((c) => {
      if (!matchesBranchScope(c.branchId)) return false;
      if (capaStatusFilter === 'OVERDUE' && !isCapaOverdue(c, todayIso)) return false;
      if (capaStatusFilter === 'PENDING_VERIFY' && c.status !== 'Completed') return false;
      if (
        searchQuery.trim() &&
        !c.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !c.capaCode.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !c.linkedCode.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [qualityCapaPlans, branchFilter, capaStatusFilter, searchQuery, todayIso]);

  const filteredProjects = useMemo(
    () =>
      qualityProjects.filter(
        (p) =>
          matchesBranchScope(p.branchId) &&
          (!searchQuery.trim() ||
            p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.projectCode.toLowerCase().includes(searchQuery.toLowerCase()))
      ),
    [qualityProjects, branchFilter, searchQuery]
  );

  const filteredReviews = useMemo(
    () =>
      qualityManagementReviews.filter(
        (r) =>
          matchesBranchScope(r.branchId) &&
          (!searchQuery.trim() ||
            r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            r.reviewCode.toLowerCase().includes(searchQuery.toLowerCase()))
      ),
    [qualityManagementReviews, branchFilter, searchQuery]
  );

  const nonPiiComplaintsForLinking = useMemo(
    () =>
      patientComplaints
        .filter((c) => matchesBranchScope(c.branchId))
        .map((c) => ({
          id: c.id,
          complaintNumber: c.complaintNumber,
          categoryName: c.categoryName,
          status: c.status,
          branchId: c.branchId,
        })),
    [patientComplaints, branchFilter]
  );

  const getBranchName = (bid: string) => {
    if (bid === 'ALL') return isHi ? 'सभी शाखाएं (Clinic-Wide)' : 'All Branches (Clinic-Wide)';
    return branches.find((b) => b.id === bid)?.name || bid;
  };

  if (!role) {
    return (
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-600 dark:text-slate-300">
        {isHi ? 'प्रमाणीकरण आवश्यक है।' : 'Staff authentication is required to access Quality Management.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Global Branch Filter */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isHi
                ? 'क्लिनिक गुणवत्ता प्रबंधन और सुरक्षा जांच (Phase 64)'
                : 'Clinic Quality Management & Safety Investigation'}
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isHi
              ? 'शाखा-स्तरीय गुणवत्ता संकेतक, घटना मूल कारण विश्लेषण (RCA), स्वतंत्र CAPA सत्यापन, सुधार परियोजनाएं एवं प्रबंधन समीक्षाएं।'
              : 'Branch-scoped operational quality indicators, human-authored Root Cause Analysis (RCA), independent CAPA verification, improvement projects, and periodic management reviews.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHi ? 'कोड या शीर्षक खोजें...' : 'Search code or title...'}
              className="pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500 w-52"
            />
          </div>

          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-500" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="ALL">
                {isHi ? 'सभी अधिकृत शाखाएं' : 'All Authorized Branches'}
              </option>
              {accessibleBranches.map((br) => (
                <option key={br.id} value={br.id}>
                  {br.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Explicit Operational Disclaimers (Non-Accreditation + Non-Liability) */}
      <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
        <div className="space-y-0.5">
          <p>{QUALITY_NON_ACCREDITATION_DISCLAIMER}</p>
          <p className="text-slate-500 dark:text-slate-400">{QUALITY_NO_AUTO_LIABILITY_NOTICE}</p>
        </div>
      </div>

      {/* Loading / Action Notification */}
      {isSyncing && (
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
          <span>{isHi ? 'डेटा सिंक हो रहा है...' : 'Syncing clinic quality records...'}</span>
        </div>
      )}

      {feedbackMsg && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
            feedbackMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedbackMsg.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="p-1 hover:opacity-75"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
        {(
          [
            {
              id: 'dashboard',
              label: isHi ? 'सारांश एवं रुझान' : 'Overview & Trends',
              icon: TrendingUp,
            },
            {
              id: 'indicators',
              label: isHi ? 'गुणवत्ता संकेतक' : 'Quality Indicators',
              icon: ClipboardList,
            },
            {
              id: 'investigations',
              label: isHi ? 'घटना जांच एवं RCA' : 'Investigations & RCA',
              icon: GitBranch,
            },
            {
              id: 'capas',
              label: isHi ? 'CAPA कार्य योजना' : 'CAPA Tracking',
              icon: ShieldAlert,
            },
            {
              id: 'projects',
              label: isHi ? 'सुधार परियोजनाएं (QIP)' : 'Improvement Projects',
              icon: FolderKanban,
            },
            {
              id: 'reviews',
              label: isHi ? 'प्रबंधन समीक्षा' : 'Management Reviews',
              icon: Users,
            },
          ] as Array<{ id: QualityTab; label: string; icon: React.ElementType }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: OVERVIEW & BRANCH TRENDS                                     */}
      {/* =================================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'गुणवत्ता संकेतक लक्ष्य' : 'Quality Indicators'}
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  {metrics.latestIndicatorsMeetingTargetCount}/
                  {metrics.totalActiveIndicatorsCount}
                </span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400">
                  {isHi ? 'लक्ष्य पूर्ण' : 'meeting target'}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.latestIndicatorsMissingTargetCount} {isHi ? 'लक्ष्य से नीचे' : 'below target'}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'सक्रिय घटना जांच' : 'Open Investigations'}
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  {role === 'Accountant' ? '—' : metrics.openInvestigationsCount}
                </span>
                <span className="text-xs text-amber-700 dark:text-amber-400">
                  {role === 'Accountant'
                    ? isHi
                      ? 'भूमिका-प्रतिबंधित'
                      : 'Restricted role'
                    : `${metrics.overdueInvestigationsCount} overdue`}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {role === 'Accountant'
                  ? 'Clinical investigation summaries masked'
                  : `${metrics.criticalOrHighOpenInvestigationsCount} high / critical priority`}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'CAPA कार्य स्थिति' : 'CAPA Governance'}
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  {metrics.verifiedCapasCount}
                </span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400">
                  {isHi ? 'स्वतंत्र सत्यापित' : 'independently verified'}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.overdueCapasCount} overdue ·{' '}
                {metrics.completedAwaitingVerificationCapasCount} awaiting verification
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'सुधार परियोजनाएं एवं समीक्षाएं' : 'QIPs & Reviews'}
              </div>
              <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  {metrics.activeProjectsCount}
                </span>
                <span className="text-xs text-teal-700 dark:text-teal-400">
                  {isHi ? 'सक्रिय QIP' : 'active projects'}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.finalizedManagementReviewsCount} finalized management reviews
              </div>
            </div>
          </div>

          {canViewExpenses && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                <IndianRupee className="w-4 h-4 text-teal-600" />
                <span>
                  {isHi
                    ? 'गुणवत्ता सुधार एवं सुधारात्मक व्यय सारांश (Admin / Accountant)'
                    : 'Operational Quality, CAPA & QIP Expense Summary (Admin / Accountant Only)'}
                </span>
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {formatRupeesFromPaise(metrics.totalQualityExpensePaise)}
              </div>
            </div>
          )}

          {/* Branch Trend Summary */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {isHi ? 'शाखा-वार गुणवत्ता एवं सुरक्षा रुझान' : 'Branch-Wise Quality & Safety Trends'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Branch</th>
                    <th className="px-5 py-3 font-medium">Indicator Target Adherence</th>
                    <th className="px-5 py-3 font-medium">Open Investigations</th>
                    <th className="px-5 py-3 font-medium">Overdue CAPAs</th>
                    <th className="px-5 py-3 font-medium">Verified CAPAs</th>
                    <th className="px-5 py-3 font-medium">Active QIPs</th>
                    <th className="px-5 py-3 font-medium">Open Complaints</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {metrics.branchTrends.map((bt) => (
                    <tr key={bt.branchId}>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        {bt.branchName}
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {bt.indicatorsMeetingTargetPct}%
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {role === 'Accountant' ? '—' : bt.openInvestigationsCount}
                      </td>
                      <td
                        className={`px-5 py-3 font-medium ${
                          bt.overdueCapasCount > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {bt.overdueCapasCount}
                      </td>
                      <td className="px-5 py-3 text-emerald-700 dark:text-emerald-400">
                        {bt.verifiedCapasCount}
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {bt.activeQipsCount}
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {bt.openComplaintsCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Integrated Phase 42 Zero-PII Patient Complaint & Feedback Aggregates */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isHi
                    ? 'मरीज़ फीडबैक एवं शिकायत सारांश (शून्य PII एकत्रीकरण)'
                    : 'Patient Feedback & Complaint Trends (Zero-PII Integrated Aggregate)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Reuses Phase 42 Service Quality records without exposing patient identifiers or private investigation notes.
                </p>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {metrics.complaintTrends.totalFeedbackCount} feedback · Avg rating{' '}
                {metrics.complaintTrends.averageFeedbackRating}/5 · Avg resolution{' '}
                {metrics.complaintTrends.avgResolutionHours} hrs
              </div>
            </div>

            {metrics.complaintTrends.categoryBreakdown.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
                No patient complaint trends recorded in the selected branch scope.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3 font-medium">Category</th>
                      <th className="px-5 py-3 font-medium">Total</th>
                      <th className="px-5 py-3 font-medium">Open</th>
                      <th className="px-5 py-3 font-medium">Resolved / Closed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {metrics.complaintTrends.categoryBreakdown.map((row) => (
                      <tr key={row.categoryName}>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                          {row.categoryName}
                        </td>
                        <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                          {row.totalCount}
                        </td>
                        <td className="px-5 py-3 text-amber-700 dark:text-amber-400">
                          {row.openCount}
                        </td>
                        <td className="px-5 py-3 text-emerald-700 dark:text-emerald-400">
                          {row.resolvedCount}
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

      {/* =================================================================== */}
      {/* TAB 2: QUALITY INDICATORS (MEASURED VS MANUAL + SNAPSHOTS)          */}
      {/* =================================================================== */}
      {activeTab === 'indicators' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Configured Quality Indicators
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Computed metrics pull directly from live clinic records (`Measured`). Manual metrics require human audit entry (`Manual`).
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={snapshotPeriod}
                onChange={(e) => setSnapshotPeriod(e.target.value)}
                placeholder="YYYY-MM"
                className="px-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg w-28 tabular-nums"
                aria-label="Reporting period"
              />
              {canConfigureIndicators && (
                <button
                  type="button"
                  onClick={() => setShowNewIndicatorForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90"
                >
                  <Plus className="w-4 h-4" />
                  <span>Configure Indicator</span>
                </button>
              )}
            </div>
          </div>

          {showNewIndicatorForm && canConfigureIndicators && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await createQualityIndicator({
                    branchId: indBranch,
                    name: indName,
                    description: indDesc,
                    category: indCategory,
                    measurementMethod: indMethod,
                    computedMetricKey: indMethod === 'Computed' ? indMetricKey : undefined,
                    unit: indUnit,
                    targetValue: Number(indTarget),
                    targetDirection: indDir,
                    reportingPeriodType: indPeriodType,
                  });
                  setIndName('');
                  setIndDesc('');
                  setShowNewIndicatorForm(false);
                }, 'Quality indicator configured.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Indicator Name *
                  </label>
                  <input
                    required
                    value={indName}
                    onChange={(e) => setIndName(e.target.value)}
                    placeholder="e.g. Lab Turnaround Time Compliance"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Scope Branch *
                  </label>
                  <select
                    value={indBranch}
                    onChange={(e) => setIndBranch(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="ALL">All Branches (Clinic-Wide)</option>
                    {accessibleBranches.map((br) => (
                      <option key={br.id} value={br.id}>
                        {br.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={indCategory}
                    onChange={(e) => setIndCategory(e.target.value as QualityIndicatorCategory)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {QUALITY_INDICATOR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Measurement Method
                  </label>
                  <select
                    value={indMethod}
                    onChange={(e) =>
                      setIndMethod(e.target.value as QualityIndicatorMeasurementMethod)
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Computed">Computed (Live Clinic Data)</option>
                    <option value="Manual">Manual Audit Entry</option>
                  </select>
                </div>

                {indMethod === 'Computed' && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Live Operational Source
                    </label>
                    <select
                      value={indMetricKey}
                      onChange={(e) => {
                        const key = e.target.value as QualityIndicatorComputedMetricKey;
                        setIndMetricKey(key);
                        const meta = QUALITY_COMPUTED_METRICS.find((m) => m.key === key);
                        if (meta) {
                          setIndUnit(meta.defaultUnit);
                          setIndDir(meta.defaultDirection);
                          setIndCategory(meta.category);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {QUALITY_COMPUTED_METRICS.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Reporting Cadence
                  </label>
                  <select
                    value={indPeriodType}
                    onChange={(e) => setIndPeriodType(e.target.value as QualityReportingPeriodType)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Target Threshold *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={indTarget}
                    onChange={(e) => setIndTarget(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Target Rule
                  </label>
                  <select
                    value={indDir}
                    onChange={(e) => setIndDir(e.target.value as QualityTargetDirection)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="at_least">At Least (&ge; target)</option>
                    <option value="at_most">At Most (&le; target)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Unit
                  </label>
                  <input
                    required
                    value={indUnit}
                    onChange={(e) => setIndUnit(e.target.value)}
                    placeholder="%, min, hrs"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={2}
                  value={indDesc}
                  onChange={(e) => setIndDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewIndicatorForm(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium disabled:opacity-50"
                >
                  Save Indicator
                </button>
              </div>
            </form>
          )}

          {/* Active & Configured Indicators */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {filteredIndicators.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No quality indicators configured for this branch.</div>
            ) : (
              filteredIndicators.map((ind) => {
                const targetBranchForSnapshot =
                  ind.branchId === 'ALL' ? defaultBranchId : ind.branchId;
                return (
                  <div
                    key={ind.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {ind.indicatorCode} · {getBranchName(ind.branchId)} · {ind.category} ·{' '}
                        <span
                          className={
                            ind.measurementMethod === 'Computed'
                              ? 'text-teal-700 dark:text-teal-400 font-semibold'
                              : 'text-amber-700 dark:text-amber-400 font-semibold'
                          }
                        >
                          {ind.measurementMethod}
                        </span>{' '}
                        · {ind.reportingPeriodType} ·{' '}
                        <span className={ind.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                          {ind.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ind.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{ind.description}</p>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Target: {ind.targetDirection === 'at_most' ? '≤' : '≥'} {ind.targetValue}{' '}
                        {ind.unit}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ind.active && ind.measurementMethod === 'Computed' && canRecordManual && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            runAction(async () => {
                              await computeAndSnapshotQualityIndicator({
                                indicatorId: ind.id,
                                branchId: targetBranchForSnapshot,
                                reportingPeriod: snapshotPeriod,
                              });
                            }, `Computed live snapshot saved for ${ind.indicatorCode} (${snapshotPeriod}).`)
                          }
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
                        >
                          Compute Live Value
                        </button>
                      )}

                      {ind.active && canRecordManual && (
                        <button
                          type="button"
                          onClick={() => {
                            setManualEntryIndicatorId(
                              manualEntryIndicatorId === ind.id ? null : ind.id
                            );
                            setManualValue('');
                            setManualNotes('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Record Manual Result
                        </button>
                      )}

                      {canConfigureIndicators && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            runAction(async () => {
                              await updateQualityIndicator({
                                indicatorId: ind.id,
                                updates: { active: !ind.active },
                              });
                            }, `Indicator ${ind.indicatorCode} marked ${ind.active ? 'Inactive' : 'Active'}.`)
                          }
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          {ind.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {manualEntryIndicatorId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const targetInd = qualityIndicators.find((i) => i.id === manualEntryIndicatorId);
                if (!targetInd) return;
                runAction(async () => {
                  await recordManualQualityIndicatorResult({
                    indicatorId: targetInd.id,
                    branchId: targetInd.branchId === 'ALL' ? defaultBranchId : targetInd.branchId,
                    reportingPeriod: snapshotPeriod,
                    measuredValue: Number(manualValue),
                    sampleSize: Number(manualSampleSize || 0),
                    notes: manualNotes,
                  });
                  setManualEntryIndicatorId(null);
                }, 'Manual quality result snapshot recorded.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Manual Indicator Entry (Tagged explicitly as valueSource = Manual)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Value *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    required
                    value={manualValue}
                    onChange={(e) => setManualValue(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Sample Size</label>
                  <input
                    type="number"
                    min="0"
                    value={manualSampleSize}
                    onChange={(e) => setManualSampleSize(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Audit Notes</label>
                  <input
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Manual source verification note..."
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualEntryIndicatorId(null)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                >
                  Save Manual Result
                </button>
              </div>
            </form>
          )}

          {/* Historical Snapshots */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Historical Reporting Period Snapshots (Immutable Archive)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Period</th>
                    <th className="px-5 py-3 font-medium">Indicator</th>
                    <th className="px-5 py-3 font-medium">Branch</th>
                    <th className="px-5 py-3 font-medium">Value Source</th>
                    <th className="px-5 py-3 font-medium">Result vs Target</th>
                    <th className="px-5 py-3 font-medium">Sample</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {filteredSnapshots.map((res) => (
                    <tr key={res.id}>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        {res.reportingPeriod}
                      </td>
                      <td className="px-5 py-3 text-slate-700 dark:text-slate-300">
                        {res.indicatorCode} · {res.indicatorName}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                        {getBranchName(res.branchId)}
                      </td>
                      <td
                        className={`px-5 py-3 font-medium ${
                          res.valueSource === 'Measured'
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {res.valueSource}
                      </td>
                      <td className="px-5 py-3 text-slate-800 dark:text-slate-200">
                        {res.measuredValue} {res.unit} /{' '}
                        {res.targetDirection === 'at_most' ? '≤' : '≥'} {res.targetValue}{' '}
                        {res.unit}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                        n={res.sampleSize}
                      </td>
                      <td
                        className={`px-5 py-3 font-medium ${
                          res.targetMet
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {res.targetMet ? 'Target Met' : 'Target Missed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: INCIDENT INVESTIGATIONS & ROOT CAUSE ANALYSIS (RCA)          */}
      {/* =================================================================== */}
      {activeTab === 'investigations' && (
        <div className="space-y-6">
          {role === 'Accountant' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <Lock className="w-5 h-5 text-slate-400" />
              <span>
                Patient safety investigation cases and clinical Root Cause Analysis notes are restricted from Accountant accounts to protect confidentiality.
              </span>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Patient Safety & Operational Incident Investigations
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Links existing Phase 47, 61, 62, and 63 incidents without duplication. Human-authored Five Whys &amp; Fishbone RCA only.
                  </p>
                </div>
                {canCreateInvestigation && (
                  <button
                    type="button"
                    onClick={() => setShowNewInvestigation((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium hover:opacity-90"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Open Investigation</span>
                  </button>
                )}
              </div>

              {showNewInvestigation && canCreateInvestigation && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pickedLink = linkableIncidents.find(
                      (l) =>
                        l.sourceModule === invSourceModule &&
                        l.sourceRecordId === invSourceRecordId
                    );
                    runAction(async () => {
                      const created = await openSafetyInvestigation({
                        branchId: invBranch,
                        sourceModule: invSourceModule,
                        sourceRecordId:
                          invSourceModule === 'standalone' ? undefined : invSourceRecordId,
                        sourceReferenceCode:
                          invSourceModule === 'standalone'
                            ? undefined
                            : pickedLink?.sourceReferenceCode,
                        category: invCategory,
                        severity: invSeverity,
                        title: invTitle,
                        summary: invSummary,
                        restrictedClinicalInvestigationNotes: invRestrictedNote || undefined,
                        ownerStaffId: invOwnerStaffId,
                        incidentDate: invIncidentDate,
                        dueDate: invDueDate,
                      });
                      setSelectedInvestigationId(created.id);
                      setShowNewInvestigation(false);
                      setInvTitle('');
                      setInvSummary('');
                      setInvRestrictedNote('');
                    }, 'Safety investigation case opened.');
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Branch *
                      </label>
                      <select
                        value={invBranch}
                        onChange={(e) => setInvBranch(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {accessibleBranches.map((br) => (
                          <option key={br.id} value={br.id}>
                            {br.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Source System Link *
                      </label>
                      <select
                        value={invSourceModule}
                        onChange={(e) => {
                          setInvSourceModule(e.target.value as SafetyInvestigationSourceModule);
                          setInvSourceRecordId('');
                        }}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="clinicalSafety">Phase 47 · Clinical Safety Observation</option>
                        <option value="emergencySafety">Phase 62 · Emergency Incident</option>
                        <option value="infectionControl">Phase 63 · Infection Control Incident</option>
                        <option value="biomedicalWaste">Phase 61 · Waste Exception</option>
                        <option value="standalone">Standalone Quality Process Review</option>
                      </select>
                    </div>

                    {invSourceModule !== 'standalone' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Select Existing Record *
                        </label>
                        <select
                          required
                          value={invSourceRecordId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setInvSourceRecordId(id);
                            const match = linkableIncidents.find(
                              (l) => l.sourceModule === invSourceModule && l.sourceRecordId === id
                            );
                            if (match) {
                              setInvTitle(match.safeOperationalTitle);
                              setInvSummary(match.safeOperationalSummary);
                              setInvCategory(match.categorySuggestion);
                              setInvSeverity(match.severitySuggestion);
                              setInvIncidentDate(match.incidentDate);
                            }
                          }}
                          className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <option value="">Select incident...</option>
                          {linkableIncidents
                            .filter((l) => l.sourceModule === invSourceModule)
                            .map((l) => (
                              <option
                                key={l.sourceRecordId}
                                value={l.sourceRecordId}
                                disabled={Boolean(l.alreadyLinkedInvestigationCode)}
                              >
                                {l.sourceReferenceCode} ({l.incidentDate})
                                {l.alreadyLinkedInvestigationCode
                                  ? ` — Linked to ${l.alreadyLinkedInvestigationCode}`
                                  : ''}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Category
                      </label>
                      <select
                        value={invCategory}
                        onChange={(e) =>
                          setInvCategory(e.target.value as SafetyInvestigationCategory)
                        }
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {SAFETY_INVESTIGATION_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Severity
                      </label>
                      <select
                        value={invSeverity}
                        onChange={(e) =>
                          setInvSeverity(e.target.value as SafetyInvestigationSeverity)
                        }
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {SAFETY_INVESTIGATION_SEVERITIES.map((sev) => (
                          <option key={sev} value={sev}>
                            {sev}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Investigation Owner *
                      </label>
                      <select
                        required
                        value={invOwnerStaffId}
                        onChange={(e) => setInvOwnerStaffId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {staff
                          .filter((s) => s.role !== 'Accountant')
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.role})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Due Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={invDueDate}
                        onChange={(e) => setInvDueDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Operational Title (Zero Patient PII) *
                    </label>
                    <input
                      required
                      value={invTitle}
                      onChange={(e) => setInvTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Non-PII Process Summary *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={invSummary}
                      onChange={(e) => setInvSummary(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  {canViewConfidential && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Confidential Investigation Notes (Restricted strictly to Admin &amp; Doctor)
                      </label>
                      <textarea
                        rows={2}
                        value={invRestrictedNote}
                        onChange={(e) => setInvRestrictedNote(e.target.value)}
                        placeholder="Optional restricted debrief notes hidden from non-clinical staff..."
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewInvestigation(false)}
                      className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 text-sm rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                    >
                      Open Investigation
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Cases List */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 h-fit">
                  {filteredInvestigations.length === 0 ? (
                    <div className="p-6 text-sm text-slate-500">No investigation cases found.</div>
                  ) : (
                    filteredInvestigations.map((inv) => {
                      const active = selectedInvestigation?.id === inv.id;
                      const overdue = isInvestigationOverdue(inv, todayIso);
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => setSelectedInvestigationId(inv.id)}
                          className={`w-full text-left p-4 transition-colors ${
                            active
                              ? 'bg-slate-100 dark:bg-slate-800/80'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {inv.investigationCode}
                            {inv.sourceReferenceCode ? ` · Ref ${inv.sourceReferenceCode}` : ''} ·{' '}
                            <span
                              className={
                                inv.severity === 'Critical' || inv.severity === 'High'
                                  ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {inv.severity}
                            </span>
                            {overdue ? ' · OVERDUE' : ''}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                            {inv.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {inv.status} · RCA v{inv.currentRcaVersionNumber} · Due {inv.dueDate}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Right 2 Columns: Selected Investigation + RCA Workspace */}
                <div className="lg:col-span-2 space-y-5">
                  {selectedInvestigation ? (
                    <>
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {selectedInvestigation.investigationCode} ·{' '}
                            {getBranchName(selectedInvestigation.branchId)} ·{' '}
                            {selectedInvestigation.category} · Owner: {selectedInvestigation.ownerName}
                          </div>
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                            {selectedInvestigation.status}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {selectedInvestigation.title}
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          {selectedInvestigation.summary}
                        </p>

                        {canViewConfidential &&
                          selectedInvestigation.restrictedClinicalInvestigationNotes && (
                            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
                              <span className="font-semibold">
                                Confidential Clinical Investigation Note (Admin/Doctor Only):{' '}
                              </span>
                              {selectedInvestigation.restrictedClinicalInvestigationNotes}
                            </div>
                          )}

                        {/* RCA Versions History */}
                        {selectedInvestigation.rcaVersions.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Human-Authored RCA Versions ({selectedInvestigation.rcaVersions.length})
                            </div>
                            {selectedInvestigation.rcaVersions.map((ver) => (
                              <div
                                key={ver.versionNumber}
                                className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs"
                              >
                                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    Version {ver.versionNumber} · {ver.methodology}
                                  </span>
                                  <span>
                                    Authored by {ver.authoredByName} ({ver.authoredByRole})
                                  </span>
                                </div>
                                <p className="text-slate-700 dark:text-slate-300">
                                  <span className="font-semibold">Findings: </span>
                                  {ver.findingsSummary}
                                </p>
                                <p className="text-slate-700 dark:text-slate-300">
                                  <span className="font-semibold">Conclusions: </span>
                                  {ver.conclusions}
                                </p>
                                {ver.fiveWhys.length > 0 && (
                                  <div className="space-y-1">
                                    <div className="font-semibold text-slate-600 dark:text-slate-300">
                                      Five Whys Chain:
                                    </div>
                                    {ver.fiveWhys.map((w) => (
                                      <div key={w.level} className="text-slate-600 dark:text-slate-400">
                                        {w.level}. {w.question} → <span className="text-slate-900 dark:text-slate-200">{w.answer}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {ver.contributingFactors.length > 0 && (
                                  <div className="text-slate-600 dark:text-slate-400">
                                    <span className="font-semibold">Contributing Factors: </span>
                                    {ver.contributingFactors.join(' · ')}
                                  </div>
                                )}
                                {ver.evidenceStorageKeys && ver.evidenceStorageKeys.length > 0 && (
                                  <div className="text-slate-500">
                                    Private Storage Keys: {ver.evidenceStorageKeys.join(', ')}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Reviewer Decisions */}
                        {selectedInvestigation.reviewerDecisions.length > 0 && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                            <div className="font-semibold text-slate-700 dark:text-slate-200">
                              Reviewer Decisions
                            </div>
                            {selectedInvestigation.reviewerDecisions.map((dec) => (
                              <div key={dec.id} className="text-slate-600 dark:text-slate-400">
                                <span
                                  className={
                                    dec.decision === 'Approved'
                                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                      : 'text-amber-700 dark:text-amber-400 font-semibold'
                                  }
                                >
                                  {dec.decision}
                                </span>{' '}
                                on RCA v{dec.rcaVersionNumber} by {dec.reviewedByName}: {dec.comments}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Submit New RCA Version */}
                      {selectedInvestigation.status !== 'Closed' &&
                        canRoleAuthorRca(
                          {
                            uid,
                            name: currentUser?.name || '',
                            role,
                            status: currentUser?.status || 'active',
                            branchId: currentUser?.branchId,
                            branchIds: currentUser?.branchIds,
                          },
                          selectedInvestigation
                        ) && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fishbone: RcaFishboneCategories = {
                                people: fbPeople ? fbPeople.split(',').map((s) => s.trim()) : [],
                                process: fbProcess ? fbProcess.split(',').map((s) => s.trim()) : [],
                                equipment: fbEquipment
                                  ? fbEquipment.split(',').map((s) => s.trim())
                                  : [],
                                environment: fbEnvironment
                                  ? fbEnvironment.split(',').map((s) => s.trim())
                                  : [],
                                materials: fbMaterials
                                  ? fbMaterials.split(',').map((s) => s.trim())
                                  : [],
                                management: fbManagement
                                  ? fbManagement.split(',').map((s) => s.trim())
                                  : [],
                              };
                              runAction(async () => {
                                await submitRcaVersion({
                                  investigationId: selectedInvestigation.id,
                                  methodology: rcaMethodology,
                                  fiveWhys: [
                                    { level: 1, question: why1Q, answer: why1A },
                                    { level: 2, question: why2Q, answer: why2A },
                                    { level: 3, question: why3Q, answer: why3A },
                                  ],
                                  fishbone,
                                  contributingFactors: contribFactors
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                  findingsSummary: rcaFindings,
                                  conclusions: rcaConclusions,
                                  evidenceStorageKeys: rcaEvidenceKey
                                    ? [rcaEvidenceKey]
                                    : undefined,
                                });
                                setWhy1A('');
                                setWhy2A('');
                                setWhy3A('');
                                setRcaFindings('');
                                setRcaConclusions('');
                                setRcaEvidenceKey('');
                              }, 'New RCA version recorded (previous versions preserved).');
                            }}
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                                Author RCA Version v{selectedInvestigation.currentRcaVersionNumber + 1}
                              </h4>
                              <select
                                value={rcaMethodology}
                                onChange={(e) =>
                                  setRcaMethodology(
                                    e.target.value as 'Five Whys' | 'Fishbone' | 'Combined'
                                  )
                                }
                                className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              >
                                <option value="Combined">Combined (Five Whys + Fishbone)</option>
                                <option value="Five Whys">Five Whys</option>
                                <option value="Fishbone">Fishbone / Ishikawa</option>
                              </select>
                            </div>

                            <div className="space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  value={why1Q}
                                  onChange={(e) => setWhy1Q(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #1 question"
                                />
                                <input
                                  value={why1A}
                                  onChange={(e) => setWhy1A(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #1 answer..."
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  value={why2Q}
                                  onChange={(e) => setWhy2Q(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #2 question"
                                />
                                <input
                                  value={why2A}
                                  onChange={(e) => setWhy2A(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #2 answer..."
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  value={why3Q}
                                  onChange={(e) => setWhy3Q(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #3 question"
                                />
                                <input
                                  value={why3A}
                                  onChange={(e) => setWhy3A(e.target.value)}
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  placeholder="Why #3 answer..."
                                />
                              </div>
                            </div>

                            {rcaMethodology !== 'Five Whys' && (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  value={fbPeople}
                                  onChange={(e) => setFbPeople(e.target.value)}
                                  placeholder="Fishbone: People factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                                <input
                                  value={fbProcess}
                                  onChange={(e) => setFbProcess(e.target.value)}
                                  placeholder="Fishbone: Process factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                                <input
                                  value={fbEquipment}
                                  onChange={(e) => setFbEquipment(e.target.value)}
                                  placeholder="Fishbone: Equipment factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                                <input
                                  value={fbEnvironment}
                                  onChange={(e) => setFbEnvironment(e.target.value)}
                                  placeholder="Fishbone: Environment factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                                <input
                                  value={fbMaterials}
                                  onChange={(e) => setFbMaterials(e.target.value)}
                                  placeholder="Fishbone: Materials factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                                <input
                                  value={fbManagement}
                                  onChange={(e) => setFbManagement(e.target.value)}
                                  placeholder="Fishbone: Management factors"
                                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                />
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <input
                                value={contribFactors}
                                onChange={(e) => setContribFactors(e.target.value)}
                                placeholder="Contributing factors (comma separated)"
                                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                              <input
                                value={rcaEvidenceKey}
                                onChange={(e) => setRcaEvidenceKey(e.target.value)}
                                placeholder="Private storage key (e.g. private/quality/2026/12/rca.pdf)"
                                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <textarea
                                required
                                rows={2}
                                value={rcaFindings}
                                onChange={(e) => setRcaFindings(e.target.value)}
                                placeholder="RCA findings summary *"
                                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                              <textarea
                                required
                                rows={2}
                                value={rcaConclusions}
                                onChange={(e) => setRcaConclusions(e.target.value)}
                                placeholder="Systemic conclusions & preventive recommendations *"
                                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={submitting}
                                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white"
                              >
                                Submit Human-Authored RCA
                              </button>
                            </div>
                          </form>
                        )}

                      {/* Reviewer Decisions & Admin Closure */}
                      {selectedInvestigation.status !== 'Closed' &&
                        selectedInvestigation.currentRcaVersionNumber > 0 && (
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                            {canReviewRca && (
                              <div className="space-y-2">
                                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  Authorized Clinical / Admin RCA Review Decision
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    value={rcaDecisionComment}
                                    onChange={(e) => setRcaDecisionComment(e.target.value)}
                                    placeholder="Review comments..."
                                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      runAction(async () => {
                                        await reviewInvestigationRca({
                                          investigationId: selectedInvestigation.id,
                                          decision: 'Approved',
                                          comments: rcaDecisionComment,
                                        });
                                        setRcaDecisionComment('');
                                      }, 'RCA approved by reviewer.')
                                    }
                                    className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 text-white font-medium"
                                  >
                                    Approve RCA
                                  </button>
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      runAction(async () => {
                                        await reviewInvestigationRca({
                                          investigationId: selectedInvestigation.id,
                                          decision: 'Revision Requested',
                                          comments: rcaDecisionComment,
                                        });
                                        setRcaDecisionComment('');
                                      }, 'RCA revision requested.')
                                    }
                                    className="px-3 py-1.5 text-xs rounded-lg border border-amber-300 text-amber-800 dark:text-amber-300 font-medium"
                                  >
                                    Request Revision
                                  </button>
                                </div>
                              </div>
                            )}

                            {canCreateInvestigation && (
                              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  Admin Final Closure (Requires all linked CAPAs verified/rejected)
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    value={invClosureSummary}
                                    onChange={(e) => setInvClosureSummary(e.target.value)}
                                    placeholder="Final closure summary..."
                                    className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  />
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      runAction(async () => {
                                        await closeSafetyInvestigation({
                                          investigationId: selectedInvestigation.id,
                                          closureSummary: invClosureSummary,
                                        });
                                        setInvClosureSummary('');
                                      }, 'Safety investigation case closed.')
                                    }
                                    className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                                  >
                                    Close Investigation
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                    </>
                  ) : (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-500">
                      Select an investigation case on the left to view or author its RCA.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: CAPA TRACKING + INDEPENDENT VERIFICATION                     */}
      {/* =================================================================== */}
      {activeTab === 'capas' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Corrective &amp; Preventive Action (CAPA) Governance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mandatory independent verification: verifying staff cannot be the CAPA assignee or completing executor.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'OVERDUE', label: 'Overdue' },
                    { id: 'PENDING_VERIFY', label: 'Awaiting Verification' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCapaStatusFilter(f.id)}
                    className={`px-3 py-1.5 font-medium ${
                      capaStatusFilter === f.id
                        ? 'bg-slate-900 text-white dark:bg-teal-600'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {canCreateCapa && (
                <button
                  type="button"
                  onClick={() => setShowNewCapa((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create CAPA</span>
                </button>
              )}
            </div>
          </div>

          {showNewCapa && canCreateCapa && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parentCode =
                  capaLinkedType === 'Investigation'
                    ? safetyInvestigations.find((i) => i.id === capaLinkedId)?.investigationCode ||
                      'QINV'
                    : capaLinkedType === 'QualityProject'
                    ? qualityProjects.find((p) => p.id === capaLinkedId)?.projectCode || 'QPRJ'
                    : qualityManagementReviews.find((r) => r.id === capaLinkedId)?.reviewCode ||
                      'QMREV';
                runAction(async () => {
                  await createQualityCapa({
                    branchId: capaBranch,
                    linkedType: capaLinkedType,
                    linkedId: capaLinkedId || 'standalone',
                    linkedCode: parentCode,
                    department: capaDept,
                    title: capaTitle,
                    description: capaDesc,
                    completionCriteria: capaCriteria,
                    priority: capaPriority,
                    assignedStaffId: capaAssigneeId,
                    targetDate: capaTargetDate,
                  });
                  setCapaTitle('');
                  setCapaDesc('');
                  setCapaCriteria('');
                  setShowNewCapa(false);
                }, 'Quality CAPA created and assigned.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Source Type</label>
                  <select
                    value={capaLinkedType}
                    onChange={(e) => {
                      const next = e.target.value as QualityCapaLinkedType;
                      setCapaLinkedType(next);
                      setCapaLinkedId(
                        next === 'Investigation'
                          ? safetyInvestigations[0]?.id || ''
                          : next === 'QualityProject'
                          ? qualityProjects[0]?.id || ''
                          : qualityManagementReviews[0]?.id || ''
                      );
                    }}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Investigation">Safety Investigation</option>
                    <option value="QualityProject">Quality Improvement Project</option>
                    <option value="ManagementReview">Management Review</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-500 mb-1">Linked Record</label>
                  <select
                    required
                    value={capaLinkedId}
                    onChange={(e) => setCapaLinkedId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {capaLinkedType === 'Investigation' &&
                      safetyInvestigations.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.investigationCode} · {i.title}
                        </option>
                      ))}
                    {capaLinkedType === 'QualityProject' &&
                      qualityProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.projectCode} · {p.title}
                        </option>
                      ))}
                    {capaLinkedType === 'ManagementReview' &&
                      qualityManagementReviews.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.reviewCode} · {r.title}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-500 mb-1">Branch</label>
                  <select
                    value={capaBranch}
                    onChange={(e) => setCapaBranch(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {accessibleBranches.map((br) => (
                      <option key={br.id} value={br.id}>
                        {br.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Department</label>
                  <input
                    required
                    value={capaDept}
                    onChange={(e) => setCapaDept(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Responsible Staff *</label>
                  <select
                    required
                    value={capaAssigneeId}
                    onChange={(e) => setCapaAssigneeId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {staff
                      .filter((s) => s.role !== 'Accountant')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Priority</label>
                  <select
                    value={capaPriority}
                    onChange={(e) => setCapaPriority(e.target.value as SafetyInvestigationSeverity)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {SAFETY_INVESTIGATION_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Target Date *</label>
                  <input
                    type="date"
                    required
                    value={capaTargetDate}
                    onChange={(e) => setCapaTargetDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  required
                  value={capaTitle}
                  onChange={(e) => setCapaTitle(e.target.value)}
                  placeholder="CAPA action title *"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  required
                  value={capaCriteria}
                  onChange={(e) => setCapaCriteria(e.target.value)}
                  placeholder="Measurable completion criteria *"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <textarea
                required
                rows={2}
                value={capaDesc}
                onChange={(e) => setCapaDesc(e.target.value)}
                placeholder="Action steps & scope *"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCapa(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                >
                  Save CAPA Plan
                </button>
              </div>
            </form>
          )}

          {/* CAPA Cards List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {filteredCapas.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No CAPA records match the current filter.</div>
            ) : (
              filteredCapas.map((capa) => {
                const overdue = isCapaOverdue(capa, todayIso);
                const actorCtx = {
                  uid,
                  name: currentUser?.name || '',
                  role,
                  status: currentUser?.status || 'active',
                  branchId: currentUser?.branchId,
                  branchIds: currentUser?.branchIds,
                };
                const canUpdateProgress =
                  !capa.immutableClosed && canRoleUpdateCapaProgress(actorCtx, capa);
                const canIndependentlyVerify =
                  !capa.immutableClosed &&
                  capa.status === 'Completed' &&
                  canRoleVerifyCapa(actorCtx, capa);
                const noteVal = capaNoteById[capa.id] || '';
                const evKey = capaEvidenceById[capa.id] || '';

                return (
                  <div key={capa.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {capa.capaCode} · Linked {capa.linkedCode} · {getBranchName(capa.branchId)} ·{' '}
                        {capa.department} · Assignee: {capa.assignedToName} · Due {capa.targetDate}
                        {overdue ? (
                          <span className="text-rose-700 dark:text-rose-400 font-semibold">
                            {' '}
                            · OVERDUE
                          </span>
                        ) : null}
                        {capa.escalated ? (
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            {' '}
                            · Escalated
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          capa.status === 'Verified'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : capa.status === 'Rejected'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {capa.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {capa.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {capa.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span className="font-medium">Completion Criteria:</span>{' '}
                        {capa.completionCriteria}
                      </p>
                      {capa.verifiedByName && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                          Verified independently by {capa.verifiedByName} ({capa.verifiedByRole}):{' '}
                          {capa.verificationNotes}
                        </p>
                      )}
                    </div>

                    {(canUpdateProgress || canIndependentlyVerify || (overdue && !capa.escalated && canCreateCapa)) && (
                      <div className="pt-2 flex flex-col sm:flex-row gap-2">
                        <input
                          value={noteVal}
                          onChange={(e) =>
                            setCapaNoteById((prev) => ({ ...prev, [capa.id]: e.target.value }))
                          }
                          placeholder="Progress, completion, escalation, or verification notes..."
                          className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                        {canUpdateProgress && (
                          <input
                            value={evKey}
                            onChange={(e) =>
                              setCapaEvidenceById((prev) => ({
                                ...prev,
                                [capa.id]: e.target.value,
                              }))
                            }
                            placeholder="private/quality/... key"
                            className="w-48 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                        )}
                        {canUpdateProgress && capa.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              runAction(async () => {
                                await updateQualityCapaProgress({
                                  capaId: capa.id,
                                  nextStatus: 'In Progress',
                                  notes: noteVal || 'Work commenced on CAPA',
                                  evidenceStorageKeys: evKey ? [evKey] : undefined,
                                });
                              }, `${capa.capaCode} moved to In Progress.`)
                            }
                            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                          >
                            Start Action
                          </button>
                        )}
                        {canUpdateProgress &&
                          (capa.status === 'Pending' || capa.status === 'In Progress') && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                runAction(async () => {
                                  await updateQualityCapaProgress({
                                    capaId: capa.id,
                                    nextStatus: 'Completed',
                                    notes: noteVal,
                                    evidenceStorageKeys: evKey ? [evKey] : undefined,
                                  });
                                }, `${capa.capaCode} marked Completed and awaiting independent verification.`)
                              }
                              className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                            >
                              Mark Completed
                            </button>
                          )}
                        {overdue && !capa.escalated && !capa.immutableClosed && canCreateCapa && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              runAction(async () => {
                                await escalateQualityCapa({
                                  capaId: capa.id,
                                  reason: noteVal || 'Target date exceeded',
                                });
                              }, `Escalated overdue CAPA ${capa.capaCode}.`)
                            }
                            className="px-3 py-1.5 text-xs rounded-lg bg-amber-600 text-white font-medium"
                          >
                            Escalate Overdue
                          </button>
                        )}
                        {canIndependentlyVerify && (
                          <>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                runAction(async () => {
                                  await verifyOrRejectQualityCapa({
                                    capaId: capa.id,
                                    decision: 'Verified',
                                    verificationNotes: noteVal,
                                  });
                                }, `${capa.capaCode} independently Verified.`)
                              }
                              className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 text-white font-medium"
                            >
                              Verify Independently
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                runAction(async () => {
                                  await verifyOrRejectQualityCapa({
                                    capaId: capa.id,
                                    decision: 'Rejected',
                                    verificationNotes: noteVal,
                                  });
                                }, `${capa.capaCode} marked Rejected.`)
                              }
                              className="px-3 py-1.5 text-xs rounded-lg border border-rose-300 text-rose-700 dark:text-rose-400 font-medium"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {!capa.immutableClosed &&
                          capa.status === 'Completed' &&
                          !canIndependentlyVerify &&
                          (role === 'Admin' || role === 'Doctor') && (
                            <span className="text-xs text-amber-700 dark:text-amber-400 self-center">
                              Independent verifier required (another Admin/Doctor)
                            </span>
                          )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: QUALITY IMPROVEMENT PROJECTS (QIPS) & COMPLAINT LINKAGE      */}
      {/* =================================================================== */}
      {activeTab === 'projects' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Quality Improvement Projects (QIPs) &amp; Complaint Integration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks branch improvement baselines, milestones, periodic reviews, and versioned charters linked to indicators or Phase 42 complaint references.
              </p>
            </div>
            {canManageQips && (
              <button
                type="button"
                onClick={() => setShowNewQip((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                <span>New Improvement Project</span>
              </button>
            )}
          </div>

          {showNewQip && canManageQips && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await createQualityImprovementProject({
                    branchId: qipBranch,
                    title: qipTitle,
                    objective: qipObjective,
                    linkedIndicatorId: qipIndicatorId || undefined,
                    linkedComplaintIds: qipComplaintIds,
                    baselineValue: Number(qipBaseline),
                    targetValue: Number(qipTarget),
                    unit: qipUnit,
                    ownerStaffId: qipOwnerId,
                    startDate: qipStartDate,
                    targetDate: qipTargetDate,
                    nextReviewDate: qipNextReviewDate,
                    milestones: qipMilestone1
                      ? [{ title: qipMilestone1, dueDate: qipNextReviewDate }]
                      : [],
                  });
                  setQipTitle('');
                  setQipObjective('');
                  setQipMilestone1('');
                  setQipComplaintIds([]);
                  setShowNewQip(false);
                }, 'Quality Improvement Project created.');
              }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Branch *</label>
                  <select
                    value={qipBranch}
                    onChange={(e) => setQipBranch(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {accessibleBranches.map((br) => (
                      <option key={br.id} value={br.id}>
                        {br.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Responsible Owner *</label>
                  <select
                    required
                    value={qipOwnerId}
                    onChange={(e) => setQipOwnerId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {staff
                      .filter((s) => s.role !== 'Accountant')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.role})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Linked Indicator</label>
                  <select
                    value={qipIndicatorId}
                    onChange={(e) => setQipIndicatorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {qualityIndicators.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.indicatorCode} · {i.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Baseline *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={qipBaseline}
                    onChange={(e) => setQipBaseline(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Target Goal *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={qipTarget}
                    onChange={(e) => setQipTarget(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Unit *</label>
                  <input
                    required
                    value={qipUnit}
                    onChange={(e) => setQipUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Next Review Date *</label>
                  <input
                    type="date"
                    required
                    value={qipNextReviewDate}
                    onChange={(e) => setQipNextReviewDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={qipStartDate}
                    onChange={(e) => setQipStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Target Completion Date</label>
                  <input
                    type="date"
                    required
                    value={qipTargetDate}
                    onChange={(e) => setQipTargetDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <input
                required
                value={qipTitle}
                onChange={(e) => setQipTitle(e.target.value)}
                placeholder="Project title *"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <textarea
                required
                rows={2}
                value={qipObjective}
                onChange={(e) => setQipObjective(e.target.value)}
                placeholder="Project objective & scope *"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={qipMilestone1}
                onChange={(e) => setQipMilestone1(e.target.value)}
                placeholder="Initial milestone (optional)"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />

              {nonPiiComplaintsForLinking.length > 0 && (
                <div>
                  <div className="text-xs text-slate-500 mb-1.5">
                    Link Phase 42 Complaint References (reference IDs only, zero PII copied):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {nonPiiComplaintsForLinking.slice(0, 8).map((c) => {
                      const checked = qipComplaintIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setQipComplaintIds((prev) =>
                                checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                              )
                            }
                          />
                          <span>
                            {c.complaintNumber} ({c.categoryName})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewQip(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                >
                  Create QIP
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProjects.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No Quality Improvement Projects found.</div>
            ) : (
              filteredProjects.map((proj) => {
                const canReview =
                  proj.status !== 'Closed' && canRoleReviewQip(role, proj.ownerUid === uid);
                return (
                  <div key={proj.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {proj.projectCode} · {getBranchName(proj.branchId)} · Owner:{' '}
                        {proj.ownerName} · v{proj.versionNumber} · Next Review {proj.nextReviewDate}
                      </div>
                      <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                        {proj.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {proj.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {proj.objective}
                      </p>
                      <div className="text-xs text-slate-700 dark:text-slate-300 mt-2 tabular-nums">
                        Baseline: {proj.baselineValue} {proj.unit} · Current:{' '}
                        {proj.currentValue ?? proj.baselineValue} {proj.unit} · Target:{' '}
                        {proj.targetValue} {proj.unit}
                        {proj.linkedIndicatorCode ? ` · Indicator ${proj.linkedIndicatorCode}` : ''}
                        {proj.linkedComplaintIds?.length
                          ? ` · Linked ${proj.linkedComplaintIds.length} complaint ref(s)`
                          : ''}
                      </div>
                    </div>

                    {proj.milestones.length > 0 && (
                      <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
                        <div className="font-medium text-slate-700 dark:text-slate-300">
                          Milestones:
                        </div>
                        {proj.milestones.map((m) => (
                          <div key={m.id} className="flex items-center gap-2">
                            <CheckCircle2
                              className={`w-3.5 h-3.5 ${
                                m.status === 'Completed'
                                  ? 'text-emerald-600'
                                  : 'text-slate-400'
                              }`}
                            />
                            <span>
                              {m.title} (due {m.dueDate}) — {m.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {proj.reviewHistory.length > 0 && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Latest Review ({proj.reviewHistory[proj.reviewHistory.length - 1].reviewDate}):{' '}
                        {proj.reviewHistory[proj.reviewHistory.length - 1].progressPct}% —{' '}
                        {proj.reviewHistory[proj.reviewHistory.length - 1].outcomeSummary}
                      </div>
                    )}

                    {canReview && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewQipId(reviewQipId === proj.id ? null : proj.id);
                            setQipReviewStatus(proj.status);
                            setQipReviewOutcomeVal(String(proj.currentValue ?? proj.baselineValue));
                            setQipReviewSummary('');
                            setQipReviewMilestoneId('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Record Periodic Review &amp; Save Version
                        </button>
                      </div>
                    )}

                    {reviewQipId === proj.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          runAction(async () => {
                            await recordQipReview({
                              projectId: proj.id,
                              reviewDate: todayIso,
                              progressPct: Number(qipReviewPct),
                              measuredOutcomeValue: qipReviewOutcomeVal
                                ? Number(qipReviewOutcomeVal)
                                : undefined,
                              outcomeSummary: qipReviewSummary,
                              nextStatus: qipReviewStatus,
                              milestoneIdToComplete: qipReviewMilestoneId || undefined,
                            });
                            setReviewQipId(null);
                          }, `Periodic review saved as QIP v${proj.versionNumber + 1}.`);
                        }}
                        className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            required
                            value={qipReviewPct}
                            onChange={(e) => setQipReviewPct(e.target.value)}
                            placeholder="Progress %"
                            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                          />
                          <input
                            type="number"
                            step="0.1"
                            value={qipReviewOutcomeVal}
                            onChange={(e) => setQipReviewOutcomeVal(e.target.value)}
                            placeholder={`Current (${proj.unit})`}
                            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                          />
                          <select
                            value={qipReviewStatus}
                            onChange={(e) =>
                              setQipReviewStatus(e.target.value as QualityImprovementProjectStatus)
                            }
                            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          >
                            <option value="Active">Active</option>
                            <option value="On Hold">On Hold</option>
                            <option value="Completed">Completed</option>
                            <option value="Closed">Closed</option>
                          </select>
                          <select
                            value={qipReviewMilestoneId}
                            onChange={(e) => setQipReviewMilestoneId(e.target.value)}
                            className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          >
                            <option value="">No milestone completed</option>
                            {proj.milestones
                              .filter((m) => m.status !== 'Completed')
                              .map((m) => (
                                <option key={m.id} value={m.id}>
                                  Complete: {m.title}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            required
                            value={qipReviewSummary}
                            onChange={(e) => setQipReviewSummary(e.target.value)}
                            placeholder="Documented review outcome summary *"
                            className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <button
                            type="submit"
                            disabled={submitting}
                            className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                          >
                            Save Review
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: PERIODIC MANAGEMENT REVIEWS                                  */}
      {/* =================================================================== */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          {!canViewReviews ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <Lock className="w-5 h-5 text-slate-400" />
              <span>
                Periodic Quality Management Reviews are restricted to Admin and authorized leadership/finance review roles.
              </span>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Periodic Quality Management Reviews
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Branch-level quality review minutes with full version history. Confidential patient/clinical investigation details are excluded.
                  </p>
                </div>
                {canManageReviews && (
                  <button
                    type="button"
                    onClick={() => setShowNewReview((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Schedule / Draft Review</span>
                  </button>
                )}
              </div>

              {showNewReview && canManageReviews && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(async () => {
                      await createQualityManagementReview({
                        branchId: mrevBranch,
                        reviewDate: mrevDate,
                        title: mrevTitle,
                        participantStaffIds: mrevParticipantIds,
                        indicatorsReviewedCodes: filteredIndicators.map((i) => i.indicatorCode),
                        linkedInvestigationCodes: safetyInvestigations.map(
                          (i) => i.investigationCode
                        ),
                        majorFindings: mrevFindings,
                        decisions: mrevDecisions,
                      });
                      setMrevTitle('');
                      setMrevFindings('');
                      setMrevDecisions('');
                      setShowNewReview(false);
                    }, 'Management Review draft saved.');
                  }}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Branch *</label>
                      <select
                        value={mrevBranch}
                        onChange={(e) => setMrevBranch(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {accessibleBranches.map((br) => (
                          <option key={br.id} value={br.id}>
                            {br.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Review Date *</label>
                      <input
                        type="date"
                        required
                        value={mrevDate}
                        onChange={(e) => setMrevDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Title *</label>
                      <input
                        required
                        value={mrevTitle}
                        onChange={(e) => setMrevTitle(e.target.value)}
                        placeholder="e.g. Q1 Branch Quality Governance Review"
                        className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500 mb-1.5">Participants *</div>
                    <div className="flex flex-wrap gap-2">
                      {staff.map((s) => {
                        const checked = mrevParticipantIds.includes(s.id);
                        return (
                          <label
                            key={s.id}
                            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setMrevParticipantIds((prev) =>
                                  checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                                )
                              }
                            />
                            <span>
                              {s.name} ({s.role})
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <textarea
                    required
                    rows={2}
                    value={mrevFindings}
                    onChange={(e) => setMrevFindings(e.target.value)}
                    placeholder="Major findings across branch indicators & safety metrics (no patient PII) *"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <textarea
                    required
                    rows={2}
                    value={mrevDecisions}
                    onChange={(e) => setMrevDecisions(e.target.value)}
                    placeholder="Management decisions & assigned follow-up governance actions *"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewReview(false)}
                      className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 text-sm rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                    >
                      Save Review Draft
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReviews.length === 0 ? (
                  <div className="p-6 text-sm text-slate-500">No management review records found.</div>
                ) : (
                  filteredReviews.map((rev) => (
                    <div key={rev.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {rev.reviewCode} · {getBranchName(rev.branchId)} · {rev.reviewDate} ·
                          Version v{rev.versionNumber} · Participants:{' '}
                          {rev.participantNames.join(', ')}
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            rev.status === 'Finalized'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {rev.status}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {rev.title}
                        </h3>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                          <span className="font-semibold">Findings: </span>
                          {rev.majorFindings}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                          <span className="font-semibold">Decisions: </span>
                          {rev.decisions}
                        </p>
                      </div>

                      {rev.status === 'Draft' && canManageReviews && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReviseReviewId(reviseReviewId === rev.id ? null : rev.id);
                              setReviseFindings(rev.majorFindings);
                              setReviseDecisions(rev.decisions);
                              setReviseChangeNote('');
                            }}
                            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                          >
                            Revise Draft / Finalize
                          </button>
                        </div>
                      )}

                      {reviseReviewId === rev.id && rev.status === 'Draft' && canManageReviews && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <textarea
                            rows={2}
                            value={reviseFindings}
                            onChange={(e) => setReviseFindings(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <textarea
                            rows={2}
                            value={reviseDecisions}
                            onChange={(e) => setReviseDecisions(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              value={reviseChangeNote}
                              onChange={(e) => setReviseChangeNote(e.target.value)}
                              placeholder="Version change note..."
                              className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                runAction(async () => {
                                  await updateOrFinalizeManagementReview({
                                    reviewId: rev.id,
                                    majorFindings: reviseFindings,
                                    decisions: reviseDecisions,
                                    changeNote: reviseChangeNote || 'Draft update',
                                    finalize: false,
                                  });
                                  setReviseReviewId(null);
                                }, `Saved Management Review v${rev.versionNumber + 1}.`)
                              }
                              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 font-medium"
                            >
                              Save Revision
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                runAction(async () => {
                                  await updateOrFinalizeManagementReview({
                                    reviewId: rev.id,
                                    majorFindings: reviseFindings,
                                    decisions: reviseDecisions,
                                    changeNote: reviseChangeNote || 'Final sign-off',
                                    finalize: true,
                                  });
                                  setReviseReviewId(null);
                                }, `Finalized Management Review ${rev.reviewCode}.`)
                              }
                              className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-medium"
                            >
                              Finalize &amp; Lock
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
