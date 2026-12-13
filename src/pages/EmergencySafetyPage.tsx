import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BranchEmergencyProfile,
  EmergencyDrillRecord,
  EmergencyDrillType,
  EmergencyEquipmentRecord,
  EmergencyEquipmentType,
  EmergencyIncidentCategory,
  EmergencyIncidentRecord,
  EmergencyIncidentSeverity,
  FireSafetyChecklistItem,
  FireSafetyInspectionMode,
  FireSafetyInspectionRecord,
  SafetyCorrectiveActionRecord,
  SafetyCorrectiveActionSourceType,
  StaffSafetyTrainingCategory,
  StaffSafetyTrainingRecord,
} from '../types/clinic';
import {
  DEFAULT_INFORMATIONAL_DISCLAIMER,
  EMERGENCY_DRILL_TYPES,
  EMERGENCY_EQUIPMENT_TYPES,
  EMERGENCY_INCIDENT_CATEGORIES,
  EMERGENCY_INCIDENT_SEVERITIES,
  STAFF_SAFETY_TRAINING_CATEGORIES,
  canRoleAcknowledgeTraining,
  canRoleCloseIncident,
  canRoleConductFireInspection,
  canRoleConfigureEmergencyProfiles,
  canRoleManageCorrectiveActions,
  canRoleManageDrills,
  canRoleManageEmergencyEquipment,
  canRoleManageIncidentLifecycle,
  canRoleManageStaffTraining,
  canRoleReportEmergencyIncident,
  canRoleRespondToIncident,
  canRoleScheduleFireInspection,
  canRoleUpdateCorrectiveActionProgress,
  canRoleVerifyCorrectiveAction,
  canRoleVerifyFireInspection,
  canRoleViewSafetyExpenses,
  computeEffectiveEquipmentStatus,
} from '../lib/emergencySafety';
import { canStaffAccessBranch } from '../lib/branchIsolation';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flame,
  GraduationCap,
  History,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Users,
  Wrench,
  X,
} from 'lucide-react';

type EmergencySafetyTab =
  | 'dashboard'
  | 'preparedness'
  | 'equipment'
  | 'inspections'
  | 'incidents'
  | 'drillsTraining'
  | 'correctiveActions';

function formatRupeesFromPaise(paise: number): string {
  const rupees = (paise || 0) / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getSeverityBadge(severity: EmergencyIncidentSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'bg-rose-600 text-white';
    case 'High':
      return 'bg-amber-500 text-white';
    case 'Medium':
      return 'bg-sky-600 text-white';
    case 'Low':
      return 'bg-slate-500 text-white';
    default:
      return 'bg-slate-500 text-white';
  }
}

function getIncidentStatusBadge(status: EmergencyIncidentRecord['status']): string {
  switch (status) {
    case 'Reported':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300';
    case 'Under Review':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Response Active':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300';
    case 'Resolved':
      return 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300';
    case 'Closed':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    default:
      return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300';
  }
}

function getInspectionStatusBadge(
  insp: FireSafetyInspectionRecord
): { label: string; cls: string } {
  if (insp.status === 'Completed' && insp.verifiedPassed) {
    return {
      label: 'Completed & Verified',
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    };
  }
  if (insp.status === 'Completed') {
    return {
      label: 'Awaiting Verification',
      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    };
  }
  switch (insp.status) {
    case 'Scheduled':
      return {
        label: 'Scheduled',
        cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
      };
    case 'In Progress':
      return {
        label: 'In Progress',
        cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
      };
    case 'Failed':
      return {
        label: 'Failed',
        cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
      };
    case 'Cancelled':
      return {
        label: 'Cancelled',
        cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      };
    default:
      return { label: insp.status, cls: 'bg-slate-100 text-slate-700' };
  }
}

function getActionStatusBadge(status: SafetyCorrectiveActionRecord['status']): string {
  switch (status) {
    case 'Pending':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'In Progress':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300';
    case 'Completed':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
    case 'Verified':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export const EmergencySafetyPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { language } = useLanguage();
  const {
    canPerform,
    isSyncing,
    branches,
    activeBranchId,
    staff,
    clinicAssets,
    emergencyProfiles,
    emergencyEquipment,
    fireSafetyInspections,
    emergencyIncidents,
    emergencyDrills,
    staffSafetyTraining,
    safetyCorrectiveActions,
    saveBranchEmergencyProfile,
    addEmergencyEquipment,
    flagEmergencyEquipmentDeficiency,
    verifyEmergencyEquipmentAfterMaintenance,
    scheduleFireSafetyInspection,
    startFireSafetyInspectionRun,
    submitFireSafetyInspectionFindings,
    verifyAndPassFireSafetyInspection,
    cancelFireSafetyInspection,
    reportEmergencyIncident,
    transitionEmergencyIncidentStatus,
    scheduleEmergencyDrill,
    completeEmergencyDrill,
    recordStaffSafetyTraining,
    acknowledgeStaffSafetyTraining,
    createSafetyCorrectiveAction,
    updateSafetyCorrectiveActionStatus,
    getEmergencySafetyDashboardMetrics,
  } = useData();

  const isHindi = language === 'hi';
  const role = currentUser?.role;
  const actorUid = currentUser?.uid || currentUser?.id || '';

  const [activeTab, setActiveTab] = useState<EmergencySafetyTab>('dashboard');
  const [branchFilter, setBranchFilter] = useState<string>(activeBranchId || 'branch-main');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals & selected drawers
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAddEquipmentModal, setShowAddEquipmentModal] = useState(false);
  const [deficiencyTarget, setDeficiencyTarget] = useState<EmergencyEquipmentRecord | null>(null);
  const [showScheduleInspectionModal, setShowScheduleInspectionModal] = useState(false);
  const [inspectConductTarget, setInspectConductTarget] =
    useState<FireSafetyInspectionRecord | null>(null);
  const [showReportIncidentModal, setShowReportIncidentModal] = useState(false);
  const [incidentManageTarget, setIncidentManageTarget] =
    useState<EmergencyIncidentRecord | null>(null);
  const [showScheduleDrillModal, setShowScheduleDrillModal] = useState(false);
  const [drillCompleteTarget, setDrillCompleteTarget] = useState<EmergencyDrillRecord | null>(null);
  const [showRecordTrainingModal, setShowRecordTrainingModal] = useState(false);
  const [showCorrectiveActionModal, setShowCorrectiveActionModal] = useState(false);
  const [caPresetSource, setCaPresetSource] = useState<{
    sourceType: SafetyCorrectiveActionSourceType;
    sourceId: string;
    sourceCode: string;
    department: string;
    branchId: string;
  } | null>(null);
  const [historyInspectItem, setHistoryInspectItem] = useState<{
    title: string;
    entries: Array<{
      id: string;
      stage: string;
      status: string;
      actorName: string;
      actorRole?: string;
      timestamp: string;
      note?: string;
    }>;
  } | null>(null);

  // Form states
  const [eqName, setEqName] = useState('');
  const [eqType, setEqType] = useState<EmergencyEquipmentType>('Fire Extinguisher');
  const [eqDept, setEqDept] = useState('Reception & Lobby');
  const [eqLocation, setEqLocation] = useState('');
  const [eqSerial, setEqSerial] = useState('');
  const [eqAssetId, setEqAssetId] = useState('');
  const [eqNextDate, setEqNextDate] = useState('2027-01-15');
  const [eqIntervalDays, setEqIntervalDays] = useState('30');

  const [deficiencyDesc, setDeficiencyDesc] = useState('');
  const [deficiencyPriority, setDeficiencyPriority] = useState<'Medium' | 'High' | 'Emergency'>('High');

  const [inspTitle, setInspTitle] = useState('');
  const [inspDept, setInspDept] = useState('Clinic-Wide OPD');
  const [inspMode, setInspMode] = useState<FireSafetyInspectionMode>('Scheduled');
  const [inspDate, setInspDate] = useState('2026-12-20');
  const [inspChecklistText, setInspChecklistText] = useState(
    'Fire extinguishers pressurized & sealed\nEmergency exits unobstructed\nEmergency lighting operational\nFirst-aid kit stocked & sealed'
  );
  const [inspRespUid, setInspRespUid] = useState('');
  const [inspEqIds, setInspEqIds] = useState<string[]>([]);

  const [conductChecklist, setConductChecklist] = useState<FireSafetyChecklistItem[]>([]);
  const [conductObs, setConductObs] = useState('');
  const [conductDeficiencies, setConductDeficiencies] = useState('');

  const [incDept, setIncDept] = useState(role === 'Pharmacist' ? 'Pharmacy' : 'Reception & Lobby');
  const [incRoom, setIncRoom] = useState(role === 'Pharmacist' ? 'Pharmacy Dispensing Bay' : '');
  const [incCategory, setIncCategory] = useState<EmergencyIncidentCategory>('Fire / Smoke');
  const [incSeverity, setIncSeverity] = useState<EmergencyIncidentSeverity>('High');
  const [incDate, setIncDate] = useState(new Date().toISOString().slice(0, 10));
  const [incTime, setIncTime] = useState('10:30');
  const [incTitle, setIncTitle] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [incImmResp, setIncImmResp] = useState('');
  const [incPeopleNote, setIncPeopleNote] = useState('');
  const [incEqId, setIncEqId] = useState('');
  const [incCostRupees, setIncCostRupees] = useState('');

  const [incNextAction, setIncNextAction] = useState('');
  const [incResponderUid, setIncResponderUid] = useState('');
  const [incEscalationLevel, setIncEscalationLevel] = useState<1 | 2 | 3>(1);
  const [incEscalationContact, setIncEscalationContact] = useState('');
  const [incResolutionNotes, setIncResolutionNotes] = useState('');

  const [drillType, setDrillType] = useState<EmergencyDrillType>('Fire Evacuation');
  const [drillDept, setDrillDept] = useState('Clinic-Wide OPD');
  const [drillTitle, setDrillTitle] = useState('');
  const [drillDesc, setDrillDesc] = useState('');
  const [drillDate, setDrillDate] = useState('2026-12-22');
  const [drillTime, setDrillTime] = useState('17:30');
  const [drillPrevId, setDrillPrevId] = useState('');
  const [drillParticipants, setDrillParticipants] = useState<string[]>([]);

  const [drillDurationMin, setDrillDurationMin] = useState('4');
  const [drillObs, setDrillObs] = useState('');
  const [drillFindings, setDrillFindings] = useState('');
  const [drillImprovements, setDrillImprovements] = useState('');

  const [trnStaffUid, setTrnStaffUid] = useState('');
  const [trnTopic, setTrnTopic] = useState('');
  const [trnCategory, setTrnCategory] = useState<StaffSafetyTrainingCategory>(
    'Fire Safety & Extinguisher Use'
  );
  const [trnDate, setTrnDate] = useState(new Date().toISOString().slice(0, 10));
  const [trnMode, setTrnMode] = useState<StaffSafetyTrainingRecord['deliveryMode']>(
    'In-Person Briefing'
  );
  const [trnCostRupees, setTrnCostRupees] = useState('');

  const [caTitle, setCaTitle] = useState('');
  const [caDesc, setCaDesc] = useState('');
  const [caPriority, setCaPriority] = useState<EmergencyIncidentSeverity>('High');
  const [caAssigneeUid, setCaAssigneeUid] = useState('');
  const [caTargetDate, setCaTargetDate] = useState('2026-12-28');

  // Preparedness editor state
  const [editContactName, setEditContactName] = useState('');
  const [editContactRole, setEditContactRole] = useState('');
  const [editContactPhone, setEditContactPhone] = useState('');
  const [editContactLevel, setEditContactLevel] = useState<1 | 2 | 3>(1);
  const [editProcTitle, setEditProcTitle] = useState('');
  const [editProcSteps, setEditProcSteps] = useState('');
  const [editExitLabel, setEditExitLabel] = useState('');
  const [editExitLocation, setEditExitLocation] = useState('');
  const [editAssemblyName, setEditAssemblyName] = useState('');
  const [editAssemblyLoc, setEditAssemblyLoc] = useState('');

  const accessibleBranches = useMemo(
    () =>
      branches.filter((b) =>
        canStaffAccessBranch(
          {
            role: currentUser?.role,
            branchId: currentUser?.branchId,
            branchIds: currentUser?.branchIds,
          },
          b.id
        )
      ),
    [branches, currentUser]
  );

  const effectiveBranchId = useMemo(() => {
    if (branchFilter === 'all' && role === 'Admin') return 'all';
    if (accessibleBranches.some((b) => b.id === branchFilter)) return branchFilter;
    return accessibleBranches[0]?.id || activeBranchId || 'branch-main';
  }, [branchFilter, role, accessibleBranches, activeBranchId]);

  const branchStaff = useMemo(
    () =>
      staff.filter(
        (s) =>
          (s.status === 'On Duty' || s.employmentStatus === 'Active') &&
          (effectiveBranchId === 'all' ||
            s.branchId === effectiveBranchId ||
            s.branchIds?.includes(effectiveBranchId))
      ),
    [staff, effectiveBranchId]
  );

  const todayDate = new Date().toISOString().slice(0, 10);
  const metrics = useMemo(
    () =>
      getEmergencySafetyDashboardMetrics({
        branchId: effectiveBranchId,
        todayDate,
      }),
    [getEmergencySafetyDashboardMetrics, effectiveBranchId, todayDate]
  );

  const inScope = <T extends { branchId?: string }>(items: T[]): T[] => {
    const permitted = items.filter((item) =>
      canStaffAccessBranch(
        {
          role: currentUser?.role,
          branchId: currentUser?.branchId,
          branchIds: currentUser?.branchIds,
        },
        item.branchId || 'branch-main'
      )
    );
    if (effectiveBranchId === 'all') return permitted;
    return permitted.filter((item) => (item.branchId || 'branch-main') === effectiveBranchId);
  };

  const scopedProfiles = useMemo(() => inScope(emergencyProfiles), [emergencyProfiles, effectiveBranchId, currentUser]);
  const activeProfile: BranchEmergencyProfile | undefined = scopedProfiles[0];

  const scopedEquipment = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inScope(emergencyEquipment).filter((eq) => {
      if (q && !`${eq.equipmentCode} ${eq.name} ${eq.department} ${eq.location}`.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'ALL' && activeTab === 'equipment') {
        const eff = computeEffectiveEquipmentStatus(eq, todayDate);
        if (eff !== statusFilter) return false;
      }
      return true;
    });
  }, [emergencyEquipment, effectiveBranchId, currentUser, searchQuery, statusFilter, activeTab, todayDate]);

  const scopedInspections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inScope(fireSafetyInspections).filter((i) => {
      if (q && !`${i.inspectionCode} ${i.title} ${i.department}`.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'ALL' && activeTab === 'inspections' && i.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [fireSafetyInspections, effectiveBranchId, currentUser, searchQuery, statusFilter, activeTab]);

  const scopedIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inScope(emergencyIncidents).filter((inc) => {
      if (q && !`${inc.incidentCode} ${inc.title} ${inc.department} ${inc.roomOrLocation}`.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'ALL' && activeTab === 'incidents' && inc.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [emergencyIncidents, effectiveBranchId, currentUser, searchQuery, statusFilter, activeTab]);

  const scopedDrills = useMemo(() => inScope(emergencyDrills), [emergencyDrills, effectiveBranchId, currentUser]);
  const scopedTraining = useMemo(() => inScope(staffSafetyTraining), [staffSafetyTraining, effectiveBranchId, currentUser]);
  const scopedCorrectiveActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inScope(safetyCorrectiveActions).filter((a) => {
      if (q && !`${a.actionCode} ${a.title} ${a.sourceCode} ${a.assignedToName}`.toLowerCase().includes(q)) {
        return false;
      }
      if (statusFilter !== 'ALL' && activeTab === 'correctiveActions' && a.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [safetyCorrectiveActions, effectiveBranchId, currentUser, searchQuery, statusFilter, activeTab]);

  if (!canPerform('emergencySafety', 'view')) {
    return (
      <div className="max-w-xl mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-8 text-center space-y-3">
        <ShieldAlert className="w-9 h-9 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Fire Safety &amp; Emergency Access Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your clinic role ({role}) does not have permission to view this workspace.
        </p>
      </div>
    );
  }

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setFeedbackBanner(null);
    setIsSubmitting(true);
    try {
      await fn();
      setFeedbackBanner({ type: 'success', message: successMessage });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Operation failed.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const targetBranchForCreate =
    effectiveBranchId === 'all'
      ? accessibleBranches[0]?.id || activeBranchId || 'branch-main'
      : effectiveBranchId;

  const isAccountantOnly = role === 'Accountant';

  const tabs: Array<{ id: EmergencySafetyTab; label: string; icon: React.ElementType }> = isAccountantOnly
    ? [
        { id: 'dashboard', label: isHindi ? 'डैशबोर्ड एवं सुरक्षा व्यय' : 'Dashboard & Expense Summary', icon: IndianRupee },
        { id: 'preparedness', label: isHindi ? 'आपातकालीन संपर्क' : 'Emergency Contacts', icon: PhoneCall },
      ]
    : [
        { id: 'dashboard', label: isHindi ? 'डैशबोर्ड एवं रिपोर्ट' : 'Dashboard & Reports', icon: Flame },
        { id: 'preparedness', label: isHindi ? 'तैयारी एवं संपर्क' : 'Preparedness & Contacts', icon: PhoneCall },
        { id: 'equipment', label: isHindi ? 'सुरक्षा उपकरण' : 'Safety Equipment', icon: Wrench },
        { id: 'inspections', label: isHindi ? 'अग्नि सुरक्षा निरीक्षण' : 'Fire Inspections', icon: ClipboardCheck },
        { id: 'incidents', label: isHindi ? 'आपातकालीन घटनाएं' : 'Emergency Incidents', icon: Siren },
        { id: 'drillsTraining', label: isHindi ? 'ड्रिल एवं प्रशिक्षण' : 'Drills & Training', icon: GraduationCap },
        { id: 'correctiveActions', label: isHindi ? 'सुधारात्मक कार्य' : 'Corrective Actions', icon: ShieldCheck },
      ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-600/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                {isHindi
                  ? 'अग्नि सुरक्षा, आपातकालीन तैयारी एवं घटना प्रबंधन'
                  : 'Clinic Fire Safety, Emergency Preparedness & Incident Management'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Branch-isolated safety readiness, equipment linkage, inspections, drills &amp; zero-PII incident tracking
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
            <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <select
              aria-label="Emergency safety branch filter"
              value={effectiveBranchId}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 dark:text-slate-100 focus:outline-hidden cursor-pointer"
            >
              {role === 'Admin' && <option value="all">All Clinic Branches</option>}
              {accessibleBranches.map((b) => (
                <option key={b.id} value={b.id} className="bg-white dark:bg-slate-900">
                  {b.code} · {b.name}
                </option>
              ))}
            </select>
          </div>

          {canRoleReportEmergencyIncident(role) && (
            <button
              type="button"
              onClick={() => setShowReportIncidentModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
            >
              <Siren className="w-3.5 h-3.5" />
              Report Emergency Incident
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Non-Auto-Dispatch & Informational Disclaimer */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3.5 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1 flex-1">
          <p className="font-semibold">
            Informational Preparedness &amp; Manual Escalation Only
          </p>
          <p className="text-[11px] leading-relaxed opacity-90">
            {activeProfile?.internalComplianceDisclaimer || DEFAULT_INFORMATIONAL_DISCLAIMER} In any active fire or medical-utility emergency, clinic staff must place phone calls to emergency services manually.
          </p>
        </div>
        {activeProfile && activeProfile.emergencyContacts.length > 0 && (
          <div className="hidden xl:flex items-center gap-2 shrink-0">
            {activeProfile.emergencyContacts.slice(0, 2).map((c) => (
              <div
                key={c.id}
                className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-300/70 dark:border-amber-800 text-[11px]"
              >
                <span className="font-bold block text-slate-900 dark:text-white">{c.roleTitle}</span>
                <span className="font-mono text-amber-800 dark:text-amber-300">{c.phone}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {isSyncing && (
        <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
          Synchronizing fire safety and emergency records...
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="font-medium">{feedbackBanner.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusFilter('ALL');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {!isAccountantOnly && activeTab !== 'dashboard' && activeTab !== 'preparedness' && (
          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, department, title..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
            />
          </div>
        )}
      </div>

      {/* TAB 1: DASHBOARD & REPORTS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {!isAccountantOnly ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Inspections Status</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {metrics.upcomingInspectionsCount}
                    </span>
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {metrics.overdueInspectionsCount} Overdue · {metrics.failedInspectionsCount} Failed
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {metrics.completedInspectionsCount} verified passed
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Safety Equipment Register</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {metrics.equipmentAttentionCount}
                    </span>
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Attention Needed
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {metrics.equipmentOverdueCount} overdue of {metrics.equipmentTotalCount} total units
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Emergency Incidents</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {metrics.openIncidentsCount}
                    </span>
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {metrics.criticalOrHighOpenIncidentsCount} High/Critical
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {metrics.totalIncidentsCount} logged · Zero Patient PII
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Corrective Actions &amp; Drills</span>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {metrics.pendingCorrectiveActionsCount}
                    </span>
                    <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                      {metrics.verifiedCorrectiveActionsCount} Verified
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {metrics.overdueCorrectiveActionsCount} overdue · {metrics.completedDrillsCount} drills run
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Response &amp; Readiness Metrics
                  </h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Avg Incident Acknowledgement</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {metrics.averageIncidentAckMinutes !== null
                          ? `${metrics.averageIncidentAckMinutes} min`
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Avg Incident Resolution</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {metrics.averageIncidentResolutionMinutes !== null
                          ? `${metrics.averageIncidentResolutionMinutes} min`
                          : 'N/A'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-600 dark:text-slate-400">Staff Training Acknowledgement</span>
                      <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
                        {metrics.acknowledgedTrainingCount}/{metrics.totalTrainingRecordsCount} ({metrics.trainingAcknowledgementRatePct}%)
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-600 dark:text-slate-400">Drill Staff Participation</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {metrics.drillParticipationCount} participant logs
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Incident Trends by Category &amp; Severity
                  </h3>
                  {metrics.incidentsByCategory.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">No emergency incidents recorded in this branch scope.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {metrics.incidentsByCategory.map((row) => (
                        <div key={row.category} className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300">{row.category}</span>
                          <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {row.count}
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                        {metrics.incidentsBySeverity.map((s) => (
                          <span
                            key={s.severity}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${getSeverityBadge(s.severity)}`}
                          >
                            {s.severity}: {s.count}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Equipment Requiring Attention
                  </h3>
                  {scopedEquipment.filter((e) => computeEffectiveEquipmentStatus(e, todayDate) !== 'Operational')
                    .length === 0 ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 py-4">
                      All registered emergency safety units are Operational and verified.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {scopedEquipment
                        .filter((e) => computeEffectiveEquipmentStatus(e, todayDate) !== 'Operational')
                        .slice(0, 4)
                        .map((eq) => {
                          const eff = computeEffectiveEquipmentStatus(eq, todayDate);
                          return (
                            <div
                              key={eq.id}
                              className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                            >
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {eq.equipmentCode} · {eq.name}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {eq.department} · Next due: {eq.nextInspectionDate}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-semibold">
                                {eff}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}

          {canRoleViewSafetyExpenses(role) && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-teal-600" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Authorized Safety Expense &amp; Contingency Cost Summary
                  </h3>
                </div>
                <span className="text-base font-bold font-mono text-teal-700 dark:text-teal-400">
                  {formatRupeesFromPaise(metrics.totalSafetyExpensePaise)}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Aggregated non-PII financial summary across emergency incident response costs and safety training expenditures (stored in integer paise).
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PREPAREDNESS & CONTACTS */}
      {activeTab === 'preparedness' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Branch Emergency Preparedness &amp; Evacuation Profile
              </h2>
              <p className="text-xs text-slate-500">
                {activeProfile
                  ? `${activeProfile.profileCode} · ${activeProfile.branchName}`
                  : 'No profile configured yet for selected branch.'}
              </p>
            </div>
            {canRoleConfigureEmergencyProfiles(role) && effectiveBranchId !== 'all' && (
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Contact / Procedure / Exit
              </button>
            )}
          </div>

          {!activeProfile ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No branch emergency preparedness profile found. Admin users can add contacts, procedures, exits, and assembly points above.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Emergency Contacts & Escalation */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-rose-500" />
                  Emergency &amp; Escalation Contacts (Manual Dial Only)
                </h3>
                <div className="space-y-2">
                  {activeProfile.emergencyContacts.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          Level {c.escalationLevel} · {c.roleTitle}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">{c.name}</div>
                        {c.availabilityNote && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{c.availabilityNote}</div>
                        )}
                      </div>
                      <div className="text-right font-mono font-semibold text-teal-700 dark:text-teal-400">
                        <div>{c.phone}</div>
                        {c.alternatePhone && (
                          <div className="text-[11px] text-slate-500">{c.alternatePhone}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {activeProfile.escalationNotes && (
                  <p className="text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
                    {activeProfile.escalationNotes}
                  </p>
                )}
              </div>

              {/* Assembly Points, Exits & Evacuation Routes */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-teal-500" />
                  Assembly Points, Emergency Exits &amp; Routes
                </h3>
                <div className="space-y-2 text-xs">
                  {activeProfile.assemblyPoints.map((ap) => (
                    <div
                      key={ap.id}
                      className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800"
                    >
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">
                        Assembly Point: {ap.name}
                      </div>
                      <div className="text-emerald-800 dark:text-emerald-300 text-[11px]">
                        {ap.locationDescription} {ap.capacityEstimate ? `· Est. Capacity ${ap.capacityEstimate}` : ''}
                      </div>
                    </div>
                  ))}
                  {activeProfile.emergencyExits.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{ex.label}</div>
                        <div className="text-[11px] text-slate-500">
                          {ex.floorOrWing} · {ex.locationDescription}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                        {ex.emergencyLightingPresent ? 'Lit Exit' : 'Exit'}
                      </span>
                    </div>
                  ))}
                  {activeProfile.evacuationRoutes.map((rt) => (
                    <div
                      key={rt.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {rt.zoneOrDepartment} &rarr; {rt.exitName}
                      </div>
                      <div className="text-[11px] text-slate-500">{rt.routeDescription}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Response Procedures */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Configured Clinic Emergency Response Procedures
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeProfile.procedures.map((proc) => (
                    <div
                      key={proc.id}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{proc.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-semibold">
                          {proc.category}
                        </span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {proc.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SAFETY EQUIPMENT */}
      {activeTab === 'equipment' && !isAccountantOnly && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {['ALL', 'Operational', 'Inspection Due', 'Overdue', 'Maintenance Requested'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            {canRoleManageEmergencyEquipment(role) && (
              <button
                type="button"
                onClick={() => setShowAddEquipmentModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Register Safety Equipment
              </button>
            )}
          </div>

          {scopedEquipment.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              No fire safety or emergency equipment records match the current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scopedEquipment.map((eq) => {
                const eff = computeEffectiveEquipmentStatus(eq, todayDate);
                return (
                  <div
                    key={eq.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">
                          {eq.equipmentCode} · {eq.equipmentType}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{eq.name}</h3>
                        <p className="text-[11px] text-slate-500">
                          {eq.department} · {eq.location}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          eff === 'Operational'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : eff === 'Overdue' || eff === 'Maintenance Requested'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}
                      >
                        {eff}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5">
                      <div>
                        <span className="text-slate-400 block">Next Inspection</span>
                        <span className="font-mono font-semibold">{eq.nextInspectionDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Maintenance Status</span>
                        <span className="font-semibold">{eq.maintenanceStatus}</span>
                      </div>
                      {eq.linkedAssetCode && (
                        <div>
                          <span className="text-slate-400 block">Linked Asset (Phase 59)</span>
                          <span className="font-mono font-semibold text-teal-600">{eq.linkedAssetCode}</span>
                        </div>
                      )}
                      {eq.activeMaintenanceRequestCode && (
                        <div>
                          <span className="text-slate-400 block">Maintenance Req (Phase 60)</span>
                          <span className="font-mono font-semibold text-rose-600">
                            {eq.activeMaintenanceRequestCode}
                          </span>
                        </div>
                      )}
                    </div>

                    {!eq.verifiedSafeAfterMaintenance && (
                      <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200">
                        Not verified safe after maintenance/deficiency. Authorized verification required before Operational status.
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDeficiencyTarget(eq);
                          setDeficiencyDesc('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                      >
                        Report Deficiency / Request Maintenance
                      </button>

                      {canRoleVerifyFireInspection(role) &&
                        (!eq.verifiedSafeAfterMaintenance || eff !== 'Operational') && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              void runAction(
                                () =>
                                  verifyEmergencyEquipmentAfterMaintenance({
                                    equipmentId: eq.id,
                                  }).then(() => undefined),
                                `Verified ${eq.equipmentCode} operational after inspection/maintenance.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            Verify Equipment Safe
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() =>
                          setHistoryInspectItem({
                            title: `${eq.equipmentCode} Inspection History`,
                            entries: eq.inspectionHistory.map((h) => ({
                              id: h.id,
                              stage: h.inspectionCode || 'Equipment Log',
                              status: h.result,
                              actorName: h.verifiedByName || h.inspectorName,
                              timestamp: h.inspectionDate,
                              note: h.notes,
                            })),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        History ({eq.inspectionHistory.length})
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FIRE SAFETY INSPECTIONS */}
      {activeTab === 'inspections' && !isAccountantOnly && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {['ALL', 'Scheduled', 'In Progress', 'Completed', 'Failed', 'Cancelled'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            {canRoleScheduleFireInspection(role) && (
              <button
                type="button"
                onClick={() => {
                  setInspRespUid(branchStaff[0]?.uid || actorUid);
                  setShowScheduleInspectionModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Schedule / Start Ad-Hoc Inspection
              </button>
            )}
          </div>

          <div className="space-y-3">
            {scopedInspections.map((insp) => {
              const badge = getInspectionStatusBadge(insp);
              return (
                <div
                  key={insp.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                          {insp.inspectionCode}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                          {insp.inspectionMode}
                        </span>
                        {insp.immutableSnapshot && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                            <Lock className="w-3 h-3" /> Immutable
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {insp.title}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {insp.department} · Scheduled: {insp.scheduledDate} · Lead: {insp.responsibleStaffName}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold self-start ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5 text-[11px]">
                    {insp.checklistItems.map((c) => (
                      <div key={c.id} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 dark:text-slate-300 truncate">{c.label}</span>
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            c.result === 'Pass'
                              ? 'text-emerald-600'
                              : c.result === 'Fail'
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {c.result}
                        </span>
                      </div>
                    ))}
                  </div>

                  {insp.deficienciesSummary && (
                    <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200">
                      <strong>Deficiencies:</strong> {insp.deficienciesSummary}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {!insp.immutableSnapshot &&
                      canRoleConductFireInspection(
                        { uid: actorUid, name: currentUser?.name || '', role: role! },
                        insp
                      ) && (
                        <>
                          {insp.status === 'Scheduled' && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  () =>
                                    startFireSafetyInspectionRun({ inspectionId: insp.id }).then(
                                      () => undefined
                                    ),
                                  `Started inspection ${insp.inspectionCode}.`
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer"
                            >
                              Start Inspection
                            </button>
                          )}
                          {(insp.status === 'Scheduled' || insp.status === 'In Progress') && (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectConductTarget(insp);
                                setConductChecklist(insp.checklistItems.map((c) => ({ ...c })));
                                setConductObs(insp.observations || '');
                                setConductDeficiencies(insp.deficienciesSummary || '');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                            >
                              Record Checklist Results
                            </button>
                          )}
                        </>
                      )}

                    {insp.status === 'Completed' &&
                      !insp.verifiedPassed &&
                      canRoleVerifyFireInspection(role) && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              () =>
                                verifyAndPassFireSafetyInspection({
                                  inspectionId: insp.id,
                                  verificationNotes: 'Verified operational by authorized Clinic Admin.',
                                }).then(() => undefined),
                              `Inspection ${insp.inspectionCode} verified passed.`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Authorized Verify &amp; Pass
                        </button>
                      )}

                    {canRoleManageCorrectiveActions(role) &&
                      (insp.status === 'Failed' || Boolean(insp.deficienciesSummary)) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCaPresetSource({
                              sourceType: 'Inspection',
                              sourceId: insp.id,
                              sourceCode: insp.inspectionCode,
                              department: insp.department,
                              branchId: insp.branchId,
                            });
                            setCaAssigneeUid(branchStaff[0]?.uid || actorUid);
                            setCaTitle(`Corrective action for ${insp.inspectionCode}`);
                            setCaDesc(insp.deficienciesSummary || 'Resolve inspection deficiency');
                            setShowCorrectiveActionModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                        >
                          Assign Corrective Action
                        </button>
                      )}

                    {!insp.immutableSnapshot && canRoleScheduleFireInspection(role) && (
                      <button
                        type="button"
                        onClick={() =>
                          void runAction(
                            () =>
                              cancelFireSafetyInspection({
                                inspectionId: insp.id,
                                reason: 'Rescheduled by Clinic Admin',
                              }).then(() => undefined),
                            `Inspection ${insp.inspectionCode} cancelled.`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setHistoryInspectItem({
                          title: `${insp.inspectionCode} Audit History`,
                          entries: insp.history,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
                    >
                      <History className="w-3 h-3 inline mr-1" />
                      Audit ({insp.history.length})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: EMERGENCY INCIDENTS */}
      {activeTab === 'incidents' && !isAccountantOnly && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {['ALL', 'Reported', 'Under Review', 'Response Active', 'Resolved', 'Closed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            {canRoleReportEmergencyIncident(role) && (
              <button
                type="button"
                onClick={() => setShowReportIncidentModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Siren className="w-3.5 h-3.5" />
                Report Incident
              </button>
            )}
          </div>

          <div className="space-y-3">
            {scopedIncidents.map((inc) => (
              <div
                key={inc.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        {inc.incidentCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadge(inc.severity)}`}>
                        {inc.severity}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                        {inc.category}
                      </span>
                      <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 font-semibold">
                        Escalation L{inc.escalationLevel}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {inc.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {inc.department} · {inc.roomOrLocation} · {inc.incidentDate} {inc.incidentTime} · Reported by {inc.reportedByName}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold self-start ${getIncidentStatusBadge(inc.status)}`}>
                    {inc.status}
                  </span>
                </div>

                <p className="text-slate-700 dark:text-slate-300">{inc.description}</p>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-[11px]">
                  <strong>Immediate Response:</strong> {inc.immediateResponse}
                  {inc.assignedResponderName && (
                    <span className="ml-3 text-teal-700 dark:text-teal-400 font-semibold">
                      · Responder: {inc.assignedResponderName}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {inc.status !== 'Closed' &&
                    canRoleRespondToIncident(
                      { uid: actorUid, name: currentUser?.name || '', role: role! },
                      inc
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIncidentManageTarget(inc);
                          setIncResponderUid(inc.assignedResponderUid || branchStaff[0]?.uid || actorUid);
                          setIncEscalationLevel((Number(inc.escalationLevel) as 1 | 2 | 3) || 1);
                          setIncEscalationContact(inc.escalationContactNotifiedName || '');
                          setIncNextAction('');
                          setIncResolutionNotes(inc.resolutionNotes || '');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        Manage Response / Escalate
                      </button>
                    )}

                  {canRoleManageCorrectiveActions(role) && inc.status !== 'Closed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCaPresetSource({
                          sourceType: 'Incident',
                          sourceId: inc.id,
                          sourceCode: inc.incidentCode,
                          department: inc.department,
                          branchId: inc.branchId,
                        });
                        setCaAssigneeUid(branchStaff[0]?.uid || actorUid);
                        setCaTitle(`Follow-up corrective action for ${inc.incidentCode}`);
                        setCaDesc(inc.description);
                        setShowCorrectiveActionModal(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                    >
                      Create Corrective Action
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setHistoryInspectItem({
                        title: `${inc.incidentCode} Audit & Response Timeline`,
                        entries: inc.history,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
                  >
                    Timeline ({inc.history.length})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: DRILLS & STAFF TRAINING */}
      {activeTab === 'drillsTraining' && !isAccountantOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Emergency Drills */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-teal-600" />
                Emergency Drills &amp; Repeat Comparisons
              </h2>
              {canRoleManageDrills(role) && (
                <button
                  type="button"
                  onClick={() => {
                    setDrillParticipants(branchStaff.slice(0, 3).map((s) => s.uid || s.id));
                    setShowScheduleDrillModal(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Schedule Drill
                </button>
              )}
            </div>

            {scopedDrills.map((drl) => (
              <div
                key={drl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                      {drl.drillCode} · {drl.drillType}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{drl.scenarioTitle}</h3>
                    <p className="text-[11px] text-slate-500">
                      {drl.scheduledDate} {drl.scheduledTime} · Lead: {drl.leadCoordinatorName} · {drl.participatingStaffNames.length} staff
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-[10px]">
                    {drl.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">{drl.scenarioDescription}</p>
                {drl.findingsSummary && (
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-[11px]">
                    <strong>Findings:</strong> {drl.findingsSummary}
                    {drl.evacuationDurationMinutes !== undefined && (
                      <span className="ml-2 font-mono font-semibold text-teal-600">
                        ({drl.evacuationDurationMinutes} min)
                      </span>
                    )}
                  </div>
                )}
                {drl.comparisonNotes && (
                  <div className="p-2 rounded bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-900 dark:text-sky-200">
                    {drl.comparisonNotes}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {drl.status === 'Scheduled' && canRoleManageDrills(role) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrillCompleteTarget(drl);
                        setDrillObs('');
                        setDrillFindings('');
                        setDrillImprovements('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
                    >
                      Record Drill Completion &amp; Findings
                    </button>
                  )}
                  {drl.status === 'Completed' && canRoleManageCorrectiveActions(role) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCaPresetSource({
                          sourceType: 'Drill',
                          sourceId: drl.id,
                          sourceCode: drl.drillCode,
                          department: drl.department,
                          branchId: drl.branchId,
                        });
                        setCaAssigneeUid(branchStaff[0]?.uid || actorUid);
                        setCaTitle(`Drill follow-up for ${drl.drillCode}`);
                        setCaDesc(drl.improvementNotes || drl.findingsSummary || 'Drill improvement action');
                        setShowCorrectiveActionModal(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                    >
                      Assign Drill Corrective Action
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Staff Safety Training Records */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-teal-600" />
                Internal Staff Safety Briefings (Non-Certifying)
              </h2>
              {canRoleManageStaffTraining(role) && (
                <button
                  type="button"
                  onClick={() => {
                    setTrnStaffUid(branchStaff[0]?.uid || actorUid);
                    setShowRecordTrainingModal(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Record Training
                </button>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300">
              Internal clinic operational briefing records only — these records do not constitute statutory fire-safety or official government certification.
            </div>

            {scopedTraining.map((tr) => (
              <div
                key={tr.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">
                      {tr.trainingCode} · {tr.trainingCategory}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{tr.topicTitle}</h3>
                    <p className="text-[11px] text-slate-500">
                      Staff: {tr.staffName} ({tr.staffRole}) · Session: {tr.sessionDate} · {tr.deliveryMode}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      tr.acknowledgedByStaff
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {tr.acknowledgedByStaff ? 'Acknowledged' : 'Pending Ack'}
                  </span>
                </div>

                {!tr.acknowledgedByStaff &&
                  canRoleAcknowledgeTraining(
                    { uid: actorUid, name: currentUser?.name || '', role: role! },
                    tr
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          () =>
                            acknowledgeStaffSafetyTraining({ trainingId: tr.id }).then(
                              () => undefined
                            ),
                          `Acknowledged internal safety briefing ${tr.trainingCode}.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                    >
                      Acknowledge Briefing
                    </button>
                  )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: CORRECTIVE ACTIONS */}
      {activeTab === 'correctiveActions' && !isAccountantOnly && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {['ALL', 'Pending', 'In Progress', 'Completed', 'Verified'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {scopedCorrectiveActions.map((ca) => (
              <div
                key={ca.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                        {ca.actionCode}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                        From {ca.sourceType} {ca.sourceCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getSeverityBadge(ca.priority)}`}>
                        {ca.priority}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{ca.title}</h3>
                    <p className="text-[11px] text-slate-500">
                      Assigned: {ca.assignedToName} ({ca.assignedToRole}) · Target: {ca.targetDate}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold self-start ${getActionStatusBadge(ca.status)}`}>
                    {ca.status}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{ca.description}</p>
                {ca.completionSummary && (
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/50 text-[11px]">
                    <strong>Completion Summary:</strong> {ca.completionSummary}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!ca.immutableClosed &&
                    canRoleUpdateCorrectiveActionProgress(
                      { uid: actorUid, name: currentUser?.name || '', role: role! },
                      ca
                    ) && (
                      <>
                        {ca.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                () =>
                                  updateSafetyCorrectiveActionStatus({
                                    actionId: ca.id,
                                    nextStatus: 'In Progress',
                                    progressNotes: 'Remediation started.',
                                  }).then(() => undefined),
                                `Started corrective action ${ca.actionCode}.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer"
                          >
                            Mark In Progress
                          </button>
                        )}
                        {(ca.status === 'Pending' || ca.status === 'In Progress') && (
                          <button
                            type="button"
                            onClick={() =>
                              void runAction(
                                () =>
                                  updateSafetyCorrectiveActionStatus({
                                    actionId: ca.id,
                                    nextStatus: 'Completed',
                                    completionSummary: 'Remediation task completed and ready for verification.',
                                  }).then(() => undefined),
                                `Marked ${ca.actionCode} completed; awaiting Admin verification.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </>
                    )}

                  {ca.status === 'Completed' && canRoleVerifyCorrectiveAction(role) && (
                    <button
                      type="button"
                      onClick={() =>
                        void runAction(
                          () =>
                            updateSafetyCorrectiveActionStatus({
                              actionId: ca.id,
                              nextStatus: 'Verified',
                              verificationNotes: 'Verified closed by Clinic Admin.',
                            }).then(() => undefined),
                          `Verified and locked corrective action ${ca.actionCode}.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Verify &amp; Close
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setHistoryInspectItem({
                        title: `${ca.actionCode} Audit History`,
                        entries: ca.history,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
                  >
                    Audit ({ca.history.length})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: PROFILE ADD CONTACT / PROCEDURE / EXIT / ASSEMBLY */}
      {showProfileModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Emergency Preparedness Profile ({targetBranchForCreate})
              </h3>
              <button type="button" onClick={() => setShowProfileModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="New Contact Name (optional)"
                  value={editContactName}
                  onChange={(e) => setEditContactName(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <input
                  placeholder="Contact Role Title"
                  value={editContactRole}
                  onChange={(e) => setEditContactRole(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <input
                  placeholder="Phone / Extension"
                  value={editContactPhone}
                  onChange={(e) => setEditContactPhone(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <select
                  value={editContactLevel}
                  onChange={(e) => setEditContactLevel(Number(e.target.value) as 1 | 2 | 3)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value={1}>Escalation Level 1</option>
                  <option value={2}>Escalation Level 2</option>
                  <option value={3}>Escalation Level 3</option>
                </select>
              </div>
              <input
                placeholder="New Response Procedure Title (optional)"
                value={editProcTitle}
                onChange={(e) => setEditProcTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <textarea
                placeholder="Procedure Steps (one per line)"
                rows={2}
                value={editProcSteps}
                onChange={(e) => setEditProcSteps(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="New Exit Label (optional)"
                  value={editExitLabel}
                  onChange={(e) => setEditExitLabel(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <input
                  placeholder="Exit Location"
                  value={editExitLocation}
                  onChange={(e) => setEditExitLocation(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <input
                  placeholder="New Assembly Point Name"
                  value={editAssemblyName}
                  onChange={(e) => setEditAssemblyName(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
                <input
                  placeholder="Assembly Point Location"
                  value={editAssemblyLoc}
                  onChange={(e) => setEditAssemblyLoc(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() =>
                  void runAction(async () => {
                    const baseContacts = activeProfile?.emergencyContacts || [];
                    const nextContacts =
                      editContactName.trim() && editContactPhone.trim()
                        ? [
                            ...baseContacts,
                            {
                              id: `ec_${Date.now()}`,
                              roleTitle: editContactRole.trim() || 'Safety Contact',
                              name: editContactName.trim(),
                              phone: editContactPhone.trim(),
                              escalationLevel: editContactLevel,
                              isPrimary: false,
                            },
                          ]
                        : baseContacts;
                    const baseProcs = activeProfile?.procedures || [];
                    const nextProcs =
                      editProcTitle.trim() && editProcSteps.trim()
                        ? [
                            ...baseProcs,
                            {
                              id: `eproc_${Date.now()}`,
                              title: editProcTitle.trim(),
                              category: 'General Evacuation' as const,
                              steps: editProcSteps
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean),
                              active: true,
                              lastUpdatedAt: new Date().toISOString(),
                            },
                          ]
                        : baseProcs;
                    const baseExits = activeProfile?.emergencyExits || [];
                    const nextExits =
                      editExitLabel.trim() && editExitLocation.trim()
                        ? [
                            ...baseExits,
                            {
                              id: `eex_${Date.now()}`,
                              label: editExitLabel.trim(),
                              floorOrWing: 'Clinic Floor',
                              locationDescription: editExitLocation.trim(),
                              emergencyLightingPresent: true,
                              accessibleRoute: true,
                            },
                          ]
                        : baseExits;
                    const baseAp = activeProfile?.assemblyPoints || [];
                    const nextAp =
                      editAssemblyName.trim() && editAssemblyLoc.trim()
                        ? [
                            ...baseAp,
                            {
                              id: `eap_${Date.now()}`,
                              name: editAssemblyName.trim(),
                              locationDescription: editAssemblyLoc.trim(),
                              signageVerified: true,
                            },
                          ]
                        : baseAp;

                    await saveBranchEmergencyProfile({
                      branchId: targetBranchForCreate,
                      emergencyContacts: nextContacts,
                      procedures: nextProcs,
                      assemblyPoints: nextAp,
                      evacuationRoutes: activeProfile?.evacuationRoutes || [],
                      emergencyExits: nextExits,
                    });
                    setShowProfileModal(false);
                    setEditContactName('');
                    setEditContactPhone('');
                    setEditProcTitle('');
                    setEditProcSteps('');
                  }, 'Updated branch emergency preparedness profile.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD SAFETY EQUIPMENT */}
      {showAddEquipmentModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Register Fire Safety Equipment</h3>
              <button type="button" onClick={() => setShowAddEquipmentModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              placeholder="Equipment Name (e.g. CO2 Extinguisher 4.5kg)"
              value={eqName}
              onChange={(e) => setEqName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <select
              value={eqType}
              onChange={(e) => setEqType(e.target.value as EmergencyEquipmentType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {EMERGENCY_EQUIPMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Department"
                value={eqDept}
                onChange={(e) => setEqDept(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                placeholder="Exact Location"
                value={eqLocation}
                onChange={(e) => setEqLocation(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <select
              value={eqAssetId}
              onChange={(e) => setEqAssetId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">No Linked Phase 59 Asset</option>
              {clinicAssets
                .filter((a) => a.branchId === targetBranchForCreate)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetCode} · {a.name}
                  </option>
                ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Next Inspection Due</label>
                <input
                  type="date"
                  value={eqNextDate}
                  onChange={(e) => setEqNextDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Interval (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={eqIntervalDays}
                  onChange={(e) => setEqIntervalDays(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>
            <input
              placeholder="Serial Number (optional)"
              value={eqSerial}
              onChange={(e) => setEqSerial(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddEquipmentModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await addEmergencyEquipment({
                      branchId: targetBranchForCreate,
                      department: eqDept,
                      location: eqLocation,
                      name: eqName,
                      equipmentType: eqType,
                      serialNumber: eqSerial || undefined,
                      linkedAssetId: eqAssetId || undefined,
                      nextInspectionDate: eqNextDate,
                      inspectionIntervalDays: Number(eqIntervalDays) || 30,
                    });
                    setShowAddEquipmentModal(false);
                    setEqName('');
                    setEqLocation('');
                  }, 'Registered safety equipment unit.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Register Equipment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FLAG EQUIPMENT DEFICIENCY -> PHASE 60 MAINTENANCE REQUEST */}
      {deficiencyTarget && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Report Deficiency: {deficiencyTarget.equipmentCode}
            </h3>
            <p className="text-[11px] text-slate-500">
              Creates a linked Phase 60 Maintenance Request and marks equipment unverified until authorized post-maintenance safety check.
            </p>
            <select
              value={deficiencyPriority}
              onChange={(e) =>
                setDeficiencyPriority(e.target.value as 'Medium' | 'High' | 'Emergency')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="Medium">Priority: Medium</option>
              <option value="High">Priority: High</option>
              <option value="Emergency">Priority: Emergency</option>
            </select>
            <textarea
              rows={3}
              placeholder="Describe pressure gauge drop, alarm fault, damaged seal, or lighting failure..."
              value={deficiencyDesc}
              onChange={(e) => setDeficiencyDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeficiencyTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await flagEmergencyEquipmentDeficiency({
                      equipmentId: deficiencyTarget.id,
                      deficiencyDescription: deficiencyDesc,
                      priority: deficiencyPriority,
                    });
                    setDeficiencyTarget(null);
                  }, 'Deficiency flagged and linked Maintenance Request created.')
                }
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Submit Maintenance Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE FIRE SAFETY INSPECTION */}
      {showScheduleInspectionModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">Schedule / Start Fire Safety Inspection</h3>
            <input
              placeholder="Inspection Title"
              value={inspTitle}
              onChange={(e) => setInspTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Department"
                value={inspDept}
                onChange={(e) => setInspDept(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <select
                value={inspMode}
                onChange={(e) => setInspMode(e.target.value as FireSafetyInspectionMode)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Ad-Hoc">Ad-Hoc</option>
              </select>
              <input
                type="date"
                value={inspDate}
                onChange={(e) => setInspDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <select
              value={inspRespUid}
              onChange={(e) => setInspRespUid(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {branchStaff.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
            <textarea
              rows={4}
              value={inspChecklistText}
              onChange={(e) => setInspChecklistText(e.target.value)}
              placeholder="Checklist items (one per line)"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleInspectionModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const resp = branchStaff.find((s) => s.uid === inspRespUid) || branchStaff[0];
                    await scheduleFireSafetyInspection({
                      branchId: targetBranchForCreate,
                      department: inspDept,
                      title: inspTitle,
                      inspectionMode: inspMode,
                      scheduledDate: inspDate,
                      checklistItems: inspChecklistText
                        .split('\n')
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .map((label) => ({ label, required: true })),
                      responsibleStaffUid: resp?.uid || actorUid,
                      responsibleStaffName: resp?.name || currentUser?.name || 'Clinic Admin',
                      responsibleStaffRole: resp?.role || 'Admin',
                      equipmentIdsInspected: inspEqIds,
                    });
                    setShowScheduleInspectionModal(false);
                    setInspTitle('');
                    setInspEqIds([]);
                  }, 'Fire safety inspection created.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Inspection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD INSPECTION CHECKLIST FINDINGS */}
      {inspectConductTarget && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-bold">
              Record Inspection Findings: {inspectConductTarget.inspectionCode}
            </h3>
            <div className="space-y-2">
              {conductChecklist.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2"
                >
                  <span className="flex-1">{item.label}</span>
                  <select
                    value={item.result}
                    onChange={(e) => {
                      const val = e.target.value as FireSafetyChecklistItem['result'];
                      setConductChecklist((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, result: val } : c))
                      );
                    }}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Pass">Pass</option>
                    <option value="Fail">Fail</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
              ))}
            </div>
            <textarea
              rows={2}
              placeholder="Observations"
              value={conductObs}
              onChange={(e) => setConductObs(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Deficiencies Summary (required if any item failed)"
              value={conductDeficiencies}
              onChange={(e) => setConductDeficiencies(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectConductTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const anyFail = conductChecklist.some((c) => c.result === 'Fail');
                    await submitFireSafetyInspectionFindings({
                      inspectionId: inspectConductTarget.id,
                      checklistItems: conductChecklist,
                      observations: conductObs,
                      deficienciesSummary: conductDeficiencies,
                      outcome: anyFail ? 'Failed' : 'Awaiting Verification',
                    });
                    setInspectConductTarget(null);
                  }, 'Inspection findings saved.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Submit Findings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REPORT EMERGENCY INCIDENT */}
      {showReportIncidentModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                Report Clinic Emergency Incident (Zero Patient PII)
              </h3>
              <button type="button" onClick={() => setShowReportIncidentModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {role === 'Pharmacist' && (
              <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-200">
                Pharmacist accounts may report Pharmacy, Dispensary, or Cold-Chain Store safety incidents only.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as EmergencyIncidentCategory)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {EMERGENCY_INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as EmergencyIncidentSeverity)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {EMERGENCY_INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    Severity: {s}
                  </option>
                ))}
              </select>
              <input
                placeholder="Department"
                value={incDept}
                onChange={(e) => setIncDept(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                placeholder="Room / Location"
                value={incRoom}
                onChange={(e) => setIncRoom(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                type="date"
                value={incDate}
                onChange={(e) => setIncDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                type="time"
                value={incTime}
                onChange={(e) => setIncTime(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <input
              placeholder="Concise Incident Title"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Factual description (do NOT enter patient names, IDs, or medical diagnoses)"
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Immediate response taken"
              value={incImmResp}
              onChange={(e) => setIncImmResp(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <input
              placeholder="Operational headcount/roles involved (optional, zero PII)"
              value={incPeopleNote}
              onChange={(e) => setIncPeopleNote(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <input
              placeholder="Estimated contingency expense in INR (optional)"
              type="number"
              min={0}
              step="0.01"
              value={incCostRupees}
              onChange={(e) => setIncCostRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportIncidentModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const paise = incCostRupees.trim()
                      ? Math.round(Number(incCostRupees) * 100)
                      : undefined;
                    await reportEmergencyIncident({
                      branchId: targetBranchForCreate,
                      department: incDept,
                      roomOrLocation: incRoom,
                      category: incCategory,
                      incidentDate: incDate,
                      incidentTime: incTime,
                      severity: incSeverity,
                      title: incTitle,
                      description: incDesc,
                      immediateResponse: incImmResp,
                      peopleInvolvedOperationalSummary: incPeopleNote || undefined,
                      linkedEquipmentId: incEqId || undefined,
                      safetyCostPaise: paise,
                    });
                    setShowReportIncidentModal(false);
                    setIncTitle('');
                    setIncDesc('');
                    setIncImmResp('');
                    setIncPeopleNote('');
                    setIncCostRupees('');
                    setIncEqId('');
                  }, 'Emergency incident logged.')
                }
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Log Incident
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE INCIDENT RESPONSE & ESCALATION */}
      {incidentManageTarget && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Response &amp; Escalation: {incidentManageTarget.incidentCode}
            </h3>
            <select
              value={incResponderUid}
              onChange={(e) => setIncResponderUid(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {branchStaff.map((s) => (
                <option key={s.uid} value={s.uid}>
                  Responder: {s.name} ({s.role})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incEscalationLevel}
                onChange={(e) => setIncEscalationLevel(Number(e.target.value) as 1 | 2 | 3)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value={1}>Escalation Level 1</option>
                <option value={2}>Escalation Level 2</option>
                <option value={3}>Escalation Level 3</option>
              </select>
              <input
                placeholder="Escalation Contact Noted"
                value={incEscalationContact}
                onChange={(e) => setIncEscalationContact(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Response Action Taken"
              value={incNextAction}
              onChange={(e) => setIncNextAction(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Resolution Notes (required to Resolve)"
              value={incResolutionNotes}
              onChange={(e) => setIncResolutionNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setIncidentManageTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              {incidentManageTarget.status === 'Reported' && (
                <button
                  type="button"
                  onClick={() =>
                    void runAction(async () => {
                      const resp = branchStaff.find((s) => s.uid === incResponderUid);
                      await transitionEmergencyIncidentStatus({
                        incidentId: incidentManageTarget.id,
                        nextStatus: 'Response Active',
                        assignedResponderUid: resp?.uid,
                        assignedResponderName: resp?.name,
                        assignedResponderRole: resp?.role,
                        escalationLevel: incEscalationLevel,
                        escalationContactNotifiedName: incEscalationContact || undefined,
                        responseActionTaken: incNextAction || 'Ack & response active.',
                      });
                      setIncidentManageTarget(null);
                    }, 'Incident acknowledged and moved to Response Active.')
                  }
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  Acknowledge &amp; Activate Response
                </button>
              )}
              {(incidentManageTarget.status === 'Under Review' ||
                incidentManageTarget.status === 'Response Active') &&
                canRoleManageIncidentLifecycle(role) && (
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(async () => {
                        await transitionEmergencyIncidentStatus({
                          incidentId: incidentManageTarget.id,
                          nextStatus: 'Resolved',
                          escalationLevel: incEscalationLevel,
                          escalationContactNotifiedName: incEscalationContact || undefined,
                          responseActionTaken: incNextAction || undefined,
                          resolutionNotes: incResolutionNotes,
                        });
                        setIncidentManageTarget(null);
                      }, 'Incident resolved.')
                    }
                    className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                  >
                    Mark Resolved
                  </button>
                )}
              {incidentManageTarget.status === 'Resolved' && canRoleCloseIncident(role) && (
                <button
                  type="button"
                  onClick={() =>
                    void runAction(async () => {
                      await transitionEmergencyIncidentStatus({
                        incidentId: incidentManageTarget.id,
                        nextStatus: 'Closed',
                        resolutionNotes: incResolutionNotes || incidentManageTarget.resolutionNotes,
                      });
                      setIncidentManageTarget(null);
                    }, 'Incident closed and locked.')
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Close Incident
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE DRILL */}
      {showScheduleDrillModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">Schedule Emergency Drill</h3>
            <select
              value={drillType}
              onChange={(e) => setDrillType(e.target.value as EmergencyDrillType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {EMERGENCY_DRILL_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
            <input
              placeholder="Scenario Title"
              value={drillTitle}
              onChange={(e) => setDrillTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Scenario Description"
              value={drillDesc}
              onChange={(e) => setDrillDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Department"
                value={drillDept}
                onChange={(e) => setDrillDept(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                type="date"
                value={drillDate}
                onChange={(e) => setDrillDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <input
                type="time"
                value={drillTime}
                onChange={(e) => setDrillTime(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <select
              value={drillPrevId}
              onChange={(e) => setDrillPrevId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="">No Prior Drill Comparison</option>
              {scopedDrills
                .filter((d) => d.status === 'Completed')
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    Compare with {d.drillCode} ({d.scheduledDate})
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleDrillModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const chosen = branchStaff.filter((s) =>
                      drillParticipants.includes(s.uid || s.id)
                    );
                    await scheduleEmergencyDrill({
                      branchId: targetBranchForCreate,
                      department: drillDept,
                      drillType,
                      scenarioTitle: drillTitle,
                      scenarioDescription: drillDesc,
                      scheduledDate: drillDate,
                      scheduledTime: drillTime,
                      leadCoordinatorUid: actorUid,
                      leadCoordinatorName: currentUser?.name || 'Clinic Admin',
                      participatingStaffUids: chosen.map((s) => s.uid || s.id),
                      participatingStaffNames: chosen.map((s) => s.name),
                      previousDrillId: drillPrevId || undefined,
                    });
                    setShowScheduleDrillModal(false);
                    setDrillTitle('');
                    setDrillDesc('');
                  }, 'Emergency drill scheduled.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Schedule Drill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COMPLETE DRILL */}
      {drillCompleteTarget && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Complete Drill: {drillCompleteTarget.drillCode}
            </h3>
            <input
              type="number"
              min={0}
              placeholder="Evacuation Duration (minutes)"
              value={drillDurationMin}
              onChange={(e) => setDrillDurationMin(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Observations"
              value={drillObs}
              onChange={(e) => setDrillObs(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Findings Summary"
              value={drillFindings}
              onChange={(e) => setDrillFindings(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={2}
              placeholder="Improvement Notes (optional)"
              value={drillImprovements}
              onChange={(e) => setDrillImprovements(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDrillCompleteTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    await completeEmergencyDrill({
                      drillId: drillCompleteTarget.id,
                      evacuationDurationMinutes: Number(drillDurationMin) || 0,
                      observations: drillObs,
                      findingsSummary: drillFindings,
                      improvementNotes: drillImprovements || undefined,
                    });
                    setDrillCompleteTarget(null);
                  }, 'Emergency drill findings recorded.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Complete Drill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RECORD STAFF TRAINING */}
      {showRecordTrainingModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">Record Internal Staff Safety Training</h3>
            <select
              value={trnStaffUid}
              onChange={(e) => setTrnStaffUid(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {branchStaff.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.name} ({s.role} · {s.department})
                </option>
              ))}
            </select>
            <select
              value={trnCategory}
              onChange={(e) => setTrnCategory(e.target.value as StaffSafetyTrainingCategory)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {STAFF_SAFETY_TRAINING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              placeholder="Topic Title"
              value={trnTopic}
              onChange={(e) => setTrnTopic(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={trnDate}
                onChange={(e) => setTrnDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
              <select
                value={trnMode}
                onChange={(e) =>
                  setTrnMode(e.target.value as StaffSafetyTrainingRecord['deliveryMode'])
                }
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="In-Person Briefing">In-Person Briefing</option>
                <option value="Practical Drill">Practical Drill</option>
                <option value="SOP Walkthrough">SOP Walkthrough</option>
              </select>
            </div>
            <input
              placeholder="Training expense in INR (optional)"
              type="number"
              min={0}
              step="0.01"
              value={trnCostRupees}
              onChange={(e) => setTrnCostRupees(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRecordTrainingModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const targetStaff =
                      branchStaff.find((s) => (s.uid || s.id) === trnStaffUid) || branchStaff[0];
                    if (!targetStaff) throw new Error('Select a staff member.');
                    const paise = trnCostRupees.trim()
                      ? Math.round(Number(trnCostRupees) * 100)
                      : undefined;
                    await recordStaffSafetyTraining({
                      branchId: targetBranchForCreate,
                      staffUid: targetStaff.uid || targetStaff.id,
                      staffName: targetStaff.name,
                      staffRole: targetStaff.role,
                      department: targetStaff.department || 'Clinic OPD',
                      topicTitle: trnTopic,
                      trainingCategory: trnCategory,
                      sessionDate: trnDate,
                      trainerName: currentUser?.name || 'Clinic Admin',
                      deliveryMode: trnMode,
                      safetyExpensePaise: paise,
                    });
                    setShowRecordTrainingModal(false);
                    setTrnTopic('');
                    setTrnCostRupees('');
                  }, 'Internal staff safety briefing recorded.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Training Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE CORRECTIVE ACTION */}
      {showCorrectiveActionModal && caPresetSource && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Assign Corrective Action ({caPresetSource.sourceType} {caPresetSource.sourceCode})
            </h3>
            <input
              placeholder="Action Title"
              value={caTitle}
              onChange={(e) => setCaTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <textarea
              rows={3}
              placeholder="Action Description"
              value={caDesc}
              onChange={(e) => setCaDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={caPriority}
                onChange={(e) => setCaPriority(e.target.value as EmergencyIncidentSeverity)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {EMERGENCY_INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    Priority: {s}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={caTargetDate}
                onChange={(e) => setCaTargetDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <select
              value={caAssigneeUid}
              onChange={(e) => setCaAssigneeUid(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {branchStaff.map((s) => (
                <option key={s.uid} value={s.uid}>
                  Assign to: {s.name} ({s.role})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCorrectiveActionModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  void runAction(async () => {
                    const assignee =
                      branchStaff.find((s) => s.uid === caAssigneeUid) || branchStaff[0];
                    await createSafetyCorrectiveAction({
                      branchId: caPresetSource.branchId,
                      department: caPresetSource.department,
                      sourceType: caPresetSource.sourceType,
                      sourceId: caPresetSource.sourceId,
                      sourceCode: caPresetSource.sourceCode,
                      title: caTitle,
                      description: caDesc,
                      priority: caPriority,
                      assignedToUid: assignee?.uid || actorUid,
                      assignedToName: assignee?.name || 'Clinic Admin',
                      assignedToRole: assignee?.role || 'Admin',
                      targetDate: caTargetDate,
                    });
                    setShowCorrectiveActionModal(false);
                  }, 'Safety corrective action assigned.')
                }
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Assign Action
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AUDIT HISTORY */}
      {historyInspectItem && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-3 text-xs max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{historyInspectItem.title}</h3>
              <button type="button" onClick={() => setHistoryInspectItem(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {historyInspectItem.entries.length === 0 ? (
              <p className="text-slate-500">No history entries recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {historyInspectItem.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">{entry.stage}</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        <Clock className="w-3 h-3 inline mr-0.5" />
                        {entry.timestamp}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      {entry.actorName} {entry.actorRole ? `(${entry.actorRole})` : ''} · Status: {entry.status}
                    </div>
                    {entry.note && <div className="text-[11px] text-slate-500">{entry.note}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
