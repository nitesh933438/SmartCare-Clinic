import React, { useState, useMemo } from 'react';
import {
  HardDriveDownload,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  Plus,
  RefreshCw,
  Download,
  Lock,
  Unlock,
  Archive,
  Play,
  Check,
  XCircle,
  HelpCircle,
  Activity,
  Layers,
  ChevronRight,
  Database,
  Calendar,
  Building2,
  FileCheck,
  AlertOctagon,
  Eye,
  FileSpreadsheet,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BackupCategory,
  BackupExecutionJobRecord,
  BackupFileFormat,
  BackupPolicyConfig,
  BackupPolicyFrequency,
  ContinuityIncidentRecord,
  ContinuityIncidentSeverity,
  ContinuityIncidentStatus,
  ContinuityIncidentType,
  DisasterRecoveryPlanRecord,
  DrCriticalityTier,
  DrEscalationContact,
  DrProcedureStep,
  RecoveryChecklistItem,
  RecoveryDrillRecord,
} from '../types/clinic';
import {
  CONTINUITY_DISCLOSURES,
  CONTINUITY_INCIDENT_TYPES,
  CONTINUITY_SEVERITIES,
  BACKUP_POLICY_FREQUENCIES,
  createDefaultRecoveryPreChecklist,
} from '../lib/businessContinuity';
import { ALL_BACKUP_CATEGORIES } from '../lib/backupManager';

export const BusinessContinuityPage: React.FC = () => {
  const {
    backupPolicies,
    backupExecutionJobs,
    drPlans,
    recoveryDrills,
    continuityIncidents,
    getContinuityDashboardSummary,
    saveBackupPolicy,
    runManualPolicyBackup,
    markBackupJobFailed,
    cancelBackupJob,
    verifyStoredBackupJobIntegrity,
    placeBackupHold,
    releaseBackupHold,
    approveBackupJobArchival,
    saveDisasterRecoveryPlan,
    approveDrPlan,
    stageIsolatedRecoveryDrill,
    approveIsolatedRecoveryDrill,
    runAndCompleteRecoveryDrill,
    createContinuityIncident,
    updateContinuityIncidentStatus,
    branches,
    formatDate,
    formatDateTime,
  } = useData();

  const { currentUser } = useAuth();
  const { t } = useLanguage();

  const isAdmin = currentUser?.role === 'Admin';
  const isDoctor = currentUser?.role === 'Doctor';
  const canManage = isAdmin;

  // Active Tab
  const [activeTab, setActiveTab] = useState<'overview' | 'jobs' | 'policies' | 'plans' | 'drills' | 'incidents'>('overview');

  // Branch Filter
  const [selectedBranch, setSelectedBranch] = useState<string>('all');

  // User feedback notice
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Computed summary
  const summary = useMemo(() => {
    return getContinuityDashboardSummary(selectedBranch);
  }, [getContinuityDashboardSummary, selectedBranch, backupExecutionJobs, backupPolicies, drPlans, recoveryDrills, continuityIncidents]);

  // Modals state
  const [isNewBackupOpen, setIsNewBackupOpen] = useState(false);
  const [backupPolicyId, setBackupPolicyId] = useState<string>('');
  const [backupCategories, setBackupCategories] = useState<BackupCategory[]>(ALL_BACKUP_CATEGORIES.map((c) => c.id));
  const [backupFormat, setBackupFormat] = useState<BackupFileFormat>('JSON');
  const [backupRetentionDays, setBackupRetentionDays] = useState<number>(90);
  const [backupBranchScope, setBackupBranchScope] = useState<string>('all');
  const [backupRunning, setBackupRunning] = useState(false);
  const [backupProgressMsg, setBackupProgressMsg] = useState<string>('');

  // Policy Modal
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<BackupPolicyConfig | null>(null);
  const [policyName, setPolicyName] = useState('');
  const [policyBranch, setPolicyBranch] = useState('all');
  const [policyFrequency, setPolicyFrequency] = useState<BackupPolicyFrequency>('Weekly');
  const [policyCategories, setPolicyCategories] = useState<BackupCategory[]>(ALL_BACKUP_CATEGORIES.map((c) => c.id));
  const [policyRetentionDays, setPolicyRetentionDays] = useState(90);
  const [policyEnabled, setPolicyEnabled] = useState(true);
  const [policyNotes, setPolicyNotes] = useState('');
  const [policyChangeReason, setPolicyChangeReason] = useState('');

  // DR Plan Modal
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<DisasterRecoveryPlanRecord | null>(null);
  const [planName, setPlanName] = useState('');
  const [planBranch, setPlanBranch] = useState(branches[0]?.id || 'branch-main');
  const [planRpo, setPlanRpo] = useState<number>(120);
  const [planRto, setPlanRto] = useState<number>(240);
  const [planRoles, setPlanRoles] = useState<string>('Admin, Doctor');
  const [planEscalations, setPlanEscalations] = useState<DrEscalationContact[]>([
    { roleTitle: 'Medical Director', contactName: 'Dr. Rajesh Sharma', internalRef: 'Ext. 101' },
    { roleTitle: 'Infrastructure Coordinator', contactName: 'Clinic IT Support', internalRef: 'Ext. 109' },
  ]);
  const [planSteps, setPlanSteps] = useState<DrProcedureStep[]>([
    { stepNumber: 1, title: 'Verify Data Access & Incident Scope', instructions: 'Confirm whether outage affects single branch or shared cloud endpoint.', estimatedMinutes: 15, responsibleRole: 'Admin' },
    { stepNumber: 2, title: 'Activate Paper Roster & Triage Protocol', instructions: 'Reception shifts to offline registration pads; clinicians follow emergency offline care records.', estimatedMinutes: 20, responsibleRole: 'Doctor' },
    { stepNumber: 3, title: 'Inspect Latest Verified Backup Manifest', instructions: 'Retrieve latest SHA-256 verified backup from secure storage vault.', estimatedMinutes: 30, responsibleRole: 'Admin' },
  ]);
  const [planReviewDate, setPlanReviewDate] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return d.toISOString().slice(0, 10);
  });
  const [planChangeSummary, setPlanChangeSummary] = useState('');

  // Drill Modal
  const [isDrillModalOpen, setIsDrillModalOpen] = useState(false);
  const [drillBranch, setDrillBranch] = useState(branches[0]?.id || 'branch-main');
  const [drillPlanId, setDrillPlanId] = useState<string>('');
  const [drillJobId, setDrillJobId] = useState<string>('');
  const [drillStaging, setDrillStaging] = useState(false);

  // Complete Drill Modal
  const [completingDrill, setCompletingDrill] = useState<RecoveryDrillRecord | null>(null);
  const [measuredRto, setMeasuredRto] = useState<number>(45);
  const [measuredRpo, setMeasuredRpo] = useState<number>(60);
  const [drillOutcome, setDrillOutcome] = useState<string>('Simulated restoration successfully verified all data structures in sandbox.');

  // Incident Modal
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [incTitle, setIncTitle] = useState('');
  const [incType, setIncType] = useState<ContinuityIncidentType>('Application Outage');
  const [incSeverity, setIncSeverity] = useState<ContinuityIncidentSeverity>('medium');
  const [incBranch, setIncBranch] = useState(branches[0]?.id || 'branch-main');
  const [incImpact, setIncImpact] = useState('');
  const [incActions, setIncActions] = useState('Reboot local router; verify network switch and gateway routing.');

  // Transition Incident Status Modal
  const [activeTransitionIncident, setActiveTransitionIncident] = useState<ContinuityIncidentRecord | null>(null);
  const [transitionStatus, setTransitionStatus] = useState<ContinuityIncidentStatus>('Investigating' as any);
  const [transitionNote, setTransitionNote] = useState('');

  // Action busy indicator
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [archiveTargetJob, setArchiveTargetJob] = useState<BackupExecutionJobRecord | null>(null);

  // Handlers
  const handleStartManualBackup = async () => {
    setBackupRunning(true);
    setBackupProgressMsg('Starting controlled manual backup export...');
    try {
      const res = await runManualPolicyBackup({
        policyId: backupPolicyId || undefined,
        branchScope: backupBranchScope,
        categories: backupCategories,
        format: backupFormat,
        retentionDays: backupRetentionDays,
        onProgress: (lbl, comp, tot) => setBackupProgressMsg(`${lbl} (${comp}/${tot})`),
      });

      // Trigger browser download
      const blob = new Blob([res.content], { type: backupFormat === 'JSON' ? 'application/json' : 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);

      setFeedback({ type: 'success', message: `Backup job ${res.job.jobCode} successfully completed and downloaded. SHA-256 manifest recorded.` });
      setIsNewBackupOpen(false);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Manual backup failed.' });
    } finally {
      setBackupRunning(false);
      setBackupProgressMsg('');
    }
  };

  const handleVerifyIntegrity = async (jobId: string) => {
    setBusyActionId(jobId);
    try {
      const updated = await verifyStoredBackupJobIntegrity({ jobId });
      setFeedback({
        type: 'success',
        message: `Backup ${updated.jobCode} integrity verification: ${updated.integrityStatus}. SHA-256 checksum verified against manifest.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Integrity verification failed.' });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleToggleHold = async (job: BackupExecutionJobRecord) => {
    setBusyActionId(job.id);
    try {
      if (job.holdReason) {
        await releaseBackupHold({ jobId: job.id, releaseNotes: 'Legal/clinical hold released by authorized Admin after audit clearance.' });
        setFeedback({ type: 'success', message: `Legal hold released for backup ${job.jobCode}.` });
      } else {
        await placeBackupHold({ jobId: job.id, holdReason: 'Preservation order / compliance review hold active.' });
        setFeedback({ type: 'success', message: `Legal/clinical hold placed on backup ${job.jobCode}. Auto-expiry and deletion are locked.` });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Hold update failed.' });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleApproveArchival = (job: BackupExecutionJobRecord) => {
    setArchiveTargetJob(job);
  };

  const confirmApproveArchival = async () => {
    if (!archiveTargetJob) return;
    const job = archiveTargetJob;
    setBusyActionId(job.id);
    try {
      await approveBackupJobArchival({ jobId: job.id, approvalNotes: 'Admin approved lifecycle archival after retention review.' });
      setFeedback({ type: 'success', message: `Backup ${job.jobCode} marked as Archived/Retired.` });
      setArchiveTargetJob(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Archival approval failed.' });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyChangeReason.trim()) {
      setFeedback({ type: 'error', message: 'Please provide a change reason for the policy audit trail.' });
      return;
    }
    try {
      await saveBackupPolicy({
        existingPolicyId: editingPolicy?.id,
        policyName,
        branchScope: policyBranch,
        frequency: policyFrequency,
        eligibleCategories: policyCategories,
        retentionDays: Number(policyRetentionDays) || 90,
        enabled: policyEnabled,
        notes: policyNotes,
        changeReason: policyChangeReason,
      });
      setFeedback({ type: 'success', message: `Backup policy "${policyName}" saved successfully.` });
      setIsPolicyModalOpen(false);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save policy.' });
    }
  };

  const handleSaveDrPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planChangeSummary.trim()) {
      setFeedback({ type: 'error', message: 'Please provide a version change summary for the DR plan.' });
      return;
    }
    try {
      await saveDisasterRecoveryPlan({
        existingPlanId: editingPlan?.id,
        planName,
        branchId: planBranch,
        criticalSystems: [
          { systemName: 'Electronic Medical Records (OPD)', criticality: 'Critical (Tier 1)', dependencies: ['Firestore DB', 'Browser Client'], recoveryPriorityOrder: 1 },
          { systemName: 'Pharmacy Dispensing & Inventory', criticality: 'Critical (Tier 1)', dependencies: ['EMR System', 'Medicine Catalogue'], recoveryPriorityOrder: 2 },
          { systemName: 'Diagnostic & Lab Reporting', criticality: 'Essential (Tier 2)', dependencies: ['OPD Orders', 'Verified Doctor Signature'], recoveryPriorityOrder: 3 },
          { systemName: 'Billing & Payments POS', criticality: 'Essential (Tier 2)', dependencies: ['Consultations', 'Receipt Printer'], recoveryPriorityOrder: 4 },
        ],
        rpoMinutes: Number(planRpo) || 120,
        rtoMinutes: Number(planRto) || 240,
        responsibleRoles: planRoles.split(',').map((r) => r.trim()),
        escalationContacts: planEscalations,
        procedureSteps: planSteps,
        nextReviewDueAt: planReviewDate,
        changeSummary: planChangeSummary,
      });
      setFeedback({ type: 'success', message: `Disaster Recovery plan "${planName}" saved.` });
      setIsPlanModalOpen(false);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save DR plan.' });
    }
  };

  const handleApprovePlan = async (plan: DisasterRecoveryPlanRecord) => {
    try {
      await approveDrPlan({ planId: plan.id, approvalNote: 'Approved for clinic operational continuity by Clinic Admin.' });
      setFeedback({ type: 'success', message: `DR Plan ${plan.planCode} approved.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Plan approval failed.' });
    }
  };

  const handleStageDrill = async () => {
    setDrillStaging(true);
    try {
      const res = await stageIsolatedRecoveryDrill({
        branchId: drillBranch,
        planId: drillPlanId || undefined,
        backupJobId: drillJobId || undefined,
        preChecklist: createDefaultRecoveryPreChecklist(),
      });
      setFeedback({ type: 'success', message: `Isolated recovery drill ${res.drillCode} staged in sandbox. Ready for pre-recovery approval.` });
      setIsDrillModalOpen(false);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to stage drill.' });
    } finally {
      setDrillStaging(false);
    }
  };

  const handleApproveDrill = async (drill: RecoveryDrillRecord) => {
    try {
      await approveIsolatedRecoveryDrill({ drillId: drill.id, reviewerNotes: 'Checklist confirmed. Dry-run sandbox recovery authorized.' });
      setFeedback({ type: 'success', message: `Drill ${drill.drillCode} authorized for dry-run execution.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Drill approval failed.' });
    }
  };

  const handleCompleteDrill = async () => {
    if (!completingDrill) return;
    try {
      await runAndCompleteRecoveryDrill({
        drillId: completingDrill.id,
        measuredRecoveryTimeMinutes: Number(measuredRto),
        measuredDataLossWindowMinutes: Number(measuredRpo),
        outcomeSummary: drillOutcome,
      });
      setFeedback({ type: 'success', message: `Drill ${completingDrill.drillCode} marked Completed. Target vs Measured RTO/RPO recorded.` });
      setCompletingDrill(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to complete drill.' });
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incImpact.trim()) {
      setFeedback({ type: 'error', message: 'Please provide a safe operational impact summary without patient PII.' });
      return;
    }
    try {
      const res = await createContinuityIncident({
        title: incTitle,
        incidentType: incType,
        severity: incSeverity,
        branchId: incBranch,
        safeImpactSummary: incImpact,
        responseActions: incActions.split(';').map((a) => a.trim()).filter(Boolean),
      });
      setFeedback({ type: 'success', message: `Continuity incident ${res.incidentCode} logged.` });
      setIsIncidentModalOpen(false);
      setIncTitle('');
      setIncImpact('');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to log incident.' });
    }
  };

  const handleTransitionIncident = async () => {
    if (!activeTransitionIncident) return;
    if (!transitionNote.trim()) {
      setFeedback({ type: 'error', message: 'Please provide an update note.' });
      return;
    }
    try {
      await updateContinuityIncidentStatus({
        incidentId: activeTransitionIncident.id,
        newStatus: transitionStatus,
        note: transitionNote,
      });
      setFeedback({ type: 'success', message: `Incident ${activeTransitionIncident.incidentCode} updated to ${transitionStatus}.` });
      setActiveTransitionIncident(null);
      setTransitionNote('');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update incident.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HardDriveDownload className="w-6 h-6 text-teal-600 dark:text-teal-400" />
              <span>{t.nav.businessContinuity || 'Business Continuity, Disaster Recovery & Backup'}</span>
            </h1>
            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300">
              Phase 73
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Controlled clinic backup governance, SHA-256 integrity auditing, non-destructive recovery readiness drills, and operational continuity incident tracking.
          </p>
        </div>

        {/* Global Action & Branch Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-transparent border-none text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {canManage && (
            <button
              onClick={() => {
                setBackupBranchScope(selectedBranch);
                setIsNewBackupOpen(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Controlled Backup</span>
            </button>
          )}
        </div>
      </div>

      {/* Disclosures & Regulatory Honesty Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl p-3.5 text-xs space-y-1.5">
        <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
          <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Operational &amp; Technical Disclosures (Free Tier Architecture)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-amber-700/90 dark:text-amber-400/90 leading-relaxed">
          <p>• <strong>Manual / App-Triggered:</strong> SmartCare Clinic operates on Firebase Spark tier without paid background cron daemons; policy frequencies represent reminder windows for Admins.</p>
          <p>• <strong>Integrity, Not Encryption:</strong> SHA-256 hashes verify that exported data bundles are untampered; application backup files are plaintext bundles requiring secure storage access controls.</p>
          <p>• <strong>Non-Destructive Drills:</strong> Recovery drills execute against dry-run validation sandboxes only and never overwrite live production patient or billing records.</p>
          <p>• <strong>RPO / RTO Targets:</strong> Recovery Point and Time figures are planning objectives, not automated cloud service SLAs.</p>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="p-1 hover:opacity-75 cursor-pointer">
            <XCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 text-xs">
        <button
          onClick={() => setActiveTab('overview')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Continuity Dashboard</span>
        </button>
        <button
          onClick={() => setActiveTab('jobs')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'jobs'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Backup Jobs &amp; Integrity ({backupExecutionJobs.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('policies')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'policies'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Backup Policies ({backupPolicies.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('plans')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'plans'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Disaster Recovery Plans ({drPlans.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('drills')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'drills'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <FileCheck className="w-3.5 h-3.5" />
          <span>Recovery Drills ({recoveryDrills.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('incidents')}
          className={`py-2 px-3 font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'incidents'
              ? 'border-teal-600 text-teal-600 dark:text-teal-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <AlertOctagon className="w-3.5 h-3.5" />
          <span>Continuity Incidents ({continuityIncidents.filter((i) => i.status !== 'Closed').length})</span>
        </button>
      </div>

      {/* Tab 1: Overview Dashboard */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Backups</span>
              <div className="text-xl font-bold text-slate-900 dark:text-white">{backupExecutionJobs.length}</div>
              <p className="text-[10px] text-slate-400">
                Latest: {summary.latestSuccessfulBackup ? formatDateTime(summary.latestSuccessfulBackup.completedAt) : 'None recorded'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Integrity Verified</span>
              <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {summary.verifiedBackupsCount} / {backupExecutionJobs.length}
              </div>
              <p className="text-[10px] text-slate-400">SHA-256 checksums confirmed</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Active DR Plans</span>
              <div className="text-xl font-bold text-teal-600 dark:text-teal-400">
                {summary.approvedPlansCount} Approved
              </div>
              <p className="text-[10px] text-slate-400">
                {summary.plansNeedingReviewCount > 0 ? (
                  <span className="text-amber-500 font-semibold">{summary.plansNeedingReviewCount} require review</span>
                ) : (
                  'All review schedules current'
                )}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Open Incidents</span>
              <div className={`text-xl font-bold ${summary.openIncidentsCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                {summary.openIncidentsCount}
              </div>
              <p className="text-[10px] text-slate-400">Operational disruptions active</p>
            </div>
          </div>

          {/* RPO / RTO Comparison Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Disaster Recovery Target vs Measured Drill Performance
                </h3>
              </div>
              <span className="text-[11px] text-slate-400">
                Based on {recoveryDrills.length} staged recovery drills
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Recovery Time Objective (RTO)
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Target Planning Metric</span>
                </div>
                <div className="flex items-baseline gap-3">
                  <div>
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      {recoveryDrills.find((d) => d.actualRecoveryTimeMinutes !== undefined)?.actualRecoveryTimeMinutes
                        ? `${recoveryDrills.find((d) => d.actualRecoveryTimeMinutes !== undefined)?.actualRecoveryTimeMinutes} min`
                        : 'No drill data'}
                    </span>
                    <span className="text-[11px] text-slate-400 ml-1.5">Measured Drill</span>
                  </div>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <div className="text-[11px] text-slate-500">
                    Planning Target: <span className="font-semibold font-mono">120–240 min</span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400">
                  Time elapsed from simulated disaster declaration to verified functional sandbox restoration.
                </p>
              </div>

              <div className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Recovery Point Objective (RPO)
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Data Loss Window Metric</span>
                </div>
                <div className="flex items-baseline gap-3">
                  <div>
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      {recoveryDrills.find((d) => d.actualDataLossWindowMinutes !== undefined)?.actualDataLossWindowMinutes
                        ? `${recoveryDrills.find((d) => d.actualDataLossWindowMinutes !== undefined)?.actualDataLossWindowMinutes} min`
                        : 'No drill data'}
                    </span>
                    <span className="text-[11px] text-slate-400 ml-1.5">Measured Drill</span>
                  </div>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <div className="text-[11px] text-slate-500">
                    Planning Target: <span className="font-semibold font-mono">60–120 min</span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400">
                  Maximum age of exported backup dataset at the time of simulated disruption.
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions & Policy Due Warning */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-3">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-500" />
                <span>Scheduled Policy Backup Reminders</span>
              </h4>
              <div className="space-y-2">
                {backupPolicies.filter((p) => p.enabled).slice(0, 4).map((pol) => (
                  <div
                    key={pol.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{pol.policyName}</div>
                      <div className="text-[10px] text-slate-400">
                        {pol.frequency} · Scope: {pol.branchScope} · Retention: {pol.retentionDays}d
                      </div>
                    </div>
                    {canManage && (
                      <button
                        onClick={() => {
                          setBackupPolicyId(pol.id);
                          setBackupCategories(pol.eligibleCategories);
                          setBackupBranchScope(pol.branchScope);
                          setIsNewBackupOpen(true);
                        }}
                        className="px-2 py-1 text-[11px] font-medium rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition-colors cursor-pointer"
                      >
                        Execute Now
                      </button>
                    )}
                  </div>
                ))}
                {backupPolicies.length === 0 && (
                  <p className="text-slate-400 text-center py-3">No active backup policies configured.</p>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-xs space-y-3">
              <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4 text-rose-500" />
                <span>Recent Continuity Disruptions</span>
              </h4>
              <div className="space-y-2">
                {continuityIncidents.slice(0, 4).map((inc) => (
                  <div
                    key={inc.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                          inc.severity === 'critical' ? 'bg-rose-100 text-rose-700' : inc.severity === 'high' ? 'bg-orange-100 text-orange-700' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {inc.severity}
                        </span>
                        <span>{inc.title}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {inc.incidentType} · Status: <span className="font-medium text-slate-600 dark:text-slate-300">{inc.status}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setActiveTransitionIncident(inc);
                        setTransitionStatus(inc.status);
                      }}
                      className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Update
                    </button>
                  </div>
                ))}
                {continuityIncidents.length === 0 && (
                  <p className="text-slate-400 text-center py-3">No open continuity incidents.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Backup Jobs & Integrity */}
      {activeTab === 'jobs' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-white">Controlled Backup Execution Jobs</h3>
            {canManage && (
              <button
                onClick={() => setIsNewBackupOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Initiate Backup Job</span>
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Reference / Scope</th>
                    <th className="py-2.5 px-3">Started / Completed</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Integrity (SHA-256)</th>
                    <th className="py-2.5 px-3">Lifecycle / Hold</th>
                    <th className="py-2.5 px-3">Initiated By</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300 text-xs">
                  {backupExecutionJobs.map((job) => (
                    <tr key={job.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{job.jobCode}</div>
                        <div className="text-[10px] text-slate-400">
                          Scope: {job.branchScope} · {job.categories.length} Categories · {job.format}
                        </div>
                        {job.totalRecords !== undefined && (
                          <div className="text-[10px] font-mono text-slate-400">
                            {job.totalRecords} records ({job.byteSize ? `${Math.round(job.byteSize / 1024)} KB` : 'size n/a'})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <div>{formatDateTime(job.startedAt)}</div>
                        <div className="text-[10px] text-slate-400">
                          {job.completedAt ? formatDateTime(job.completedAt) : 'In progress...'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            job.status === 'Completed'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : job.status === 'Failed'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : job.status === 'Running'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 animate-pulse'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {job.status}
                        </span>
                        {job.failureReason && (
                          <div className="text-[10px] text-rose-600 mt-0.5 max-w-xs truncate" title={job.failureReason}>
                            {job.failureReason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 w-fit ${
                            job.integrityStatus === 'Verified'
                              ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                              : job.integrityStatus === 'Tampered / Corrupted'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {job.integrityStatus === 'Verified' ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          <span>{job.integrityStatus}</span>
                        </span>
                        {job.checksumSha256 && (
                          <div className="text-[9px] font-mono text-slate-400 mt-0.5 max-w-[120px] truncate" title={job.checksumSha256}>
                            {job.checksumSha256.slice(0, 16)}...
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{job.lifecycleStatus}</span>
                          {job.holdReason && (
                            <span className="px-1.5 py-0.2 rounded bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 text-[9px] font-bold flex items-center gap-0.5">
                              <Lock className="w-2.5 h-2.5" />
                              <span>HOLD</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Expires: {formatDate(job.expiresAt)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        <div>{job.initiatedByName}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {job.status === 'Completed' && (
                            <button
                              disabled={busyActionId === job.id}
                              onClick={() => handleVerifyIntegrity(job.id)}
                              className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                              title="Verify SHA-256 against manifest"
                            >
                              Verify
                            </button>
                          )}

                          {canManage && job.status === 'Completed' && (
                            <button
                              disabled={busyActionId === job.id}
                              onClick={() => handleToggleHold(job)}
                              className="p-1 rounded text-slate-500 hover:text-purple-600 cursor-pointer disabled:opacity-50"
                              title={job.holdReason ? 'Release Hold' : 'Place Legal/Clinical Hold'}
                            >
                              {job.holdReason ? <Unlock className="w-3.5 h-3.5 text-purple-600" /> : <Lock className="w-3.5 h-3.5" />}
                            </button>
                          )}

                          {canManage && job.status === 'Completed' && job.lifecycleStatus !== 'Archived' && (
                            <button
                              disabled={busyActionId === job.id || Boolean(job.holdReason)}
                              onClick={() => handleApproveArchival(job)}
                              className="p-1 rounded text-slate-500 hover:text-rose-600 cursor-pointer disabled:opacity-30"
                              title="Approve Archival"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {backupExecutionJobs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No backup execution records found. Click &quot;Initiate Backup Job&quot; to execute your first controlled export.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Backup Policies */}
      {activeTab === 'policies' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Configured Backup Policies</h3>
              <p className="text-[11px] text-slate-400">
                Define reminder windows, scope, and retention requirements for clinic domains.
              </p>
            </div>
            {canManage && (
              <button
                onClick={() => {
                  setEditingPolicy(null);
                  setPolicyName('Daily Clinical & Billing Backup');
                  setPolicyBranch('all');
                  setPolicyFrequency('Daily');
                  setPolicyRetentionDays(90);
                  setPolicyEnabled(true);
                  setPolicyNotes('Covers essential patient, visit, and invoice records.');
                  setPolicyChangeReason('Initial compliance policy baseline.');
                  setIsPolicyModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Backup Policy</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {backupPolicies.map((pol) => (
              <div
                key={pol.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">{pol.policyName}</h4>
                      <span className="font-mono text-[10px] text-slate-400">v{pol.currentVersion}</span>
                      <span className={`px-2 py-0.2 rounded text-[10px] font-semibold ${
                        pol.enabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {pol.enabled ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      Code: {pol.policyCode} · Scope: {pol.branchScope}
                    </div>
                  </div>

                  {canManage && (
                    <button
                      onClick={() => {
                        setEditingPolicy(pol);
                        setPolicyName(pol.policyName);
                        setPolicyBranch(pol.branchScope);
                        setPolicyFrequency(pol.frequency);
                        setPolicyCategories(pol.eligibleCategories);
                        setPolicyRetentionDays(pol.retentionDays);
                        setPolicyEnabled(pol.enabled);
                        setPolicyNotes(pol.notes || '');
                        setPolicyChangeReason('');
                        setIsPolicyModalOpen(true);
                      }}
                      className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-400">Cadence:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 ml-1.5">{pol.frequency}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Retention:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 ml-1.5">{pol.retentionDays} Days</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Last Backup:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 ml-1.5">
                      {pol.lastSuccessfulBackupAt ? formatDate(pol.lastSuccessfulBackupAt) : 'Never'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Next Reminder:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 ml-1.5">
                      {pol.nextPlannedBackupDueAt ? formatDate(pol.nextPlannedBackupDueAt) : 'Manual'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">Eligible Categories ({pol.eligibleCategories.length})</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {pol.eligibleCategories.map((c) => (
                      <span key={c} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400">
                  <span>Admin: {pol.responsibleAdminName}</span>
                  {canManage && pol.enabled && (
                    <button
                      onClick={() => {
                        setBackupPolicyId(pol.id);
                        setBackupCategories(pol.eligibleCategories);
                        setBackupBranchScope(pol.branchScope);
                        setIsNewBackupOpen(true);
                      }}
                      className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      <span>Trigger Backup</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Disaster Recovery Plans */}
      {activeTab === 'plans' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Disaster Recovery (DR) Plans</h3>
              <p className="text-[11px] text-slate-400">
                Formal procedures, escalation chains, and target RTO/RPO objectives for clinical disruptions.
              </p>
            </div>
            {canManage && (
              <button
                onClick={() => {
                  setEditingPlan(null);
                  setPlanName('Comprehensive OPD Outage & Continuity Plan');
                  setPlanBranch(branches[0]?.id || 'branch-main');
                  setPlanRpo(120);
                  setPlanRto(240);
                  setPlanChangeSummary('Initial disaster recovery plan draft.');
                  setIsPlanModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create DR Plan</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            {drPlans.map((plan) => (
              <div
                key={plan.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 dark:text-white text-base">{plan.planName}</h4>
                      <span className="font-mono text-[10px] text-slate-400">{plan.planCode} v{plan.version}</span>
                      <span className={`px-2 py-0.2 rounded text-[10px] font-semibold ${
                        plan.status === 'Approved' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {plan.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Branch ID: <span className="font-medium text-slate-700 dark:text-slate-300">{plan.branchId}</span> · Next Review Due: <span className="font-mono">{formatDate(plan.nextReviewDueAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {canManage && plan.status !== 'Approved' && (
                      <button
                        onClick={() => handleApprovePlan(plan)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Plan</span>
                      </button>
                    )}
                    {canManage && (
                      <button
                        onClick={() => {
                          setEditingPlan(plan);
                          setPlanName(plan.planName);
                          setPlanBranch(plan.branchId);
                          setPlanRpo(plan.rpoMinutes);
                          setPlanRto(plan.rtoMinutes);
                          setPlanRoles(plan.responsibleRoles.join(', '));
                          setPlanEscalations(plan.escalationContacts);
                          setPlanSteps(plan.procedureSteps);
                          setPlanReviewDate(plan.nextReviewDueAt);
                          setPlanChangeSummary('');
                          setIsPlanModalOpen(true);
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>

                {/* Targets Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-slate-400 text-[10px]">Target RPO (Data Loss):</span>
                    <div className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">{plan.rpoMinutes} Minutes</div>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">Target RTO (Downtime):</span>
                    <div className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">{plan.rtoMinutes} Minutes</div>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">Responsible Roles:</span>
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{plan.responsibleRoles.join(', ')}</div>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px]">Approval Status:</span>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {plan.approvedByName ? `By ${plan.approvedByName}` : 'Pending Admin Signoff'}
                    </div>
                  </div>
                </div>

                {/* Procedure Steps List */}
                <div className="space-y-2">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">Emergency Recovery Procedures</span>
                  <div className="space-y-1.5">
                    {plan.procedureSteps.map((step) => (
                      <div
                        key={step.stepNumber}
                        className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3"
                      >
                        <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold font-mono text-[11px] flex items-center justify-center shrink-0">
                          {step.stepNumber}
                        </span>
                        <div className="flex-1">
                          <div className="font-semibold text-slate-900 dark:text-white flex items-center justify-between">
                            <span>{step.title}</span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              Est: ~{step.estimatedMinutes}m · Role: {step.responsibleRole}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{step.instructions}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Escalation Contacts */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">Escalation Roster</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mt-1.5">
                    {plan.escalationContacts.map((contact, idx) => (
                      <div key={idx} className="p-2 rounded border border-slate-100 dark:border-slate-800 text-[11px]">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{contact.contactName}</div>
                        <div className="text-slate-400">{contact.roleTitle} · {contact.internalRef}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Recovery Readiness & Drills */}
      {activeTab === 'drills' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Isolated Recovery Readiness Drills</h3>
              <p className="text-[11px] text-slate-400">
                Non-destructive sandbox dry-runs validating restore readiness without touching live clinical records.
              </p>
            </div>
            {canManage && (
              <button
                onClick={() => {
                  setDrillBranch(branches[0]?.id || 'branch-main');
                  setDrillPlanId(drPlans[0]?.id || '');
                  setDrillJobId(backupExecutionJobs[0]?.id || '');
                  setIsDrillModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Stage New Recovery Drill</span>
              </button>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Drill Code / Plan</th>
                    <th className="py-2.5 px-3">Started Date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Pre-Checklist</th>
                    <th className="py-2.5 px-3">Measured RTO vs Target</th>
                    <th className="py-2.5 px-3">Measured RPO vs Target</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  {recoveryDrills.map((drill) => (
                    <tr key={drill.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{drill.drillCode}</div>
                        <div className="text-[10px] text-slate-400">
                          {drill.planCode || 'Ad-hoc Recovery Drill'} · Branch: {drill.branchId}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {formatDateTime(drill.startedAt)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          drill.status === 'Completed - Passed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                          drill.status === 'Approved for Drill' ? 'bg-blue-100 text-blue-800' :
                          drill.status === 'Pre-Check Verified' ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-200 text-slate-700'
                        }`}>
                          {drill.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1 text-[11px]">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {drill.preRecoveryChecklist.filter((c: RecoveryChecklistItem) => c.checked).length} / {drill.preRecoveryChecklist.length}
                          </span>
                          <span className="text-[10px] text-slate-400">Verified</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {drill.actualRecoveryTimeMinutes !== undefined ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {drill.actualRecoveryTimeMinutes} min
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">Pending run</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {drill.actualDataLossWindowMinutes !== undefined ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {drill.actualDataLossWindowMinutes} min
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[10px]">Pending run</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManage && drill.status === 'Pre-Check Verified' && (
                            <button
                              onClick={() => handleApproveDrill(drill)}
                              className="px-2 py-1 text-[11px] font-medium rounded bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                            >
                              Authorize
                            </button>
                          )}
                          {canManage && drill.status === 'Approved for Drill' && (
                            <button
                              onClick={() => {
                                setCompletingDrill(drill);
                                setMeasuredRto(45);
                                setMeasuredRpo(30);
                              }}
                              className="px-2 py-1 text-[11px] font-medium rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                              Complete Run
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {recoveryDrills.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No recovery drills recorded. Click &quot;Stage New Recovery Drill&quot; to test your restore verification procedures.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Continuity Incidents */}
      {activeTab === 'incidents' && (
        <div className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Business Continuity Operational Incidents</h3>
              <p className="text-[11px] text-slate-400">
                Track outages, storage issues, and operational disruptions without logging clinical patient identifiers.
              </p>
            </div>
            <button
              onClick={() => {
                setIncTitle('Branch Local Gateway Network Interruption');
                setIncType('Network or Infrastructure Disruption');
                setIncSeverity('medium');
                setIncBranch(branches[0]?.id || 'branch-main');
                setIncImpact('Reception unable to query online appointments; local paper queue activated.');
                setIsIncidentModalOpen(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Continuity Incident</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Code / Title</th>
                    <th className="py-2.5 px-3">Type / Severity</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Reported At</th>
                    <th className="py-2.5 px-3">Operational Impact</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  {continuityIncidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{inc.incidentCode}</div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">{inc.title}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-700 dark:text-slate-300 font-medium">{inc.incidentType}</div>
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                          inc.severity === 'critical' ? 'bg-rose-100 text-rose-700' :
                          inc.severity === 'high' ? 'bg-orange-100 text-orange-700' :
                          inc.severity === 'medium' ? 'bg-amber-100 text-amber-700' :
                          'bg-slate-200 text-slate-700'
                        }`}>
                          {inc.severity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{inc.branchId}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          inc.status === 'Resolved' || inc.status === 'Closed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : inc.status === 'Recovery Active'
                            ? 'bg-amber-100 text-amber-800 animate-pulse'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {inc.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{formatDateTime(inc.startedAt)}</td>
                      <td className="py-2.5 px-3 max-w-xs truncate text-[11px] text-slate-500" title={inc.safeImpactSummary}>
                        {inc.safeImpactSummary}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => {
                            setActiveTransitionIncident(inc);
                            setTransitionStatus(inc.status);
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Update Status
                        </button>
                      </td>
                    </tr>
                  ))}
                  {continuityIncidents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No continuity incidents reported.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: Run Manual Controlled Backup */}
      {isNewBackupOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Execute Controlled Clinic Backup</h3>
                  <p className="text-xs text-slate-500">Manual / Application-Triggered Export with SHA-256 Manifest Verification</p>
                </div>
              </div>
              <button
                disabled={backupRunning}
                onClick={() => setIsNewBackupOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Branch Scope</label>
                  <select
                    disabled={backupRunning}
                    value={backupBranchScope}
                    onChange={(e) => setBackupBranchScope(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="all">All Branches (Global)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Bundle Format</label>
                  <select
                    disabled={backupRunning}
                    value={backupFormat}
                    onChange={(e) => setBackupFormat(e.target.value as BackupFileFormat)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="JSON">JSON Manifest &amp; Datasets</option>
                    <option value="CSV">CSV Archive Bundle</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Retention Expiry Days</label>
                <input
                  type="number"
                  disabled={backupRunning}
                  value={backupRetentionDays}
                  onChange={(e) => setBackupRetentionDays(Number(e.target.value))}
                  min={7}
                  max={2555}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Data Categories to Export ({backupCategories.length} selected)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={backupRunning}
                      onClick={() => setBackupCategories(ALL_BACKUP_CATEGORIES.map((c) => c.id))}
                      className="text-[11px] text-teal-600 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      disabled={backupRunning}
                      onClick={() => setBackupCategories(['patients', 'visits', 'appointments'])}
                      className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                    >
                      Minimal
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-700">
                  {ALL_BACKUP_CATEGORIES.map((cat) => {
                    const checked = backupCategories.includes(cat.id);
                    return (
                      <label key={cat.id} className="flex items-center gap-2 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={backupRunning}
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setBackupCategories([...backupCategories, cat.id]);
                            } else {
                              setBackupCategories(backupCategories.filter((c) => c !== cat.id));
                            }
                          }}
                          className="rounded text-teal-600 focus:ring-teal-500"
                        />
                        <span className="truncate" title={cat.description}>{cat.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {backupRunning && (
                <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center gap-2 text-teal-700 dark:text-teal-300">
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span className="font-medium">{backupProgressMsg || 'Generating verified backup export...'}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={backupRunning}
                onClick={() => setIsNewBackupOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={backupRunning || backupCategories.length === 0}
                onClick={handleStartManualBackup}
                className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {backupRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{backupRunning ? 'Exporting...' : 'Export & Verify Manifest'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Create / Edit Backup Policy */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePolicy}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingPolicy ? 'Edit Backup Policy' : 'Configure New Backup Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPolicyModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Policy Name</label>
                <input
                  type="text"
                  required
                  value={policyName}
                  onChange={(e) => setPolicyName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Branch Scope</label>
                  <select
                    value={policyBranch}
                    onChange={(e) => setPolicyBranch(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Reminder Cadence</label>
                  <select
                    value={policyFrequency}
                    onChange={(e) => setPolicyFrequency(e.target.value as BackupPolicyFrequency)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {BACKUP_POLICY_FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>{freq}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Retention (Days)</label>
                  <input
                    type="number"
                    min={7}
                    max={2555}
                    value={policyRetentionDays}
                    onChange={(e) => setPolicyRetentionDays(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyEnabled}
                      onChange={(e) => setPolicyEnabled(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                    <span>Policy Enabled</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Change Reason (Audit Requirement)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Updating retention period to align with annual audit standards"
                  value={policyChangeReason}
                  onChange={(e) => setPolicyChangeReason(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsPolicyModalOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer"
              >
                Save Policy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: DR Plan Modal */}
      {isPlanModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDrPlan}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingPlan ? `Edit DR Plan (${editingPlan.planCode})` : 'Create Disaster Recovery Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Plan Title</label>
                <input
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Branch</label>
                  <select
                    value={planBranch}
                    onChange={(e) => setPlanBranch(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Target RPO (Min)</label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={planRpo}
                    onChange={(e) => setPlanRpo(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Target RTO (Min)</label>
                  <input
                    type="number"
                    min={10}
                    max={2880}
                    value={planRto}
                    onChange={(e) => setPlanRto(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Responsible Roles</label>
                <input
                  type="text"
                  value={planRoles}
                  onChange={(e) => setPlanRoles(e.target.value)}
                  placeholder="e.g. Admin, Doctor, IT Officer"
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Version Change Summary</label>
                <input
                  type="text"
                  required
                  value={planChangeSummary}
                  onChange={(e) => setPlanChangeSummary(e.target.value)}
                  placeholder="e.g. Initial creation of disaster recovery procedures"
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsPlanModalOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer"
              >
                Save DR Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: Stage Recovery Drill */}
      {isDrillModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-teal-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Stage Staged Recovery Drill</h3>
              </div>
              <button
                onClick={() => setIsDrillModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Branch</label>
                <select
                  value={drillBranch}
                  onChange={(e) => setDrillBranch(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Linked DR Plan</label>
                <select
                  value={drillPlanId}
                  onChange={(e) => setDrillPlanId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="">Ad-hoc Drill (No Plan)</option>
                  {drPlans.map((p) => (
                    <option key={p.id} value={p.id}>{p.planName} ({p.planCode})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Source Backup Job</label>
                <select
                  value={drillJobId}
                  onChange={(e) => setDrillJobId(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="">Latest Available Backup</option>
                  {backupExecutionJobs.filter((j) => j.status === 'Completed').map((j) => (
                    <option key={j.id} value={j.id}>{j.jobCode} ({j.categories.length} categories)</option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-[11px] text-teal-800 dark:text-teal-300">
                Drill execution utilizes sandbox verification only. Pre-recovery validation checklist will be auto-attached and must be signed off by a Clinic Reviewer.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={drillStaging}
                onClick={() => setIsDrillModalOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={drillStaging}
                onClick={handleStageDrill}
                className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                {drillStaging ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Stage Drill</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Complete Recovery Drill */}
      {completingDrill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Record Drill Completion ({completingDrill.drillCode})
              </h3>
              <button
                onClick={() => setCompletingDrill(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Measured RTO (Downtime Min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={measuredRto}
                    onChange={(e) => setMeasuredRto(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Measured RPO (Loss Min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={measuredRpo}
                    onChange={(e) => setMeasuredRpo(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Outcome &amp; Audit Summary</label>
                <textarea
                  rows={3}
                  value={drillOutcome}
                  onChange={(e) => setDrillOutcome(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCompletingDrill(null)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCompleteDrill}
                className="px-5 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
              >
                Complete &amp; Record Drill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Log Continuity Incident */}
      {isIncidentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateIncident}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <AlertOctagon className="w-5 h-5 text-rose-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Log Business Continuity Incident</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsIncidentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Incident Title</label>
                <input
                  type="text"
                  required
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Incident Type</label>
                  <select
                    value={incType}
                    onChange={(e) => setIncType(e.target.value as ContinuityIncidentType)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {CONTINUITY_INCIDENT_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Severity</label>
                  <select
                    value={incSeverity}
                    onChange={(e) => setIncSeverity(e.target.value as ContinuityIncidentSeverity)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {CONTINUITY_SEVERITIES.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Affected Branch</label>
                <select
                  value={incBranch}
                  onChange={(e) => setIncBranch(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Safe Operational Impact (Zero Patient PII)
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Describe system downtime or clinic operational impact without patient names or records."
                  value={incImpact}
                  onChange={(e) => setIncImpact(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Initial Response Actions (Semicolon separated)
                </label>
                <input
                  type="text"
                  value={incActions}
                  onChange={(e) => setIncActions(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsIncidentModalOpen(false)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm cursor-pointer"
              >
                Log Incident
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 7: Transition Incident Status */}
      {activeTransitionIncident && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Update Status ({activeTransitionIncident.incidentCode})
              </h3>
              <button
                onClick={() => setActiveTransitionIncident(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">New Status</label>
                <select
                  value={transitionStatus}
                  onChange={(e) => setTransitionStatus(e.target.value as ContinuityIncidentStatus)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="Reported">Reported</option>
                  <option value="Triaged">Triaged</option>
                  <option value="Recovery Active">Recovery Active</option>
                  <option value="Monitoring">Monitoring</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Action Note &amp; Audit Justification</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Record investigation findings, root cause analysis or mitigation confirmation."
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTransitionIncident(null)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransitionIncident}
                className="px-5 py-2 font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer"
              >
                Update Status
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Backup Archival Modal */}
      {archiveTargetJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 space-y-4 text-xs shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Approve Backup Archival &amp; Retirement
            </h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Approve archival and retirement for backup <strong>{archiveTargetJob.jobCode}</strong>? This operation is recorded in the append-only continuity audit trail.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={busyActionId === archiveTargetJob.id}
                onClick={() => setArchiveTargetJob(null)}
                className="px-4 py-2 font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyActionId === archiveTargetJob.id}
                onClick={confirmApproveArchival}
                className="px-4 py-2 font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
              >
                {busyActionId === archiveTargetJob.id ? 'Archiving...' : 'Confirm Archival'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
