/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileKey2,
  FileText,
  History,
  Info,
  Lock,
  Plus,
  Scale,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import {
  ConsentChannel,
  ConsentPurpose,
  ConsentStatus,
  DataExportDisclosureRecord,
  DataRetentionPolicyRecord,
  DisclosureApprovalStatus,
  DisclosurePurpose,
  DisclosureRecipientCategory,
  IdentityVerificationStatus,
  PatientDataAccessRequest,
  PatientDataRequestStatus,
  PatientDataRequestType,
  PatientPrivacyPreferences,
  PrivacyIncidentCategory,
  PrivacyIncidentRecord,
  PrivacyIncidentSeverity,
  PrivacyIncidentStatus,
  RetentionHoldRecord,
  RetentionHoldType,
  RetentionLegalReviewStatus,
  RetentionRecordCategory,
  RetentionReviewOutcome,
} from '../types/clinic';
import {
  CONSENT_PURPOSE_CATALOG,
} from '../lib/communicationConsent';
import {
  DATA_PRIVACY_DISCLOSURE,
  DATA_REQUEST_TYPE_CATALOG,
  PRIVACY_INCIDENT_CATEGORIES,
  PrivacyActorContext,
  RETENTION_RECORD_CATEGORIES,
  canApproveDataDisclosures,
  canInvestigatePrivacyIncident,
  canManageRetentionGovernance,
  canReportPrivacyIncident,
  canReviewDataRequests,
  canViewPrivacyModule,
  evaluateCareContinuityOnConsentWithdrawal,
  isPrivacyAuthorizedStaff,
  projectPrivacyIncidentForActor,
} from '../lib/dataPrivacy';

type PrivacyPageTab =
  | 'overview'
  | 'preferences_consents'
  | 'data_requests'
  | 'disclosures'
  | 'retention_holds'
  | 'privacy_incidents';

export const DataPrivacyPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    branches,
    patients,
    patientAccounts,
    patientPrivacyPreferencesList,
    patientConsents,
    patientConsentHistory,
    patientDataRequests,
    dataDisclosures,
    retentionPolicies,
    retentionHolds,
    retentionReviewDecisions,
    privacyIncidents,
    getPrivacyDashboardSummary,
    savePatientPrivacyPrefs,
    recordPatientPurposeConsent,
    submitPatientDataAccessRequest,
    verifyDataRequestIdentity,
    reviewPatientDataAccessRequest,
    registerDataDisclosure,
    decideDataDisclosure,
    saveDataRetentionPolicy,
    createRetentionHold,
    releaseExistingRetentionHold,
    logRetentionReviewDecision,
    reportNewPrivacyIncident,
    updatePrivacyIncidentStatus,
    addPrivacyIncidentNote,
    formatDate,
    formatDateTime,
    getClinicToday,
  } = useData();

  const actorContext: PrivacyActorContext = useMemo(
    () => ({
      uid: currentUser?.id || 'staff-unknown',
      name: currentUser?.name || 'Clinic Staff',
      actorType: 'Staff',
      role: currentUser?.role,
      status: currentUser?.status || 'active',
      branchId: currentUser?.branchId || 'branch-main',
      branchIds: currentUser?.branchIds,
      privacyAuthorized: currentUser?.privacyAuthorized,
    }),
    [currentUser]
  );

  const canViewModule = canViewPrivacyModule(actorContext);
  const isPrivacyReviewer = isPrivacyAuthorizedStaff(actorContext);
  const canReviewRequests = canReviewDataRequests(actorContext);
  const canApproveDisclosures = canApproveDataDisclosures(actorContext);
  const canManageRetention = canManageRetentionGovernance(actorContext);
  const canReportIncident = canReportPrivacyIncident(actorContext);
  const canInvestigate = canInvestigatePrivacyIncident(actorContext);

  const [activeTab, setActiveTab] = useState<PrivacyPageTab>('overview');
  const [branchScope, setBranchScope] = useState<string>(
    currentUser?.role === 'Admin' ? 'all' : currentUser?.branchId || 'branch-main'
  );
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Tab 2: Preferences & Consents state
  const [selectedPrefs, setSelectedPrefs] = useState<PatientPrivacyPreferences | null>(null);
  const [prefEditReason, setPrefEditReason] = useState('');
  const [prefChannelsDraft, setPrefChannelsDraft] = useState<
    PatientPrivacyPreferences['communicationChannels'] | null
  >(null);
  const [prefFeaturesDraft, setPrefFeaturesDraft] = useState<
    PatientPrivacyPreferences['portalFeatures'] | null
  >(null);
  const [consentActionModal, setConsentActionModal] = useState<{
    patientUid: string;
    patientDocId: string;
    patientCode?: string;
    patientName: string;
    purpose: ConsentPurpose;
    channel: ConsentChannel;
    nextStatus: ConsentStatus;
  } | null>(null);
  const [consentActionReason, setConsentActionReason] = useState('');

  // Tab 3: Data Access Requests state
  const [reqStatusFilter, setReqStatusFilter] = useState<'all' | PatientDataRequestStatus>('all');
  const [selectedRequest, setSelectedRequest] = useState<PatientDataAccessRequest | null>(null);
  const [isNewRequestOpen, setIsNewRequestOpen] = useState(false);
  const [newReqPatientId, setNewReqPatientId] = useState<string>(patients[0]?.id || '');
  const [newReqType, setNewReqType] = useState<PatientDataRequestType>('record_copy');
  const [newReqCategories, setNewReqCategories] = useState<string>('Consultations, Prescriptions');
  const [newReqDesc, setNewReqDesc] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [decisionStatus, setDecisionStatus] = useState<PatientDataRequestStatus>('Under Review');
  const [decisionReason, setDecisionReason] = useState('');
  const [doctorAmendmentRef, setDoctorAmendmentRef] = useState('');
  const [fulfillmentFileKey, setFulfillmentFileKey] = useState('');

  // Tab 4: Export & Disclosure Register state
  const [isNewDisclosureOpen, setIsNewDisclosureOpen] = useState(false);
  const [selectedDisclosure, setSelectedDisclosure] = useState<DataExportDisclosureRecord | null>(
    null
  );
  const [dscPatientId, setDscPatientId] = useState<string>(patients[0]?.id || '');
  const [dscCategories, setDscCategories] = useState('Consultation Summary, Lab Report');
  const [dscPurpose, setDscPurpose] = useState<DisclosurePurpose>('Patient Access Request');
  const [dscRequesterName, setDscRequesterName] = useState('');
  const [dscRecipientCat, setDscRecipientCat] = useState<DisclosureRecipientCategory>('Patient');
  const [dscRecipientLabel, setDscRecipientLabel] = useState('');
  const [dscBasisRef, setDscBasisRef] = useState('');
  const [dscLinkedReqId, setDscLinkedReqId] = useState('');
  const [dscFileKey, setDscFileKey] = useState('');
  const [dscNotes, setDscNotes] = useState('');
  const [dscDecisionNote, setDscDecisionNote] = useState('');
  const [dscDecisionKey, setDscDecisionKey] = useState('');

  // Tab 5: Retention Governance & Holds state
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<DataRetentionPolicyRecord | null>(null);
  const [polName, setPolName] = useState('');
  const [polCategory, setPolCategory] = useState<RetentionRecordCategory>(
    'Consultations & Clinical Notes'
  );
  const [polDays, setPolDays] = useState('2555');
  const [polLegalStatus, setPolLegalStatus] = useState<RetentionLegalReviewStatus>(
    'Pending Qualified Legal Review'
  );
  const [polNextReview, setPolNextReview] = useState(() => getClinicToday());
  const [polChangeReason, setPolChangeReason] = useState('');
  const [polNotes, setPolNotes] = useState('');

  const [isHoldModalOpen, setIsHoldModalOpen] = useState(false);
  const [holdCategory, setHoldCategory] = useState<RetentionRecordCategory>(
    'Consultations & Clinical Notes'
  );
  const [holdTargetId, setHoldTargetId] = useState('');
  const [holdPatientId, setHoldPatientId] = useState('');
  const [holdType, setHoldType] = useState<RetentionHoldType>('Legal Hold');
  const [holdReason, setHoldReason] = useState('');
  const [releaseHoldTarget, setReleaseHoldTarget] = useState<RetentionHoldRecord | null>(null);
  const [releaseHoldReason, setReleaseHoldReason] = useState('');

  const [isReviewDecisionOpen, setIsReviewDecisionOpen] = useState(false);
  const [revPolicyId, setRevPolicyId] = useState<string>(retentionPolicies[0]?.id || '');
  const [revTargetId, setRevTargetId] = useState('');
  const [revPatientId, setRevPatientId] = useState('');
  const [revOutcome, setRevOutcome] = useState<RetentionReviewOutcome>('Retain Active');
  const [revRationale, setRevRationale] = useState('');

  // Tab 6: Privacy Incidents state
  const [isNewIncidentOpen, setIsNewIncidentOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<PrivacyIncidentRecord | null>(null);
  const [incTitle, setIncTitle] = useState('');
  const [incCategory, setIncCategory] = useState<PrivacyIncidentCategory>(
    'Suspected Unauthorized Disclosure'
  );
  const [incSeverity, setIncSeverity] = useState<PrivacyIncidentSeverity>('medium');
  const [incSummary, setIncSummary] = useState('');
  const [incRefs, setIncRefs] = useState('');
  const [incDiscoveryTs, setIncDiscoveryTs] = useState(() => new Date().toISOString().slice(0, 16));
  const [incNextStatus, setIncNextStatus] = useState<PrivacyIncidentStatus>('Triaged');
  const [incStatusNote, setIncStatusNote] = useState('');
  const [incContainmentInput, setIncContainmentInput] = useState('');
  const [incCapaInput, setIncCapaInput] = useState('');
  const [incClosureSummary, setIncClosureSummary] = useState('');
  const [incNoteInput, setIncNoteInput] = useState('');

  const today = getClinicToday();

  const summary = useMemo(
    () => getPrivacyDashboardSummary(branchScope),
    [getPrivacyDashboardSummary, branchScope]
  );

  const inBranchScope = (b?: string) =>
    branchScope === 'all' || !b || b === 'all' || b === branchScope;

  const scopedPrefs = useMemo(
    () => patientPrivacyPreferencesList.filter((p) => inBranchScope(p.branchId)),
    [patientPrivacyPreferencesList, branchScope]
  );

  const scopedRequests = useMemo(
    () =>
      patientDataRequests.filter(
        (r) =>
          inBranchScope(r.branchId) &&
          (reqStatusFilter === 'all' || r.status === reqStatusFilter)
      ),
    [patientDataRequests, branchScope, reqStatusFilter]
  );

  const scopedDisclosures = useMemo(
    () => dataDisclosures.filter((d) => inBranchScope(d.branchId)),
    [dataDisclosures, branchScope]
  );

  const scopedPolicies = useMemo(
    () => retentionPolicies.filter((p) => inBranchScope(p.branchId)),
    [retentionPolicies, branchScope]
  );

  const scopedHolds = useMemo(
    () => retentionHolds.filter((h) => inBranchScope(h.branchId)),
    [retentionHolds, branchScope]
  );

  const scopedReviewDecisions = useMemo(
    () => retentionReviewDecisions.filter((d) => inBranchScope(d.branchId)),
    [retentionReviewDecisions, branchScope]
  );

  const scopedIncidents = useMemo(
    () =>
      privacyIncidents
        .filter((i) => inBranchScope(i.branchId))
        .map((i) => projectPrivacyIncidentForActor(i, actorContext)),
    [privacyIncidents, branchScope, actorContext]
  );

  const branchName = (branchId?: string) => {
    if (!branchId || branchId === 'all') return 'Clinic-Wide';
    return branches.find((b) => b.id === branchId)?.name || branchId;
  };

  const statusBadge = (status: string) => {
    if (
      ['Granted', 'Approved', 'Disclosed', 'Fulfilled', 'Verified Portal Session', 'Verified In-Person', 'Reviewed - Clinic Legal Counsel', 'Resolved', 'Closed', 'Released'].includes(
        status
      )
    ) {
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    }
    if (
      ['Withdrawn', 'Rejected', 'Verification Failed', 'critical', 'high'].includes(status)
    ) {
      return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    }
    if (
      ['Pending Approval', 'Identity Verification Pending', 'Pending Qualified Legal Review', 'Active', 'Legal Hold', 'Clinical Hold', 'Audit Hold', 'Reported', 'Containment Active', 'Investigating', 'medium'].includes(
        status
      )
    ) {
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
    return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  };

  if (!canViewModule) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Restricted Privacy Governance Module
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Access to Data Privacy, Patient Consent &amp; Data Protection Management is restricted to Clinic Admins, Privacy-Authorized Staff, reviewing Doctors, and Reception intake staff.
          </p>
        </div>
      </div>
    );
  }

  const openPrefsEditor = (pref: PatientPrivacyPreferences) => {
    setSelectedPrefs(pref);
    setPrefChannelsDraft({ ...pref.communicationChannels });
    setPrefFeaturesDraft({ ...pref.portalFeatures });
    setPrefEditReason('');
  };

  const handleSaveStaffPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPrefs || !prefChannelsDraft || !prefFeaturesDraft) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await savePatientPrivacyPrefs({
        patientUid: selectedPrefs.patientUid,
        patientDocId: selectedPrefs.patientDocId,
        patientCode: selectedPrefs.patientCode,
        branchId: selectedPrefs.branchId,
        source:
          currentUser?.role === 'Admin'
            ? 'Clinic Admin'
            : currentUser?.role === 'Doctor'
              ? 'Doctor Consultation'
              : 'Reception Desk',
        reason: prefEditReason.trim() || 'Staff-assisted communication preference update',
        communicationChannels: prefChannelsDraft,
        portalFeatures: prefFeaturesDraft,
      });
      setSelectedPrefs(updated);
      setPrefEditReason('');
      setNotice({
        type: 'ok',
        text: `Updated privacy preferences for ${updated.patientCode || updated.patientDocId} (Version ${updated.currentVersion}).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update privacy preferences.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConsentModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentActionModal) return;
    setBusy(true);
    setNotice(null);
    try {
      await recordPatientPurposeConsent({
        patientUid: consentActionModal.patientUid,
        patientDocId: consentActionModal.patientDocId,
        patientCode: consentActionModal.patientCode,
        patientName: consentActionModal.patientName,
        purpose: consentActionModal.purpose,
        channel: consentActionModal.channel,
        action: consentActionModal.nextStatus,
        source:
          currentUser?.role === 'Admin'
            ? 'Clinic Admin'
            : currentUser?.role === 'Doctor'
              ? 'Doctor Consultation'
              : 'Reception Desk',
        withdrawalReason:
          consentActionModal.nextStatus === 'Withdrawn'
            ? consentActionReason.trim()
            : undefined,
        notes: consentActionReason.trim() || undefined,
      });
      const careNote =
        consentActionModal.nextStatus === 'Withdrawn'
          ? ` ${evaluateCareContinuityOnConsentWithdrawal(consentActionModal.purpose).affectedOptionalFeature}. Emergency care and legal retention remain unaffected.`
          : '';
      setNotice({
        type: 'ok',
        text: `Recorded ${consentActionModal.nextStatus} consent for ${consentActionModal.patientName}.${careNote}`,
      });
      setConsentActionModal(null);
      setConsentActionReason('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to record consent change.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDeskRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const patient = patients.find((p) => p.id === newReqPatientId) || patients[0];
    if (!patient) {
      setNotice({ type: 'err', text: 'Select a valid patient profile.' });
      return;
    }
    const linkedAcct = patientAccounts.find((a) => a.linkedPatientDocId === patient.id);
    setBusy(true);
    setNotice(null);
    try {
      const created = await submitPatientDataAccessRequest({
        patientUid: linkedAcct?.uid || `demo-patient-${patient.id}`,
        patientDocId: patient.id,
        patientCode: patient.patientId,
        patientLabel: `Patient ${patient.patientId}`,
        branchId: patient.branchId || branchScope === 'all' ? 'branch-main' : branchScope,
        requestType: newReqType,
        requestedCategories: newReqCategories
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: newReqDesc,
      });
      setIsNewRequestOpen(false);
      setNewReqDesc('');
      setSelectedRequest(created);
      setNotice({
        type: 'ok',
        text: `Logged request ${created.requestCode} (Identity Verification Pending before approval).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to submit request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyIdentity = async (
    requestId: string,
    verificationStatus: IdentityVerificationStatus
  ) => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = await verifyDataRequestIdentity({
        requestId,
        verificationStatus,
        note: verifyNote.trim() || undefined,
      });
      setSelectedRequest(updated);
      setVerifyNote('');
      setNotice({
        type: 'ok',
        text: `Identity status updated to ${updated.identityVerificationStatus} for ${updated.requestCode}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Identity verification update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await reviewPatientDataAccessRequest({
        requestId: selectedRequest.id,
        newStatus: decisionStatus,
        decisionReason: decisionReason.trim() || undefined,
        reviewNotes: decisionReason.trim() || undefined,
        doctorAmendmentRefId: doctorAmendmentRef.trim() || undefined,
        fulfillmentReference: fulfillmentFileKey.trim() || undefined,
      });
      setSelectedRequest(updated);
      setDecisionReason('');
      setDoctorAmendmentRef('');
      setFulfillmentFileKey('');
      setNotice({
        type: 'ok',
        text: `${updated.requestCode} updated to ${updated.status}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to transition request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDisclosure = async (e: React.FormEvent) => {
    e.preventDefault();
    const patient = patients.find((p) => p.id === dscPatientId) || patients[0];
    if (!patient) {
      setNotice({ type: 'err', text: 'Select a patient record.' });
      return;
    }
    const linkedAcct = patientAccounts.find((a) => a.linkedPatientDocId === patient.id);
    setBusy(true);
    setNotice(null);
    try {
      const created = await registerDataDisclosure({
        patientDocId: patient.id,
        patientCode: patient.patientId,
        patientUid: linkedAcct?.uid,
        branchId: patient.branchId || 'branch-main',
        dataCategoriesShared: dscCategories
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        disclosurePurpose: dscPurpose,
        authorizedRequesterName: dscRequesterName,
        recipientCategory: dscRecipientCat,
        recipientLabel: dscRecipientLabel,
        consentOrLegalBasisRef: dscBasisRef,
        linkedDataRequestId: dscLinkedReqId.trim() || undefined,
        privateFileKey: dscFileKey.trim() || undefined,
        notes: dscNotes.trim() || undefined,
      });
      setIsNewDisclosureOpen(false);
      setSelectedDisclosure(created);
      setDscRequesterName('');
      setDscRecipientLabel('');
      setDscBasisRef('');
      setDscFileKey('');
      setDscNotes('');
      setNotice({
        type: 'ok',
        text: `Disclosure ${created.disclosureCode} registered and queued for privacy approval.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to register disclosure.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDisclosureDecision = async (nextStatus: DisclosureApprovalStatus) => {
    if (!selectedDisclosure) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await decideDataDisclosure({
        disclosureId: selectedDisclosure.id,
        nextStatus,
        note: dscDecisionNote.trim() || undefined,
        privateFileKey: dscDecisionKey.trim() || undefined,
      });
      setSelectedDisclosure(updated);
      setDscDecisionNote('');
      setDscDecisionKey('');
      setNotice({
        type: 'ok',
        text: `${updated.disclosureCode} marked ${updated.approvalStatus}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update disclosure.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const saved = await saveDataRetentionPolicy({
        existingPolicyId: editingPolicy?.id,
        policyName: polName,
        recordCategory: polCategory,
        branchId: branchScope,
        retentionPeriodDays: Number(polDays),
        legalReviewStatus: polLegalStatus,
        nextReviewDate: polNextReview,
        changeReason: polChangeReason,
        notes: polNotes.trim() || undefined,
      });
      setIsPolicyModalOpen(false);
      setEditingPolicy(null);
      setPolChangeReason('');
      setNotice({
        type: 'ok',
        text: `Saved retention policy ${saved.policyCode} (v${saved.currentVersion}; automated deletion disabled).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save retention policy.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHold = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === holdPatientId);
    setBusy(true);
    setNotice(null);
    try {
      const created = await createRetentionHold({
        branchId: pat?.branchId || (branchScope === 'all' ? 'branch-main' : branchScope),
        recordCategory: holdCategory,
        targetRecordId: holdTargetId,
        patientDocId: pat?.id,
        patientCode: pat?.patientId,
        holdType,
        reason: holdReason,
      });
      setIsHoldModalOpen(false);
      setHoldTargetId('');
      setHoldReason('');
      setNotice({
        type: 'ok',
        text: `Placed ${created.holdType} (${created.holdCode}) on ${created.targetRecordId}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to place retention hold.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseHoldTarget) return;
    setBusy(true);
    setNotice(null);
    try {
      const released = await releaseExistingRetentionHold({
        holdId: releaseHoldTarget.id,
        releaseReason: releaseHoldReason,
      });
      setReleaseHoldTarget(null);
      setReleaseHoldReason('');
      setNotice({
        type: 'ok',
        text: `Released hold ${released.holdCode}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to release hold.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogReviewDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === revPatientId);
    setBusy(true);
    setNotice(null);
    try {
      const dec = await logRetentionReviewDecision({
        policyId: revPolicyId || retentionPolicies[0]?.id || '',
        targetRecordId: revTargetId,
        patientDocId: pat?.id,
        branchId: pat?.branchId || (branchScope === 'all' ? 'branch-main' : branchScope),
        outcome: revOutcome,
        rationale: revRationale,
      });
      setIsReviewDecisionOpen(false);
      setRevTargetId('');
      setRevRationale('');
      setNotice({
        type: 'ok',
        text: `Logged manual retention review ${dec.reviewCode} with outcome "${dec.outcome}".`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Retention review blocked.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const created = await reportNewPrivacyIncident({
        title: incTitle,
        category: incCategory,
        severity: incSeverity,
        branchId: branchScope === 'all' ? currentUser?.branchId || 'branch-main' : branchScope,
        safeSummary: incSummary,
        affectedRecordRefs: incRefs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        discoveryTimestamp: new Date(incDiscoveryTs).toISOString(),
      });
      setIsNewIncidentOpen(false);
      setSelectedIncident(created);
      setIncTitle('');
      setIncSummary('');
      setIncRefs('');
      setNotice({
        type: 'ok',
        text: `Privacy incident ${created.incidentCode} logged internally (no automatic regulatory notification sent).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to log privacy incident.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateIncidentStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await updatePrivacyIncidentStatus({
        incidentId: selectedIncident.id,
        newStatus: incNextStatus,
        note: incStatusNote.trim() || undefined,
        newContainmentAction: incContainmentInput.trim() || undefined,
        newCorrectiveAction: incCapaInput.trim() || undefined,
        closureSummary: incClosureSummary.trim() || undefined,
      });
      setSelectedIncident(projectPrivacyIncidentForActor(updated, actorContext));
      setIncStatusNote('');
      setIncContainmentInput('');
      setIncCapaInput('');
      setIncClosureSummary('');
      setNotice({
        type: 'ok',
        text: `${updated.incidentCode} transitioned to ${updated.status}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to transition privacy incident.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddIncidentNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !incNoteInput.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await addPrivacyIncidentNote({
        incidentId: selectedIncident.id,
        noteText: incNoteInput.trim(),
      });
      setSelectedIncident(projectPrivacyIncidentForActor(updated, actorContext));
      setIncNoteInput('');
      setNotice({ type: 'ok', text: 'Confidential privacy investigation note added.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to add note.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 rounded-xl border border-teal-200 dark:border-teal-800 shadow-xs">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Data Privacy, Consent &amp; Protection Governance
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Patient privacy preferences, purpose-based consent tracking, data access workflows, disclosure controls, retention holds, and privacy incidents.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {branches.length > 1 && currentUser?.role === 'Admin' && (
            <select
              value={branchScope}
              onChange={(e) => setBranchScope(e.target.value)}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Branches (Clinic-Wide)</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <span
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
              isPrivacyReviewer
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {isPrivacyReviewer
              ? 'Privacy Governance Reviewer'
              : `Scoped Staff (${currentUser?.role || 'Staff'})`}
          </span>
        </div>
      </div>

      {/* Honest Scope & Legal Boundary Banner */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white">
            Operational Governance Boundary (No Legal Certification Claimed)
          </p>
          <p>{DATA_PRIVACY_DISCLOSURE.complianceBoundary}</p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto gap-1">
        {(
          [
            { id: 'overview', label: 'Privacy Dashboard', icon: Activity },
            {
              id: 'preferences_consents',
              label: `Preferences & Consents (${patientConsents.length})`,
              icon: SlidersHorizontal,
            },
            {
              id: 'data_requests',
              label: `Data Access Requests (${scopedRequests.length})`,
              icon: UserCheck,
            },
            {
              id: 'disclosures',
              label: `Export & Disclosure Register (${scopedDisclosures.length})`,
              icon: Share2,
            },
            {
              id: 'retention_holds',
              label: `Retention & Holds (${scopedHolds.filter((h) => h.status === 'Active').length})`,
              icon: Scale,
            },
            {
              id: 'privacy_incidents',
              label: `Privacy Incidents (${scopedIncidents.length})`,
              icon: ShieldAlert,
            },
          ] as Array<{ id: PrivacyPageTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'border-teal-600 text-teal-700 dark:text-teal-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW DASHBOARD */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active vs Withdrawn Consents
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.activeGrantedConsentsCount} / {summary.withdrawnConsentsCount}
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                {summary.consentsRequiringReviewCount} external/document sharing withdrawals
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Pending Data Access Requests
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.pendingDataRequestsCount}
              </div>
              <div
                className={`text-[11px] font-medium ${
                  summary.overdueDataRequestsCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500'
                }`}
              >
                {summary.overdueDataRequestsCount} overdue SLA deadline
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Controlled Disclosures
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.totalDisclosuresCount}
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300">
                {summary.pendingDisclosureApprovalsCount} pending privacy approval
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Retention Holds &amp; Open Incidents
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {summary.activeRetentionHoldsCount} holds · {summary.openPrivacyIncidentsCount} open
              </div>
              <div className="text-[11px] text-slate-500">
                {summary.retentionPoliciesPendingLegalReviewCount} policies pending legal review
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-teal-600" />
                <span>Enforced Technical &amp; Clinical Safeguards</span>
              </h2>
              <ul className="space-y-2 text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Staff cannot silently opt patients into external provider sharing; explicit patient consent is required.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Withdrawing optional consent disables only optional features and never blocks emergency care or legal clinical retention.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Clinical correction requests preserve immutable diagnostic history and require a Doctor-authorized addendum reference.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Automated deletion is permanently disabled; retention holds block non-destructive archiving outcomes.
                  </span>
                </li>
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Action Queues ({branchName(branchScope)})</span>
              </h2>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('data_requests')}
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Identity Verification &amp; Request Review Queue
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Verify identity before approving record copies or restriction reviews.
                    </div>
                  </div>
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                    {summary.pendingDataRequestsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('disclosures')}
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Pending Disclosure Approvals
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Controlled external disclosures requiring Admin/Privacy Reviewer sign-off.
                    </div>
                  </div>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                    {summary.pendingDisclosureApprovalsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('privacy_incidents')}
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-teal-500 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Open Privacy Incidents
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {summary.highOrCriticalPrivacyIncidentsCount} high/critical priority · no auto regulatory dispatch.
                    </div>
                  </div>
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                    {summary.openPrivacyIncidentsCount}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRIVACY PREFERENCES & PURPOSE-BASED CONSENTS */}
      {activeTab === 'preferences_consents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Centralized Patient Privacy Preferences ({scopedPrefs.length})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Append-only version history
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedPrefs.map((pref) => (
                  <div
                    key={pref.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {pref.patientCode || pref.patientDocId}
                        </span>
                        <span className="px-2 py-0.5 rounded border text-[11px] bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                          v{pref.currentVersion} · {pref.source}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                            pref.externalProviderSharing
                              ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300'
                              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          External Sharing: {pref.externalProviderSharing ? 'Patient Opt-In' : 'Off'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Effective {formatDate(pref.effectiveDate)} · Branch: {branchName(pref.branchId)} · Updated by {pref.updatedByName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPrefsEditor(pref)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Inspect / Assist
                    </button>
                  </div>
                ))}
                {scopedPrefs.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No centralized preference records in this branch scope.
                  </div>
                )}
              </div>
            </div>

            {/* Purpose-Based Consents List */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Unbundled Purpose-Based Consents ({patientConsents.length})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Withdrawal requires reason
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {patientConsents.map((rec) => {
                  const meta = CONSENT_PURPOSE_CATALOG.find((c) => c.purpose === rec.purpose);
                  return (
                    <div
                      key={rec.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {meta?.title || rec.purpose}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(rec.status)}`}>
                            {rec.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {rec.patientCode || rec.patientDocId} · {rec.channel} · v{rec.version || 1}
                          {rec.source ? ` · ${rec.source}` : ''}
                        </div>
                        {rec.withdrawalReason && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400">
                            Withdrawal reason: {rec.withdrawalReason}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setConsentActionModal({
                              patientUid: rec.patientUid,
                              patientDocId: rec.patientDocId,
                              patientCode: rec.patientCode,
                              patientName: rec.patientName,
                              purpose: rec.purpose,
                              channel: rec.channel,
                              nextStatus: rec.status === 'Granted' ? 'Withdrawn' : 'Granted',
                            });
                            setConsentActionReason('');
                          }}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-[11px] font-semibold cursor-pointer"
                        >
                          {rec.status === 'Granted' ? 'Record Withdrawal' : 'Record Grant'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                Recent append-only consent ledger entries: {patientConsentHistory.length}
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Preference Inspector & Staff-Assisted Editor */}
          <div className="lg:col-span-5">
            {selectedPrefs && prefChannelsDraft && prefFeaturesDraft ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedPrefs.patientCode || selectedPrefs.patientDocId} · Privacy Profile
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Current Version v{selectedPrefs.currentVersion} · Effective {formatDate(selectedPrefs.effectiveDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPrefs(null)}
                    className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <form onSubmit={handleSaveStaffPrefs} className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Communication Channels
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['inAppPortal', 'In-App Portal'],
                        ['smsUpdates', 'SMS Updates'],
                        ['emailUpdates', 'Email Updates'],
                        ['phoneOutreach', 'Phone Outreach'],
                      ] as const
                    ).map(([k, label]) => (
                      <label
                        key={k}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={prefChannelsDraft[k]}
                          onChange={(e) =>
                            setPrefChannelsDraft((prev) =>
                              prev ? { ...prev, [k]: e.target.checked } : prev
                            )
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="font-semibold text-slate-900 dark:text-white pt-1">
                    Portal Features
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['digitalLabReports', 'Digital Lab Reports'],
                        ['telemedicineEnabled', 'Telemedicine'],
                        ['patientFeedbackEnabled', 'Patient Feedback'],
                        ['appointmentHistoryExport', 'Visit Export'],
                      ] as const
                    ).map(([k, label]) => (
                      <label
                        key={k}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={prefFeaturesDraft[k]}
                          onChange={(e) =>
                            setPrefFeaturesDraft((prev) =>
                              prev ? { ...prev, [k]: e.target.checked } : prev
                            )
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200">
                    External provider data sharing ({selectedPrefs.externalProviderSharing ? 'Enabled' : 'Disabled'}) cannot be silently enabled by clinic staff and must be opted in directly by the patient. Account security alerts remain locked on.
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Staff Update Reason</label>
                    <input
                      type="text"
                      value={prefEditReason}
                      onChange={(e) => setPrefEditReason(e.target.value)}
                      placeholder="e.g., Patient requested SMS opt-in at reception desk"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Saving Version...' : 'Save New Preference Version'}
                  </button>
                </form>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-teal-600" />
                    <span>Append-Only Preference History ({selectedPrefs.history.length})</span>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {[...selectedPrefs.history].reverse().map((ver) => (
                      <div
                        key={ver.version}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-0.5"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>
                            v{ver.version} · {ver.source}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatDateTime(ver.recordedAt)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {ver.reason || 'No reason provided'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Actor: {ver.actorName} ({ver.actorRole || ver.actorType}) · External Sharing: {ver.externalProviderSharing ? 'Yes' : 'No'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                Select a patient privacy profile on the left to inspect its append-only version history or record a staff-assisted channel update.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PATIENT DATA ACCESS REQUESTS */}
      {activeTab === 'data_requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={reqStatusFilter}
                onChange={(e) => setReqStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Identity Verification Pending">Identity Verification Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Partially Approved">Partially Approved</option>
                <option value="Fulfilled">Fulfilled</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setIsNewRequestOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Desk Data Request</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {scopedRequests.map((req) => {
                const overdue =
                  !['Fulfilled', 'Rejected', 'Closed'].includes(req.status) &&
                  req.targetDeadlineDate < today;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      setSelectedRequest(req);
                      setDecisionStatus(req.status === 'Identity Verification Pending' ? 'Under Review' : req.status);
                    }}
                    className={`w-full p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer space-y-1.5 text-xs ${
                      selectedRequest?.id === req.id ? 'bg-teal-50/50 dark:bg-teal-950/20' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {req.requestCode}
                        </span>
                        <span className="text-slate-500">{req.patientLabel}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {overdue && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                            Overdue SLA
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(req.status)}`}>
                          {req.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {DATA_REQUEST_TYPE_CATALOG.find((t) => t.type === req.requestType)?.label ||
                        req.requestType}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>Identity: {req.identityVerificationStatus}</span>
                      <span>SLA Target: {formatDate(req.targetDeadlineDate)}</span>
                      <span>Branch: {branchName(req.branchId)}</span>
                    </div>
                  </button>
                );
              })}
              {scopedRequests.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No patient data access requests match this filter.
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              {selectedRequest ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        {selectedRequest.requestCode}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {selectedRequest.patientLabel} · Submitted {formatDateTime(selectedRequest.submittedAt)}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(selectedRequest.status)}`}>
                      {selectedRequest.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold">
                      Categories: {selectedRequest.requestedCategories.join(', ')}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {selectedRequest.description}
                    </p>
                    {selectedRequest.requiresDoctorClinicalAmendment && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium pt-1">
                        Clinical Safeguard: Approval requires Doctor role or documented Doctor addendum reference ID. Original records are never silently overwritten.
                      </p>
                    )}
                  </div>

                  {/* Step 1: Identity Verification */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        1. Identity Verification Gate
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[11px] ${statusBadge(selectedRequest.identityVerificationStatus)}`}>
                        {selectedRequest.identityVerificationStatus}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={verifyNote}
                      onChange={(e) => setVerifyNote(e.target.value)}
                      placeholder="Verification check note (no ID card numbers)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleVerifyIdentity(selectedRequest.id, 'Verified In-Person')
                        }
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Verify In-Person
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleVerifyIdentity(selectedRequest.id, 'Verification Failed')
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Fail Verification
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Authorized Decision */}
                  {canReviewRequests && (
                    <form
                      onSubmit={handleTransitionRequest}
                      className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">
                        2. Authorized Request Decision
                      </div>
                      <select
                        value={decisionStatus}
                        onChange={(e) =>
                          setDecisionStatus(e.target.value as PatientDataRequestStatus)
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="Under Review">Under Review</option>
                        <option value="Approved">Approved</option>
                        <option value="Partially Approved">Partially Approved</option>
                        <option value="Fulfilled">Fulfilled</option>
                        <option value="Rejected">Rejected</option>
                        <option value="Closed">Closed</option>
                      </select>

                      {selectedRequest.requestType === 'clinical_correction_clarification' && (
                        <input
                          type="text"
                          value={doctorAmendmentRef}
                          onChange={(e) => setDoctorAmendmentRef(e.target.value)}
                          placeholder="Doctor Addendum Ref ID (e.g., CON-ADD-2026-01)"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                        />
                      )}

                      {decisionStatus === 'Fulfilled' &&
                        selectedRequest.requestType === 'record_copy' && (
                          <input
                            type="text"
                            value={fulfillmentFileKey}
                            onChange={(e) => setFulfillmentFileKey(e.target.value)}
                            placeholder="Private storage object key (no http:// URLs)"
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                          />
                        )}

                      <textarea
                        rows={2}
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                        placeholder="Decision rationale / review notes..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {busy ? 'Saving...' : 'Record Request Decision'}
                      </button>
                    </form>
                  )}

                  {/* Append-Only Decision History */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Decision Audit Trail ({selectedRequest.decisionHistory.length})
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {[...selectedRequest.decisionHistory].reverse().map((h) => (
                        <div
                          key={h.id}
                          className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                        >
                          <div className="flex justify-between font-semibold">
                            <span>
                              {h.previousStatus} &rarr; {h.newStatus}
                            </span>
                            <span className="font-mono text-slate-400">
                              {formatDateTime(h.timestamp)}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-300">{h.note}</div>
                          <div className="text-slate-400">
                            By {h.actorName} ({h.actorRole})
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                  Select a patient data request to manage identity verification and review decisions.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DATA EXPORT & DISCLOSURE REGISTER */}
      {activeTab === 'disclosures' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {DATA_PRIVACY_DISCLOSURE.exportSecurityNotice}
            </p>
            <button
              type="button"
              onClick={() => setIsNewDisclosureOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Controlled Disclosure</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {scopedDisclosures.map((dsc) => (
                <button
                  key={dsc.id}
                  type="button"
                  onClick={() => setSelectedDisclosure(dsc)}
                  className={`w-full p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer space-y-1.5 text-xs ${
                    selectedDisclosure?.id === dsc.id ? 'bg-teal-50/50 dark:bg-teal-950/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {dsc.disclosureCode} · {dsc.patientCode || dsc.patientDocId}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(dsc.approvalStatus)}`}>
                      {dsc.approvalStatus}
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 font-medium">
                    {dsc.disclosurePurpose} &rarr; {dsc.recipientLabel} ({dsc.recipientCategory})
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Basis: {dsc.consentOrLegalBasisRef} · Categories: {dsc.dataCategoriesShared.join(', ')}
                  </div>
                </button>
              ))}
              {scopedDisclosures.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No disclosures logged in this branch scope.
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              {selectedDisclosure ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        {selectedDisclosure.disclosureCode}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Requester: {selectedDisclosure.authorizedRequesterName}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(selectedDisclosure.approvalStatus)}`}>
                      {selectedDisclosure.approvalStatus}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div>
                      <strong>Recipient:</strong> {selectedDisclosure.recipientLabel} ({selectedDisclosure.recipientCategory})
                    </div>
                    <div>
                      <strong>Legal / Consent Basis:</strong> {selectedDisclosure.consentOrLegalBasisRef}
                    </div>
                    <div>
                      <strong>Private File Key:</strong>{' '}
                      <span className="font-mono">
                        {selectedDisclosure.privateFileKey || 'Not attached yet'}
                      </span>
                    </div>
                  </div>

                  {canApproveDisclosures ? (
                    <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Privacy Approval &amp; Release Control
                      </div>
                      <input
                        type="text"
                        value={dscDecisionKey}
                        onChange={(e) => setDscDecisionKey(e.target.value)}
                        placeholder="Optional private storage key (e.g., private/exports/...)"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                      <input
                        type="text"
                        value={dscDecisionNote}
                        onChange={(e) => setDscDecisionNote(e.target.value)}
                        placeholder="Approval / release / rejection note..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy || selectedDisclosure.approvalStatus === 'Approved'}
                          onClick={() => handleDisclosureDecision('Approved')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-45"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedDisclosure.approvalStatus !== 'Approved'}
                          onClick={() => handleDisclosureDecision('Disclosed')}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-45"
                        >
                          Mark Disclosed
                        </button>
                        <button
                          type="button"
                          disabled={busy || selectedDisclosure.approvalStatus === 'Rejected'}
                          onClick={() => handleDisclosureDecision('Rejected')}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer disabled:opacity-45"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                      Approval and external disclosure release require Clinic Admin or Privacy-Authorized Reviewer privileges.
                    </div>
                  )}

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-1.5">
                    <div className="font-semibold">Disclosure History ({selectedDisclosure.history.length})</div>
                    {[...selectedDisclosure.history].reverse().map((h) => (
                      <div key={h.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]">
                        <div className="flex justify-between font-semibold">
                          <span>{h.status}</span>
                          <span className="font-mono text-slate-400">{formatDateTime(h.timestamp)}</span>
                        </div>
                        <div>{h.note}</div>
                        <div className="text-slate-400">
                          {h.actorName} ({h.actorRole})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                  Select a disclosure record to verify consent basis and manage approval status.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: DATA RETENTION GOVERNANCE & LEGAL/CLINICAL HOLDS */}
      {activeTab === 'retention_holds' && (
        <div className="space-y-6">
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <Archive className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{DATA_PRIVACY_DISCLOSURE.retentionReviewNotice}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Versioned Retention Schedule ({scopedPolicies.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              {canManageRetention && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPolicy(null);
                      setPolName('');
                      setPolDays('2555');
                      setPolLegalStatus('Pending Qualified Legal Review');
                      setPolChangeReason('');
                      setPolNotes('');
                      setIsPolicyModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Policy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsReviewDecisionOpen(true)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-xs font-semibold cursor-pointer"
                  >
                    Log Manual Review Decision
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setIsHoldModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Place Retention Hold</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scopedPolicies.map((pol) => (
              <div
                key={pol.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {pol.policyCode} · {pol.policyName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {pol.recordCategory} · {branchName(pol.branchId)}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(pol.legalReviewStatus)}`}>
                    {pol.legalReviewStatus}
                  </span>
                </div>
                <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Retention: {pol.retentionPeriodDays} days</span>
                  <span>v{pol.currentVersion}</span>
                  <span>Next Review: {formatDate(pol.nextReviewDate)}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 font-medium">
                    Auto-deletion: Permanently Disabled
                  </span>
                  {canManageRetention && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPolicy(pol);
                        setPolName(pol.policyName);
                        setPolCategory(pol.recordCategory);
                        setPolDays(String(pol.retentionPeriodDays));
                        setPolLegalStatus(pol.legalReviewStatus);
                        setPolNextReview(pol.nextReviewDate);
                        setPolChangeReason('');
                        setPolNotes(pol.notes || '');
                        setIsPolicyModalOpen(true);
                      }}
                      className="text-teal-700 dark:text-teal-300 font-semibold hover:underline cursor-pointer"
                    >
                      Revise Policy
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Legal, Clinical &amp; Audit Holds ({scopedHolds.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedHolds.map((h) => (
                  <div key={h.id} className="py-3 flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">{h.holdCode}</span>
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(h.holdType)}`}>
                          {h.holdType}
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(h.status)}`}>
                          {h.status}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Target: <span className="font-mono">{h.targetRecordId}</span> · {h.recordCategory}
                      </div>
                      <div className="text-[11px] text-slate-500">{h.reason}</div>
                    </div>
                    {h.status === 'Active' && canManageRetention && (
                      <button
                        type="button"
                        onClick={() => {
                          setReleaseHoldTarget(h);
                          setReleaseHoldReason('');
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        Release Hold
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Manual Retention Review Decisions ({scopedReviewDecisions.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedReviewDecisions.map((dec) => (
                  <div key={dec.id} className="py-3 space-y-0.5">
                    <div className="flex justify-between font-semibold">
                      <span>
                        {dec.reviewCode} · {dec.outcome}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTime(dec.reviewedAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      {dec.policyName} · Target: <span className="font-mono">{dec.targetRecordId}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{dec.rationale}</div>
                  </div>
                ))}
                {scopedReviewDecisions.length === 0 && (
                  <div className="py-6 text-center text-slate-500">
                    No manual retention review decisions recorded yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PRIVACY INCIDENTS */}
      {activeTab === 'privacy_incidents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {DATA_PRIVACY_DISCLOSURE.regulatoryNotificationNotice}
            </p>
            {canReportIncident && (
              <button
                type="button"
                onClick={() => setIsNewIncidentOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Report Privacy Incident</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {scopedIncidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelectedIncident(inc);
                    setIncNextStatus(inc.status);
                  }}
                  className={`w-full p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer space-y-1.5 text-xs ${
                    selectedIncident?.id === inc.id ? 'bg-rose-50/40 dark:bg-rose-950/20' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {inc.incidentCode} · {inc.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold uppercase ${statusBadge(inc.severity)}`}>
                        {inc.severity}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(inc.status)}`}>
                        {inc.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{inc.safeSummary}</div>
                  <div className="text-[11px] text-slate-500">
                    Discovered: {formatDateTime(inc.discoveryTimestamp)} · Reported: {formatDateTime(inc.reportingTimestamp)} · Refs: {inc.affectedRecordRefs.join(', ') || 'None'}
                  </div>
                </button>
              ))}
              {scopedIncidents.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500">
                  No privacy incidents logged in this branch scope.
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              {selectedIncident ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        {selectedIncident.incidentCode}
                      </div>
                      <div className="font-semibold text-slate-700 dark:text-slate-300">
                        {selectedIncident.title}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge(selectedIncident.status)}`}>
                      {selectedIncident.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div>
                      <strong>Sanitized Summary:</strong> {selectedIncident.safeSummary}
                    </div>
                    <div>
                      <strong>Containment Actions:</strong>{' '}
                      {selectedIncident.containmentActions.join('; ') || 'None recorded yet'}
                    </div>
                    <div>
                      <strong>Corrective Actions:</strong>{' '}
                      {selectedIncident.correctiveActions.join('; ') || 'None recorded yet'}
                    </div>
                    {selectedIncident.closureSummary && (
                      <div>
                        <strong>Closure Summary:</strong> {selectedIncident.closureSummary}
                      </div>
                    )}
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                      Internal log only — no automatic external regulatory notifications triggered.
                    </div>
                  </div>

                  {canInvestigate ? (
                    <>
                      <form
                        onSubmit={handleUpdateIncidentStatus}
                        className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">
                          Workflow Transition &amp; CAPA
                        </div>
                        <select
                          value={incNextStatus}
                          onChange={(e) =>
                            setIncNextStatus(e.target.value as PrivacyIncidentStatus)
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          <option value="Reported">Reported</option>
                          <option value="Triaged">Triaged</option>
                          <option value="Containment Active">Containment Active</option>
                          <option value="Investigating">Investigating</option>
                          <option value="Resolved">Resolved</option>
                          <option value="Closed">Closed</option>
                        </select>
                        <input
                          type="text"
                          value={incContainmentInput}
                          onChange={(e) => setIncContainmentInput(e.target.value)}
                          placeholder="Add containment action (optional)..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <input
                          type="text"
                          value={incCapaInput}
                          onChange={(e) => setIncCapaInput(e.target.value)}
                          placeholder="Add corrective / preventive action (optional)..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        {incNextStatus === 'Closed' && (
                          <textarea
                            rows={2}
                            value={incClosureSummary}
                            onChange={(e) => setIncClosureSummary(e.target.value)}
                            placeholder="Required sanitized closure summary (min 8 chars)..."
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                        )}
                        <input
                          type="text"
                          value={incStatusNote}
                          onChange={(e) => setIncStatusNote(e.target.value)}
                          placeholder="Transition note..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Save Incident Update
                        </button>
                      </form>

                      <form
                        onSubmit={handleAddIncidentNote}
                        className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2"
                      >
                        <div className="font-semibold text-slate-900 dark:text-white">
                          Confidential Investigation Notes ({selectedIncident.investigationNotes.length})
                        </div>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {selectedIncident.investigationNotes.map((n) => (
                            <div
                              key={n.id}
                              className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 text-[11px]"
                            >
                              <div className="font-semibold">
                                {n.authorName} · {formatDateTime(n.createdAt)}
                              </div>
                              <div>{n.note}</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={incNoteInput}
                            onChange={(e) => setIncNoteInput(e.target.value)}
                            placeholder="Add sanitized investigation note..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      </form>
                    </>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                      Confidential investigation notes and closure workflows are restricted to Clinic Admins and Privacy-Authorized Reviewers.
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                  Select a privacy incident to inspect sanitized details, containment steps, and status history.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Consent Action (Staff-Assisted Grant / Withdrawal) */}
      {consentActionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConsentModalSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Record Consent {consentActionModal.nextStatus}
            </h3>
            <p className="text-slate-500">
              Patient: {consentActionModal.patientName} ({consentActionModal.patientCode || consentActionModal.patientDocId})
            </p>
            <textarea
              rows={3}
              required={consentActionModal.nextStatus === 'Withdrawn'}
              value={consentActionReason}
              onChange={(e) => setConsentActionReason(e.target.value)}
              placeholder={
                consentActionModal.nextStatus === 'Withdrawn'
                  ? 'Required reason for consent withdrawal (min 4 chars)...'
                  : 'Optional consent confirmation note...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConsentActionModal(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Confirm {consentActionModal.nextStatus}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: New Desk Data Access Request */}
      {isNewRequestOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDeskRequest}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Log Patient Data Access Request
            </h3>
            <div>
              <label className="block font-semibold mb-1">Patient</label>
              <select
                value={newReqPatientId}
                onChange={(e) => setNewReqPatientId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.patientId} · {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Request Type</label>
              <select
                value={newReqType}
                onChange={(e) => setNewReqType(e.target.value as PatientDataRequestType)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {DATA_REQUEST_TYPE_CATALOG.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Requested Categories</label>
              <input
                type="text"
                value={newReqCategories}
                onChange={(e) => setNewReqCategories(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Description *</label>
              <textarea
                required
                rows={3}
                value={newReqDesc}
                onChange={(e) => setNewReqDesc(e.target.value)}
                placeholder="Describe patient request details (min 10 chars)..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewRequestOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: New Data Disclosure */}
      {isNewDisclosureOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDisclosure}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Register Controlled Data Export / Disclosure
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  value={dscPatientId}
                  onChange={(e) => setDscPatientId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.patientId} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Disclosure Purpose *</label>
                <select
                  value={dscPurpose}
                  onChange={(e) => setDscPurpose(e.target.value as DisclosurePurpose)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Patient Access Request">Patient Access Request</option>
                  <option value="External Specialist Referral">External Specialist Referral</option>
                  <option value="Insurance / TPA Claim (With Consent)">Insurance / TPA Claim (With Consent)</option>
                  <option value="Diagnostic / Lab Continuity">Diagnostic / Lab Continuity</option>
                  <option value="Legal / Regulatory Subpoena">Legal / Regulatory Subpoena</option>
                  <option value="Emergency Continuity of Care">Emergency Continuity of Care</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Recipient Category *</label>
                <select
                  value={dscRecipientCat}
                  onChange={(e) => setDscRecipientCat(e.target.value as DisclosureRecipientCategory)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Patient">Patient</option>
                  <option value="Authorized Representative">Authorized Representative</option>
                  <option value="External Clinic / Hospital">External Clinic / Hospital</option>
                  <option value="Diagnostic Laboratory">Diagnostic Laboratory</option>
                  <option value="Insurer / TPA">Insurer / TPA</option>
                  <option value="Public Health / Legal Authority">Public Health / Legal Authority</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Recipient Label *</label>
                <input
                  required
                  type="text"
                  value={dscRecipientLabel}
                  onChange={(e) => setDscRecipientLabel(e.target.value)}
                  placeholder="e.g., City Diagnostic Center"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Authorized Requester Name *</label>
                <input
                  required
                  type="text"
                  value={dscRequesterName}
                  onChange={(e) => setDscRequesterName(e.target.value)}
                  placeholder="Requester identity"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Consent / Legal Basis Ref *</label>
                <input
                  required
                  type="text"
                  value={dscBasisRef}
                  onChange={(e) => setDscBasisRef(e.target.value)}
                  placeholder="e.g., CONSENT-EXT-2026-01"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Data Categories Shared *</label>
              <input
                required
                type="text"
                value={dscCategories}
                onChange={(e) => setDscCategories(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Private Storage Key (Optional)</label>
                <input
                  type="text"
                  value={dscFileKey}
                  onChange={(e) => setDscFileKey(e.target.value)}
                  placeholder="private/exports/pat-1/bundle.pdf"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Linked Data Request ID</label>
                <input
                  type="text"
                  value={dscLinkedReqId}
                  onChange={(e) => setDscLinkedReqId(e.target.value)}
                  placeholder="Optional DAR ID"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewDisclosureOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Queue for Approval
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Retention Policy */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePolicy}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {editingPolicy ? `Revise Policy ${editingPolicy.policyCode}` : 'Create Retention Policy'}
            </h3>
            <input
              required
              type="text"
              value={polName}
              onChange={(e) => setPolName(e.target.value)}
              placeholder="Policy Name *"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={polCategory}
              onChange={(e) => setPolCategory(e.target.value as RetentionRecordCategory)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {RETENTION_RECORD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Retention Days *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={polDays}
                  onChange={(e) => setPolDays(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Next Review Date</label>
                <input
                  type="date"
                  value={polNextReview}
                  onChange={(e) => setPolNextReview(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
            <select
              value={polLegalStatus}
              onChange={(e) => setPolLegalStatus(e.target.value as RetentionLegalReviewStatus)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="Pending Qualified Legal Review">Pending Qualified Legal Review</option>
              <option value="Reviewed - Clinic Legal Counsel">Reviewed - Clinic Legal Counsel</option>
              <option value="Needs Review">Needs Review</option>
            </select>
            <textarea
              required
              rows={2}
              value={polChangeReason}
              onChange={(e) => setPolChangeReason(e.target.value)}
              placeholder="Policy change rationale (min 5 chars)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPolicyModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Save Policy Version
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Place Retention Hold */}
      {isHoldModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateHold}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Place Retention Hold
            </h3>
            <select
              value={holdType}
              onChange={(e) => setHoldType(e.target.value as RetentionHoldType)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="Legal Hold">Legal Hold</option>
              <option value="Clinical Hold">Clinical Hold</option>
              <option value="Audit Hold">Audit Hold</option>
            </select>
            <select
              value={holdCategory}
              onChange={(e) => setHoldCategory(e.target.value as RetentionRecordCategory)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {RETENTION_RECORD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              required
              type="text"
              value={holdTargetId}
              onChange={(e) => setHoldTargetId(e.target.value)}
              placeholder="Target Record Reference ID (e.g., con-102) *"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
            <select
              value={holdPatientId}
              onChange={(e) => setHoldPatientId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Optional: Associate Patient ID</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patientId} · {p.name}
                </option>
              ))}
            </select>
            <textarea
              required
              rows={2}
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              placeholder="Hold reason (min 5 chars)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsHoldModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
              >
                Place Hold
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Release Hold */}
      {releaseHoldTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReleaseHold}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Release Hold {releaseHoldTarget.holdCode}
            </h3>
            <textarea
              required
              rows={3}
              value={releaseHoldReason}
              onChange={(e) => setReleaseHoldReason(e.target.value)}
              placeholder="Authorized hold release reason (min 5 chars)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReleaseHoldTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Release Hold
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Manual Retention Review Decision */}
      {isReviewDecisionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleLogReviewDecision}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Log Manual Retention Review Decision
            </h3>
            <select
              value={revPolicyId}
              onChange={(e) => setRevPolicyId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {retentionPolicies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.policyCode} · {p.policyName}
                </option>
              ))}
            </select>
            <input
              required
              type="text"
              value={revTargetId}
              onChange={(e) => setRevTargetId(e.target.value)}
              placeholder="Target Record Reference ID *"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
            <select
              value={revPatientId}
              onChange={(e) => setRevPatientId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Optional: Associate Patient ID</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patientId} · {p.name}
                </option>
              ))}
            </select>
            <select
              value={revOutcome}
              onChange={(e) => setRevOutcome(e.target.value as RetentionReviewOutcome)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="Retain Active">Retain Active</option>
              <option value="Archive (Non-Destructive)">Archive (Non-Destructive)</option>
              <option value="Hold Applied">Hold Applied</option>
              <option value="Deferred Pending Legal Counsel">Deferred Pending Legal Counsel</option>
            </select>
            <textarea
              required
              rows={2}
              value={revRationale}
              onChange={(e) => setRevRationale(e.target.value)}
              placeholder="Review rationale (min 5 chars)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsReviewDecisionOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Record Decision
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Report Privacy Incident */}
      {isNewIncidentOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportIncident}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Report Privacy Incident (Internal Only)
            </h3>
            <input
              required
              type="text"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Sanitized Incident Title (no passwords/clinical details) *"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as PrivacyIncidentCategory)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {PRIVACY_INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value as PrivacyIncidentSeverity)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Discovery Timestamp *</label>
              <input
                required
                type="datetime-local"
                value={incDiscoveryTs}
                onChange={(e) => setIncDiscoveryTs(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </div>
            <input
              type="text"
              value={incRefs}
              onChange={(e) => setIncRefs(e.target.value)}
              placeholder="Affected record ref codes (comma-separated, e.g., SC-2026-1041)"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
            <textarea
              required
              rows={3}
              value={incSummary}
              onChange={(e) => setIncSummary(e.target.value)}
              placeholder="Sanitized incident description (no PII, clinical notes, or secrets)..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsNewIncidentOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Log Incident
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
