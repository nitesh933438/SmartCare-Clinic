/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  OccupationalDocumentVerificationStatus,
  OccupationalFitnessStatus,
  OccupationalHealthAssessmentStatus,
  OccupationalHealthAssessmentType,
  OccupationalHealthRecord,
  OccupationalWorkRestrictionType,
  SafetyInspectionAreaType,
  SafetyInspectionChecklistItem,
  SafetyInspectionRiskLevel,
  StaffWellnessProgramRecord,
  StaffWellnessSupportRequestRecord,
  WellnessEnergyBand,
  WellnessProgramCategory,
  WellnessSupportRequestCategory,
  WellnessWorkloadFeel,
  WorkplaceExposureCategory,
  WorkplaceExposureFollowUpStatus,
  WorkplaceExposureIncidentRecord,
  WorkplaceSafetyInspectionRecord,
} from '../types/clinic';
import {
  OCCUPATIONAL_ASSESSMENT_TYPES,
  OCCUPATIONAL_FITNESS_STATUSES,
  OCCUPATIONAL_RESTRICTION_TYPES,
  SAFETY_INSPECTION_AREA_TYPES,
  STAFF_WELLNESS_DISCLOSURES,
  WELLNESS_PROGRAM_CATEGORIES,
  WELLNESS_SUPPORT_CATEGORIES,
  WORKPLACE_EXPOSURE_CATEGORIES,
  addDaysToIsoDateForUi,
  isOccupationalHealthProfessional,
  isSafetyOfficer,
} from '../lib/staffWellnessUiHelpers';
import { triggerCsvDownload } from '../lib/reportExporter';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileCheck2,
  HeartPulse,
  Info,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';

type WellnessTab =
  | 'overview'
  | 'wellness'
  | 'occupationalHealth'
  | 'exposuresInspections'
  | 'support';

const OH_STATUS_TONE: Record<OccupationalHealthAssessmentStatus, string> = {
  'Pending Assignment': 'text-slate-700 dark:text-slate-300',
  Scheduled: 'text-sky-700 dark:text-sky-300',
  'In Review': 'text-amber-700 dark:text-amber-300',
  Assessed: 'text-teal-700 dark:text-teal-300',
  'Follow-Up Required': 'text-rose-700 dark:text-rose-300',
  Closed: 'text-emerald-700 dark:text-emerald-300',
};

const EXPOSURE_STATUS_TONE: Record<WorkplaceExposureFollowUpStatus, string> = {
  Reported: 'text-sky-700 dark:text-sky-300',
  Escalated: 'text-rose-700 dark:text-rose-300',
  'Under Review': 'text-amber-700 dark:text-amber-300',
  'Corrective Action Assigned': 'text-indigo-700 dark:text-indigo-300',
  'Follow-Up Pending': 'text-amber-700 dark:text-amber-300',
  'Verified & Closed': 'text-emerald-700 dark:text-emerald-300',
};

export const StaffWellnessPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    branches,
    staff,
    patientSafetyIncidents,
    ipcIncidents,
    ipcAudits,
    maintenanceRequests,
    wellnessPrograms,
    myWellnessParticipations,
    wellnessAggregateStats,
    occupationalHealthRecords,
    occupationalHealthConfidential,
    workplaceExposureIncidents,
    workplaceSafetyInspections,
    workloadFatiguePolicy,
    staffWellnessSupportRequests,
    getClinicToday,
    formatDate,
    canPerform,
    createWellnessProgramRecord,
    respondToWellnessProgram,
    submitOptionalWellbeingCheckIn,
    createOccupationalHealthTrackingRecord,
    assignOccupationalHealthReviewer,
    submitOccupationalHealthAssessment,
    logConfidentialOhAccess,
    reportWorkplaceExposure,
    updateWorkplaceExposureFollowUp,
    scheduleSafetyInspection,
    saveSafetyInspectionFindings,
    verifyAndCloseInspection,
    saveWorkloadFatiguePolicyConfig,
    getWorkloadFatigueAwareness,
    submitStaffSupportRequest,
    assignOrFollowUpWellnessSupport,
    acknowledgeOrCloseWellnessSupport,
    dispatchStaffWellnessAlerts,
    exportStaffWorkplaceSafetyCsv,
    getStaffWellnessDashboardSummary,
  } = useData();

  const isHi = language === 'hi';
  const todayIso = getClinicToday();

  const actorCtx = useMemo(
    () =>
      currentUser
        ? {
            uid: currentUser.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            status: currentUser.status,
            branchId: currentUser.branchId,
            branchIds: currentUser.branchIds,
            department: currentUser.department,
            occupationalHealthAuthorized: Boolean(currentUser.occupationalHealthAuthorized),
            safetyOfficerAuthorized: Boolean(currentUser.safetyOfficerAuthorized),
          }
        : null,
    [currentUser]
  );

  const isAdmin = currentUser?.role === 'Admin';
  const isOhLead = isOccupationalHealthProfessional(actorCtx);
  const isSafetyLead = isSafetyOfficer(actorCtx);
  const canExportSafety = canPerform('staffWellness', 'export');
  const canApproveOrAlert = canPerform('staffWellness', 'approve');

  const [activeTab, setActiveTab] = useState<WellnessTab>('overview');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Workload period window (default last 7 days including today)
  const [periodStart, setPeriodStart] = useState<string>(() => addDaysToIsoDateForUi(todayIso, -6));
  const [periodEnd, setPeriodEnd] = useState<string>(todayIso);

  // Admin workload policy editor
  const [showPolicyEditor, setShowPolicyEditor] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    maxConsecutiveShiftDays: workloadFatiguePolicy.maxConsecutiveShiftDays,
    minRestHoursBetweenShifts: workloadFatiguePolicy.minRestHoursBetweenShifts,
    maxWeeklyScheduledHours: workloadFatiguePolicy.maxWeeklyScheduledHours,
    maxOvernightShiftsPerWeek: workloadFatiguePolicy.maxOvernightShiftsPerWeek,
  });

  // Wellness programme modal & optional check-in form
  const [showCreateProgramModal, setShowCreateProgramModal] = useState(false);
  const [programForm, setProgramForm] = useState({
    title: '',
    category: 'Voluntary Programme' as WellnessProgramCategory,
    description: '',
    resourceGuidance: '',
    department: '',
    scheduleLabel: '',
    branchScopeId: 'all',
  });
  const [checkInForm, setCheckInForm] = useState({
    energyBand: 'Balanced' as WellnessEnergyBand,
    workloadFeel: 'Manageable' as WellnessWorkloadFeel,
    restedBeforeShift: true,
    nonSensitiveNote: '',
  });

  // Occupational Health modals
  const [showCreateOhModal, setShowCreateOhModal] = useState(false);
  const [ohAdminForm, setOhAdminForm] = useState({
    staffIdOrUid: '',
    assessmentType: 'Fitness-for-Duty Administrative Status' as OccupationalHealthAssessmentType,
    assignedOhReviewerIdOrUid: '',
    followUpDueDate: addDaysToIsoDateForUi(todayIso, 14),
    privateDocumentKey: '',
    privateDocumentFileName: '',
    nonMedicalSummary: '',
    exposureIncidentId: '',
  });
  const [assessingOhRecord, setAssessingOhRecord] = useState<OccupationalHealthRecord | null>(null);
  const [ohClinicalForm, setOhClinicalForm] = useState({
    fitnessForDutyStatus: 'Fit for Duty' as OccupationalFitnessStatus,
    workRestrictionStatus: 'None' as OccupationalWorkRestrictionType,
    workRestrictionReviewDate: '',
    followUpDueDate: '',
    documentVerificationStatus: 'Verified' as OccupationalDocumentVerificationStatus,
    assessmentStatus: 'Assessed' as OccupationalHealthAssessmentStatus,
    confidentialAssessmentSummary: '',
    restrictedProtocolGuidance: '',
    supportingDocumentRef: '',
    supportingDocumentFileName: '',
    approveDecision: true,
  });
  const [viewingOhConfidentialId, setViewingOhConfidentialId] = useState<string | null>(null);

  // Workplace Exposure modal & review drawer
  const [showReportExposureModal, setShowReportExposureModal] = useState(false);
  const [exposureForm, setExposureForm] = useState({
    category: 'Needlestick / Sharps Exposure' as WorkplaceExposureCategory,
    branchId: currentUser?.branchId || branches[0]?.id || 'branch-main',
    department: currentUser?.department || 'Clinical OPD',
    locationArea: '',
    incidentDate: todayIso,
    incidentTime: '09:30',
    confidentialReport: true,
    affectedStaffIdOrUid: '',
    description: '',
    immediateEscalation: true,
    linkedSafetyIncidentId: '',
    linkedIpcIncidentId: '',
    linkedMaintenanceRequestId: '',
    createLinkedWorkflowTask: true,
  });
  const [reviewingExposure, setReviewingExposure] =
    useState<WorkplaceExposureIncidentRecord | null>(null);
  const [exposureReviewForm, setExposureReviewForm] = useState({
    assignedReviewerIdOrUid: '',
    followUpStatus: 'Under Review' as WorkplaceExposureFollowUpStatus,
    addCorrectiveActionRef: '',
    linkedOhRecordId: '',
    createFollowUpTask: false,
    taskTitle: '',
    taskDueDate: addDaysToIsoDateForUi(todayIso, 3),
    notes: '',
  });

  // Safety Inspection modals
  const [showScheduleInspectionModal, setShowScheduleInspectionModal] = useState(false);
  const [inspectionScheduleForm, setInspectionScheduleForm] = useState({
    title: '',
    areaType: 'Clinical Work Areas' as SafetyInspectionAreaType,
    branchId: currentUser?.branchId || branches[0]?.id || 'branch-main',
    department: 'Clinical OPD',
    scheduledDate: todayIso,
    dueDate: addDaysToIsoDateForUi(todayIso, 5),
    inspectorIdOrUid: '',
    customChecklistLine: '',
    linkedIpcAuditId: '',
    linkedMaintenanceRequestId: '',
  });
  const [inspectingRecord, setInspectingRecord] =
    useState<WorkplaceSafetyInspectionRecord | null>(null);
  const [inspectionChecklistDraft, setInspectionChecklistDraft] = useState<
    SafetyInspectionChecklistItem[]
  >([]);
  const [inspectionFindingsForm, setInspectionFindingsForm] = useState({
    overallRiskLevel: 'Low' as SafetyInspectionRiskLevel,
    findingsSummary: '',
    correctiveActionOwnerIdOrUid: '',
    correctiveActionDueDate: addDaysToIsoDateForUi(todayIso, 5),
    linkedMaintenanceRequestId: '',
    linkedIpcAuditId: '',
    createCorrectiveTask: false,
  });
  const [verifyingInspection, setVerifyingInspection] =
    useState<WorkplaceSafetyInspectionRecord | null>(null);
  const [verificationNotes, setVerificationNotes] = useState('');

  // Support Request form & reviewer modal
  const [supportForm, setSupportForm] = useState({
    category: 'Fatigue / Workload Concern' as WellnessSupportRequestCategory,
    summary: '',
    isConfidential: true,
    preferredFollowUpChannel: 'Private Phone / Call' as StaffWellnessSupportRequestRecord['preferredFollowUpChannel'],
  });
  const [managingSupportRequest, setManagingSupportRequest] =
    useState<StaffWellnessSupportRequestRecord | null>(null);
  const [supportAssignForm, setSupportAssignForm] = useState({
    assignedReviewerIdOrUid: '',
    status: 'Assigned' as 'Assigned' | 'In Follow-Up',
    followUpNotes: '',
    createWorkflowTask: false,
    taskDueDate: addDaysToIsoDateForUi(todayIso, 2),
  });

  const summary = useMemo(
    () =>
      getStaffWellnessDashboardSummary({
        branchId: branchFilter === 'all' ? undefined : branchFilter,
        periodStart,
        periodEnd,
      }),
    [getStaffWellnessDashboardSummary, branchFilter, periodStart, periodEnd]
  );

  const workloadAwareness = useMemo(
    () =>
      getWorkloadFatigueAwareness({
        periodStart,
        periodEnd,
        branchId: branchFilter === 'all' ? undefined : branchFilter,
      }),
    [getWorkloadFatigueAwareness, periodStart, periodEnd, branchFilter]
  );

  const myEnrollmentByProgram = useMemo(() => {
    const map = new Map<string, (typeof myWellnessParticipations)[number]>();
    for (const p of myWellnessParticipations) {
      if (p.recordType === 'Program Enrollment') {
        map.set(p.programId, p);
      }
    }
    return map;
  }, [myWellnessParticipations]);

  const myRecentCheckIns = useMemo(
    () => myWellnessParticipations.filter((p) => p.recordType === 'Optional Check-In'),
    [myWellnessParticipations]
  );

  const filteredOhRecords = useMemo(
    () =>
      occupationalHealthRecords.filter(
        (r) => branchFilter === 'all' || r.branchId === branchFilter
      ),
    [occupationalHealthRecords, branchFilter]
  );

  const filteredExposures = useMemo(
    () =>
      workplaceExposureIncidents.filter(
        (e) => branchFilter === 'all' || e.branchId === branchFilter
      ),
    [workplaceExposureIncidents, branchFilter]
  );

  const filteredInspections = useMemo(
    () =>
      workplaceSafetyInspections.filter(
        (i) => branchFilter === 'all' || i.branchId === branchFilter
      ),
    [workplaceSafetyInspections, branchFilter]
  );

  const filteredSupportRequests = useMemo(
    () =>
      staffWellnessSupportRequests.filter(
        (s) => branchFilter === 'all' || s.branchId === branchFilter
      ),
    [staffWellnessSupportRequests, branchFilter]
  );

  const ohReviewerCandidates = useMemo(
    () =>
      staff.filter(
        (s) => s.employmentStatus === 'Active' && Boolean(s.occupationalHealthAuthorized)
      ),
    [staff]
  );

  const activeStaffList = useMemo(
    () => staff.filter((s) => s.employmentStatus === 'Active'),
    [staff]
  );

  const confidentialByRecordId = useMemo(
    () => new Map(occupationalHealthConfidential.map((c) => [c.ohRecordId, c])),
    [occupationalHealthConfidential]
  );

  const getBranchName = (branchId: string) =>
    branches.find((b) => b.id === branchId)?.name || branchId;

  const notifyResult = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
  };

  const handleDispatchAlerts = async () => {
    setBusy(true);
    try {
      const count = await dispatchStaffWellnessAlerts(todayIso);
      notifyResult(
        'success',
        count > 0
          ? `Dispatched ${count} privacy-safe OH & safety reminder(s).`
          : 'No pending OH reviews, inspections, or unescalated hazards due within alert window.'
      );
    } catch (err: any) {
      notifyResult('error', err?.message || 'Unable to dispatch wellness & safety alerts.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportOperationalCsv = async () => {
    setBusy(true);
    try {
      const csv = await exportStaffWorkplaceSafetyCsv(
        branchFilter === 'all' ? undefined : branchFilter
      );
      triggerCsvDownload(`smartcare-workplace-safety-${todayIso}.csv`, csv);
      notifyResult(
        'success',
        'Downloaded privacy-filtered operational safety CSV (zero confidential OH records included).'
      );
    } catch (err: any) {
      notifyResult('error', err?.message || 'Export denied or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createWellnessProgramRecord({
        title: programForm.title,
        category: programForm.category,
        description: programForm.description,
        resourceGuidance: programForm.resourceGuidance,
        department: programForm.department || undefined,
        scheduleLabel: programForm.scheduleLabel || undefined,
        branchScopeIds:
          programForm.branchScopeId === 'all' ? [] : [programForm.branchScopeId],
        initialStatus: 'Active',
      });
      setShowCreateProgramModal(false);
      setProgramForm({
        title: '',
        category: 'Voluntary Programme',
        description: '',
        resourceGuidance: '',
        department: '',
        scheduleLabel: '',
        branchScopeId: 'all',
      });
      notifyResult('success', `Published voluntary programme ${created.programCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to publish wellness programme.');
    } finally {
      setBusy(false);
    }
  };

  const handleProgramAction = async (
    program: StaffWellnessProgramRecord,
    action: 'enroll' | 'decline' | 'withdraw'
  ) => {
    setBusy(true);
    try {
      await respondToWellnessProgram({ programId: program.id, action });
      notifyResult(
        'success',
        action === 'enroll'
          ? `Voluntarily opted into "${program.title}".`
          : action === 'decline'
          ? `Recorded voluntary decline for "${program.title}" (zero penalty).`
          : `Withdrew from "${program.title}" (zero penalty).`
      );
    } catch (err: any) {
      notifyResult('error', err?.message || 'Could not update participation preference.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await submitOptionalWellbeingCheckIn(checkInForm);
      setCheckInForm((prev) => ({ ...prev, nonSensitiveNote: '' }));
      notifyResult('success', 'Saved your private optional wellbeing check-in.');
    } catch (err: any) {
      notifyResult('error', err?.message || 'Unable to save optional check-in.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOhAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const rec = await createOccupationalHealthTrackingRecord({
        staffIdOrUid: ohAdminForm.staffIdOrUid,
        assessmentType: ohAdminForm.assessmentType,
        assignedOhReviewerIdOrUid: ohAdminForm.assignedOhReviewerIdOrUid || undefined,
        followUpDueDate: ohAdminForm.followUpDueDate || undefined,
        privateDocumentKey: ohAdminForm.privateDocumentKey || undefined,
        privateDocumentFileName: ohAdminForm.privateDocumentFileName || undefined,
        nonMedicalSummary: ohAdminForm.nonMedicalSummary || undefined,
        exposureIncidentId: ohAdminForm.exposureIncidentId || undefined,
      });
      setShowCreateOhModal(false);
      notifyResult('success', `Created OH tracking record ${rec.recordCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to create OH tracking record.');
    } finally {
      setBusy(false);
    }
  };

  const openOhAssessmentModal = async (rec: OccupationalHealthRecord) => {
    const conf = confidentialByRecordId.get(rec.id);
    if (isOhLead && currentUser?.uid !== rec.staffUid) {
      await logConfidentialOhAccess(rec.id, 'Open OH Assessment Form');
    }
    setAssessingOhRecord(rec);
    setOhClinicalForm({
      fitnessForDutyStatus:
        rec.fitnessForDutyStatus === 'Not Assessed'
          ? 'Pending OH Review'
          : rec.fitnessForDutyStatus,
      workRestrictionStatus: rec.workRestrictionStatus || 'None',
      workRestrictionReviewDate: rec.workRestrictionReviewDate || '',
      followUpDueDate: rec.followUpDueDate || '',
      documentVerificationStatus: rec.documentVerificationStatus || 'Pending Verification',
      assessmentStatus: rec.assessmentStatus === 'Pending Assignment' ? 'In Review' : rec.assessmentStatus,
      confidentialAssessmentSummary: conf?.confidentialAssessmentSummary || '',
      restrictedProtocolGuidance: conf?.restrictedProtocolGuidance || '',
      supportingDocumentRef: conf?.supportingDocumentRef || rec.privateDocumentKey || '',
      supportingDocumentFileName:
        conf?.supportingDocumentFileName || rec.privateDocumentFileName || '',
      approveDecision: rec.assessmentStatus === 'Assessed',
    });
  };

  const handleSaveOhAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessingOhRecord) return;
    setBusy(true);
    try {
      await submitOccupationalHealthAssessment({
        ohRecordId: assessingOhRecord.id,
        ...ohClinicalForm,
      });
      setAssessingOhRecord(null);
      notifyResult(
        'success',
        `Saved OH assessment for ${assessingOhRecord.recordCode} with confidential notes isolated.`
      );
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to record OH assessment.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportExposure = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await reportWorkplaceExposure({
        ...exposureForm,
        affectedStaffIdOrUid: exposureForm.affectedStaffIdOrUid || undefined,
        linkedSafetyIncidentId: exposureForm.linkedSafetyIncidentId || undefined,
        linkedIpcIncidentId: exposureForm.linkedIpcIncidentId || undefined,
        linkedMaintenanceRequestId: exposureForm.linkedMaintenanceRequestId || undefined,
      });
      setShowReportExposureModal(false);
      setExposureForm((prev) => ({
        ...prev,
        locationArea: '',
        description: '',
      }));
      notifyResult(
        'success',
        `Logged ${created.exposureCode}. Follow clinic emergency & PEP protocols immediately.`
      );
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to log exposure incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateExposureReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingExposure) return;
    setBusy(true);
    try {
      const updated = await updateWorkplaceExposureFollowUp({
        incidentId: reviewingExposure.id,
        assignedReviewerIdOrUid: exposureReviewForm.assignedReviewerIdOrUid || undefined,
        followUpStatus: exposureReviewForm.followUpStatus,
        addCorrectiveActionRef: exposureReviewForm.addCorrectiveActionRef || undefined,
        linkedOhRecordId: exposureReviewForm.linkedOhRecordId || undefined,
        createFollowUpTask:
          exposureReviewForm.createFollowUpTask && exposureReviewForm.taskTitle.trim()
            ? {
                title: exposureReviewForm.taskTitle.trim(),
                assigneeIdOrUid: exposureReviewForm.assignedReviewerIdOrUid || undefined,
                dueDate: exposureReviewForm.taskDueDate,
              }
            : undefined,
        notes: exposureReviewForm.notes,
      });
      setReviewingExposure(null);
      notifyResult('success', `Updated ${updated.exposureCode} (${updated.followUpStatus}).`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to update exposure incident.');
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const customTitles = inspectionScheduleForm.customChecklistLine
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await scheduleSafetyInspection({
        title: inspectionScheduleForm.title,
        areaType: inspectionScheduleForm.areaType,
        branchId: inspectionScheduleForm.branchId,
        department: inspectionScheduleForm.department,
        scheduledDate: inspectionScheduleForm.scheduledDate,
        dueDate: inspectionScheduleForm.dueDate,
        inspectorIdOrUid: inspectionScheduleForm.inspectorIdOrUid,
        customChecklistTitles: customTitles,
        linkedIpcAuditId: inspectionScheduleForm.linkedIpcAuditId || undefined,
        linkedMaintenanceRequestId:
          inspectionScheduleForm.linkedMaintenanceRequestId || undefined,
      });
      setShowScheduleInspectionModal(false);
      setInspectionScheduleForm((prev) => ({
        ...prev,
        title: '',
        customChecklistLine: '',
      }));
      notifyResult('success', `Scheduled inspection ${created.inspectionCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to schedule safety inspection.');
    } finally {
      setBusy(false);
    }
  };

  const openInspectionFindingsModal = (insp: WorkplaceSafetyInspectionRecord) => {
    setInspectingRecord(insp);
    setInspectionChecklistDraft(insp.checklistItems.map((i) => ({ ...i })));
    setInspectionFindingsForm({
      overallRiskLevel: insp.overallRiskLevel,
      findingsSummary: insp.findingsSummary || '',
      correctiveActionOwnerIdOrUid: insp.correctiveActionOwnerUid || '',
      correctiveActionDueDate: insp.correctiveActionDueDate || insp.dueDate,
      linkedMaintenanceRequestId: insp.linkedMaintenanceRequestId || '',
      linkedIpcAuditId: insp.linkedIpcAuditId || '',
      createCorrectiveTask: false,
    });
  };

  const handleSaveInspectionFindings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingRecord) return;
    setBusy(true);
    try {
      const updated = await saveSafetyInspectionFindings({
        inspectionId: inspectingRecord.id,
        checklistItems: inspectionChecklistDraft,
        overallRiskLevel: inspectionFindingsForm.overallRiskLevel,
        findingsSummary: inspectionFindingsForm.findingsSummary,
        correctiveActionOwnerIdOrUid:
          inspectionFindingsForm.correctiveActionOwnerIdOrUid || undefined,
        correctiveActionDueDate: inspectionFindingsForm.correctiveActionDueDate || undefined,
        linkedMaintenanceRequestId:
          inspectionFindingsForm.linkedMaintenanceRequestId || undefined,
        linkedIpcAuditId: inspectionFindingsForm.linkedIpcAuditId || undefined,
        createCorrectiveTask: inspectionFindingsForm.createCorrectiveTask,
      });
      setInspectingRecord(null);
      notifyResult('success', `Saved inspection findings for ${updated.inspectionCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to save inspection findings.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndCloseInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingInspection) return;
    setBusy(true);
    try {
      const closed = await verifyAndCloseInspection({
        inspectionId: verifyingInspection.id,
        verificationNotes,
      });
      setVerifyingInspection(null);
      setVerificationNotes('');
      notifyResult('success', `Inspection ${closed.inspectionCode} verified & finalized.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Unable to finalize inspection.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await saveWorkloadFatiguePolicyConfig(policyForm);
      setShowPolicyEditor(false);
      notifyResult('success', 'Updated workload & shift-rest awareness thresholds.');
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to save workload policy.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await submitStaffSupportRequest(supportForm);
      setSupportForm((prev) => ({ ...prev, summary: '' }));
      notifyResult('success', `Submitted support request ${created.requestCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Failed to submit support request.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupportAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingSupportRequest) return;
    setBusy(true);
    try {
      const updated = await assignOrFollowUpWellnessSupport({
        requestId: managingSupportRequest.id,
        ...supportAssignForm,
      });
      setManagingSupportRequest(null);
      notifyResult('success', `Updated support request ${updated.requestCode}.`);
    } catch (err: any) {
      notifyResult('error', err?.message || 'Unable to update support request.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: WellnessTab; label: string; icon: React.ElementType }> = [
    {
      id: 'overview',
      label: isHi ? 'सारांश एवं कार्यभार' : 'Overview & Workload',
      icon: Activity,
    },
    {
      id: 'wellness',
      label: isHi ? 'स्वैच्छिक वेलनेस' : 'Voluntary Wellness',
      icon: HeartPulse,
    },
    {
      id: 'occupationalHealth',
      label: isHi ? 'व्यावसायिक स्वास्थ्य' : 'Occupational Health',
      icon: Stethoscope,
    },
    {
      id: 'exposuresInspections',
      label: isHi ? 'संपर्क घटनाएं एवं निरीक्षण' : 'Exposures & Inspections',
      icon: ClipboardCheck,
    },
    {
      id: 'support',
      label: isHi ? 'सहायता अनुरोध' : 'Support & Concerns',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isHi
              ? 'स्टाफ वेलनेस, व्यावसायिक स्वास्थ्य एवं कार्यस्थल सुरक्षा'
              : 'Staff Wellness, Occupational Health & Workplace Safety'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isHi
              ? 'स्वैच्छिक कल्याण कार्यक्रम, गोपनीय व्यावसायिक स्वास्थ्य पृथक्करण, कार्यस्थल संपर्क रिपोर्टिंग और रोस्टर-आधारित कार्यभार जागरूकता।'
              : 'Voluntary staff wellbeing resources, isolated occupational health governance, workplace hazard inspections, and read-only shift workload awareness.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="bg-transparent text-slate-700 dark:text-slate-200 font-medium focus:outline-none"
              aria-label="Filter by clinic branch"
            >
              <option value="all">{isHi ? 'सभी शाखाएं' : 'All Branches'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {canApproveOrAlert && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDispatchAlerts}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <BellRing className="w-3.5 h-3.5 text-teal-600" />
              <span>{isHi ? 'रिमाइंडर भेजें' : 'Dispatch Reminders'}</span>
            </button>
          )}

          {canExportSafety && (
            <button
              type="button"
              disabled={busy}
              onClick={handleExportOperationalCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isHi ? 'सुरक्षा CSV निर्यात' : 'Export Safety CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & WORKLOAD AWARENESS */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Governance Safeguard Summary */}
          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
              <span>Privacy, Non-Surveillance &amp; Clinical Boundaries</span>
            </div>
            <p>{STAFF_WELLNESS_DISCLOSURES.voluntaryParticipationNotice}</p>
            <p className="text-slate-500 dark:text-slate-400">
              {STAFF_WELLNESS_DISCLOSURES.occupationalHealthPrivacyNotice}
            </p>
          </div>

          {/* 4-Column Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Voluntary Wellness Programmes
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.activeProgramsCount}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {summary.aggregateParticipantCount} opt-ins · {summary.totalOptionalCheckInsCount} optional check-ins
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Open Exposure Incidents
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.openExposureIncidentsCount}
              </div>
              <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
                {summary.immediateEscalationIncidentsCount} escalated · {summary.pendingOhReviewsCount} OH reviews open
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Safety Inspections Pending
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.scheduledInspectionsCount}
              </div>
              <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                {summary.inspectionsPendingVerificationCount} awaiting verification · {summary.highOrCriticalHazardCount} high/critical
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Workload &amp; Coverage Advisories
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {summary.staffWorkloadAdvisoryCount}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                {summary.missingCoverageAlertsCount} coverage gaps · {summary.openSupportRequestsCount} support tickets
              </div>
            </div>
          </div>

          {/* Read-only Workload & Fatigue Awareness */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Read-Only Roster Workload &amp; Shift-Rest Awareness
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {workloadAwareness.operationalNotice}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                  aria-label="Workload period start"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                  aria-label="Workload period end"
                />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setPolicyForm({
                        maxConsecutiveShiftDays: workloadFatiguePolicy.maxConsecutiveShiftDays,
                        minRestHoursBetweenShifts: workloadFatiguePolicy.minRestHoursBetweenShifts,
                        maxWeeklyScheduledHours: workloadFatiguePolicy.maxWeeklyScheduledHours,
                        maxOvernightShiftsPerWeek: workloadFatiguePolicy.maxOvernightShiftsPerWeek,
                      });
                      setShowPolicyEditor(!showPolicyEditor);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Configure Thresholds
                  </button>
                )}
              </div>
            </div>

            {showPolicyEditor && isAdmin && (
              <form
                onSubmit={handleSavePolicy}
                className="px-5 py-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Max Consecutive Days</label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={policyForm.maxConsecutiveShiftDays}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, maxConsecutiveShiftDays: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Min Rest Hours</label>
                  <input
                    type="number"
                    min={4}
                    max={24}
                    step={0.5}
                    value={policyForm.minRestHoursBetweenShifts}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        minRestHoursBetweenShifts: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Weekly Hours</label>
                  <input
                    type="number"
                    min={16}
                    max={84}
                    value={policyForm.maxWeeklyScheduledHours}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, maxWeeklyScheduledHours: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Overnight Shifts / Wk</label>
                  <input
                    type="number"
                    min={0}
                    max={7}
                    value={policyForm.maxOvernightShiftsPerWeek}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        maxOvernightShiftsPerWeek: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                >
                  Save Thresholds
                </button>
              </form>
            )}

            <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              <span>Policy: Max {workloadAwareness.policySnapshot.maxConsecutiveShiftDays} consecutive days</span>
              <span>·</span>
              <span>Min rest {workloadAwareness.policySnapshot.minRestHoursBetweenShifts}h between shifts</span>
              <span>·</span>
              <span>Max {workloadAwareness.policySnapshot.maxWeeklyScheduledHours}h / week</span>
              <span>·</span>
              <span>Max {workloadAwareness.policySnapshot.maxOvernightShiftsPerWeek} overnight / week</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Staff Member</th>
                    <th className="py-2.5 px-4 font-semibold">Branch / Dept</th>
                    <th className="py-2.5 px-4 font-semibold">Scheduled Hrs</th>
                    <th className="py-2.5 px-4 font-semibold">Consecutive Days</th>
                    <th className="py-2.5 px-4 font-semibold">Overnight</th>
                    <th className="py-2.5 px-4 font-semibold">Status &amp; Advisory Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {workloadAwareness.staffWarnings.map((item) => (
                    <tr key={item.staffUid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.staffName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.staffRole} · {item.staffId}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {getBranchName(item.branchId)} · {item.department}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {item.weeklyScheduledHours}h
                        {typeof item.minObservedRestHours === 'number' && (
                          <span className="block text-[11px] text-slate-500">
                            Min rest: {item.minObservedRestHours}h
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {item.consecutiveScheduledDays}d
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        {item.overnightShiftsCount}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            item.severity === 'Elevated Workload'
                              ? 'text-rose-600 dark:text-rose-400'
                              : item.severity === 'Advisory'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {item.severity}
                        </span>
                        {item.warningReasons.length > 0 ? (
                          <ul className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 list-disc list-inside">
                            {item.warningReasons.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                        ) : (
                          <div className="text-[11px] text-slate-500">Within scheduled thresholds</div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {workloadAwareness.staffWarnings.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No scheduled staff records found for the selected period and branch filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {workloadAwareness.missingCoverageAlerts.length > 0 && (
              <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-amber-50/60 dark:bg-amber-950/20 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200 mb-1">
                  Missing Coverage / Open Shift Alerts ({workloadAwareness.missingCoverageAlerts.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                  {workloadAwareness.missingCoverageAlerts.slice(0, 6).map((alert) => (
                    <div key={alert.shiftId}>
                      <span className="font-mono font-semibold">{alert.shiftCode}</span> ({alert.date} ·{' '}
                      {getBranchName(alert.branchId)} · {alert.department}): {alert.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VOLUNTARY WELLNESS & OPTIONAL CHECK-INS */}
      {activeTab === 'wellness' && (
        <div className="space-y-5">
          <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-900 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Voluntary Wellbeing &amp; Non-Surveillance Guarantee</p>
              <p className="mt-0.5">{STAFF_WELLNESS_DISCLOSURES.voluntaryParticipationNotice}</p>
              <p className="mt-0.5 opacity-90">{STAFF_WELLNESS_DISCLOSURES.nonSurveillanceNotice}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Optional Non-Sensitive Check-In */}
            <form
              onSubmit={handleSubmitCheckIn}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5 text-xs"
            >
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Optional Wellbeing Check-In
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Non-sensitive reflection saved privately to your account ({todayIso}). Zero medical labels or automated scoring.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Energy Band
                </label>
                <select
                  value={checkInForm.energyBand}
                  onChange={(e) =>
                    setCheckInForm({ ...checkInForm, energyBand: e.target.value as WellnessEnergyBand })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Energized">Energized</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Stretched">Stretched</option>
                  <option value="Need Break">Need Break</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Shift Workload Feel
                </label>
                <select
                  value={checkInForm.workloadFeel}
                  onChange={(e) =>
                    setCheckInForm({
                      ...checkInForm,
                      workloadFeel: e.target.value as WellnessWorkloadFeel,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Manageable">Manageable</option>
                  <option value="Busy">Busy</option>
                  <option value="Heavy">Heavy</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkInForm.restedBeforeShift}
                  onChange={(e) =>
                    setCheckInForm({ ...checkInForm, restedBeforeShift: e.target.checked })
                  }
                  className="rounded text-teal-600"
                />
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Had adequate rest interval before shift
                </span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Non-Sensitive Operational Note
                </label>
                <textarea
                  rows={2}
                  value={checkInForm.nonSensitiveNote}
                  onChange={(e) =>
                    setCheckInForm({ ...checkInForm, nonSensitiveNote: e.target.value })
                  }
                  placeholder="Optional break/ergonomics note (no medical details)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-60"
              >
                Save Private Check-In
              </button>

              {myRecentCheckIns.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Your Recent Private Check-Ins
                  </div>
                  {myRecentCheckIns.slice(0, 3).map((chk) => (
                    <div
                      key={chk.id}
                      className="text-[11px] text-slate-500 flex items-center justify-between gap-2"
                    >
                      <span>
                        {chk.checkedInDate} · {chk.energyBand} · {chk.workloadFeel}
                      </span>
                      <span>{chk.restedBeforeShift ? 'Rested' : 'Short Rest'}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Programmes & Aggregate Stats */}
            <div className="lg:col-span-2 space-y-4">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-6 tabular-nums">
                  <div>
                    <div className="text-slate-500">Active Programmes</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white">
                      {wellnessAggregateStats.activeProgramsCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Aggregate Opt-Ins</div>
                    <div className="text-lg font-bold text-teal-600 dark:text-teal-400">
                      {wellnessAggregateStats.enrolledParticipantsCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Optional Check-Ins</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white">
                      {wellnessAggregateStats.optionalCheckInsCount}
                    </div>
                  </div>
                  {wellnessAggregateStats.restedPercentage !== null && (
                    <div>
                      <div className="text-slate-500">Adequate Rest Rate</div>
                      <div className="text-lg font-bold text-slate-900 dark:text-white">
                        {wellnessAggregateStats.restedPercentage}%
                      </div>
                    </div>
                  )}
                </div>

                {(isAdmin || isSafetyLead || isOhLead) && (
                  <button
                    type="button"
                    onClick={() => setShowCreateProgramModal(true)}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Publish Wellness Programme</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {wellnessPrograms.map((prog) => {
                  const myRec = myEnrollmentByProgram.get(prog.id);
                  const isEnrolled = Boolean(myRec?.participating);
                  const isDeclined = Boolean(myRec && !myRec.participating);
                  return (
                    <div
                      key={prog.id}
                      className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                            <span>{prog.programCode}</span>
                            <span>·</span>
                            <span>{prog.category}</span>
                            {prog.scheduleLabel && (
                              <>
                                <span>·</span>
                                <span>{prog.scheduleLabel}</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {prog.title}
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap shrink-0">
                          {isEnrolled
                            ? 'Voluntarily Enrolled'
                            : isDeclined
                            ? myRec?.withdrawnAt
                              ? 'Withdrawn (Zero Penalty)'
                              : 'Declined (Zero Penalty)'
                            : 'Optional'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{prog.description}</p>
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-600 dark:text-slate-400">
                        <strong>Guidance:</strong> {prog.resourceGuidance}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-400">
                          Scope:{' '}
                          {prog.branchScopeIds.length === 0
                            ? 'All Clinic Branches'
                            : prog.branchScopeIds.map(getBranchName).join(', ')}
                        </span>
                        <div className="flex items-center gap-2">
                          {!isEnrolled && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleProgramAction(prog, 'enroll')}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Opt In Voluntarily
                            </button>
                          )}
                          {isEnrolled && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleProgramAction(prog, 'withdraw')}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                            >
                              Withdraw
                            </button>
                          )}
                          {!isEnrolled && !isDeclined && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleProgramAction(prog, 'decline')}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                            >
                              Decline (No Penalty)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: OCCUPATIONAL HEALTH RECORDS (SPLIT CONFIDENTIALITY) */}
      {activeTab === 'occupationalHealth' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Split-Collection Occupational Health Governance</span>
              </div>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {isOhLead
                  ? 'Authorized Occupational Health Professional Session'
                  : isAdmin
                  ? 'Administrative Tracking View (Confidential Clinical Notes Hidden)'
                  : 'Personal OH Status View'}
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              {STAFF_WELLNESS_DISCLOSURES.humanMedicalApprovalNotice}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500">
              Showing {filteredOhRecords.length} occupational health record(s) in current scope.
            </div>
            {(isAdmin || isOhLead) && (
              <button
                type="button"
                onClick={() => {
                  setOhAdminForm((prev) => ({
                    ...prev,
                    staffIdOrUid: activeStaffList[0]?.uid || activeStaffList[0]?.id || '',
                    assignedOhReviewerIdOrUid:
                      ohReviewerCandidates[0]?.uid || ohReviewerCandidates[0]?.id || '',
                  }));
                  setShowCreateOhModal(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create OH Tracking Record</span>
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Reference &amp; Staff</th>
                    <th className="py-2.5 px-4 font-semibold">Assessment Type</th>
                    <th className="py-2.5 px-4 font-semibold">Fitness &amp; Work Restriction</th>
                    <th className="py-2.5 px-4 font-semibold">OH Reviewer &amp; Dates</th>
                    <th className="py-2.5 px-4 font-semibold">Verification / Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOhRecords.map((rec) => {
                    const conf = confidentialByRecordId.get(rec.id);
                    const canAssessThis =
                      isOhLead && (currentUser?.uid || currentUser?.id) !== rec.staffUid;
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-mono text-[11px] text-slate-500">
                            {rec.recordCode} · {getBranchName(rec.branchId)}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {rec.staffName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.staffRole} · {rec.department}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {rec.assessmentType}
                          </div>
                          <div className={`text-[11px] font-semibold ${OH_STATUS_TONE[rec.assessmentStatus]}`}>
                            {rec.assessmentStatus}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {rec.fitnessForDutyStatus}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Restriction: {rec.workRestrictionStatus}
                            {rec.workRestrictionReviewDate
                              ? ` (Review ${formatDate(rec.workRestrictionReviewDate)})`
                              : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                          <div>Reviewer: {rec.assignedOhReviewerName || 'Unassigned'}</div>
                          {rec.followUpDueDate && (
                            <div className="font-mono">Follow-up: {rec.followUpDueDate}</div>
                          )}
                          {rec.approvedByOhName && (
                            <div className="text-emerald-700 dark:text-emerald-400">
                              Signed by {rec.approvedByOhName}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 space-y-1.5">
                          <div className="text-[11px] text-slate-500">
                            Doc: {rec.documentVerificationStatus}
                            {rec.privateDocumentFileName ? ` (${rec.privateDocumentFileName})` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {canAssessThis && (
                              <button
                                type="button"
                                onClick={() => void openOhAssessmentModal(rec)}
                                className="px-2.5 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                OH Review &amp; Sign-Off
                              </button>
                            )}
                            {conf ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await logConfidentialOhAccess(rec.id, 'View Confidential OH Summary');
                                  setViewingOhConfidentialId(
                                    viewingOhConfidentialId === rec.id ? null : rec.id
                                  );
                                }}
                                className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>
                                  {viewingOhConfidentialId === rec.id
                                    ? 'Hide OH Note'
                                    : 'View Confidential OH Note'}
                                </span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                Clinical note restricted to OH Lead
                              </span>
                            )}
                          </div>
                          {viewingOhConfidentialId === rec.id && conf && (
                            <div className="mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
                              <div>
                                <strong>OH Summary:</strong> {conf.confidentialAssessmentSummary}
                              </div>
                              <div>
                                <strong>Protocol Guidance:</strong> {conf.restrictedProtocolGuidance}
                              </div>
                              {conf.supportingDocumentRef && (
                                <div className="font-mono text-slate-500">
                                  Private Ref: {conf.supportingDocumentRef}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredOhRecords.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No occupational health records available for your access scope.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WORKPLACE EXPOSURES & SAFETY INSPECTIONS */}
      {activeTab === 'exposuresInspections' && (
        <div className="space-y-6">
          {/* Clinic Emergency Protocol Strip */}
          <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Immediate Exposure &amp; Workplace Safety Protocol</p>
              <p className="mt-0.5">{STAFF_WELLNESS_DISCLOSURES.exposureProtocolNotice}</p>
            </div>
          </div>

          {/* Exposure Incidents */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Workplace Exposure &amp; Safety Incidents
                </h2>
                <p className="text-[11px] text-slate-500">
                  Confidential reporter shielding with Safety Incident, IPC, Maintenance, and OH tracking links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportExposureModal(true)}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Report Workplace Exposure</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredExposures.map((inc) => (
                <div key={inc.id} className="p-4 text-xs space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {inc.exposureCode}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {inc.category}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">
                        {getBranchName(inc.branchId)} · {inc.department} ({inc.locationArea})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-semibold ${EXPOSURE_STATUS_TONE[inc.followUpStatus]}`}>
                        {inc.followUpStatus}
                      </span>
                      {inc.followUpStatus !== 'Verified & Closed' &&
                        (isAdmin || isSafetyLead || isOhLead) && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingExposure(inc);
                              setExposureReviewForm({
                                assignedReviewerIdOrUid: inc.assignedReviewerUid || '',
                                followUpStatus:
                                  inc.followUpStatus === 'Reported' ||
                                  inc.followUpStatus === 'Escalated'
                                    ? 'Under Review'
                                    : inc.followUpStatus,
                                addCorrectiveActionRef: '',
                                linkedOhRecordId: inc.linkedOhRecordId || '',
                                createFollowUpTask: false,
                                taskTitle: `Exposure Follow-Up: ${inc.exposureCode}`,
                                taskDueDate: addDaysToIsoDateForUi(todayIso, 2),
                                notes: '',
                              });
                            }}
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Manage Follow-Up
                          </button>
                        )}
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{inc.description}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span>Date: {inc.incidentDate}</span>
                    <span>Reporter: {inc.reportedByName}</span>
                    <span>Escalation: {inc.immediateEscalationStatus}</span>
                    {inc.assignedReviewerName && (
                      <span>Reviewer: {inc.assignedReviewerName}</span>
                    )}
                    {inc.correctiveActionRefs.length > 0 && (
                      <span>CAPA/Tasks: {inc.correctiveActionRefs.join(', ')}</span>
                    )}
                    {inc.linkedSafetyIncidentRef && (
                      <span>Safety Ref: {inc.linkedSafetyIncidentRef}</span>
                    )}
                  </div>
                </div>
              ))}
              {filteredExposures.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-500">
                  No workplace exposure incidents recorded in this branch scope.
                </div>
              )}
            </div>
          </div>

          {/* Workplace Safety Inspections */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Workplace Safety &amp; Ergonomics Inspections
                </h2>
                <p className="text-[11px] text-slate-500">
                  {STAFF_WELLNESS_DISCLOSURES.nonCertificationInspectionNotice}
                </p>
              </div>
              {(isAdmin || isSafetyLead) && (
                <button
                  type="button"
                  onClick={() => {
                    setInspectionScheduleForm((prev) => ({
                      ...prev,
                      inspectorIdOrUid:
                        activeStaffList[0]?.uid || activeStaffList[0]?.id || '',
                    }));
                    setShowScheduleInspectionModal(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule Inspection</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredInspections.map((insp) => {
                const canRecord =
                  !insp.isFinalized &&
                  ((currentUser?.uid || currentUser?.id) === insp.inspectorUid ||
                    isAdmin ||
                    isSafetyLead);
                const canVerifyClose =
                  !insp.isFinalized &&
                  (isAdmin || isSafetyLead) &&
                  ((currentUser?.uid || currentUser?.id) !== insp.inspectorUid || isAdmin);
                return (
                  <div key={insp.id} className="p-4 text-xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                          <span>{insp.inspectionCode}</span>
                          <span>·</span>
                          <span>{insp.areaType}</span>
                          <span>·</span>
                          <span>{getBranchName(insp.branchId)}</span>
                          <span>·</span>
                          <span>Due {insp.dueDate}</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {insp.title}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`font-semibold ${
                            insp.overallRiskLevel === 'Critical' ||
                            insp.overallRiskLevel === 'High'
                              ? 'text-rose-600 dark:text-rose-400'
                              : insp.overallRiskLevel === 'Moderate'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {insp.overallRiskLevel} Risk · {insp.status}
                        </span>
                        {canRecord && (
                          <button
                            type="button"
                            onClick={() => openInspectionFindingsModal(insp)}
                            className="px-2.5 py-1 rounded-md bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                          >
                            Checklist &amp; Findings
                          </button>
                        )}
                        {canVerifyClose && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyingInspection(insp);
                              setVerificationNotes('');
                            }}
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Verify &amp; Finalize
                          </button>
                        )}
                      </div>
                    </div>
                    {insp.findingsSummary && (
                      <p className="text-slate-600 dark:text-slate-300">{insp.findingsSummary}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span>Inspector: {insp.inspectorName}</span>
                      <span>
                        Items:{' '}
                        {insp.checklistItems.filter((c) => c.result === 'Pass').length}/
                        {insp.checklistItems.length} Pass
                      </span>
                      {insp.correctiveActionOwnerName && (
                        <span>
                          Action Owner: {insp.correctiveActionOwnerName} (Due{' '}
                          {insp.correctiveActionDueDate || insp.dueDate})
                        </span>
                      )}
                      {insp.isFinalized && insp.verifiedByName && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Immutable Closure Verified by {insp.verifiedByName}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredInspections.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-500">
                  No workplace safety inspections scheduled in this branch scope.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPPORT REQUESTS & WORKLOAD CONCERNS */}
      {activeTab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleSubmitSupport}
            className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5 text-xs h-fit"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Request Wellness or Fatigue Support
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Confidential channel for fatigue, schedule rest, ergonomics, or Occupational Health callbacks.
              </p>
            </div>

            <div>
              <label className="block font-semibold mb-1">Category</label>
              <select
                value={supportForm.category}
                onChange={(e) =>
                  setSupportForm({
                    ...supportForm,
                    category: e.target.value as WellnessSupportRequestCategory,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {WELLNESS_SUPPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Preferred Follow-Up Channel</label>
              <select
                value={supportForm.preferredFollowUpChannel}
                onChange={(e) =>
                  setSupportForm({
                    ...supportForm,
                    preferredFollowUpChannel:
                      e.target.value as StaffWellnessSupportRequestRecord['preferredFollowUpChannel'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="Private Phone / Call">Private Phone / Call</option>
                <option value="In-Person Confidential">In-Person Confidential</option>
                <option value="Clinic Workflow Task">Clinic Workflow Task</option>
              </select>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={supportForm.isConfidential}
                onChange={(e) =>
                  setSupportForm({ ...supportForm, isConfidential: e.target.checked })
                }
                className="rounded text-teal-600"
              />
              <span className="font-medium">
                Mark as Confidential (restricted to assigned reviewer &amp; OH/Safety leads)
              </span>
            </label>

            <div>
              <label className="block font-semibold mb-1">Support Details</label>
              <textarea
                rows={3}
                required
                value={supportForm.summary}
                onChange={(e) => setSupportForm({ ...supportForm, summary: e.target.value })}
                placeholder="Describe schedule, ergonomics, or workplace support needs..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              Submit Support Request
            </button>
          </form>

          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Support &amp; Follow-Up Queue ({filteredSupportRequests.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSupportRequests.map((req) => {
                const isOwn = (currentUser?.uid || currentUser?.id) === req.staffUid;
                const canManageReq =
                  req.status !== 'Closed' &&
                  (isAdmin || isSafetyLead || isOhLead) &&
                  !(req.category === 'Confidential OH Callback Request' && !isOhLead && !isAdmin);
                return (
                  <div key={req.id} className="p-4 text-xs space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {req.requestCode}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold">{req.category}</span>
                        {req.isConfidential && (
                          <span className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Confidential
                          </span>
                        )}
                      </div>
                      <span className="font-semibold text-teal-700 dark:text-teal-300">
                        {req.status}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{req.summary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Staff: {req.staffName} · {getBranchName(req.branchId)} ·{' '}
                        {req.preferredFollowUpChannel}
                        {req.assignedReviewerName ? ` · Reviewer: ${req.assignedReviewerName}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {canManageReq && (
                          <button
                            type="button"
                            onClick={() => {
                              setManagingSupportRequest(req);
                              setSupportAssignForm({
                                assignedReviewerIdOrUid:
                                  req.assignedReviewerUid ||
                                  activeStaffList[0]?.uid ||
                                  activeStaffList[0]?.id ||
                                  '',
                                status: 'In Follow-Up',
                                followUpNotes: req.followUpNotes || '',
                                createWorkflowTask: !req.linkedTaskId,
                                taskDueDate: addDaysToIsoDateForUi(todayIso, 2),
                              });
                            }}
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Assign / Follow Up
                          </button>
                        )}
                        {isOwn && req.status !== 'Acknowledged' && req.status !== 'Closed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              acknowledgeOrCloseWellnessSupport({
                                requestId: req.id,
                                action: 'acknowledge',
                              }).then(() =>
                                notifyResult('success', `Acknowledged ${req.requestCode}.`)
                              )
                            }
                            className="px-2.5 py-1 rounded-md bg-teal-600 text-white font-semibold cursor-pointer"
                          >
                            Acknowledge
                          </button>
                        )}
                        {(isOwn || isAdmin || isSafetyLead || isOhLead) && req.status !== 'Closed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              acknowledgeOrCloseWellnessSupport({
                                requestId: req.id,
                                action: 'close',
                                notes: 'Support follow-up completed.',
                              }).then(() => notifyResult('success', `Closed ${req.requestCode}.`))
                            }
                            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                          >
                            Close
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredSupportRequests.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-500">
                  No support requests visible in your current scope.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE WELLNESS PROGRAMME */}
      {showCreateProgramModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Publish Voluntary Wellness Programme
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateProgramModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProgram} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Programme Title *</label>
                <input
                  type="text"
                  required
                  value={programForm.title}
                  onChange={(e) => setProgramForm({ ...programForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={programForm.category}
                    onChange={(e) =>
                      setProgramForm({
                        ...programForm,
                        category: e.target.value as WellnessProgramCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {WELLNESS_PROGRAM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Branch Scope</label>
                  <select
                    value={programForm.branchScopeId}
                    onChange={(e) =>
                      setProgramForm({ ...programForm, branchScopeId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="all">All Clinic Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Description *</label>
                <textarea
                  rows={2}
                  required
                  value={programForm.description}
                  onChange={(e) => setProgramForm({ ...programForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Wellbeing Resource Guidance</label>
                <textarea
                  rows={2}
                  value={programForm.resourceGuidance}
                  onChange={(e) =>
                    setProgramForm({ ...programForm, resourceGuidance: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateProgramModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Publish Programme
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE OH ADMIN TRACKING RECORD */}
      {showCreateOhModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Create Administrative Occupational Health Tracking Record
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateOhModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateOhAdmin} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Staff Member *</label>
                <select
                  required
                  value={ohAdminForm.staffIdOrUid}
                  onChange={(e) =>
                    setOhAdminForm({ ...ohAdminForm, staffIdOrUid: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {activeStaffList.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role} · {s.department})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Assessment Type</label>
                  <select
                    value={ohAdminForm.assessmentType}
                    onChange={(e) =>
                      setOhAdminForm({
                        ...ohAdminForm,
                        assessmentType: e.target.value as OccupationalHealthAssessmentType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {OCCUPATIONAL_ASSESSMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned OH Reviewer</label>
                  <select
                    value={ohAdminForm.assignedOhReviewerIdOrUid}
                    onChange={(e) =>
                      setOhAdminForm({
                        ...ohAdminForm,
                        assignedOhReviewerIdOrUid: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Pending Assignment</option>
                    {ohReviewerCandidates.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} (Authorized OH Lead)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Follow-Up Due Date</label>
                  <input
                    type="date"
                    value={ohAdminForm.followUpDueDate}
                    onChange={(e) =>
                      setOhAdminForm({ ...ohAdminForm, followUpDueDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Private Document Key (Optional)</label>
                  <input
                    type="text"
                    value={ohAdminForm.privateDocumentKey}
                    onChange={(e) =>
                      setOhAdminForm({ ...ohAdminForm, privateDocumentKey: e.target.value })
                    }
                    placeholder="private/oh-docs/branch-main/ref.pdf"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Non-Medical Administrative Note</label>
                <textarea
                  rows={2}
                  value={ohAdminForm.nonMedicalSummary}
                  onChange={(e) =>
                    setOhAdminForm({ ...ohAdminForm, nonMedicalSummary: e.target.value })
                  }
                  placeholder="Operational scheduling purpose only (do NOT enter diagnoses)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateOhModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Create Tracking Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: OH CLINICAL ASSESSMENT & CONFIDENTIAL SIGN-OFF (OH PROFESSIONAL ONLY) */}
      {assessingOhRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Occupational Health Clinical Assessment ({assessingOhRecord.recordCode})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Staff: {assessingOhRecord.staffName} · Confidential notes isolated from Admin/HR
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssessingOhRecord(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOhAssessment} className="p-5 space-y-3 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Fitness for Duty Status *</label>
                  <select
                    value={ohClinicalForm.fitnessForDutyStatus}
                    onChange={(e) =>
                      setOhClinicalForm({
                        ...ohClinicalForm,
                        fitnessForDutyStatus: e.target.value as OccupationalFitnessStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {OCCUPATIONAL_FITNESS_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Work Restriction Status</label>
                  <select
                    value={ohClinicalForm.workRestrictionStatus}
                    onChange={(e) =>
                      setOhClinicalForm({
                        ...ohClinicalForm,
                        workRestrictionStatus: e.target.value as OccupationalWorkRestrictionType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {OCCUPATIONAL_RESTRICTION_TYPES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Restriction Review Date</label>
                  <input
                    type="date"
                    value={ohClinicalForm.workRestrictionReviewDate}
                    onChange={(e) =>
                      setOhClinicalForm({
                        ...ohClinicalForm,
                        workRestrictionReviewDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={ohClinicalForm.followUpDueDate}
                    onChange={(e) =>
                      setOhClinicalForm({ ...ohClinicalForm, followUpDueDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Document Status</label>
                  <select
                    value={ohClinicalForm.documentVerificationStatus}
                    onChange={(e) =>
                      setOhClinicalForm({
                        ...ohClinicalForm,
                        documentVerificationStatus:
                          e.target.value as OccupationalDocumentVerificationStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Unverified">Unverified</option>
                    <option value="Pending Verification">Pending Verification</option>
                    <option value="Verified">Verified</option>
                    <option value="Expired">Expired</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Confidential OH Summary (Isolated Collection) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={ohClinicalForm.confidentialAssessmentSummary}
                  onChange={(e) =>
                    setOhClinicalForm({
                      ...ohClinicalForm,
                      confidentialAssessmentSummary: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Restricted Clinic Protocol Guidance *
                </label>
                <textarea
                  rows={2}
                  required
                  value={ohClinicalForm.restrictedProtocolGuidance}
                  onChange={(e) =>
                    setOhClinicalForm({
                      ...ohClinicalForm,
                      restrictedProtocolGuidance: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ohClinicalForm.approveDecision}
                  onChange={(e) =>
                    setOhClinicalForm({ ...ohClinicalForm, approveDecision: e.target.checked })
                  }
                  className="rounded text-teal-600"
                />
                <span className="font-semibold">
                  Approve Human Occupational Health Sign-Off
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssessingOhRecord(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save &amp; Sign OH Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REPORT WORKPLACE EXPOSURE */}
      {showReportExposureModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Report Workplace Exposure / Safety Incident
              </h3>
              <button
                type="button"
                onClick={() => setShowReportExposureModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReportExposure} className="p-5 space-y-3 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Incident Category *</label>
                  <select
                    value={exposureForm.category}
                    onChange={(e) =>
                      setExposureForm({
                        ...exposureForm,
                        category: e.target.value as WorkplaceExposureCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {WORKPLACE_EXPOSURE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Clinic Branch *</label>
                  <select
                    value={exposureForm.branchId}
                    onChange={(e) => setExposureForm({ ...exposureForm, branchId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={exposureForm.department}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, department: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Exact Location *</label>
                  <input
                    type="text"
                    required
                    value={exposureForm.locationArea}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, locationArea: e.target.value })
                    }
                    placeholder="Phlebotomy Bay / Lab"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={exposureForm.incidentDate}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, incidentDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Operational Description (No Diagnoses / Medications) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={exposureForm.description}
                  onChange={(e) =>
                    setExposureForm({ ...exposureForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Link Safety Incident (Optional)</label>
                  <select
                    value={exposureForm.linkedSafetyIncidentId}
                    onChange={(e) =>
                      setExposureForm({
                        ...exposureForm,
                        linkedSafetyIncidentId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">None</option>
                    {patientSafetyIncidents.map((si) => (
                      <option key={si.id} value={si.id}>
                        {si.incidentReference} · {si.category}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Link IPC Incident (Optional)</label>
                  <select
                    value={exposureForm.linkedIpcIncidentId}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, linkedIpcIncidentId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">None</option>
                    {ipcIncidents.map((ii) => (
                      <option key={ii.id} value={ii.id}>
                        {ii.incidentCode || ii.id} · {ii.category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exposureForm.confidentialReport}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, confidentialReport: e.target.checked })
                    }
                    className="rounded text-teal-600"
                  />
                  <span>Confidential Reporting (hide reporter identity outside Safety/OH leads)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exposureForm.immediateEscalation}
                    onChange={(e) =>
                      setExposureForm({ ...exposureForm, immediateEscalation: e.target.checked })
                    }
                    className="rounded text-rose-600"
                  />
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    Trigger Immediate Safety &amp; OH Escalation Notice
                  </span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReportExposureModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Submit Exposure Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE EXPOSURE FOLLOW-UP */}
      {reviewingExposure && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Exposure Follow-Up ({reviewingExposure.exposureCode})
              </h3>
              <button
                type="button"
                onClick={() => setReviewingExposure(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateExposureReview} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Next Follow-Up Status</label>
                  <select
                    value={exposureReviewForm.followUpStatus}
                    onChange={(e) =>
                      setExposureReviewForm({
                        ...exposureReviewForm,
                        followUpStatus: e.target.value as WorkplaceExposureFollowUpStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Under Review">Under Review</option>
                    <option value="Corrective Action Assigned">Corrective Action Assigned</option>
                    <option value="Follow-Up Pending">Follow-Up Pending</option>
                    <option value="Verified & Closed">Verified &amp; Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Safety/OH Reviewer</label>
                  <select
                    value={exposureReviewForm.assignedReviewerIdOrUid}
                    onChange={(e) =>
                      setExposureReviewForm({
                        ...exposureReviewForm,
                        assignedReviewerIdOrUid: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">Keep Current</option>
                    {activeStaffList.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Corrective Action Reference (Optional)</label>
                <input
                  type="text"
                  value={exposureReviewForm.addCorrectiveActionRef}
                  onChange={(e) =>
                    setExposureReviewForm({
                      ...exposureReviewForm,
                      addCorrectiveActionRef: e.target.value,
                    })
                  }
                  placeholder="CAPA-SHP-009"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Review / Verification Notes *</label>
                <textarea
                  rows={2}
                  required
                  value={exposureReviewForm.notes}
                  onChange={(e) =>
                    setExposureReviewForm({ ...exposureReviewForm, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewingExposure(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save Follow-Up
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE SAFETY INSPECTION */}
      {showScheduleInspectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Schedule Workplace Safety Inspection
              </h3>
              <button
                type="button"
                onClick={() => setShowScheduleInspectionModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleScheduleInspection} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Inspection Title *</label>
                <input
                  type="text"
                  required
                  value={inspectionScheduleForm.title}
                  onChange={(e) =>
                    setInspectionScheduleForm({ ...inspectionScheduleForm, title: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Clinic Area *</label>
                  <select
                    value={inspectionScheduleForm.areaType}
                    onChange={(e) =>
                      setInspectionScheduleForm({
                        ...inspectionScheduleForm,
                        areaType: e.target.value as SafetyInspectionAreaType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {SAFETY_INSPECTION_AREA_TYPES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Inspector *</label>
                  <select
                    required
                    value={inspectionScheduleForm.inspectorIdOrUid}
                    onChange={(e) =>
                      setInspectionScheduleForm({
                        ...inspectionScheduleForm,
                        inspectorIdOrUid: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {activeStaffList.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Branch</label>
                  <select
                    value={inspectionScheduleForm.branchId}
                    onChange={(e) =>
                      setInspectionScheduleForm({
                        ...inspectionScheduleForm,
                        branchId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Scheduled Date</label>
                  <input
                    type="date"
                    required
                    value={inspectionScheduleForm.scheduledDate}
                    onChange={(e) =>
                      setInspectionScheduleForm({
                        ...inspectionScheduleForm,
                        scheduledDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={inspectionScheduleForm.dueDate}
                    onChange={(e) =>
                      setInspectionScheduleForm({
                        ...inspectionScheduleForm,
                        dueDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Additional Checklist Items (Optional, one per line)
                </label>
                <textarea
                  rows={2}
                  value={inspectionScheduleForm.customChecklistLine}
                  onChange={(e) =>
                    setInspectionScheduleForm({
                      ...inspectionScheduleForm,
                      customChecklistLine: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleInspectionModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Schedule Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD INSPECTION CHECKLIST FINDINGS */}
      {inspectingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Checklist Findings ({inspectingRecord.inspectionCode} · {inspectingRecord.areaType})
              </h3>
              <button
                type="button"
                onClick={() => setInspectingRecord(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveInspectionFindings}
              className="p-5 space-y-3 max-h-[78vh] overflow-y-auto"
            >
              <div className="space-y-2">
                {inspectionChecklistDraft.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.itemTitle}
                      </span>
                      <select
                        value={item.result}
                        onChange={(e) => {
                          const next = [...inspectionChecklistDraft];
                          next[idx] = {
                            ...next[idx],
                            result: e.target.value as SafetyInspectionChecklistItem['result'],
                          };
                          setInspectionChecklistDraft(next);
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Pass">Pass</option>
                        <option value="Attention Needed">Attention Needed</option>
                        <option value="Hazard Flagged">Hazard Flagged</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </div>
                    {(item.result === 'Attention Needed' || item.result === 'Hazard Flagged') && (
                      <input
                        type="text"
                        placeholder="Corrective action required..."
                        value={item.correctiveActionAssigned || ''}
                        onChange={(e) => {
                          const next = [...inspectionChecklistDraft];
                          next[idx] = { ...next[idx], correctiveActionAssigned: e.target.value };
                          setInspectionChecklistDraft(next);
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Overall Risk Level</label>
                  <select
                    value={inspectionFindingsForm.overallRiskLevel}
                    onChange={(e) =>
                      setInspectionFindingsForm({
                        ...inspectionFindingsForm,
                        overallRiskLevel: e.target.value as SafetyInspectionRiskLevel,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Low">Low</option>
                    <option value="Moderate">Moderate</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Corrective Action Owner</label>
                  <select
                    value={inspectionFindingsForm.correctiveActionOwnerIdOrUid}
                    onChange={(e) =>
                      setInspectionFindingsForm({
                        ...inspectionFindingsForm,
                        correctiveActionOwnerIdOrUid: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">None (All Passed)</option>
                    {activeStaffList.map((s) => (
                      <option key={s.id} value={s.uid || s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Action Due Date</label>
                  <input
                    type="date"
                    value={inspectionFindingsForm.correctiveActionDueDate}
                    onChange={(e) =>
                      setInspectionFindingsForm({
                        ...inspectionFindingsForm,
                        correctiveActionDueDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Link Maintenance Request (Optional)</label>
                  <select
                    value={inspectionFindingsForm.linkedMaintenanceRequestId}
                    onChange={(e) =>
                      setInspectionFindingsForm({
                        ...inspectionFindingsForm,
                        linkedMaintenanceRequestId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">None</option>
                    {maintenanceRequests.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.requestCode} · {m.assetName || m.department}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Link IPC Audit (Optional)</label>
                  <select
                    value={inspectionFindingsForm.linkedIpcAuditId}
                    onChange={(e) =>
                      setInspectionFindingsForm({
                        ...inspectionFindingsForm,
                        linkedIpcAuditId: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">None</option>
                    {ipcAudits.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.auditCode || a.id} · {a.title || a.department}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Findings Summary *</label>
                <textarea
                  rows={2}
                  required
                  value={inspectionFindingsForm.findingsSummary}
                  onChange={(e) =>
                    setInspectionFindingsForm({
                      ...inspectionFindingsForm,
                      findingsSummary: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInspectingRecord(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save Findings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY & FINALIZE INSPECTION */}
      {verifyingInspection && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Verify &amp; Finalize {verifyingInspection.inspectionCode}
              </h3>
              <button
                type="button"
                onClick={() => setVerifyingInspection(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleVerifyAndCloseInspection} className="p-5 space-y-3">
              <p className="text-slate-600 dark:text-slate-400">
                Finalizing marks this inspection record immutable.{' '}
                {STAFF_WELLNESS_DISCLOSURES.nonCertificationInspectionNotice}
              </p>
              <div>
                <label className="block font-semibold mb-1">Verification Notes *</label>
                <textarea
                  rows={3}
                  required
                  value={verificationNotes}
                  onChange={(e) => setVerificationNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyingInspection(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Verify &amp; Close
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN SUPPORT REQUEST FOLLOW-UP */}
      {managingSupportRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Assign Support Follow-Up ({managingSupportRequest.requestCode})
              </h3>
              <button
                type="button"
                onClick={() => setManagingSupportRequest(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSupportAssign} className="p-5 space-y-3">
              <div>
                <label className="block font-semibold mb-1">Assigned Reviewer *</label>
                <select
                  required
                  value={supportAssignForm.assignedReviewerIdOrUid}
                  onChange={(e) =>
                    setSupportAssignForm({
                      ...supportAssignForm,
                      assignedReviewerIdOrUid: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {activeStaffList.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Follow-Up Status</label>
                <select
                  value={supportAssignForm.status}
                  onChange={(e) =>
                    setSupportAssignForm({
                      ...supportAssignForm,
                      status: e.target.value as 'Assigned' | 'In Follow-Up',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Assigned">Assigned</option>
                  <option value="In Follow-Up">In Follow-Up</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Operational Follow-Up Notes</label>
                <textarea
                  rows={2}
                  value={supportAssignForm.followUpNotes}
                  onChange={(e) =>
                    setSupportAssignForm({ ...supportAssignForm, followUpNotes: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={supportAssignForm.createWorkflowTask}
                  onChange={(e) =>
                    setSupportAssignForm({
                      ...supportAssignForm,
                      createWorkflowTask: e.target.checked,
                    })
                  }
                  className="rounded text-teal-600"
                />
                <span>Also create linked Clinic Workflow Task</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setManagingSupportRequest(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
