import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  SAFETY_CAPA_STATUSES,
  SAFETY_CONTRIBUTING_FACTOR_CATEGORIES,
  SAFETY_INCIDENT_CATEGORIES,
  SAFETY_INCIDENT_CULTURE_NOTICE,
  SAFETY_INCIDENT_STATUSES,
  SAFETY_INVESTIGATION_BOUNDARY_NOTICE,
  SafetyIncidentActor,
  buildSafetyMonitoringDashboard,
  canActorAccessSafetyIncidentModule,
  canActorAssignInvestigatorOrVerifyCapa,
  canActorCreateCapa,
  canActorManageSafetyInvestigation,
  canActorReportSafetyIncident,
  canResolveOrCloseIncident,
  getEffectiveSafetyCapaStatus,
} from '../lib/patientSafetyIncidents';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import { getTodayInTimezone } from '../lib/clinicFormatting';
import {
  PatientSafetyCapaRecord,
  PatientSafetyIncidentRecord,
  SafetyCapaPriority,
  SafetyCapaStatus,
  SafetyCapaType,
  SafetyContributingFactorCategory,
  SafetyIncidentCategory,
  SafetyIncidentFiveWhyEntry,
  SafetyIncidentReportType,
  SafetyIncidentStatus,
} from '../types/clinic';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  History,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';

type SafetyTab = 'dashboard' | 'incidents' | 'capas';

const INCIDENT_STATUS_STYLE: Record<SafetyIncidentStatus, string> = {
  Submitted:
    'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Acknowledged:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  'Under Investigation':
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  'Root Cause Analysis':
    'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  'Corrective Action Required':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  Monitoring:
    'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800',
  Resolved:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  Closed:
    'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700',
};

const CAPA_STATUS_STYLE: Record<SafetyCapaStatus, string> = {
  Open: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  'In Progress':
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  'Pending Verification':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  Verified:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  Rejected:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  Overdue:
    'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  Closed:
    'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700',
};

function addDaysYmd(baseYmd: string, days: number): string {
  const d = new Date(`${baseYmd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseYmd;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function splitRefs(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const DEFAULT_FIVE_WHYS: SafetyIncidentFiveWhyEntry[] = [
  { level: 1, prompt: 'Why did the safety event occur?', finding: '' },
  { level: 2, prompt: 'Why did the immediate condition happen?', finding: '' },
  { level: 3, prompt: 'Why was the barrier or check bypassed or missed?', finding: '' },
  { level: 4, prompt: 'What system/workflow factor contributed?', finding: '' },
  { level: 5, prompt: 'What underlying organizational root cause exists?', finding: '' },
];

export const PatientSafetyIncidentsPage: React.FC = () => {
  const { currentUser, isPatientSession } = useAuth();
  const {
    patientSafetyIncidents,
    patientSafetyCapas,
    clinicalSafetyObservations,
    patients,
    staff,
    branches,
    clinicSettings,
    canPerform,
    submitSafetyIncident,
    assignSafetyIncidentInvestigator,
    updateSafetyIncidentStatus,
    recordSafetyIncidentRca,
    reviewSafetyIncidentRcaDecision,
    createSafetyIncidentCapa,
    updateSafetyIncidentCapaProgress,
    verifyOrRejectSafetyIncidentCapa,
    closeSafetyIncidentCapa,
    dispatchSafetyIncidentReminders,
    exportSafetySummaryReportCsv,
  } = useData();

  const todayYmd = getTodayInTimezone(clinicSettings.timezone);

  const actor: SafetyIncidentActor | null = useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    return {
      uid: currentUser.uid || currentUser.id,
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      isPatientSession,
    };
  }, [currentUser, isPatientSession]);

  const authorized =
    canActorAccessSafetyIncidentModule(actor) &&
    canPerform('patientSafetyIncidents', 'view');

  const [activeTab, setActiveTab] = useState<SafetyTab>('dashboard');
  const [selectedBranchScope, setSelectedBranchScope] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterReportType, setFilterReportType] = useState<SafetyIncidentReportType | 'ALL'>('ALL');
  const [filterCategory, setFilterCategory] = useState<SafetyIncidentCategory | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<SafetyIncidentStatus | 'ALL'>('ALL');
  const [filterCapaStatus, setFilterCapaStatus] = useState<SafetyCapaStatus | 'ALL'>('ALL');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Selected Incident Drawer
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  // Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState<SafetyIncidentReportType>('Incident');
  const [reportCategory, setReportCategory] = useState<SafetyIncidentCategory>(
    SAFETY_INCIDENT_CATEGORIES[0]
  );
  const [reportBranchId, setReportBranchId] = useState<string>(
    currentUser?.branchId || branches[0]?.id || 'branch-main'
  );
  const [reportDepartment, setReportDepartment] = useState('Pharmacy');
  const [reportOccurredAt, setReportOccurredAt] = useState(`${todayYmd}T10:00`);
  const [reportDueDate, setReportDueDate] = useState(addDaysYmd(todayYmd, 3));
  const [reportTitle, setReportTitle] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [reportImmediateActions, setReportImmediateActions] = useState('');
  const [reportPatientId, setReportPatientId] = useState('');
  const [reportLinkedClinicalSafetyId, setReportLinkedClinicalSafetyId] = useState('');
  const [reportHarmOccurred, setReportHarmOccurred] = useState(false);
  const [reportConfidential, setReportConfidential] = useState(false);
  const [reportDocRefsRaw, setReportDocRefsRaw] = useState('');

  // Detail Drawer Sub-forms State
  const [assignInvestigatorUid, setAssignInvestigatorUid] = useState('');
  const [assignDueDate, setAssignDueDate] = useState(addDaysYmd(todayYmd, 3));
  const [assignNotes, setAssignNotes] = useState('');

  const [transitionStatus, setTransitionStatus] = useState<SafetyIncidentStatus>('Under Investigation');
  const [transitionNotes, setTransitionNotes] = useState('');
  const [resolutionSummaryInput, setResolutionSummaryInput] = useState('');

  const [showRcaForm, setShowRcaForm] = useState(false);
  const [rcaNotes, setRcaNotes] = useState('');
  const [rcaContributingFactors, setRcaContributingFactors] = useState<
    SafetyContributingFactorCategory[]
  >(['Process & Workflow']);
  const [rcaContributingDetails, setRcaContributingDetails] = useState('');
  const [rcaFiveWhys, setRcaFiveWhys] = useState<SafetyIncidentFiveWhyEntry[]>(
    DEFAULT_FIVE_WHYS.map((w) => ({ ...w }))
  );
  const [rcaProcessAnalysis, setRcaProcessAnalysis] = useState('');
  const [rcaEquipmentFactors, setRcaEquipmentFactors] = useState('');
  const [rcaTrainingFactors, setRcaTrainingFactors] = useState('');
  const [rcaHumanFactors, setRcaHumanFactors] = useState('');
  const [rcaRootCauseFindings, setRcaRootCauseFindings] = useState('');
  const [rcaEvidenceRefsRaw, setRcaEvidenceRefsRaw] = useState('');

  const [rcaReviewNotes, setRcaReviewNotes] = useState('');

  const [showCapaForm, setShowCapaForm] = useState(false);
  const [capaActionType, setCapaActionType] = useState<SafetyCapaType>('Corrective');
  const [capaTitle, setCapaTitle] = useState('');
  const [capaDescription, setCapaDescription] = useState('');
  const [capaResponsibleUid, setCapaResponsibleUid] = useState('');
  const [capaDueDate, setCapaDueDate] = useState(addDaysYmd(todayYmd, 7));
  const [capaPriority, setCapaPriority] = useState<SafetyCapaPriority>('High');
  const [capaVerificationMethod, setCapaVerificationMethod] = useState('');
  const [capaMandatory, setCapaMandatory] = useState(true);

  const [activeCapaIdForUpdate, setActiveCapaIdForUpdate] = useState<string | null>(null);
  const [capaProgressStatus, setCapaProgressStatus] = useState<
    'In Progress' | 'Pending Verification'
  >('In Progress');
  const [capaProgressNotes, setCapaProgressNotes] = useState('');
  const [capaCompletionSummary, setCapaCompletionSummary] = useState('');
  const [capaEvidenceRefsRaw, setCapaEvidenceRefsRaw] = useState('');
  const [capaReviewNotesMap, setCapaReviewNotesMap] = useState<Record<string, string>>({});

  const authorizedBranches = useMemo(() => {
    if (!actor) return [];
    if (actor.role === 'Admin') return branches;
    return branches.filter((b) => canStaffAccessBranch(actor, b.id));
  }, [actor, branches]);

  const dashboardSummary = useMemo(
    () =>
      buildSafetyMonitoringDashboard({
        incidents: patientSafetyIncidents,
        capas: patientSafetyCapas,
        branches,
        actor,
        referenceDateYmd: todayYmd,
        selectedBranchId: selectedBranchScope,
      }),
    [patientSafetyIncidents, patientSafetyCapas, branches, actor, todayYmd, selectedBranchScope]
  );

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patientSafetyIncidents.filter((inc) => {
      if (selectedBranchScope !== 'all' && inc.branchId !== selectedBranchScope) return false;
      if (filterReportType !== 'ALL' && inc.reportType !== filterReportType) return false;
      if (filterCategory !== 'ALL' && inc.category !== filterCategory) return false;
      if (filterStatus !== 'ALL' && inc.status !== filterStatus) return false;
      if (!q) return true;
      return (
        inc.incidentReference.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.category.toLowerCase().includes(q) ||
        inc.department.toLowerCase().includes(q) ||
        inc.reporterName.toLowerCase().includes(q)
      );
    });
  }, [
    patientSafetyIncidents,
    selectedBranchScope,
    filterReportType,
    filterCategory,
    filterStatus,
    searchQuery,
  ]);

  const filteredCapas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patientSafetyCapas.filter((c) => {
      if (selectedBranchScope !== 'all' && c.branchId !== selectedBranchScope) return false;
      const effStatus = getEffectiveSafetyCapaStatus(c, todayYmd);
      if (filterCapaStatus !== 'ALL' && effStatus !== filterCapaStatus) return false;
      if (!q) return true;
      return (
        c.capaReference.toLowerCase().includes(q) ||
        c.incidentReference.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.responsiblePersonName.toLowerCase().includes(q)
      );
    });
  }, [patientSafetyCapas, selectedBranchScope, filterCapaStatus, searchQuery, todayYmd]);

  const selectedIncident: PatientSafetyIncidentRecord | null = useMemo(
    () => patientSafetyIncidents.find((i) => i.id === selectedIncidentId) || null,
    [patientSafetyIncidents, selectedIncidentId]
  );

  const selectedIncidentCapas: PatientSafetyCapaRecord[] = useMemo(() => {
    if (!selectedIncident) return [];
    return patientSafetyCapas.filter((c) => c.incidentId === selectedIncident.id);
  }, [patientSafetyCapas, selectedIncident]);

  const investigatorCandidates = useMemo(() => {
    if (!selectedIncident) return [];
    return staff.filter(
      (s) =>
        s.employmentStatus !== 'Inactive' &&
        s.status !== 'Inactive' &&
        s.role !== 'Accountant' &&
        s.role !== 'Receptionist' &&
        canStaffAccessBranch(s, selectedIncident.branchId)
    );
  }, [staff, selectedIncident]);

  const capaAssigneeCandidates = useMemo(() => {
    if (!selectedIncident) return [];
    return staff.filter(
      (s) =>
        s.employmentStatus !== 'Inactive' &&
        s.status !== 'Inactive' &&
        s.role !== 'Accountant' &&
        canStaffAccessBranch(s, selectedIncident.branchId)
    );
  }, [staff, selectedIncident]);

  const canAttachPatientOnSubmit =
    actor?.role === 'Admin' || actor?.role === 'Doctor' || actor?.role === 'Pharmacist';

  const openIncidentInspector = (inc: PatientSafetyIncidentRecord) => {
    setSelectedIncidentId(inc.id);
    setTransitionStatus(inc.status);
    setResolutionSummaryInput(inc.resolutionSummary || '');
    setTransitionNotes('');
    setAssignInvestigatorUid(inc.assignedInvestigatorUid || '');
    setAssignDueDate(inc.investigationDueDate || addDaysYmd(todayYmd, 3));
    setShowRcaForm(false);
    setShowCapaForm(false);
    setActiveCapaIdForUpdate(null);
  };

  const resetReportForm = () => {
    setReportType('Incident');
    setReportCategory(SAFETY_INCIDENT_CATEGORIES[0]);
    setReportBranchId(authorizedBranches[0]?.id || currentUser?.branchId || 'branch-main');
    setReportDepartment('Pharmacy');
    setReportOccurredAt(`${todayYmd}T10:00`);
    setReportDueDate(addDaysYmd(todayYmd, 3));
    setReportTitle('');
    setReportDescription('');
    setReportImmediateActions('');
    setReportPatientId('');
    setReportLinkedClinicalSafetyId('');
    setReportHarmOccurred(false);
    setReportConfidential(false);
    setReportDocRefsRaw('');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const created = await submitSafetyIncident({
        reportType,
        category: reportCategory,
        title: reportTitle,
        description: reportDescription,
        occurredAt: reportOccurredAt,
        branchId: reportBranchId,
        department: reportDepartment,
        immediateSafetyActions: reportImmediateActions,
        patientId: canAttachPatientOnSubmit && reportPatientId ? reportPatientId : undefined,
        patientHarmOccurred: reportType === 'Near Miss' ? false : reportHarmOccurred,
        supportingDocumentRefs: splitRefs(reportDocRefsRaw),
        confidentialReport: reportConfidential,
        linkedClinicalSafetyId: reportLinkedClinicalSafetyId || undefined,
        investigationDueDate: reportDueDate || undefined,
      });
      setIsReportModalOpen(false);
      resetReportForm();
      setNotice({
        type: 'success',
        message: `${created.reportType} ${created.incidentReference} logged safely under non-punitive reporting.`,
      });
      openIncidentInspector(created);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to submit incident report.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAssignInvestigator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !assignInvestigatorUid) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await assignSafetyIncidentInvestigator({
        incidentId: selectedIncident.id,
        investigatorUid: assignInvestigatorUid,
        dueDate: assignDueDate || undefined,
        notes: assignNotes || undefined,
      });
      setAssignNotes('');
      setTransitionStatus(updated.status);
      setNotice({
        type: 'success',
        message: `Assigned ${updated.assignedInvestigatorName} to ${updated.incidentReference}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to assign investigator.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await updateSafetyIncidentStatus({
        incidentId: selectedIncident.id,
        nextStatus: transitionStatus,
        notes: transitionNotes || undefined,
        resolutionSummary: resolutionSummaryInput || undefined,
      });
      setTransitionNotes('');
      setNotice({
        type: 'success',
        message: `${updated.incidentReference} status updated to ${updated.status}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Status update rejected.',
      });
    } finally {
      setBusy(false);
    }
  };

  const toggleContributingFactor = (factor: SafetyContributingFactorCategory) => {
    setRcaContributingFactors((prev) =>
      prev.includes(factor) ? prev.filter((f) => f !== factor) : [...prev, factor]
    );
  };

  const handleRecordRcaRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await recordSafetyIncidentRca({
        incidentId: selectedIncident.id,
        investigationNotes: rcaNotes,
        contributingFactors: rcaContributingFactors,
        contributingFactorDetails: rcaContributingDetails,
        fiveWhys: rcaFiveWhys,
        processWorkflowAnalysis: rcaProcessAnalysis,
        equipmentEnvironmentFactors: rcaEquipmentFactors,
        trainingCommunicationFactors: rcaTrainingFactors,
        humanFactorConsiderations: rcaHumanFactors,
        rootCauseFindings: rcaRootCauseFindings,
        evidenceReferences: splitRefs(rcaEvidenceRefsRaw),
      });
      setShowRcaForm(false);
      setRcaNotes('');
      setRcaContributingDetails('');
      setRcaFiveWhys(DEFAULT_FIVE_WHYS.map((w) => ({ ...w })));
      setRcaProcessAnalysis('');
      setRcaEquipmentFactors('');
      setRcaTrainingFactors('');
      setRcaHumanFactors('');
      setRcaRootCauseFindings('');
      setRcaEvidenceRefsRaw('');
      setNotice({
        type: 'success',
        message: `Saved RCA Revision v${updated.currentRcaRevisionNumber} for ${updated.incidentReference} without overwriting prior revisions.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save RCA revision.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewRca = async (decision: 'Accepted' | 'Revision Requested') => {
    if (!selectedIncident) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await reviewSafetyIncidentRcaDecision({
        incidentId: selectedIncident.id,
        decision,
        reviewNotes: rcaReviewNotes,
      });
      setRcaReviewNotes('');
      setNotice({
        type: 'success',
        message: `RCA v${updated.currentRcaRevisionNumber} marked ${decision}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to record RCA review decision.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !capaResponsibleUid) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await createSafetyIncidentCapa({
        incidentId: selectedIncident.id,
        actionType: capaActionType,
        title: capaTitle,
        description: capaDescription,
        responsiblePersonUid: capaResponsibleUid,
        dueDate: capaDueDate,
        priority: capaPriority,
        verificationMethod: capaVerificationMethod,
        mandatoryForResolution: capaMandatory,
      });
      setShowCapaForm(false);
      setCapaTitle('');
      setCapaDescription('');
      setCapaVerificationMethod('');
      setNotice({
        type: 'success',
        message: `Created CAPA ${result.capa.capaReference} linked to ${selectedIncident.incidentReference}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to create CAPA action.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCapaProgress = async (e: React.FormEvent, capaId: string) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const updated = await updateSafetyIncidentCapaProgress({
        capaId,
        status: capaProgressStatus,
        progressNotes: capaProgressNotes,
        completionEvidenceRefs: splitRefs(capaEvidenceRefsRaw),
        completionSummary:
          capaProgressStatus === 'Pending Verification' ? capaCompletionSummary : undefined,
      });
      setActiveCapaIdForUpdate(null);
      setCapaProgressNotes('');
      setCapaCompletionSummary('');
      setCapaEvidenceRefsRaw('');
      setNotice({
        type: 'success',
        message: `CAPA ${updated.capaReference} updated to ${updated.status}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update CAPA progress.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOrRejectCapa = async (
    capa: PatientSafetyCapaRecord,
    decision: 'Verified' | 'Rejected'
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const notes = capaReviewNotesMap[capa.id] || '';
      const updated = await verifyOrRejectSafetyIncidentCapa({
        capaId: capa.id,
        decision,
        notes,
      });
      setNotice({
        type: 'success',
        message: `CAPA ${updated.capaReference} marked ${decision}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update CAPA review.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseCapa = async (capa: PatientSafetyCapaRecord) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await closeSafetyIncidentCapa({
        capaId: capa.id,
        closureNotes: capaReviewNotesMap[capa.id] || 'Verified and archived in register.',
      });
      setNotice({
        type: 'success',
        message: `CAPA ${updated.capaReference} closed.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to close CAPA.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshReminders = async () => {
    setBusy(true);
    try {
      const count = await dispatchSafetyIncidentReminders();
      setNotice({
        type: 'success',
        message:
          count > 0
            ? `Queued ${count} scrubbed due/overdue investigation and CAPA reminder notification(s).`
            : 'All active investigations and CAPA actions are within schedule (no new reminders queued).',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to refresh safety reminders.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setBusy(true);
    try {
      const csv = await exportSafetySummaryReportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartcare-safety-summary-${todayYmd}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice({
        type: 'success',
        message: 'Exported privacy-scrubbed safety & CAPA governance CSV summary.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to export CSV summary.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (!authorized) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Safety Incident Module Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role ({currentUser?.role || 'Guest'}) does not have authorization to access internal
          patient safety incident or CAPA records.
        </p>
      </div>
    );
  }

  const resolveGate = selectedIncident
    ? canResolveOrCloseIncident(selectedIncident, selectedIncidentCapas)
    : { allowed: true, blockingCapas: [] as PatientSafetyCapaRecord[] };

  return (
    <div className="space-y-5">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Patient Safety, Incident Investigation &amp; CAPA
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Non-punitive incident &amp; near-miss reporting, structured human-led Root Cause
            Analysis, and corrective/preventive action governance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter safety view by branch"
            value={selectedBranchScope}
            onChange={(e) => setSelectedBranchScope(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Authorized Branches</option>
            {authorizedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busy}
            onClick={handleRefreshReminders}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <BellRing className="w-3.5 h-3.5 text-amber-600" />
            Refresh Due Reminders
          </button>

          {(canPerform('patientSafetyIncidents', 'export') ||
            actor?.role === 'Admin' ||
            actor?.role === 'Doctor') && (
            <button
              type="button"
              disabled={busy}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-teal-600" />
              Export Scrubbed CSV
            </button>
          )}

          {canActorReportSafetyIncident(actor) &&
            canPerform('patientSafetyIncidents', 'create') && (
              <button
                type="button"
                onClick={() => {
                  resetReportForm();
                  setIsReportModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Report Incident / Near Miss
              </button>
            )}
        </div>
      </div>

      {/* Safety Governance Banners */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/80 flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
          <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <span>{SAFETY_INCIDENT_CULTURE_NOTICE}</span>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <UserCheck className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
          <span>{SAFETY_INVESTIGATION_BOUNDARY_NOTICE}</span>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'dashboard', label: 'Safety Monitoring Dashboard' },
            {
              id: 'incidents',
              label: `Incidents & Near Misses (${filteredIncidents.length})`,
            },
            { id: 'capas', label: `CAPA Register (${filteredCapas.length})` },
          ] as { id: SafetyTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              {
                label: 'Open Incidents',
                value: dashboardSummary.openIncidentsCount,
                tone: 'text-amber-600 dark:text-amber-400',
              },
              {
                label: 'Near Misses',
                value: dashboardSummary.nearMissCount,
                tone: 'text-sky-600 dark:text-sky-400',
              },
              {
                label: 'Awaiting Review',
                value: dashboardSummary.awaitingInvestigationCount,
                tone: 'text-indigo-600 dark:text-indigo-400',
              },
              {
                label: 'Pending RCA',
                value: dashboardSummary.pendingRootCauseReviewCount,
                tone: 'text-violet-600 dark:text-violet-400',
              },
              {
                label: 'Open CAPAs',
                value: dashboardSummary.openCapaCount,
                tone: 'text-teal-600 dark:text-teal-400',
              },
              {
                label: 'Overdue CAPAs',
                value: dashboardSummary.overdueCapaCount,
                tone: 'text-rose-600 dark:text-rose-400',
              },
              {
                label: 'Resolved / Closed',
                value: dashboardSummary.recentlyResolvedCount,
                tone: 'text-emerald-600 dark:text-emerald-400',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Branch Trends */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Branch Safety Trends (System Counts Only)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-left">
                      <th className="px-4 py-2.5 font-semibold">Branch</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Open Inc</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Near Miss</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Open CAPA</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Overdue</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dashboardSummary.branchTrends.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                          No accessible branch safety data in current scope.
                        </td>
                      </tr>
                    ) : (
                      dashboardSummary.branchTrends.map((bt) => (
                        <tr key={bt.branchId}>
                          <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                            {bt.branchName}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {bt.openIncidents}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {bt.nearMisses}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {bt.openCapas}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                              bt.overdueCapas > 0 ? 'text-rose-600 dark:text-rose-400' : ''
                            }`}
                          >
                            {bt.overdueCapas}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {bt.resolvedOrClosed}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Category Trends */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Category Breakdown (No Individual Staff Scoring)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-left">
                      <th className="px-4 py-2.5 font-semibold">Incident Category</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Total</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Open</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Near Miss</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dashboardSummary.categoryTrends.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                          No accessible reports recorded yet.
                        </td>
                      </tr>
                    ) : (
                      dashboardSummary.categoryTrends.map((ct) => (
                        <tr key={ct.category}>
                          <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                            {ct.category}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {ct.totalCount}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {ct.openCount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                            {ct.nearMissCount}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INCIDENTS & NEAR MISSES */}
      {activeTab === 'incidents' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference, title, department..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <select
              value={filterReportType}
              onChange={(e) =>
                setFilterReportType(e.target.value as SafetyIncidentReportType | 'ALL')
              }
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All Report Types</option>
              <option value="Incident">Incidents Only</option>
              <option value="Near Miss">Near Misses Only</option>
            </select>

            <select
              value={filterCategory}
              onChange={(e) =>
                setFilterCategory(e.target.value as SafetyIncidentCategory | 'ALL')
              }
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-56"
            >
              <option value="ALL">All Categories</option>
              {SAFETY_INCIDENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as SafetyIncidentStatus | 'ALL')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All Statuses</option>
              {SAFETY_INCIDENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredIncidents.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <ShieldAlert className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No matching incidents or near misses
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Adjust filters or submit a new non-punitive safety event or near-miss observation.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-left">
                      <th className="px-4 py-3 font-semibold">Reference / Type</th>
                      <th className="px-4 py-3 font-semibold">Category &amp; Event</th>
                      <th className="px-3 py-3 font-semibold">Branch / Dept</th>
                      <th className="px-3 py-3 font-semibold">Reporter</th>
                      <th className="px-3 py-3 font-semibold">Investigator</th>
                      <th className="px-3 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">CAPAs</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredIncidents.map((inc) => {
                      const linked = patientSafetyCapas.filter((c) => c.incidentId === inc.id);
                      const openCount = linked.filter((c) => {
                        const eff = getEffectiveSafetyCapaStatus(c, todayYmd);
                        return eff !== 'Verified' && eff !== 'Closed' && eff !== 'Rejected';
                      }).length;
                      const brName =
                        branches.find((b) => b.id === inc.branchId)?.name || inc.branchId;

                      return (
                        <tr
                          key={inc.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-3 align-top">
                            <div className="font-mono font-bold text-slate-900 dark:text-white">
                              {inc.incidentReference}
                            </div>
                            <div className="flex items-center gap-1 mt-1">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  inc.reportType === 'Near Miss'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                                }`}
                              >
                                {inc.reportType}
                              </span>
                              {inc.confidentialReport && (
                                <span
                                  title="Confidential report"
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  Conf
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top max-w-xs">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {inc.title}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {inc.category} · <span className="font-mono">{inc.occurredAt}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-slate-600 dark:text-slate-300">
                            <div>{brName}</div>
                            <div className="text-[11px] text-slate-400">{inc.department}</div>
                          </td>
                          <td className="px-3 py-3 align-top text-slate-600 dark:text-slate-300">
                            {inc.confidentialMasked ? (
                              <span className="inline-flex items-center gap-1 text-slate-500 italic">
                                <Lock className="w-3 h-3" /> Confidential Reporter
                              </span>
                            ) : (
                              inc.reporterName
                            )}
                          </td>
                          <td className="px-3 py-3 align-top text-slate-600 dark:text-slate-300">
                            {inc.assignedInvestigatorName || (
                              <span className="text-slate-400">Unassigned</span>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${INCIDENT_STATUS_STYLE[inc.status]}`}
                            >
                              {inc.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                            <span className={openCount > 0 ? 'text-amber-600 font-semibold' : ''}>
                              {openCount}
                            </span>
                            /{linked.length}
                          </td>
                          <td className="px-4 py-3 align-top text-right">
                            <button
                              type="button"
                              onClick={() => openIncidentInspector(inc)}
                              className="px-2.5 py-1 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                            >
                              Inspect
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

      {/* TAB 3: CAPA REGISTER */}
      {activeTab === 'capas' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search CAPA ref, incident ref, title, owner..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <select
              value={filterCapaStatus}
              onChange={(e) => setFilterCapaStatus(e.target.value as SafetyCapaStatus | 'ALL')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="ALL">All CAPA Statuses</option>
              {SAFETY_CAPA_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredCapas.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No CAPA actions match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 text-left">
                      <th className="px-4 py-3 font-semibold">CAPA / Incident</th>
                      <th className="px-4 py-3 font-semibold">Type &amp; Action Plan</th>
                      <th className="px-3 py-3 font-semibold">Responsible</th>
                      <th className="px-3 py-3 font-semibold">Priority</th>
                      <th className="px-3 py-3 font-semibold">Due Date</th>
                      <th className="px-3 py-3 font-semibold">Effective Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Open Incident</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCapas.map((c) => {
                      const effStatus = getEffectiveSafetyCapaStatus(c, todayYmd);
                      const parent = patientSafetyIncidents.find((i) => i.id === c.incidentId);
                      return (
                        <tr
                          key={c.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3 align-top">
                            <div className="font-mono font-bold text-slate-900 dark:text-white">
                              {c.capaReference}
                            </div>
                            <div className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
                              {c.incidentReference}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top max-w-xs">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {c.title}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {c.actionType}
                              {c.mandatoryForResolution ? ' · Mandatory Gate' : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-slate-700 dark:text-slate-300">
                            {c.responsiblePersonName}
                          </td>
                          <td className="px-3 py-3 align-top font-semibold text-slate-700 dark:text-slate-300">
                            {c.priority}
                          </td>
                          <td className="px-3 py-3 align-top font-mono tabular-nums">
                            {c.dueDate}
                          </td>
                          <td className="px-3 py-3 align-top">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${CAPA_STATUS_STYLE[effStatus]}`}
                            >
                              {effStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-right">
                            {parent ? (
                              <button
                                type="button"
                                onClick={() => openIncidentInspector(parent)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Open Case
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Restricted</span>
                            )}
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

      {/* MODAL 1: REPORT INCIDENT OR NEAR MISS */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Submit Patient Safety Report
                </h2>
                <p className="text-[11px] text-slate-500">
                  Original submission snapshot is preserved verbatim for governance integrity.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="flex gap-2">
                {(['Incident', 'Near Miss'] as SafetyIncidentReportType[]).map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => {
                      setReportType(rt);
                      if (rt === 'Near Miss') setReportHarmOccurred(false);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                      reportType === rt
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {rt === 'Near Miss' ? 'Near Miss (No Harm)' : 'Safety Incident'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as SafetyIncidentCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {SAFETY_INCIDENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Branch *</label>
                  <select
                    value={reportBranchId}
                    onChange={(e) => setReportBranchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {authorizedBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Department / Unit *</label>
                  <input
                    required
                    value={reportDepartment}
                    onChange={(e) => setReportDepartment(e.target.value)}
                    placeholder="e.g., Pharmacy, Reception, OPD-1"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Date &amp; Time Occurred *</label>
                  <input
                    type="datetime-local"
                    required
                    value={reportOccurredAt}
                    onChange={(e) => setReportOccurredAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Brief Title *</label>
                <input
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="Short factual summary of the event or near miss"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Detailed Description *</label>
                <textarea
                  required
                  rows={3}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Describe objective facts, sequence of events, and safety barriers observed..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Immediate Safety Actions Taken</label>
                <textarea
                  rows={2}
                  value={reportImmediateActions}
                  onChange={(e) => setReportImmediateActions(e.target.value)}
                  placeholder="Immediate containment or patient safeguarding steps taken on site..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Investigation Target Due Date
                  </label>
                  <input
                    type="date"
                    value={reportDueDate}
                    onChange={(e) => setReportDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>

                {canAttachPatientOnSubmit && (
                  <div>
                    <label className="block font-semibold mb-1">
                      Patient Reference (Authorized Clinical Roles Only)
                    </label>
                    <select
                      value={reportPatientId}
                      onChange={(e) => setReportPatientId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">None / Non-Patient Event</option>
                      {patients
                        .filter((p) => !p.branchId || p.branchId === reportBranchId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.patientId} — {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Supporting Document References (comma/line separated)
                  </label>
                  <input
                    value={reportDocRefsRaw}
                    onChange={(e) => setReportDocRefsRaw(e.target.value)}
                    placeholder="e.g., RX-DISP-409, LOG-2026-04"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>

                {canAttachPatientOnSubmit && clinicalSafetyObservations.length > 0 && (
                  <div>
                    <label className="block font-semibold mb-1">
                      Link Clinical Safety Flag (Optional)
                    </label>
                    <select
                      value={reportLinkedClinicalSafetyId}
                      onChange={(e) => setReportLinkedClinicalSafetyId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">None</option>
                      {clinicalSafetyObservations.map((obs) => (
                        <option key={obs.id} value={obs.id}>
                          {obs.safetyReference} ({obs.category})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportConfidential}
                    onChange={(e) => setReportConfidential(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    Confidential report (mask reporter identity from unauthorized viewers)
                  </span>
                </label>

                {reportType === 'Incident' && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reportHarmOccurred}
                      onChange={(e) => setReportHarmOccurred(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Patient harm occurred</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Submitting...' : 'Submit Safety Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: INCIDENT INVESTIGATION, RCA & CAPA WORKSPACE */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                    {selectedIncident.incidentReference}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${INCIDENT_STATUS_STYLE[selectedIncident.status]}`}
                  >
                    {selectedIncident.status}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {selectedIncident.reportType}
                  </span>
                  {selectedIncident.confidentialReport && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Lock className="w-3 h-3" />
                      {selectedIncident.confidentialMasked
                        ? 'Reporter Masked'
                        : 'Confidential Report'}
                    </span>
                  )}
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {selectedIncident.title}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {selectedIncident.category} · {selectedIncident.department} · Occurred{' '}
                  <span className="font-mono">{selectedIncident.occurredAt}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncidentId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {selectedIncident.status === 'Closed' && (
                <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 flex items-center gap-2 text-zinc-700 dark:text-zinc-200 font-semibold">
                  <Lock className="w-4 h-4 shrink-0" />
                  Closed safety record: locked for audit integrity. No edits, RCA changes, or
                  deletions permitted.
                </div>
              )}

              {/* Immutable Original Submission Snapshot */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-teal-600" />
                    Original Submission Snapshot (Immutable Verbatim Record)
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Submitted {selectedIncident.originalSubmission.submittedAt.slice(0, 16)} by{' '}
                    {selectedIncident.confidentialMasked
                      ? 'Confidential Reporter'
                      : `${selectedIncident.reporterName} (${selectedIncident.originalSubmission.submittedByRole})`}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  {selectedIncident.originalSubmission.description}
                </p>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  <strong>Immediate Actions:</strong>{' '}
                  {selectedIncident.originalSubmission.immediateSafetyActions || 'None logged'}
                </div>
                {selectedIncident.originalSubmission.patientReferenceCode && (
                  <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400">
                    Patient Ref: {selectedIncident.originalSubmission.patientReferenceCode}
                  </div>
                )}
                {selectedIncident.originalSubmission.supportingDocumentRefs.length > 0 && (
                  <div className="text-[11px] text-slate-500 font-mono">
                    Docs: {selectedIncident.originalSubmission.supportingDocumentRefs.join(', ')}
                  </div>
                )}
              </div>

              {/* Assignment & Status Transition Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                    Investigator Assignment
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Current Investigator:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {selectedIncident.assignedInvestigatorName || 'Unassigned'}
                    </strong>
                    {selectedIncident.investigationDueDate && (
                      <>
                        {' '}
                        · Due{' '}
                        <span className="font-mono">{selectedIncident.investigationDueDate}</span>
                      </>
                    )}
                  </div>

                  {canActorAssignInvestigatorOrVerifyCapa(actor, selectedIncident.branchId) &&
                    selectedIncident.status !== 'Closed' && (
                      <form onSubmit={handleAssignInvestigator} className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            required
                            value={assignInvestigatorUid}
                            onChange={(e) => setAssignInvestigatorUid(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          >
                            <option value="">Select investigator...</option>
                            {investigatorCandidates.map((s) => (
                              <option key={s.uid || s.id} value={s.uid || s.id}>
                                {s.name} ({s.role})
                              </option>
                            ))}
                          </select>
                          <input
                            type="date"
                            value={assignDueDate}
                            onChange={(e) => setAssignDueDate(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            value={assignNotes}
                            onChange={(e) => setAssignNotes(e.target.value)}
                            placeholder="Assignment note (optional)"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                          />
                          <button
                            type="submit"
                            disabled={busy || !assignInvestigatorUid}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Assign
                          </button>
                        </div>
                      </form>
                    )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    Lifecycle &amp; Resolution Gate
                  </div>

                  {!resolveGate.allowed && selectedIncident.status !== 'Closed' && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{resolveGate.reason}</span>
                    </div>
                  )}

                  {canActorManageSafetyInvestigation(actor, selectedIncident) &&
                  selectedIncident.status !== 'Closed' ? (
                    <form onSubmit={handleStatusTransition} className="space-y-2">
                      <select
                        value={transitionStatus}
                        onChange={(e) =>
                          setTransitionStatus(e.target.value as SafetyIncidentStatus)
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {SAFETY_INCIDENT_STATUSES.map((st) => {
                          const disabledForPharm =
                            actor?.role === 'Pharmacist' &&
                            (st === 'Resolved' || st === 'Closed');
                          return (
                            <option key={st} value={st} disabled={disabledForPharm}>
                              {st}
                              {disabledForPharm ? ' (Admin/Doctor only)' : ''}
                            </option>
                          );
                        })}
                      </select>
                      {(transitionStatus === 'Resolved' || transitionStatus === 'Closed') && (
                        <input
                          required
                          value={resolutionSummaryInput}
                          onChange={(e) => setResolutionSummaryInput(e.target.value)}
                          placeholder="Resolution summary (required to resolve/close)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      )}
                      <div className="flex gap-2">
                        <input
                          value={transitionNotes}
                          onChange={(e) => setTransitionNotes(e.target.value)}
                          placeholder="Investigation progress note..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Update
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="text-[11px] text-slate-500">
                      Status updates restricted to authorized investigators and reviewers.
                    </div>
                  )}
                </div>
              </div>

              {/* Human-Led RCA & Revision History */}
              {actor?.role !== 'Receptionist' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-teal-600" />
                        Human-Led Root Cause Analysis (RCA) — Revisions (
                        {selectedIncident.investigationRevisions.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Current Review Status:{' '}
                        <strong>{selectedIncident.rcaReviewStatus}</strong> · Prior revisions are
                        always preserved.
                      </p>
                    </div>
                    {canActorManageSafetyInvestigation(actor, selectedIncident) &&
                      selectedIncident.status !== 'Closed' && (
                        <button
                          type="button"
                          onClick={() => setShowRcaForm((v) => !v)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
                        >
                          {showRcaForm ? 'Hide RCA Form' : 'Add RCA Revision'}
                        </button>
                      )}
                  </div>

                  {showRcaForm && (
                    <form
                      onSubmit={handleRecordRcaRevision}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                    >
                      <div>
                        <div className="font-semibold mb-1.5">
                          Contributing Factor Categories *
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {SAFETY_CONTRIBUTING_FACTOR_CATEGORIES.map((factor) => {
                            const active = rcaContributingFactors.includes(factor);
                            return (
                              <button
                                key={factor}
                                type="button"
                                onClick={() => toggleContributingFactor(factor)}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                                  active
                                    ? 'bg-teal-600 text-white border-teal-600'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {factor}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="font-semibold">Five Whys Analysis</div>
                        {rcaFiveWhys.map((entry, idx) => (
                          <div key={entry.level} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-4 text-[11px] text-slate-500 self-center">
                              Why #{entry.level}: {entry.prompt}
                            </div>
                            <input
                              value={entry.finding}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRcaFiveWhys((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, finding: val } : item
                                  )
                                );
                              }}
                              placeholder={`Finding for Why #${entry.level}...`}
                              className="sm:col-span-8 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <textarea
                          rows={2}
                          value={rcaProcessAnalysis}
                          onChange={(e) => setRcaProcessAnalysis(e.target.value)}
                          placeholder="Process & workflow analysis..."
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <textarea
                          rows={2}
                          value={rcaEquipmentFactors}
                          onChange={(e) => setRcaEquipmentFactors(e.target.value)}
                          placeholder="Equipment & environment factors..."
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <textarea
                          rows={2}
                          value={rcaTrainingFactors}
                          onChange={(e) => setRcaTrainingFactors(e.target.value)}
                          placeholder="Training & communication factors..."
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <textarea
                          rows={2}
                          value={rcaHumanFactors}
                          onChange={(e) => setRcaHumanFactors(e.target.value)}
                          placeholder="Systemic human factor considerations (non-punitive)..."
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>

                      <textarea
                        required
                        rows={2}
                        value={rcaRootCauseFindings}
                        onChange={(e) => setRcaRootCauseFindings(e.target.value)}
                        placeholder="Root cause findings summary (min 10 characters) *"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          value={rcaNotes}
                          onChange={(e) => setRcaNotes(e.target.value)}
                          placeholder="Investigation notes"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <input
                          value={rcaEvidenceRefsRaw}
                          onChange={(e) => setRcaEvidenceRefsRaw(e.target.value)}
                          placeholder="Evidence refs (comma separated)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Save RCA Revision
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedIncident.investigationRevisions.length === 0 ? (
                    <div className="text-slate-400 text-[11px]">
                      No Root Cause Analysis revisions recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedIncident.investigationRevisions
                        .slice()
                        .reverse()
                        .map((rev) => (
                          <div
                            key={rev.revisionNumber}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">
                                RCA Revision v{rev.revisionNumber} — {rev.authoredByName} (
                                {rev.authoredByRole})
                              </span>
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                                {rev.reviewDecision}
                              </span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-300">
                              <strong>Findings:</strong> {rev.rootCauseFindings}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Factors: {rev.contributingFactors.join(', ')}
                            </div>
                            {rev.fiveWhys.length > 0 && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5 pl-2 border-l-2 border-teal-500/40">
                                {rev.fiveWhys.map((fw) => (
                                  <div key={fw.level}>
                                    <span className="font-mono font-semibold">
                                      Why #{fw.level}:
                                    </span>{' '}
                                    {fw.finding}
                                  </div>
                                ))}
                              </div>
                            )}
                            {rev.reviewDecisionNotes && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                Review Note ({rev.reviewedByName}): {rev.reviewDecisionNotes}
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  )}

                  {canActorAssignInvestigatorOrVerifyCapa(actor, selectedIncident.branchId) &&
                    selectedIncident.investigationRevisions.length > 0 &&
                    selectedIncident.status !== 'Closed' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <input
                          value={rcaReviewNotes}
                          onChange={(e) => setRcaReviewNotes(e.target.value)}
                          placeholder="Reviewer comments on latest RCA..."
                          className="flex-1 min-w-48 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          disabled={busy || rcaReviewNotes.trim().length < 4}
                          onClick={() => handleReviewRca('Accepted')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accept RCA
                        </button>
                        <button
                          type="button"
                          disabled={busy || rcaReviewNotes.trim().length < 4}
                          onClick={() => handleReviewRca('Revision Requested')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Request Revision
                        </button>
                      </div>
                    )}
                </div>
              )}

              {/* Linked CAPA Section */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-teal-600" />
                    Corrective &amp; Preventive Actions (CAPAs — {selectedIncidentCapas.length})
                  </h3>
                  {canActorCreateCapa(actor, selectedIncident) &&
                    selectedIncident.status !== 'Closed' && (
                      <button
                        type="button"
                        onClick={() => setShowCapaForm((v) => !v)}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        {showCapaForm ? 'Cancel CAPA' : '+ Add CAPA Action'}
                      </button>
                    )}
                </div>

                {showCapaForm && (
                  <form
                    onSubmit={handleCreateCapa}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={capaActionType}
                        onChange={(e) => setCapaActionType(e.target.value as SafetyCapaType)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="Corrective">Corrective Action</option>
                        <option value="Preventive">Preventive Action</option>
                      </select>
                      <select
                        value={capaPriority}
                        onChange={(e) => setCapaPriority(e.target.value as SafetyCapaPriority)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="Low">Low Priority</option>
                        <option value="Moderate">Moderate Priority</option>
                        <option value="High">High Priority</option>
                        <option value="Urgent">Urgent Priority</option>
                      </select>
                      <input
                        type="date"
                        required
                        value={capaDueDate}
                        onChange={(e) => setCapaDueDate(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        required
                        value={capaTitle}
                        onChange={(e) => setCapaTitle(e.target.value)}
                        placeholder="CAPA action title *"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <select
                        required
                        value={capaResponsibleUid}
                        onChange={(e) => setCapaResponsibleUid(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="">Assign responsible staff *</option>
                        {capaAssigneeCandidates.map((s) => (
                          <option key={s.uid || s.id} value={s.uid || s.id}>
                            {s.name} ({s.role})
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      required
                      rows={2}
                      value={capaDescription}
                      onChange={(e) => setCapaDescription(e.target.value)}
                      placeholder="Specific action plan & implementation details *"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <input
                        required
                        value={capaVerificationMethod}
                        onChange={(e) => setCapaVerificationMethod(e.target.value)}
                        placeholder="Verification method (e.g., 14-day audit sign-off) *"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={capaMandatory}
                          onChange={(e) => setCapaMandatory(e.target.checked)}
                        />
                        <span>Mandatory before resolution</span>
                      </label>
                      <button
                        type="submit"
                        disabled={busy || !capaResponsibleUid}
                        className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Create CAPA
                      </button>
                    </div>
                  </form>
                )}

                {selectedIncidentCapas.length === 0 ? (
                  <div className="text-slate-400 text-[11px]">
                    No CAPAs linked to this incident yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedIncidentCapas.map((capa) => {
                      const effStatus = getEffectiveSafetyCapaStatus(capa, todayYmd);
                      const isAssignee = capa.responsiblePersonUid === actor?.uid;
                      const isReviewer = canActorAssignInvestigatorOrVerifyCapa(
                        actor,
                        capa.branchId
                      );

                      return (
                        <div
                          key={capa.id}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {capa.capaReference}
                              </span>{' '}
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                — {capa.title}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${CAPA_STATUS_STYLE[effStatus]}`}
                            >
                              {effStatus}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-500">
                            {capa.actionType} · Owner: <strong>{capa.responsiblePersonName}</strong>{' '}
                            · Due <span className="font-mono">{capa.dueDate}</span> · Priority{' '}
                            {capa.priority}
                            {capa.mandatoryForResolution ? ' · Mandatory Gate' : ''}
                          </div>

                          <p className="text-slate-700 dark:text-slate-300">{capa.description}</p>
                          <div className="text-[11px] text-slate-500">
                            Verification Method: {capa.verificationMethod}
                          </div>

                          {capa.completionSummary && (
                            <div className="text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-2 rounded">
                              <strong>Completion Summary:</strong> {capa.completionSummary}
                              {capa.completionEvidenceRefs.length > 0 && (
                                <span className="block font-mono text-slate-500 mt-0.5">
                                  Evidence: {capa.completionEvidenceRefs.join(', ')}
                                </span>
                              )}
                            </div>
                          )}

                          {capa.verificationNotes && (
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              Verified by {capa.reviewerName}: {capa.verificationNotes}
                            </div>
                          )}
                          {capa.rejectionReason && (
                            <div className="text-[11px] text-rose-700 dark:text-rose-400">
                              Rejected by {capa.reviewerName}: {capa.rejectionReason}
                            </div>
                          )}

                          {/* Assignee / Supervisor Progress Update */}
                          {capa.status !== 'Verified' &&
                            capa.status !== 'Closed' &&
                            (isAssignee || isReviewer) && (
                              <div className="pt-1">
                                {activeCapaIdForUpdate === capa.id ? (
                                  <form
                                    onSubmit={(e) => handleSubmitCapaProgress(e, capa.id)}
                                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2"
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <select
                                        value={capaProgressStatus}
                                        onChange={(e) =>
                                          setCapaProgressStatus(
                                            e.target.value as
                                              | 'In Progress'
                                              | 'Pending Verification'
                                          )
                                        }
                                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                                      >
                                        <option value="In Progress">In Progress</option>
                                        <option value="Pending Verification">
                                          Submit for Verification
                                        </option>
                                      </select>
                                      <input
                                        value={capaEvidenceRefsRaw}
                                        onChange={(e) => setCapaEvidenceRefsRaw(e.target.value)}
                                        placeholder="Evidence refs (comma separated)"
                                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                                      />
                                    </div>
                                    <input
                                      required
                                      value={capaProgressNotes}
                                      onChange={(e) => setCapaProgressNotes(e.target.value)}
                                      placeholder="Progress notes *"
                                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                                    />
                                    {capaProgressStatus === 'Pending Verification' && (
                                      <input
                                        required
                                        value={capaCompletionSummary}
                                        onChange={(e) => setCapaCompletionSummary(e.target.value)}
                                        placeholder="Completion summary for reviewer *"
                                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                                      />
                                    )}
                                    <div className="flex justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setActiveCapaIdForUpdate(null)}
                                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="submit"
                                        disabled={busy}
                                        className="px-3 py-1 rounded bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        Save Progress
                                      </button>
                                    </div>
                                  </form>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setActiveCapaIdForUpdate(capa.id)}
                                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    Update Progress / Evidence
                                  </button>
                                )}
                              </div>
                            )}

                          {/* Admin / Doctor Verification & Closure Controls */}
                          {isReviewer && capa.status !== 'Closed' && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                              <input
                                value={capaReviewNotesMap[capa.id] || ''}
                                onChange={(e) =>
                                  setCapaReviewNotesMap((prev) => ({
                                    ...prev,
                                    [capa.id]: e.target.value,
                                  }))
                                }
                                placeholder="Reviewer verification / rejection / closure note..."
                                className="flex-1 min-w-44 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                              {capa.status !== 'Verified' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVerifyOrRejectCapa(capa, 'Verified')}
                                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Verify CAPA
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVerifyOrRejectCapa(capa, 'Rejected')}
                                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {capa.status === 'Verified' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleCloseCapa(capa)}
                                  className="px-2.5 py-1 rounded bg-zinc-800 dark:bg-zinc-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Close CAPA
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Incident Audit Trail */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600" />
                  Audit Trail ({selectedIncident.auditHistory.length})
                </h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {selectedIncident.auditHistory
                    .slice()
                    .reverse()
                    .map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[11px] py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-0"
                      >
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {entry.action}
                          </span>{' '}
                          — <span className="text-slate-600 dark:text-slate-300">{entry.details}</span>
                        </div>
                        <div className="font-mono text-slate-400 shrink-0">
                          {entry.actorRole} · {entry.timestamp.slice(0, 16)}
                        </div>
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
