import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  CLINICAL_SAFETY_RESTRICTIONS,
  HumanApprovalRecord,
  PilotChecklistStatus,
  PilotExplicitApproval,
  PilotIssueItem,
  PilotIssueSeverity,
  PilotIssueStatus,
  PilotScenarioStatus,
  Stage7PilotState,
  SupervisedTestScenario,
  computePilotOverallReadiness,
  fetchPilotApprovalsFromFirestore,
  fetchPilotControlFromFirestore,
  fetchPilotIssuesFromFirestore,
  loadLocalStage7PilotState,
  saveLocalStage7PilotState,
  syncPilotApprovalToFirestore,
  syncPilotControlToFirestore,
  syncPilotIssueToFirestore,
} from '../lib/pilotApproval';
import { StaffRole } from '../types/clinic';
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';

type ActiveTab = 'approvals' | 'scenarios' | 'controls' | 'issues';

export const PilotApprovalPage: React.FC = () => {
  const { currentUser, firebaseUser, isAuthorized, isPatientSession, isDemoMode } = useAuth();
  const { logAction } = useData();

  const [pilotState, setPilotState] = useState<Stage7PilotState>(() => loadLocalStage7PilotState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('approvals');
  const [editingRole, setEditingRole] = useState<StaffRole | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [isHydratingRemote, setIsHydratingRemote] = useState(false);

  // New issue draft state
  const [newIssueTitle, setNewIssueTitle] = useState('');
  const [newIssueCategory, setNewIssueCategory] =
    useState<PilotIssueItem['category']>('Clinical');
  const [newIssueSeverity, setNewIssueSeverity] = useState<PilotIssueSeverity>('High');
  const [newIssueBlocksPilot, setNewIssueBlocksPilot] = useState(false);
  const [newIssueDescription, setNewIssueDescription] = useState('');
  const [newIssueMitigation, setNewIssueMitigation] = useState('');

  // Persist local state whenever updated
  useEffect(() => {
    saveLocalStage7PilotState(pilotState);
  }, [pilotState]);

  // Hydrate existing Firestore approvals, issues, and controls if live, authorized, & non-demo
  useEffect(() => {
    if (isDemoMode || !firebaseUser || !isAuthorized || isPatientSession) return;
    let active = true;
    setIsHydratingRemote(true);
    void Promise.all([
      fetchPilotApprovalsFromFirestore(),
      fetchPilotIssuesFromFirestore(),
      fetchPilotControlFromFirestore(),
    ])
      .then(([remoteApprovals, remoteIssues, remoteControl]) => {
        if (!active) return;
        setPilotState((prev) => ({
          ...prev,
          approvals:
            remoteApprovals && remoteApprovals.length > 0
              ? prev.approvals.map((localItem) => {
                  const match = remoteApprovals.find(
                    (r) => r.reviewerRole === localItem.reviewerRole
                  );
                  return match ? { ...localItem, ...match } : localItem;
                })
              : prev.approvals,
          issues:
            remoteIssues && remoteIssues.length > 0
              ? (() => {
                  const byId = new Map<string, PilotIssueItem>();
                  for (const item of prev.issues) byId.set(item.id, item);
                  for (const item of remoteIssues) byId.set(item.id, item);
                  return Array.from(byId.values());
                })()
              : prev.issues,
          controls: remoteControl
            ? { ...prev.controls, ...remoteControl, fictionalDataOnly: true }
            : prev.controls,
        }));
      })
      .catch(() => {
        if (active) {
          setStatusFeedback('Unable to load remote pilot governance records from Firestore.');
        }
      })
      .finally(() => {
        if (active) setIsHydratingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [isDemoMode, firebaseUser, isAuthorized, isPatientSession]);

  const readiness = useMemo(() => computePilotOverallReadiness(pilotState), [pilotState]);
  const isAdmin = currentUser?.role === 'Admin';

  const statusTone = (val: PilotExplicitApproval | string) => {
    if (val === 'APPROVED' || val === 'COMPLETE' || val === 'VERIFIED' || val === 'PASS' || val === 'READY FOR SUPERVISED PILOT') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    }
    if (val === 'REJECTED' || val === 'FAIL' || val === 'BLOCKED' || val === 'NOT VERIFIED' || val === 'INCOMPLETE') {
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
  };

  const handleSaveRoleReview = async (updated: HumanApprovalRecord) => {
    if (currentUser?.role !== updated.reviewerRole) {
      setStatusFeedback(`Role lock: Only an active ${updated.reviewerRole} user can submit the ${updated.reviewerRole} sign-off.`);
      return;
    }

    const trimmedName = updated.reviewerName.trim();
    if (!trimmedName) {
      setStatusFeedback('Reviewer full name is required before recording a review.');
      return;
    }

    const hasFailedItem = updated.checklistItems.some((c) => c.status === 'FAIL');
    const hasUnreviewedItem = updated.checklistItems.some((c) => c.status === 'NOT REVIEWED');

    if (updated.explicitApproval === 'APPROVED' && (hasFailedItem || hasUnreviewedItem)) {
      setStatusFeedback('Cannot mark APPROVED while any checklist item is FAIL or NOT REVIEWED.');
      return;
    }

    const derivedStatus: PilotChecklistStatus = hasFailedItem
      ? 'FAIL'
      : hasUnreviewedItem
      ? 'NOT REVIEWED'
      : 'PASS';

    const finalizedRecord: HumanApprovalRecord = {
      ...updated,
      reviewerName: trimmedName,
      reviewDate: new Date().toISOString().slice(0, 10),
      status: derivedStatus,
    };

    setPilotState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.reviewerRole === finalizedRecord.reviewerRole ? finalizedRecord : a
      ),
    }));

    setEditingRole(null);
    let remoteSynced = true;
    if (!isDemoMode) {
      remoteSynced = await syncPilotApprovalToFirestore(finalizedRecord);
    }

    setStatusFeedback(
      remoteSynced
        ? `${finalizedRecord.reviewerRole} review saved (${finalizedRecord.status} · ${finalizedRecord.explicitApproval}).`
        : `${finalizedRecord.reviewerRole} review saved locally, but Firestore sync failed. Check permissions or network connection.`
    );

    await logAction(
      'PILOT_ROLE_REVIEW_RECORDED',
      'pilotApproval',
      `${finalizedRecord.reviewerRole} review recorded by ${finalizedRecord.reviewerName}: checklist=${finalizedRecord.status}, decision=${finalizedRecord.explicitApproval}.`,
      currentUser?.name || finalizedRecord.reviewerName,
      { targetId: finalizedRecord.id }
    );
  };

  const handleUpdateScenario = async (
    scenarioId: string,
    status: PilotScenarioStatus,
    notes: string
  ) => {
    const actor = currentUser?.name || 'Assigned Pilot Reviewer';
    const executedAt = status === 'NOT EXECUTED' ? null : new Date().toISOString().slice(0, 10);

    setPilotState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === scenarioId ? { ...s, status, executedBy: status === 'NOT EXECUTED' ? '' : actor, executedAt, notes } : s
      ),
    }));

    await logAction(
      'PILOT_SCENARIO_UPDATED',
      'pilotApproval',
      `Supervised scenario ${scenarioId} marked ${status} by ${actor}.`,
      actor,
      { targetId: scenarioId }
    );
  };

  const handleAddIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIssueTitle.trim() || !newIssueDescription.trim()) {
      setStatusFeedback('Issue title and description are required.');
      return;
    }

    const nextNum = pilotState.issues.length + 1;
    const issue: PilotIssueItem = {
      id: `ISS-${String(nextNum).padStart(3, '0')}`,
      title: newIssueTitle.trim(),
      category: newIssueCategory,
      severity: newIssueSeverity,
      status: 'Open',
      blocksPilot: newIssueBlocksPilot || newIssueSeverity === 'Critical',
      owner: currentUser?.role || 'Staff',
      description: newIssueDescription.trim(),
      mitigationStep: newIssueMitigation.trim() || 'Investigate and verify remediation before pilot activation.',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setPilotState((prev) => ({
      ...prev,
      issues: [issue, ...prev.issues],
    }));

    setNewIssueTitle('');
    setNewIssueDescription('');
    setNewIssueMitigation('');
    setNewIssueBlocksPilot(false);

    let issueSynced = true;
    if (!isDemoMode) {
      issueSynced = await syncPilotIssueToFirestore(issue);
    }
    setStatusFeedback(
      issueSynced
        ? `Logged ${issue.id} (${issue.severity}).`
        : `Logged ${issue.id} locally, but Firestore sync failed.`
    );

    await logAction(
      'PILOT_ISSUE_LOGGED',
      'pilotApproval',
      `Logged pilot issue ${issue.id}: ${issue.title} (${issue.severity}).`,
      currentUser?.name || 'Clinic Staff',
      { targetId: issue.id }
    );
  };

  const handleIssueStatusChange = async (issueId: string, status: PilotIssueStatus) => {
    if (!isAdmin && status === 'Resolved') {
      setStatusFeedback('Only Clinic Admin can mark a pilot blocker as Resolved.');
      return;
    }

    let updatedIssue: PilotIssueItem | undefined;
    setPilotState((prev) => ({
      ...prev,
      issues: prev.issues.map((item) => {
        if (item.id === issueId) {
          updatedIssue = { ...item, status };
          return updatedIssue;
        }
        return item;
      }),
    }));

    if (updatedIssue && !isDemoMode) {
      const ok = await syncPilotIssueToFirestore(updatedIssue);
      if (!ok) {
        setStatusFeedback(`Updated issue ${issueId} locally, but Firestore sync failed.`);
      }
    }

    await logAction(
      'PILOT_ISSUE_STATUS_CHANGED',
      'pilotApproval',
      `Updated pilot issue ${issueId} status to ${status}.`,
      currentUser?.name || 'Clinic Staff',
      { targetId: issueId }
    );
  };

  const handleToggleStopPilot = async () => {
    if (!isAdmin) {
      setStatusFeedback('Only Clinic Admin can change Emergency Stop-Pilot or activation controls.');
      return;
    }
    const nextStop = !pilotState.controls.stopPilotActive;
    const nextControls = {
      ...pilotState.controls,
      stopPilotActive: nextStop,
      pilotActivated: nextStop ? false : pilotState.controls.pilotActivated,
      stopPilotReason: nextStop
        ? pilotState.controls.stopPilotReason || 'Paused by Admin during supervised review.'
        : '',
    };

    setPilotState((prev) => ({ ...prev, controls: nextControls }));
    let controlSynced = true;
    if (!isDemoMode) {
      controlSynced = await syncPilotControlToFirestore(nextControls);
    }
    setStatusFeedback(
      !controlSynced
        ? 'Updated Stop-Pilot state locally, but Firestore sync failed.'
        : nextStop
        ? 'Stop-Pilot emergency pause activated. Pilot access remains BLOCKED.'
        : 'Stop-Pilot pause cleared. Standard readiness checks still govern approval.'
    );

    await logAction(
      nextStop ? 'PILOT_EMERGENCY_STOPPED' : 'PILOT_STOP_CLEARED',
      'pilotApproval',
      nextStop
        ? 'Clinic Admin activated emergency Stop-Pilot pause.'
        : 'Clinic Admin cleared Stop-Pilot pause flag.',
      currentUser?.name || 'Clinic Admin',
      { targetId: 'default-supervised-pilot' }
    );
  };

  const handleUpdateAdminFlag = async (
    field: 'trainingCompletedConfirmed' | 'backupRestoreVerifiedConfirmed' | 'pilotActivated',
    value: boolean
  ) => {
    if (!isAdmin) {
      setStatusFeedback('Only Clinic Admin can toggle pilot readiness verification flags.');
      return;
    }

    if (field === 'pilotActivated' && value) {
      const canActivate =
        readiness.doctorApproval === 'APPROVED' &&
        readiness.pharmacistApproval === 'APPROVED' &&
        readiness.receptionistApproval === 'APPROVED' &&
        readiness.accountantApproval === 'APPROVED' &&
        readiness.adminSecurityApproval === 'APPROVED' &&
        readiness.criticalUnresolvedIssues === 0 &&
        pilotState.controls.trainingCompletedConfirmed &&
        pilotState.controls.backupRestoreVerifiedConfirmed &&
        !pilotState.controls.stopPilotActive;

      if (!canActivate) {
        setStatusFeedback(
          'Activation blocked: All 5 role approvals, 0 critical issues, completed training, and verified backup recovery are mandatory.'
        );
        return;
      }
    }

    const nextControls = {
      ...pilotState.controls,
      [field]: value,
    };

    setPilotState((prev) => ({ ...prev, controls: nextControls }));

    if (!isDemoMode) {
      const ok = await syncPilotControlToFirestore(nextControls);
      if (!ok) {
        setStatusFeedback(`Updated ${field} locally, but Firestore sync failed.`);
      }
    }

    await logAction(
      'PILOT_CONTROL_UPDATED',
      'pilotApproval',
      `Admin updated pilot control ${field} = ${String(value)}.`,
      currentUser?.name || 'Clinic Admin',
      { targetId: 'default-supervised-pilot' }
    );
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            <ClipboardCheck className="w-4 h-4" />
            <span>Stage 7 Governance · Human Sign-Off &amp; Supervised Pilot</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Pilot Approval Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            Formal role-by-role verification register, fictional workflow execution tracker, and safety gate. Pilot launch remains{' '}
            <strong className="text-slate-900 dark:text-slate-200">BLOCKED</strong> until every mandatory human role signs off and all critical blockers are resolved.
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
          <div
            className={`px-4 py-2.5 rounded-xl border text-sm font-bold tracking-wide flex items-center gap-2 ${statusTone(
              readiness.overallStatus
            )}`}
          >
            {readiness.overallStatus === 'BLOCKED' ? (
              <Lock className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            )}
            <span>OVERALL PILOT APPROVAL: {readiness.overallStatus}</span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            {isHydratingRemote ? 'Syncing governance register…' : `Classification: ${readiness.classification}`}
          </span>
        </div>
      </div>

      {statusFeedback && (
        <div className="p-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-slate-100 text-xs flex items-center justify-between gap-3">
          <span>{statusFeedback}</span>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            className="text-slate-400 hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 9-Indicator Readiness Matrix */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <ReadinessMetricCard
          label="Doctor Approval"
          value={readiness.doctorApproval}
          detail="Clinical workflows & Rx approval"
          tone={statusTone(readiness.doctorApproval)}
        />
        <ReadinessMetricCard
          label="Pharmacist Approval"
          value={readiness.pharmacistApproval}
          detail="Catalogue, FEFO batch, expiry & returns"
          tone={statusTone(readiness.pharmacistApproval)}
        />
        <ReadinessMetricCard
          label="Receptionist Approval"
          value={readiness.receptionistApproval}
          detail="Registration, appointments & queue"
          tone={statusTone(readiness.receptionistApproval)}
        />
        <ReadinessMetricCard
          label="Accountant Approval"
          value={readiness.accountantApproval}
          detail="Invoices, payments, refunds & reports"
          tone={statusTone(readiness.accountantApproval)}
        />
        <ReadinessMetricCard
          label="Admin Security Approval"
          value={readiness.adminSecurityApproval}
          detail="RBAC, rules, branches & recovery"
          tone={statusTone(readiness.adminSecurityApproval)}
        />
        <ReadinessMetricCard
          label="Critical Unresolved Issues"
          value={String(readiness.criticalUnresolvedIssues)}
          detail={
            readiness.criticalUnresolvedIssues === 0
              ? 'Zero critical blockers open'
              : 'Open critical/blocking items must be resolved'
          }
          tone={
            readiness.criticalUnresolvedIssues === 0
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
          }
        />
        <ReadinessMetricCard
          label="Training Completion"
          value={readiness.trainingCompletion}
          detail="Signed staff onboarding checklist"
          tone={statusTone(readiness.trainingCompletion)}
        />
        <ReadinessMetricCard
          label="Backup & Recovery Status"
          value={readiness.backupRecoveryStatus}
          detail="Live export + staged restore verification"
          tone={statusTone(readiness.backupRecoveryStatus)}
        />
        <ReadinessMetricCard
          label="Overall Pilot Approval"
          value={readiness.overallStatus}
          detail={`${readiness.blockingReasons.length} active blocking gate(s)`}
          tone={statusTone(readiness.overallStatus)}
        />
      </section>

      {/* Blocking Reasons & Clinical Safety Restrictions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <AlertOctagon className="w-4 h-4 text-rose-600" />
            <span>Active Pilot Gate Blockers ({readiness.blockingReasons.length})</span>
          </div>
          {readiness.blockingReasons.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              All mandatory gates are satisfied for supervised fictional-data pilot execution.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {readiness.blockingReasons.map((reason, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <XCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <ShieldAlert className="w-4 h-4 text-teal-600" />
            <span>Mandatory Clinical Safety Restrictions</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {CLINICAL_SAFETY_RESTRICTIONS.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            { id: 'approvals', label: `Human Approval Register (${pilotState.approvals.length})` },
            { id: 'scenarios', label: `Supervised Test Scenarios (${pilotState.scenarios.length})` },
            { id: 'controls', label: 'Controlled Pilot & Stop Switch' },
            { id: 'issues', label: `Pilot Issue Log (${pilotState.issues.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-slate-900 dark:bg-teal-600 text-white'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HUMAN APPROVAL REGISTER */}
      {activeTab === 'approvals' && (
        <div className="space-y-4">
          {pilotState.approvals.map((record) => {
            const isRoleOwner = currentUser?.role === record.reviewerRole;
            const isEditing = editingRole === record.reviewerRole;

            return (
              <RoleApprovalCard
                key={record.id}
                record={record}
                isRoleOwner={isRoleOwner}
                isEditing={isEditing}
                onStartEdit={() => setEditingRole(record.reviewerRole)}
                onCancelEdit={() => setEditingRole(null)}
                onSubmit={(updated) => void handleSaveRoleReview(updated)}
                toneClass={statusTone(record.explicitApproval)}
              />
            );
          })}
        </div>
      )}

      {/* TAB 2: SUPERVISED TEST SCENARIOS */}
      {activeTab === 'scenarios' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Supervised Fictional-Data Test Scenarios
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Execute using fictional test accounts and fictional patients only. Real patient records are strictly prohibited.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Passed: {pilotState.scenarios.filter((s) => s.status === 'PASS').length} /{' '}
              {pilotState.scenarios.length}
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {pilotState.scenarios.map((scenario) => (
              <ScenarioRow
                key={scenario.id}
                scenario={scenario}
                onUpdate={(status, notes) => void handleUpdateScenario(scenario.id, status, notes)}
              />
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CONTROLLED PILOT CONFIGURATION & STOP SWITCH */}
      {activeTab === 'controls' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Controlled Pilot Parameters
              </h2>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {pilotState.controls.environmentLabel}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <dt className="text-slate-500 dark:text-slate-400">Data Policy</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  Fictional Data Only (Strict)
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <dt className="text-slate-500 dark:text-slate-400">Branch Scope</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {pilotState.controls.branchScope}
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <dt className="text-slate-500 dark:text-slate-400">Test Period</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {pilotState.controls.testPeriodStart}
                </dd>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <dt className="text-slate-500 dark:text-slate-400">Approved Pilot Roles</dt>
                <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {pilotState.controls.approvedRoles.join(', ')}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Role Supervisor Placeholders
              </h3>
              <div className="space-y-1.5 text-xs">
                {Object.entries(pilotState.controls.roleSupervisors).map(([role, holder]) => (
                  <div
                    key={role}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{role}</span>
                    <span className="text-slate-600 dark:text-slate-400">{holder}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Admin Governance Verification Flags
              </h3>
              <div className="space-y-2">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    All mandatory staff training sign-offs verified complete
                  </span>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={pilotState.controls.trainingCompletedConfirmed}
                    onChange={(e) =>
                      void handleUpdateAdminFlag('trainingCompletedConfirmed', e.target.checked)
                    }
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Live backup export &amp; staged restore drill verified on target
                  </span>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={pilotState.controls.backupRestoreVerifiedConfirmed}
                    onChange={(e) =>
                      void handleUpdateAdminFlag(
                        'backupRestoreVerifiedConfirmed',
                        e.target.checked
                      )
                    }
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs cursor-pointer">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Authorize supervised pilot execution (requires all 5 approvals + 0 critical issues)
                  </span>
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={pilotState.controls.pilotActivated}
                    onChange={(e) =>
                      void handleUpdateAdminFlag('pilotActivated', e.target.checked)
                    }
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Escalation &amp; Emergency Stop-Pilot Procedure
              </h2>
              <button
                type="button"
                disabled={!isAdmin}
                onClick={() => void handleToggleStopPilot()}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  pilotState.controls.stopPilotActive
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-rose-600 text-white hover:bg-rose-700'
                }`}
              >
                {pilotState.controls.stopPilotActive ? (
                  <>
                    <PlayCircle className="w-4 h-4" />
                    Clear Stop-Pilot Pause
                  </>
                ) : (
                  <>
                    <PauseCircle className="w-4 h-4" />
                    Activate Stop-Pilot Pause
                  </>
                )}
              </button>
            </div>

            {pilotState.controls.stopPilotActive && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 font-medium">
                STOP-PILOT PAUSE ACTIVE: All non-emergency pilot testing is suspended pending admin review.
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Issue Escalation Path
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {pilotState.controls.escalationContacts.map((line, i) => (
                  <li
                    key={i}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Immediate Stop-Pilot Protocol
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {pilotState.controls.stopPilotProcedure.map((step, i) => (
                  <li key={i} className="p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PILOT ISSUE LOG */}
      {activeTab === 'issues' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleAddIssue(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Plus className="w-4 h-4 text-teal-600" />
              <span>Log Pilot Observation or Blocking Issue</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newIssueTitle}
                onChange={(e) => setNewIssueTitle(e.target.value)}
                placeholder="Concise issue summary..."
                className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newIssueCategory}
                  onChange={(e) => setNewIssueCategory(e.target.value as PilotIssueItem['category'])}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                >
                  <option value="Clinical">Clinical</option>
                  <option value="Security">Security</option>
                  <option value="Persistence">Persistence</option>
                  <option value="Storage">Storage</option>
                  <option value="Backup">Backup</option>
                  <option value="Governance">Governance</option>
                </select>
                <select
                  value={newIssueSeverity}
                  onChange={(e) => setNewIssueSeverity(e.target.value as PilotIssueSeverity)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea
                rows={2}
                value={newIssueDescription}
                onChange={(e) => setNewIssueDescription(e.target.value)}
                placeholder="Observed behavior, workflow, or security evidence..."
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={newIssueMitigation}
                onChange={(e) => setNewIssueMitigation(e.target.value)}
                placeholder="Required fix or mitigation step..."
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={newIssueBlocksPilot || newIssueSeverity === 'Critical'}
                  onChange={(e) => setNewIssueBlocksPilot(e.target.checked)}
                  className="w-4 h-4 accent-rose-600"
                />
                <span>Marks Pilot BLOCKED until resolved</span>
              </label>

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                Add Issue to Log
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {pilotState.issues.map((issue) => (
              <div
                key={issue.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-slate-500">{issue.id}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                        issue.severity === 'Critical'
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                          : issue.severity === 'High'
                          ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                          : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {issue.severity}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{issue.category}</span>
                    {issue.blocksPilot && issue.status !== 'Resolved' && (
                      <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        · Blocks Pilot
                      </span>
                    )}
                  </div>

                  <select
                    value={issue.status}
                    onChange={(e) =>
                      void handleIssueStatusChange(issue.id, e.target.value as PilotIssueStatus)
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <option value="Open">Open</option>
                    <option value="Mitigated">Mitigated</option>
                    <option value="Resolved">Resolved (Admin)</option>
                  </select>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{issue.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">{issue.description}</p>
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                  Next Action: {issue.mitigationStep}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface ReadinessMetricCardProps {
  label: string;
  value: string;
  detail: string;
  tone: string;
}

const ReadinessMetricCard: React.FC<ReadinessMetricCardProps> = ({
  label,
  value,
  detail,
  tone,
}) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</span>
      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${tone}`}>{value}</span>
    </div>
    <p className="text-[11px] text-slate-500 dark:text-slate-400">{detail}</p>
  </div>
);

interface RoleApprovalCardProps {
  record: HumanApprovalRecord;
  isRoleOwner: boolean;
  isEditing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSubmit: (updated: HumanApprovalRecord) => void;
  toneClass: string;
}

const RoleApprovalCard: React.FC<RoleApprovalCardProps> = ({
  record,
  isRoleOwner,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onSubmit,
  toneClass,
}) => {
  const [draft, setDraft] = useState<HumanApprovalRecord>(record);

  useEffect(() => {
    setDraft(record);
  }, [record, isEditing]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <UserCheck className="w-4 h-4 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {record.reviewerRole} Sign-Off
            </h3>
            <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${toneClass}`}>
              {record.explicitApproval}
            </span>
            <span className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Checklist: {record.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{record.reviewScope}</p>
        </div>

        {!isEditing && (
          <button
            type="button"
            disabled={!isRoleOwner}
            onClick={onStartEdit}
            title={
              isRoleOwner
                ? `Submit ${record.reviewerRole} review`
                : `Sign in as ${record.reviewerRole} to submit this review`
            }
            className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
          >
            {isRoleOwner ? 'Record Role Review' : `Locked to ${record.reviewerRole}`}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Reviewer Name</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {record.reviewerName || 'PENDING HUMAN REVIEW'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Review Date</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {record.reviewDate || 'NOT REVIEWED'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Linked Open Issues</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {record.outstandingIssues.length > 0 ? record.outstandingIssues.join(', ') : 'None'}
          </span>
        </div>
      </div>

      {!isEditing ? (
        <div className="space-y-2">
          {record.checklistItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs p-2.5 rounded-lg border border-slate-200 dark:border-slate-800"
            >
              <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
              <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                {item.status}
              </span>
            </div>
          ))}
          {record.reviewerComments && (
            <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
              <strong>Reviewer Comments:</strong> {record.reviewerComments}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-2">
            {draft.checklistItems.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800"
              >
                <span className="text-xs text-slate-800 dark:text-slate-200">{item.label}</span>
                <select
                  value={item.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as PilotChecklistStatus;
                    setDraft((prev) => ({
                      ...prev,
                      checklistItems: prev.checklistItems.map((c, i) =>
                        i === idx ? { ...c, status: nextStatus } : c
                      ),
                    }));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white shrink-0"
                >
                  <option value="NOT REVIEWED">NOT REVIEWED</option>
                  <option value="PASS">PASS</option>
                  <option value="FAIL">FAIL</option>
                </select>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={draft.reviewerName}
              onChange={(e) => setDraft((prev) => ({ ...prev, reviewerName: e.target.value }))}
              placeholder="Reviewer full legal/clinic name (required)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
            <select
              value={draft.explicitApproval}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  explicitApproval: e.target.value as PilotExplicitApproval,
                }))
              }
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="PENDING">Decision: PENDING</option>
              <option value="APPROVED">Decision: APPROVED</option>
              <option value="REJECTED">Decision: REJECTED</option>
            </select>
          </div>

          <textarea
            rows={2}
            value={draft.reviewerComments}
            onChange={(e) => setDraft((prev) => ({ ...prev, reviewerComments: e.target.value }))}
            placeholder="Reviewer comments, observed defects, or conditions..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSubmit(draft)}
              className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer"
            >
              Save {record.reviewerRole} Sign-Off
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface ScenarioRowProps {
  scenario: SupervisedTestScenario;
  onUpdate: (status: PilotScenarioStatus, notes: string) => void;
}

const ScenarioRow: React.FC<ScenarioRowProps> = ({ scenario, onUpdate }) => {
  const [notes, setNotes] = useState(scenario.notes);

  return (
    <div className="p-4 space-y-2">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-500">{scenario.id}</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {scenario.title}
            </span>
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
              Owner: {scenario.ownerRole}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong>Fictional Input:</strong> {scenario.fictionalInputs}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong>Expected:</strong> {scenario.expectedOutcome}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            value={scenario.status}
            onChange={(e) => onUpdate(e.target.value as PilotScenarioStatus, notes)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
          >
            <option value="NOT EXECUTED">NOT EXECUTED</option>
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
          </select>
          <button
            type="button"
            onClick={() => onUpdate('NOT EXECUTED', '')}
            title="Reset scenario status"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => {
            if (notes !== scenario.notes) onUpdate(scenario.status, notes);
          }}
          placeholder="Execution notes or screenshot/audit ID reference..."
          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
        />
        {scenario.executedAt && (
          <span className="text-[11px] text-slate-500 shrink-0">
            Recorded {scenario.executedAt} by {scenario.executedBy}
          </span>
        )}
      </div>
    </div>
  );
};
