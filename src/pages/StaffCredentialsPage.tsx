/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  StaffCredentialRecord,
  StaffCredentialRenewalRecord,
  StaffCredentialType,
  StaffCredentialVerificationMethod,
  StaffCredentialVerificationStatus,
  StaffRole,
} from '../types/clinic';
import {
  STAFF_CREDENTIAL_TYPES,
  STAFF_CREDENTIAL_STATUSES,
  CREDENTIAL_VERIFICATION_METHODS,
  STAFF_CREDENTIAL_DISCLOSURES,
  DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS,
  canStaffVerifyCredentials,
  canViewConfidentialAttachment,
  maskRegistrationNumber,
  computeCredentialExpiryStatus,
  calculateDaysUntilExpiry,
  getCredentialStorageSecurityStatement,
} from '../lib/staffCredentials';
import {
  Award,
  BadgeCheck,
  ShieldAlert,
  ShieldCheck,
  Clock,
  FileText,
  Search,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  History,
  Lock,
  Building2,
  BellRing,
  Archive,
  Ban,
  Eye,
  Edit3,
  Info,
} from 'lucide-react';

type CredentialsTab = 'dashboard' | 'registry' | 'registrations' | 'renewals';

export const StaffCredentialsPage: React.FC = () => {
  const { currentUser, isDemoMode } = useAuth();
  const { t } = useLanguage();
  const {
    branches,
    staff,
    staffCredentials,
    staffCredentialRenewals,
    createStaffCredential,
    updateStaffCredential,
    markCredentialUnderVerification,
    verifyStaffCredential,
    rejectStaffCredential,
    suspendStaffCredential,
    markCredentialExpired,
    archiveStaffCredential,
    initiateStaffCredentialRenewal,
    submitStaffCredentialRenewal,
    reviewStaffCredentialRenewal,
    dispatchCredentialExpiryAlerts,
    getStaffCredentialDashboardSummary,
    canPerform,
  } = useData();

  const [activeTab, setActiveTab] = useState<CredentialsTab>('dashboard');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [reminderIntervalsInput, setReminderIntervalsInput] = useState<string>(
    DEFAULT_CREDENTIAL_REMINDER_INTERVALS_DAYS.join(', ')
  );

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingCredential, setEditingCredential] = useState<StaffCredentialRecord | null>(null);
  const [verifyingCredential, setVerifyingCredential] = useState<StaffCredentialRecord | null>(null);
  const [rejectingCredential, setRejectingCredential] = useState<StaffCredentialRecord | null>(null);
  const [suspendingCredential, setSuspendingCredential] = useState<StaffCredentialRecord | null>(null);
  const [historyCredential, setHistoryCredential] = useState<StaffCredentialRecord | null>(null);
  const [submittingRenewal, setSubmittingRenewal] = useState<StaffCredentialRenewalRecord | null>(null);
  const [reviewingRenewal, setReviewingRenewal] = useState<StaffCredentialRenewalRecord | null>(null);

  // Create / Edit Form states
  const [formStaffUid, setFormStaffUid] = useState(currentUser?.uid || '');
  const [formType, setFormType] = useState<StaffCredentialType>('Professional Registration');
  const [formTitle, setFormTitle] = useState('');
  const [formAuthority, setFormAuthority] = useState('');
  const [formRegNumber, setFormRegNumber] = useState('');
  const [formJurisdiction, setFormJurisdiction] = useState('');
  const [formIssueDate, setFormIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formIsPermanent, setFormIsPermanent] = useState(false);
  const [formDocRef, setFormDocRef] = useState('');
  const [formDocName, setFormDocName] = useState('');
  const [formSaveAsDraft, setFormSaveAsDraft] = useState(false);
  const [formNotes, setFormNotes] = useState('');

  // Verify / Reject / Suspend / Renewal states
  const [verifyMethod, setVerifyMethod] = useState<StaffCredentialVerificationMethod>('State Council Registry Check');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [suspendReason, setSuspendReason] = useState('');

  const [renewalAppRef, setRenewalAppRef] = useState('');
  const [renewalSubmissionDate, setRenewalSubmissionDate] = useState(new Date().toISOString().split('T')[0]);
  const [renewalRequestedExpiry, setRenewalRequestedExpiry] = useState('');
  const [renewalNotes, setRenewalNotes] = useState('');
  const [reviewApproved, setReviewApproved] = useState(true);
  const [reviewNewExpiry, setReviewNewExpiry] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewRejectionReason, setReviewRejectionReason] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'Admin';
  const canCreate = isAdmin || canPerform('staffCredentials', 'create');
  const storageStatement = useMemo(
    () => getCredentialStorageSecurityStatement(Boolean(isDemoMode)),
    [isDemoMode]
  );

  const actorContext = useMemo(
    () => ({
      uid: currentUser?.uid || currentUser?.id || '',
      name: currentUser?.name || '',
      role: (currentUser?.role || 'Receptionist') as StaffRole,
      status: currentUser?.status || 'active',
      branchId: currentUser?.branchId,
      department: currentUser?.department,
    }),
    [currentUser]
  );

  const summary = useMemo(
    () => getStaffCredentialDashboardSummary(selectedBranchId),
    [getStaffCredentialDashboardSummary, selectedBranchId, staffCredentials, staffCredentialRenewals]
  );

  const filteredCredentials = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffCredentials.filter((c) => {
      if (selectedBranchId !== 'all' && c.branchId !== selectedBranchId) return false;
      if (typeFilter !== 'all' && c.credentialType !== typeFilter) return false;
      if (statusFilter !== 'all' && c.verificationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${c.credentialCode} ${c.title} ${c.staffName} ${c.issuingAuthority} ${c.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffCredentials, selectedBranchId, typeFilter, statusFilter, searchTerm]);

  const professionalRegistrations = useMemo(() => {
    return filteredCredentials.filter(
      (c) => c.credentialType === 'Professional Registration' || c.credentialType === 'Practice License'
    );
  }, [filteredCredentials]);

  const filteredRenewals = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return staffCredentialRenewals.filter((r) => {
      if (selectedBranchId !== 'all' && r.branchId !== selectedBranchId) return false;
      if (q) {
        const hay = `${r.renewalCode} ${r.credentialCode} ${r.staffName} ${r.renewalAuthority}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staffCredentialRenewals, selectedBranchId, searchTerm]);

  const resetCreateForm = () => {
    setEditingCredential(null);
    setFormStaffUid(isAdmin ? (staff[0]?.uid || currentUser?.uid || '') : (currentUser?.uid || ''));
    setFormType('Professional Registration');
    setFormTitle('');
    setFormAuthority('');
    setFormRegNumber('');
    setFormJurisdiction('');
    setFormIssueDate(new Date().toISOString().split('T')[0]);
    setFormExpiryDate('');
    setFormIsPermanent(false);
    setFormDocRef('');
    setFormDocName('');
    setFormSaveAsDraft(false);
    setFormNotes('');
  };

  const openEditModal = (cred: StaffCredentialRecord) => {
    setEditingCredential(cred);
    setFormStaffUid(cred.staffUid);
    setFormType(cred.credentialType);
    setFormTitle(cred.title);
    setFormAuthority(cred.issuingAuthority);
    setFormRegNumber(cred.registrationOrCertificateNumber);
    setFormJurisdiction(cred.stateOrJurisdiction || '');
    setFormIssueDate(cred.issueDate);
    setFormExpiryDate(cred.expiryDate || '');
    setFormIsPermanent(Boolean(cred.isPermanent));
    setFormDocRef(cred.supportingDocumentRef || '');
    setFormDocName(cred.supportingDocumentFileName || '');
    setFormSaveAsDraft(cred.verificationStatus === 'Draft');
    setFormNotes('');
    setShowCreateModal(true);
  };

  const handleSaveCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const targetStaff = staff.find((s) => s.uid === formStaffUid || s.id === formStaffUid);
      const staffUid = targetStaff?.uid || formStaffUid || currentUser?.uid || '';
      const staffName = targetStaff?.name || currentUser?.name || 'Staff Member';
      const staffRole = (targetStaff?.role || currentUser?.role || 'Doctor') as StaffRole;
      const department = targetStaff?.department || currentUser?.department || 'Clinical';
      const branchId = targetStaff?.branchId || currentUser?.branchId || 'branch-main';

      if (editingCredential) {
        await updateStaffCredential({
          credentialId: editingCredential.id,
          title: formTitle,
          issuingAuthority: formAuthority,
          registrationOrCertificateNumber: formRegNumber,
          stateOrJurisdiction: formJurisdiction || undefined,
          issueDate: formIssueDate,
          expiryDate: formIsPermanent ? undefined : formExpiryDate || undefined,
          isPermanent: formIsPermanent,
          supportingDocumentRef: formDocRef || undefined,
          supportingDocumentFileName: formDocName || undefined,
          submitForVerification: editingCredential.verificationStatus === 'Draft' && !formSaveAsDraft,
          notes: formNotes || undefined,
        });
        setSuccessMsg(`Credential ${editingCredential.credentialCode} updated.`);
      } else {
        const created = await createStaffCredential({
          staffUid,
          staffName,
          staffRole,
          department,
          branchId,
          credentialType: formType,
          title: formTitle,
          issuingAuthority: formAuthority,
          registrationOrCertificateNumber: formRegNumber,
          stateOrJurisdiction: formJurisdiction || undefined,
          issueDate: formIssueDate,
          expiryDate: formIsPermanent ? undefined : formExpiryDate || undefined,
          isPermanent: formIsPermanent,
          supportingDocumentRef: formDocRef || undefined,
          supportingDocumentFileName: formDocName || undefined,
          isConfidentialAttachment: true,
          notes: formNotes || undefined,
        });
        setSuccessMsg(`Credential ${created.credentialCode} registered (${created.verificationStatus}).`);
      }
      setShowCreateModal(false);
      resetCreateForm();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save credential.');
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingCredential) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await verifyStaffCredential({
        credentialId: verifyingCredential.id,
        verificationMethod: verifyMethod,
        notes: verifyNotes,
      });
      setSuccessMsg(`Verified credential ${verifyingCredential.credentialCode}.`);
      setVerifyingCredential(null);
      setVerifyNotes('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification failed.');
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingCredential) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await rejectStaffCredential({
        credentialId: rejectingCredential.id,
        rejectionReason: rejectReason,
      });
      setSuccessMsg(`Rejected verification for ${rejectingCredential.credentialCode}.`);
      setRejectingCredential(null);
      setRejectReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Rejection failed.');
    }
  };

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendingCredential) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await suspendStaffCredential({
        credentialId: suspendingCredential.id,
        suspensionReason: suspendReason,
      });
      setSuccessMsg(`Suspended credential ${suspendingCredential.credentialCode}.`);
      setSuspendingCredential(null);
      setSuspendReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Suspension failed.');
    }
  };

  const handleDispatchExpiryAlerts = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const parsedIntervals = reminderIntervalsInput
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 0);
      const count = await dispatchCredentialExpiryAlerts(
        parsedIntervals.length > 0 ? parsedIntervals : undefined
      );
      setSuccessMsg(
        count > 0
          ? `Dispatched ${count} deduplicated expiry/renewal alert notification(s).`
          : 'No new expiry notifications needed (already alerted or within active validity).'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to dispatch expiry alerts.');
    }
  };

  const handleSubmitRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingRenewal) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await submitStaffCredentialRenewal({
        renewalId: submittingRenewal.id,
        renewalApplicationRef: renewalAppRef,
        submissionDate: renewalSubmissionDate,
        requestedExpiryDate: renewalRequestedExpiry,
        notes: renewalNotes || undefined,
      });
      setSuccessMsg(`Submitted renewal application ${submittingRenewal.renewalCode} for review.`);
      setSubmittingRenewal(null);
      setRenewalAppRef('');
      setRenewalNotes('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Renewal submission failed.');
    }
  };

  const handleReviewRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingRenewal) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await reviewStaffCredentialRenewal({
        renewalId: reviewingRenewal.id,
        approved: reviewApproved,
        newExpiryDate: reviewApproved ? reviewNewExpiry : undefined,
        notes: reviewApproved ? reviewNotes : undefined,
        rejectionReason: !reviewApproved ? reviewRejectionReason : undefined,
      });
      setSuccessMsg(
        `Renewal ${reviewingRenewal.renewalCode} ${reviewApproved ? 'approved' : 'rejected'}.`
      );
      setReviewingRenewal(null);
      setReviewNewExpiry('');
      setReviewNotes('');
      setReviewRejectionReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Renewal review failed.');
    }
  };

  const statusBadgeClass = (status: StaffCredentialVerificationStatus) => {
    switch (status) {
      case 'Verified':
        return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Submitted':
      case 'Under Verification':
        return 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Rejected':
      case 'Expired':
      case 'Suspended':
        return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <BadgeCheck className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            <span>{t.nav.staffCredentials || 'Staff Credentials & Licenses'}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Centralized staff credential registry, state council registrations, authorized human verification & renewal governance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Branch scope filter"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Accessible Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setShowCreateModal(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Register Credential</span>
            </button>
          )}
        </div>
      </div>

      {/* Safeguard Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px]">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Human Verification & Authority Safeguard</p>
            <p className="opacity-90 mt-0.5">{STAFF_CREDENTIAL_DISCLOSURES.authorityVerificationNotice}</p>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Private Storage Status: {storageStatement.providerLabel}</p>
            <p className="opacity-90 mt-0.5">{storageStatement.limitationNote}</p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'dashboard', label: 'Governance Dashboard', icon: ShieldCheck },
            { id: 'registry', label: 'Credential Registry', icon: FileText },
            { id: 'registrations', label: 'Council Registrations & Licenses', icon: Award },
            { id: 'renewals', label: 'Renewals & Expiry Tracking', icon: RefreshCw },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as CredentialsTab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search code, title, staff..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />
        </div>
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Active Verified</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {summary.verifiedCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">of {summary.totalCredentials} total</div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Pending Verification</div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                {summary.pendingVerificationCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Verification workload</div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Upcoming Renewals</div>
              <div className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">
                {summary.upcomingRenewalsCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Within 60 days</div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Expired Credentials</div>
              <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                {summary.expiredCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">No auto-extension</div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-medium text-slate-500">Suspended / Rejected</div>
              <div className="text-2xl font-bold text-slate-700 dark:text-slate-200 mt-1">
                {summary.suspendedCount + summary.rejectedCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {summary.suspendedCount} suspended · {summary.rejectedCount} rejected
              </div>
            </div>
          </div>

          {/* Configurable Reminder Trigger (Manual / On-demand only on Spark tier) */}
          {isAdmin && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BellRing className="w-4 h-4 text-teal-600" />
                  <span>Expiry & Renewal Alert Check (Manual Dispatch)</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Evaluates credentials against configurable day thresholds and sends deduplicated in-app notifications. No autonomous background scheduler runs without external cloud functions.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  aria-label="Reminder intervals in days"
                  value={reminderIntervalsInput}
                  onChange={(e) => setReminderIntervalsInput(e.target.value)}
                  placeholder="90, 60, 30, 15, 0"
                  className="w-40 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={handleDispatchExpiryAlerts}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:opacity-90 cursor-pointer"
                >
                  Check & Notify
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Verification Workload Queue */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>Verification Workload Queue ({summary.pendingVerificationQueue.length})</span>
              </h3>
              {summary.pendingVerificationQueue.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">All submitted credentials have been reviewed.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {summary.pendingVerificationQueue.map((c) => {
                    const canVerifyThis = canStaffVerifyCredentials(actorContext, c);
                    return (
                      <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {c.title}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {c.credentialCode} · {c.staffName} ({c.department}) · {c.issuingAuthority}
                          </div>
                          <span className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded border ${statusBadgeClass(c.verificationStatus)}`}>
                            {c.verificationStatus}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canVerifyThis ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setVerifyingCredential(c)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingCredential(c)}
                                className="px-2.5 py-1 rounded bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              Independent verifier required
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Upcoming Renewals */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-sky-500" />
                <span>Upcoming Expirations & Renewals ({summary.upcomingExpiringCredentials.length})</span>
              </h3>
              {summary.upcomingExpiringCredentials.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No verified credentials expiring within 60 days.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {summary.upcomingExpiringCredentials.map((c) => {
                    const daysLeft = calculateDaysUntilExpiry(c.expiryDate);
                    return (
                      <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{c.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {c.staffName} · Expires {c.expiryDate} ({daysLeft}d remaining)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const rnw = await initiateStaffCredentialRenewal({ credentialId: c.id });
                              setSuccessMsg(`Initiated renewal ${rnw.renewalCode}.`);
                              setActiveTab('renewals');
                            } catch (err: any) {
                              setErrorMsg(err?.message || 'Unable to initiate renewal.');
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Initiate Renewal
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Aggregate Department & Branch Summaries */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>Department Summary (Aggregated)</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2">Department</th>
                      <th className="py-2">Total</th>
                      <th className="py-2">Verified</th>
                      <th className="py-2">Pending</th>
                      <th className="py-2">Expired</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(Object.entries(summary.departmentBreakdown) as [string, any][]).map(([dept, stats]) => (
                      <tr key={dept}>
                        <td className="py-2 font-medium text-slate-900 dark:text-white">{dept}</td>
                        <td className="py-2">{stats.total}</td>
                        <td className="py-2 text-emerald-600 font-semibold">{stats.verified}</td>
                        <td className="py-2 text-amber-600">{stats.pending}</td>
                        <td className="py-2 text-rose-600">{stats.expired}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>Branch Summary (Aggregated)</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] text-slate-500 border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2">Branch ID</th>
                      <th className="py-2">Total</th>
                      <th className="py-2">Verified</th>
                      <th className="py-2">Pending</th>
                      <th className="py-2">Expired</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(Object.entries(summary.branchBreakdown) as [string, any][]).map(([br, stats]) => {
                      const branchName = branches.find((b) => b.id === br)?.name || br;
                      return (
                        <tr key={br}>
                          <td className="py-2 font-medium text-slate-900 dark:text-white">{branchName}</td>
                          <td className="py-2">{stats.total}</td>
                          <td className="py-2 text-emerald-600 font-semibold">{stats.verified}</td>
                          <td className="py-2 text-amber-600">{stats.pending}</td>
                          <td className="py-2 text-rose-600">{stats.expired}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 & 3: REGISTRY OR COUNCIL REGISTRATIONS */}
      {(activeTab === 'registry' || activeTab === 'registrations') && (
        <div className="space-y-4">
          {activeTab === 'registrations' && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
              <span>
                <strong>Professional Registration Policy:</strong> Requirements vary by clinical discipline (Doctors, Pharmacists, Nursing, Lab Professionals). Recording a registration number does not imply independent external council verification unless primary source verification was completed and recorded.
              </span>
            </div>
          )}

          {activeTab === 'registry' && (
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by credential type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <option value="all">All Credential Types</option>
                {STAFF_CREDENTIAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by verification status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <option value="all">All Statuses</option>
                {STAFF_CREDENTIAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Ref / Staff</th>
                    <th className="px-4 py-3">Credential & Authority</th>
                    <th className="px-4 py-3">Reg / Cert Number</th>
                    <th className="px-4 py-3">Validity</th>
                    <th className="px-4 py-3">Verification Status</th>
                    <th className="px-4 py-3">Attachment</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(activeTab === 'registrations' ? professionalRegistrations : filteredCredentials).map((c) => {
                    const expState = computeCredentialExpiryStatus(c);
                    const canVerifyThis = canStaffVerifyCredentials(actorContext, c);
                    const canSeeAttachment = canViewConfidentialAttachment(actorContext, c);
                    const canEditThis = isAdmin || c.staffUid === currentUser?.uid;

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {c.credentialCode}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            {c.staffName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {c.staffRole} · {c.department}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{c.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.credentialType} · {c.issuingAuthority}
                          </div>
                          {c.stateOrJurisdiction && (
                            <div className="text-[10px] text-slate-400">Jurisdiction: {c.stateOrJurisdiction}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {maskRegistrationNumber(c.registrationOrCertificateNumber, actorContext, c)}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <div>Issued: {c.issueDate}</div>
                          <div className={expState === 'Expired' ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                            {c.isPermanent ? 'Permanent / Non-Expiring' : `Expires: ${c.expiryDate || 'N/A'} (${expState})`}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border ${statusBadgeClass(c.verificationStatus)}`}>
                            {c.verificationStatus}
                          </span>
                          {c.verifiedByName && (
                            <div className="text-[10px] text-slate-400 mt-1">
                              By {c.verifiedByName} ({c.verificationMethod})
                            </div>
                          )}
                          {c.rejectionReason && (
                            <div className="text-[10px] text-rose-500 mt-0.5">Reason: {c.rejectionReason}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          {c.supportingDocumentRef ? (
                            canSeeAttachment ? (
                              <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-mono">
                                <Lock className="w-3 h-3" />
                                <span>{c.supportingDocumentFileName || c.supportingDocumentRef}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Restricted</span>
                            )
                          ) : (
                            <span className="text-slate-400">Metadata only</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistoryCredential(c)}
                              title="Audit History"
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5 text-slate-500" />
                            </button>

                            {canEditThis && c.verificationStatus !== 'Archived' && (
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                title="Edit / Correct Credential"
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                              </button>
                            )}

                            {canVerifyThis && (c.verificationStatus === 'Submitted' || c.verificationStatus === 'Under Verification') && (
                              <>
                                {c.verificationStatus === 'Submitted' && (
                                  <button
                                    type="button"
                                    onClick={() => markCredentialUnderVerification({ credentialId: c.id })}
                                    className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold cursor-pointer"
                                  >
                                    Review
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setVerifyingCredential(c)}
                                  className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  Verify
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectingCredential(c)}
                                  className="px-2 py-1 rounded bg-rose-50 dark:bg-rose-950 text-rose-600 border border-rose-200 text-[10px] font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}

                            {isAdmin && c.verificationStatus === 'Verified' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSuspendingCredential(c)}
                                  title="Suspend Credential"
                                  className="p-1.5 rounded border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                                {!c.isPermanent && (
                                  <button
                                    type="button"
                                    onClick={() => markCredentialExpired({ credentialId: c.id })}
                                    title="Mark Expired"
                                    className="px-2 py-1 rounded border border-slate-200 text-[10px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Expire
                                  </button>
                                )}
                              </>
                            )}

                            {isAdmin && c.verificationStatus !== 'Archived' && (
                              <button
                                type="button"
                                onClick={() => archiveStaffCredential({ credentialId: c.id })}
                                title="Archive Credential"
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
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

      {/* TAB 4: RENEWALS */}
      {activeTab === 'renewals' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{STAFF_CREDENTIAL_DISCLOSURES.noAutomaticExtensionNotice}</span>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3">Renewal / Credential</th>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Authority & Ref</th>
                    <th className="px-4 py-3">Expiry Transition</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRenewals.map((r) => {
                    const cred = staffCredentials.find((c) => c.id === r.credentialId);
                    const canVerifyThis = cred ? canStaffVerifyCredentials(actorContext, cred) : isAdmin;
                    const canSubmitThis = isAdmin || r.staffUid === currentUser?.uid;
                    return (
                      <tr key={r.id}>
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">{r.renewalCode}</div>
                          <div className="text-[11px] text-slate-500">Cred: {r.credentialCode}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{r.staffName}</div>
                          <div className="text-[10px] text-slate-400">{r.staffRole} · {r.department}</div>
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <div>{r.renewalAuthority}</div>
                          {r.renewalApplicationRef && (
                            <div className="font-mono text-slate-500">App Ref: {r.renewalApplicationRef}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <div>Current: {r.currentExpiryDate || 'N/A'}</div>
                          {r.requestedExpiryDate && (
                            <div className="text-teal-600 dark:text-teal-400">Requested: {r.requestedExpiryDate}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                            {r.status}
                          </span>
                          {r.reviewedByName && (
                            <div className="text-[10px] text-slate-400 mt-1">Reviewed by {r.reviewedByName}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {r.status === 'Pending Submission' && canSubmitThis && (
                            <button
                              type="button"
                              onClick={() => {
                                setSubmittingRenewal(r);
                                setRenewalRequestedExpiry(r.requestedExpiryDate || '');
                              }}
                              className="px-2.5 py-1 rounded bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Submit Renewal
                            </button>
                          )}
                          {r.status === 'Submitted for Review' && canVerifyThis && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingRenewal(r);
                                setReviewApproved(true);
                                setReviewNewExpiry(r.requestedExpiryDate || '');
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Review Renewal
                            </button>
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

      {/* CREATE / EDIT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCredential}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingCredential ? `Update Credential (${editingCredential.credentialCode})` : 'Register Staff Credential / License'}
            </h3>

            {!editingCredential && isAdmin && (
              <div>
                <label className="block font-semibold mb-1">Staff Member</label>
                <select
                  value={formStaffUid}
                  onChange={(e) => setFormStaffUid(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.uid || s.id}>
                      {s.name} ({s.role} - {s.department})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!editingCredential && (
              <div>
                <label className="block font-semibold mb-1">Credential Type</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as StaffCredentialType)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {STAFF_CREDENTIAL_TYPES.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Qualification or License Title</label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g., State Medical Council Registration"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Issuing Authority</label>
                <input
                  type="text"
                  required
                  value={formAuthority}
                  onChange={(e) => setFormAuthority(e.target.value)}
                  placeholder="e.g., Delhi Medical Council"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Registration / Certificate No.</label>
                <input
                  type="text"
                  required
                  value={formRegNumber}
                  onChange={(e) => setFormRegNumber(e.target.value)}
                  placeholder="e.g., DMC/R/48210"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">State / Jurisdiction</label>
                <input
                  type="text"
                  value={formJurisdiction}
                  onChange={(e) => setFormJurisdiction(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Issue Date</label>
                <input
                  type="date"
                  required
                  value={formIssueDate}
                  onChange={(e) => setFormIssueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Expiry Date</label>
                <input
                  type="date"
                  disabled={formIsPermanent}
                  value={formExpiryDate}
                  onChange={(e) => setFormExpiryDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-50"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={formIsPermanent}
                onChange={(e) => setFormIsPermanent(e.target.checked)}
              />
              <span>Permanent / Non-expiring degree or qualification</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Private Document Key (no public URLs)</label>
                <input
                  type="text"
                  value={formDocRef}
                  onChange={(e) => setFormDocRef(e.target.value)}
                  placeholder="private/credentials/file.pdf"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Document Filename</label>
                <input
                  type="text"
                  value={formDocName}
                  onChange={(e) => setFormDocName(e.target.value)}
                  placeholder="Optional label"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Notes</label>
              <textarea
                rows={2}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Submission or correction notes..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                {editingCredential ? 'Save Correction' : 'Submit Credential'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VERIFY MODAL */}
      {verifyingCredential && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifySubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Verify Credential ({verifyingCredential.credentialCode})
            </h3>
            <p className="text-slate-500">
              {STAFF_CREDENTIAL_DISCLOSURES.humanVerificationGuard}
            </p>
            <div>
              <label className="block font-semibold mb-1">Authoritative Verification Method</label>
              <select
                value={verifyMethod}
                onChange={(e) => setVerifyMethod(e.target.value as StaffCredentialVerificationMethod)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {CREDENTIAL_VERIFICATION_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Verification Notes</label>
              <textarea
                rows={3}
                required
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Document registry lookup date, reference, and outcome..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyingCredential(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
              >
                Confirm Verification
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectingCredential && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-rose-600">
              Reject Credential Verification ({rejectingCredential.credentialCode})
            </h3>
            <div>
              <label className="block font-semibold mb-1">Mandatory Rejection Reason</label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain discrepancy or missing authoritative confirmation..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingCredential(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUSPEND MODAL */}
      {suspendingCredential && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSuspendSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-rose-600">
              Suspend Credential ({suspendingCredential.credentialCode})
            </h3>
            <div>
              <label className="block font-semibold mb-1">Suspension Reason</label>
              <textarea
                rows={3}
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Document suspension notice or regulatory hold..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendingCredential(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Suspend Credential
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AUDIT HISTORY MODAL */}
      {historyCredential && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-xs max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Audit History — {historyCredential.credentialCode}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryCredential(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {historyCredential.history.map((h) => (
                <div key={h.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">{h.action}</span>
                    <span className="font-mono text-[10px] text-slate-400">{h.timestamp}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Actor: {h.actorName} ({h.actorRole}) · Status: {h.previousStatus ? `${h.previousStatus} → ` : ''}{h.newStatus}
                  </div>
                  {h.notes && <div className="text-slate-600 dark:text-slate-300">{h.notes}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBMIT RENEWAL MODAL */}
      {submittingRenewal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRenewal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Submit Renewal Application ({submittingRenewal.renewalCode})
            </h3>
            <div>
              <label className="block font-semibold mb-1">Renewal Application Reference</label>
              <input
                type="text"
                required
                value={renewalAppRef}
                onChange={(e) => setRenewalAppRef(e.target.value)}
                placeholder="e.g., SPC-RNW-2027-01"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Submission Date</label>
                <input
                  type="date"
                  required
                  value={renewalSubmissionDate}
                  onChange={(e) => setRenewalSubmissionDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Requested New Expiry</label>
                <input
                  type="date"
                  required
                  value={renewalRequestedExpiry}
                  onChange={(e) => setRenewalRequestedExpiry(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Notes</label>
              <textarea
                rows={2}
                value={renewalNotes}
                onChange={(e) => setRenewalNotes(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmittingRenewal(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Submit for Review
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REVIEW RENEWAL MODAL */}
      {reviewingRenewal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewRenewal}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Review Renewal ({reviewingRenewal.renewalCode})
            </h3>
            <div className="flex gap-3">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={reviewApproved}
                  onChange={() => setReviewApproved(true)}
                />
                <span>Approve & Extend Expiry</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={!reviewApproved}
                  onChange={() => setReviewApproved(false)}
                />
                <span>Reject Renewal</span>
              </label>
            </div>

            {reviewApproved ? (
              <>
                <div>
                  <label className="block font-semibold mb-1">Authoritative New Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={reviewNewExpiry}
                    onChange={(e) => setReviewNewExpiry(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Verification Notes</label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block font-semibold mb-1">Rejection Reason</label>
                <textarea
                  rows={3}
                  required
                  value={reviewRejectionReason}
                  onChange={(e) => setReviewRejectionReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewingRenewal(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white font-semibold cursor-pointer"
              >
                Confirm Decision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
