/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DocumentCategory,
  InsuranceClaimRecord,
  InsuranceClaimStatus,
  InsuranceClaimType,
  InsuranceDependentRelationship,
  InsuranceDirectoryStatus,
  InsurancePolicyType,
  InsurancePreAuthRecord,
  InsurancePreAuthStatus,
  InsuranceProfileVerificationStatus,
  InsuranceProviderDirectoryRecord,
  InsuranceProviderType,
  InsuranceSettlementMode,
  PatientInsuranceProfileRecord,
} from '../types/clinic';
import {
  INSURANCE_ACCOUNTING_SEPARATION_NOTICE,
  INSURANCE_CLAIM_TYPES,
  INSURANCE_DECISION_DISCLOSURE,
  INSURANCE_DEPENDENT_RELATIONSHIPS,
  INSURANCE_DIRECTORY_DISCLOSURE,
  INSURANCE_POLICY_TYPES,
  INSURANCE_SETTLEMENT_MODES,
  INSURANCE_VERIFICATION_DISCLOSURE,
  formatInsurancePaise,
  fromPaise,
  isInsuranceProfileExpired,
  isInsuranceProfileExpiringSoon,
  toPaise,
} from '../lib/insuranceClaims';
import { INSURANCE_DOCUMENT_CATEGORIES } from '../lib/patientDocuments';
import { resolveRecordBranchId } from '../lib/branchIsolation';
import { triggerCsvDownload } from '../lib/reportExporter';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  History,
  Info,
  Landmark,
  Layers,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';

type InsuranceTab = 'overview' | 'providers' | 'profiles' | 'preAuths' | 'claims' | 'audits';

function verificationStatusClass(status: InsuranceProfileVerificationStatus): string {
  switch (status) {
    case 'Verified':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Submitted':
    case 'Under Review':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    case 'Rejected':
    case 'Expired':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function preAuthStatusClass(status: InsurancePreAuthStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Partially Approved':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800';
    case 'Query Raised':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Submitted':
    case 'Under Review':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    case 'Rejected':
    case 'Expired':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function claimStatusClass(status: InsuranceClaimStatus): string {
  switch (status) {
    case 'Settled':
    case 'Closed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Approved':
    case 'Partially Approved':
    case 'Partially Settled':
      return 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800';
    case 'Query Raised':
    case 'Appealed':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Submitted':
    case 'Under Review':
    case 'Ready for Submission':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
    case 'Rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export const InsuranceClaimsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const {
    patients,
    invoices,
    branches,
    activeBranchId,
    canPerform,
    getClinicToday,
    formatDate,
    insuranceProviders,
    patientInsuranceProfiles,
    insurancePreAuths,
    insuranceClaims,
    insuranceSettlements,
    insuranceAudits,
    createInsuranceProvider,
    updateInsuranceProvider,
    createPatientInsuranceProfile,
    reviewPatientInsuranceProfile,
    uploadInsurancePrivateDocument,
    attachDocumentToInsuranceEntity,
    downloadPatientDocument,
    createInsurancePreAuth,
    updatePreAuthClinicalJustification,
    transitionInsurancePreAuth,
    raiseOrRespondInsuranceQuery,
    createInsuranceClaim,
    submitInsuranceClaim,
    recordInsuranceClaimDecision,
    appealInsuranceClaim,
    reconcileInsuranceSettlement,
    getInsuranceAnalyticsSummary,
    exportInsuranceClaimsZeroPiiCsv,
  } = useData();

  const role = currentUser?.role;
  const isAdmin = role === 'Admin';
  const isDoctor = role === 'Doctor';
  const isAccountantOrAdmin = role === 'Admin' || role === 'Accountant';
  const isCoordinatorStaff = role === 'Admin' || role === 'Accountant' || role === 'Receptionist';
  const isPharmacist = role === 'Pharmacist';

  const [activeTab, setActiveTab] = useState<InsuranceTab>('overview');
  const [branchFilter, setBranchFilter] = useState<string>(
    activeBranchId && activeBranchId !== 'all' ? activeBranchId : 'all'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Provider Directory Modal State
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<InsuranceProviderDirectoryRecord | null>(
    null
  );
  const [provName, setProvName] = useState('');
  const [provType, setProvType] = useState<InsuranceProviderType>('Combined Insurer & TPA');
  const [provTpa, setProvTpa] = useState('');
  const [provContactPerson, setProvContactPerson] = useState('');
  const [provContactPhone, setProvContactPhone] = useState('');
  const [provContactEmail, setProvContactEmail] = useState('');
  const [provDeskHours, setProvDeskHours] = useState('Mon-Sat, 9:00 AM - 6:00 PM');
  const [provClaimTypes, setProvClaimTypes] = useState<InsuranceClaimType[]>(['Cashless', 'Reimbursement']);
  const [provReqPolicy, setProvReqPolicy] = useState('Insurance Policy Document, Insurance Member Card');
  const [provReqPreAuth, setProvReqPreAuth] = useState('Pre-Authorization Document, Supporting Invoice / Clinical Report');
  const [provReqClaim, setProvReqClaim] = useState('Insurance Claim Form, Supporting Invoice / Clinical Report');
  const [provBranches, setProvBranches] = useState<string[]>(['all']);
  const [provStatus, setProvStatus] = useState<InsuranceDirectoryStatus>('Active');
  const [provNotes, setProvNotes] = useState('');
  const [provChangeSummary, setProvChangeSummary] = useState('');
  const [historyProvider, setHistoryProvider] = useState<InsuranceProviderDirectoryRecord | null>(
    null
  );

  // Patient Insurance Profile Modal State
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profPatientId, setProfPatientId] = useState('');
  const [profProviderId, setProfProviderId] = useState('');
  const [profPolicyNum, setProfPolicyNum] = useState('');
  const [profPolicyType, setProfPolicyType] = useState<InsurancePolicyType>('Family Floater');
  const [profStartDate, setProfStartDate] = useState(() => getClinicToday());
  const [profExpiryDate, setProfExpiryDate] = useState('2027-03-31');
  const [profCoverageRupees, setProfCoverageRupees] = useState('500000');
  const [profHolderName, setProfHolderName] = useState('');
  const [profRel, setProfRel] = useState<InsuranceDependentRelationship>('Self');
  const [profSubmitReview, setProfSubmitReview] = useState(true);

  const [reviewProfileTarget, setReviewProfileTarget] =
    useState<PatientInsuranceProfileRecord | null>(null);
  const [reviewProfileDecision, setReviewProfileDecision] = useState<
    'Under Review' | 'Verified' | 'Rejected' | 'Expired'
  >('Verified');
  const [reviewProfileReason, setReviewProfileReason] = useState('');

  // Private Document Upload Modal State
  const [docAttachTarget, setDocAttachTarget] = useState<{
    entityType: 'Profile' | 'PreAuth' | 'Claim';
    entityId: string;
    patientId: string;
    label: string;
  } | null>(null);
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Insurance Policy Document');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docNotes, setDocNotes] = useState('');

  // Pre-Auth Modals State
  const [preAuthModalOpen, setPreAuthModalOpen] = useState(false);
  const [paProfileId, setPaProfileId] = useState('');
  const [paEncounterType, setPaEncounterType] =
    useState<InsurancePreAuthRecord['encounterType']>('Procedure');
  const [paServiceSummary, setPaServiceSummary] = useState('');
  const [paEstimatedRupees, setPaEstimatedRupees] = useState('');
  const [paClinicalNote, setPaClinicalNote] = useState('');
  const [paSubmitImmediate, setPaSubmitImmediate] = useState(true);

  const [paDecisionTarget, setPaDecisionTarget] = useState<InsurancePreAuthRecord | null>(null);
  const [paNextStatus, setPaNextStatus] = useState<InsurancePreAuthStatus>('Approved');
  const [paAuthRupees, setPaAuthRupees] = useState('');
  const [paAuthRef, setPaAuthRef] = useState('');
  const [paValidStart, setPaValidStart] = useState(() => getClinicToday());
  const [paValidEnd, setPaValidEnd] = useState('');
  const [paDecisionReason, setPaDecisionReason] = useState('');

  const [paClinicalTarget, setPaClinicalTarget] = useState<InsurancePreAuthRecord | null>(null);
  const [paClinicalText, setPaClinicalText] = useState('');

  // Query Modal State (Shared for Pre-Auth & Claim)
  const [queryTarget, setQueryTarget] = useState<{
    entityType: 'PreAuth' | 'Claim';
    entityId: string;
    label: string;
    mode: 'raise' | 'respond';
    queryId?: string;
  } | null>(null);
  const [queryRef, setQueryRef] = useState('');
  const [queryMsg, setQueryMsg] = useState('');
  const [queryDocsStr, setQueryDocsStr] = useState('');

  // Claim Creation, Decision, Appeal & Settlement State
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [clmInvoiceId, setClmInvoiceId] = useState('');
  const [clmProfileId, setClmProfileId] = useState('');
  const [clmPreAuthId, setClmPreAuthId] = useState('');
  const [clmType, setClmType] = useState<InsuranceClaimType>('Cashless');
  const [clmReqRupees, setClmReqRupees] = useState('');
  const [clmNotes, setClmNotes] = useState('');
  const [clmSubmitImmediate, setClmSubmitImmediate] = useState(true);

  const [clmDecisionTarget, setClmDecisionTarget] = useState<InsuranceClaimRecord | null>(null);
  const [clmDecisionType, setClmDecisionType] = useState<
    'Under Review' | 'Approved' | 'Partially Approved' | 'Rejected' | 'Closed' | 'Cancelled'
  >('Approved');
  const [clmApprovedRupees, setClmApprovedRupees] = useState('');
  const [clmDeductionReason, setClmDeductionReason] = useState('');
  const [clmRejectionReason, setClmRejectionReason] = useState('');
  const [clmAppealUntil, setClmAppealUntil] = useState('');
  const [clmRefNumber, setClmRefNumber] = useState('');

  const [appealTarget, setAppealTarget] = useState<InsuranceClaimRecord | null>(null);
  const [appealReason, setAppealReason] = useState('');
  const [appealRupees, setAppealRupees] = useState('');

  const [settleTarget, setSettleTarget] = useState<InsuranceClaimRecord | null>(null);
  const [settleRef, setSettleRef] = useState('');
  const [settleDate, setSettleDate] = useState(() => getClinicToday());
  const [settleAmountRupees, setSettleAmountRupees] = useState('');
  const [settleTdsRupees, setSettleTdsRupees] = useState('0');
  const [settleMode, setSettleMode] = useState<InsuranceSettlementMode>('NEFT / RTGS');
  const [settleNotes, setSettleNotes] = useState('');

  const [detailClaim, setDetailClaim] = useState<InsuranceClaimRecord | null>(null);
  const [auditFilterType, setAuditFilterType] = useState<string>('all');

  if (isPharmacist || !canPerform('insuranceClaims', 'view')) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Access Restricted — Insurance, TPA &amp; Claims
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Your assigned role does not have permission to view patient insurance profiles, pre-authorizations, claims, or insurer settlements.
          </p>
        </div>
      </div>
    );
  }

  const todayIso = getClinicToday();

  const analytics = useMemo(
    () => getInsuranceAnalyticsSummary(branchFilter),
    [getInsuranceAnalyticsSummary, branchFilter]
  );

  const filteredProviders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return insuranceProviders.filter((p) => {
      if (
        branchFilter !== 'all' &&
        !p.applicableBranchIds.includes('all') &&
        !p.applicableBranchIds.includes(branchFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.providerCode.toLowerCase().includes(q) ||
        (p.tpaName || '').toLowerCase().includes(q)
      );
    });
  }, [insuranceProviders, branchFilter, searchTerm]);

  const filteredProfiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return patientInsuranceProfiles.filter((p) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(p.branchId) !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.patientName.toLowerCase().includes(q) ||
        p.patientCode.toLowerCase().includes(q) ||
        p.profileCode.toLowerCase().includes(q) ||
        p.providerName.toLowerCase().includes(q) ||
        p.policyReferenceMasked.toLowerCase().includes(q)
      );
    });
  }, [patientInsuranceProfiles, branchFilter, searchTerm]);

  const filteredPreAuths = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return insurancePreAuths.filter((pa) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(pa.branchId) !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        pa.preAuthNumber.toLowerCase().includes(q) ||
        pa.patientName.toLowerCase().includes(q) ||
        pa.providerName.toLowerCase().includes(q) ||
        pa.requestedServiceSummary.toLowerCase().includes(q)
      );
    });
  }, [insurancePreAuths, branchFilter, searchTerm]);

  const filteredClaims = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return insuranceClaims.filter((c) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(c.branchId) !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.claimNumber.toLowerCase().includes(q) ||
        c.invoiceNumber.toLowerCase().includes(q) ||
        c.patientName.toLowerCase().includes(q) ||
        c.providerName.toLowerCase().includes(q)
      );
    });
  }, [insuranceClaims, branchFilter, searchTerm]);

  const filteredSettlements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return insuranceSettlements.filter((s) => {
      if (branchFilter !== 'all' && resolveRecordBranchId(s.branchId) !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.settlementCode.toLowerCase().includes(q) ||
        s.claimNumber.toLowerCase().includes(q) ||
        s.settlementReference.toLowerCase().includes(q) ||
        s.patientName.toLowerCase().includes(q)
      );
    });
  }, [insuranceSettlements, branchFilter, searchTerm]);

  const eligibleInvoicesForClaims = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.status !== 'Cancelled' &&
          (branchFilter === 'all' || resolveRecordBranchId(inv.branchId) === branchFilter)
      ),
    [invoices, branchFilter]
  );

  const openProviderForm = (existing?: InsuranceProviderDirectoryRecord) => {
    if (existing) {
      setEditingProvider(existing);
      setProvName(existing.name);
      setProvType(existing.providerType);
      setProvTpa(existing.tpaName || '');
      setProvContactPerson(existing.contactPerson || '');
      setProvContactPhone(existing.contactPhone || '');
      setProvContactEmail(existing.contactEmail || '');
      setProvDeskHours(existing.supportDeskHours || '');
      setProvClaimTypes(existing.supportedClaimTypes);
      setProvReqPolicy(existing.requiredDocumentsPolicy.join(', '));
      setProvReqPreAuth(existing.requiredDocumentsPreAuth.join(', '));
      setProvReqClaim(existing.requiredDocumentsClaim.join(', '));
      setProvBranches(existing.applicableBranchIds);
      setProvStatus(existing.status);
      setProvNotes(existing.notes || '');
      setProvChangeSummary('');
    } else {
      setEditingProvider(null);
      setProvName('');
      setProvType('Combined Insurer & TPA');
      setProvTpa('');
      setProvContactPerson('');
      setProvContactPhone('');
      setProvContactEmail('');
      setProvDeskHours('Mon-Sat, 9:00 AM - 6:00 PM');
      setProvClaimTypes(['Cashless', 'Reimbursement']);
      setProvReqPolicy('Insurance Policy Document, Insurance Member Card');
      setProvReqPreAuth('Pre-Authorization Document, Supporting Invoice / Clinical Report');
      setProvReqClaim('Insurance Claim Form, Supporting Invoice / Clinical Report');
      setProvBranches(['all']);
      setProvStatus('Active');
      setProvNotes('');
      setProvChangeSummary('');
    }
    setProviderModalOpen(true);
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const splitList = (raw: string) =>
        raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      const payload = {
        name: provName.trim(),
        providerType: provType,
        tpaName: provTpa.trim() || undefined,
        contactPerson: provContactPerson.trim() || undefined,
        contactPhone: provContactPhone.trim() || undefined,
        contactEmail: provContactEmail.trim() || undefined,
        supportDeskHours: provDeskHours.trim() || undefined,
        supportedClaimTypes: provClaimTypes,
        requiredDocumentsPolicy: splitList(provReqPolicy),
        requiredDocumentsPreAuth: splitList(provReqPreAuth),
        requiredDocumentsClaim: splitList(provReqClaim),
        applicableBranchIds: provBranches.length > 0 ? provBranches : ['all'],
        notes: provNotes.trim() || undefined,
      };
      if (editingProvider) {
        await updateInsuranceProvider(
          editingProvider.id,
          { ...payload, status: provStatus },
          provChangeSummary.trim() || 'Updated insurer / TPA configuration'
        );
        setNotice({ type: 'ok', text: `Updated insurer directory entry ${editingProvider.providerCode}.` });
      } else {
        const created = await createInsuranceProvider(payload);
        setNotice({ type: 'ok', text: `Created insurer directory entry ${created.providerCode}.` });
      }
      setProviderModalOpen(false);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save insurer directory record.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await createPatientInsuranceProfile({
        patientId: profPatientId,
        providerId: profProviderId,
        policyNumber: profPolicyNum,
        policyType: profPolicyType,
        policyStartDate: profStartDate,
        policyExpiryDate: profExpiryDate,
        recordedCoverageLimitPaise: toPaise(Number(profCoverageRupees || 0)),
        policyholderName: profHolderName,
        dependentRelationship: profRel,
        submitForReview: profSubmitReview,
      });
      setNotice({
        type: 'ok',
        text: `Insurance profile ${created.profileCode} (${created.policyReferenceMasked}) created.`,
      });
      setProfileModalOpen(false);
      setProfPolicyNum('');
      setProfHolderName('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to create insurance profile.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewProfileTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await reviewPatientInsuranceProfile(
        reviewProfileTarget.id,
        reviewProfileDecision,
        reviewProfileReason
      );
      setNotice({
        type: 'ok',
        text: `${updated.profileCode} updated to ${updated.verificationStatus}.`,
      });
      setReviewProfileTarget(null);
      setReviewProfileReason('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to review insurance profile.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAttachPrivateDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docAttachTarget || !docFile || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const uploaded = await uploadInsurancePrivateDocument({
        patientId: docAttachTarget.patientId,
        category: docCategory,
        file: docFile,
        notes: docNotes,
      });
      await attachDocumentToInsuranceEntity({
        entityType: docAttachTarget.entityType,
        entityId: docAttachTarget.entityId,
        document: uploaded,
      });
      setNotice({
        type: 'ok',
        text: `Private document "${uploaded.sanitizedFilename}" encrypted/stored and linked to ${docAttachTarget.label}.`,
      });
      setDocAttachTarget(null);
      setDocFile(null);
      setDocNotes('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to upload or link private document.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadLinkedDoc = async (documentId: string, filename: string) => {
    setNotice(null);
    try {
      const res = await downloadPatientDocument(documentId);
      const blob = new Blob([new Uint8Array(res.bytes)], { type: res.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.record.sanitizedFilename || res.filename || filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Access denied or failed to download private document.' });
    }
  };

  const handleCreatePreAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await createInsurancePreAuth({
        insuranceProfileId: paProfileId,
        encounterType: paEncounterType,
        requestedServiceSummary: paServiceSummary,
        estimatedCostPaise: toPaise(Number(paEstimatedRupees || 0)),
        clinicalJustificationNote: paClinicalNote.trim() || undefined,
        submitImmediately: paSubmitImmediate,
      });
      setNotice({
        type: 'ok',
        text: `Pre-authorization ${created.preAuthNumber} (${created.status}) created.`,
      });
      setPreAuthModalOpen(false);
      setPaServiceSummary('');
      setPaEstimatedRupees('');
      setPaClinicalNote('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to create pre-authorization.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreAuthDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paDecisionTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await transitionInsurancePreAuth(paDecisionTarget.id, {
        nextStatus: paNextStatus,
        authorizedAmountPaise: paAuthRupees ? toPaise(Number(paAuthRupees)) : undefined,
        authorizationReferenceNumber: paAuthRef.trim() || undefined,
        validityStartDate: paValidStart || undefined,
        validityEndDate: paValidEnd || undefined,
        reason: paDecisionReason.trim() || undefined,
      });
      setNotice({
        type: 'ok',
        text: `${updated.preAuthNumber} status updated to ${updated.status}.`,
      });
      setPaDecisionTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update pre-authorization status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDoctorClinicalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paClinicalTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await updatePreAuthClinicalJustification(paClinicalTarget.id, paClinicalText);
      setNotice({
        type: 'ok',
        text: `Updated clinical supporting justification for ${updated.preAuthNumber}.`,
      });
      setPaClinicalTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save clinical justification.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await raiseOrRespondInsuranceQuery({
        entityType: queryTarget.entityType,
        entityId: queryTarget.entityId,
        mode: queryTarget.mode,
        queryId: queryTarget.queryId,
        queryReference: queryRef.trim() || undefined,
        message: queryMsg,
        requestedDocs: queryDocsStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setNotice({
        type: 'ok',
        text:
          queryTarget.mode === 'raise'
            ? `Recorded insurer query on ${queryTarget.label}.`
            : `Recorded response to insurer query on ${queryTarget.label}.`,
      });
      setQueryTarget(null);
      setQueryRef('');
      setQueryMsg('');
      setQueryDocsStr('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to update insurer query.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const created = await createInsuranceClaim({
        invoiceId: clmInvoiceId,
        insuranceProfileId: clmProfileId,
        preAuthId: clmPreAuthId || undefined,
        claimType: clmType,
        requestedAmountPaise: toPaise(Number(clmReqRupees || 0)),
        clinicalSupportNotes: clmNotes.trim() || undefined,
        submitImmediately: clmSubmitImmediate,
      });
      setNotice({
        type: 'ok',
        text: `Claim ${created.claimNumber} (${created.status}) created for Invoice #${created.invoiceNumber}.`,
      });
      setClaimModalOpen(false);
      setClmReqRupees('');
      setClmNotes('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to create insurance claim.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveClaimDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clmDecisionTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await recordInsuranceClaimDecision(clmDecisionTarget.id, {
        decision: clmDecisionType,
        approvedAmountPaise: clmApprovedRupees ? toPaise(Number(clmApprovedRupees)) : 0,
        deductionReason: clmDeductionReason.trim() || undefined,
        rejectionReason: clmRejectionReason.trim() || undefined,
        appealAllowedUntil: clmAppealUntil || undefined,
        claimReferenceNumber: clmRefNumber.trim() || undefined,
      });
      setNotice({
        type: 'ok',
        text: `${updated.claimNumber} decision recorded (${updated.status}). Finalized invoice amounts remain unchanged; settlement remittance still requires Accountant/Admin reconciliation.`,
      });
      setClmDecisionTarget(null);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to record claim decision.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await appealInsuranceClaim(appealTarget.id, {
        reason: appealReason,
        resubmittedAmountPaise: toPaise(Number(appealRupees || 0)),
      });
      setNotice({ type: 'ok', text: `Submitted appeal / resubmission for ${updated.claimNumber}.` });
      setAppealTarget(null);
      setAppealReason('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to submit appeal.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReconcileSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await reconcileInsuranceSettlement(settleTarget.id, {
        settlementReference: settleRef,
        settlementDate: settleDate,
        settlementAmountPaise: toPaise(Number(settleAmountRupees || 0)),
        tdsOrAdjustmentPaise: toPaise(Number(settleTdsRupees || 0)),
        settlementMode: settleMode,
        notes: settleNotes.trim() || undefined,
      });
      setNotice({
        type: 'ok',
        text: `Reconciled remittance ${res.settlement.settlementCode} (${formatInsurancePaise(res.settlement.settlementAmountPaise)}) for ${res.claim.claimNumber}.`,
      });
      setSettleTarget(null);
      setSettleRef('');
      setSettleNotes('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to reconcile settlement remittance.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportZeroPiiCsv = async () => {
    setNotice(null);
    try {
      const csv = await exportInsuranceClaimsZeroPiiCsv(branchFilter);
      triggerCsvDownload(csv, `insurance-claims-zero-pii-${todayIso}.csv`);
      setNotice({ type: 'ok', text: 'Zero-PII insurance claims summary CSV exported.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Export failed.' });
    }
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{t.insuranceClaims.title}</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {t.insuranceClaims.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter by clinic branch"
            className="px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Accessible Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          {canPerform('insuranceClaims', 'export') && (
            <button
              type="button"
              onClick={handleExportZeroPiiCsv}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.insuranceClaims.exportCsvBtn}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openProviderForm()}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.insuranceClaims.newProviderBtn}</span>
            </button>
          )}
          {isCoordinatorStaff && (
            <button
              type="button"
              onClick={() => {
                setProfPatientId(patients[0]?.id || '');
                setProfProviderId(insuranceProviders[0]?.id || '');
                setProfHolderName(patients[0]?.name || '');
                setProfileModalOpen(true);
              }}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.insuranceClaims.newProfileBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Clinic Disclosures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong className="text-slate-900 dark:text-white">Directory &amp; Eligibility Disclosure:</strong>{' '}
            {t.insuranceClaims.directoryDisclosureBanner}
          </div>
        </div>
        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2.5">
          <Landmark className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Accounting Separation:</strong> {INSURANCE_ACCOUNTING_SEPARATION_NOTICE}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'overview', label: t.insuranceClaims.overviewTab, show: true },
              { id: 'providers', label: t.insuranceClaims.providersTab, show: true },
              { id: 'profiles', label: t.insuranceClaims.profilesTab, show: true },
              { id: 'preAuths', label: t.insuranceClaims.preAuthsTab, show: true },
              { id: 'claims', label: t.insuranceClaims.claimsTab, show: true },
              { id: 'audits', label: t.insuranceClaims.auditsTab, show: isAccountantOrAdmin },
            ] as const
          )
            .filter((tab) => tab.show)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
        </div>
        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search patient, claim, invoice, insurer..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
        </div>
      </div>

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Active Insurers &amp; TPAs
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {analytics.activeProviders}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {analytics.totalProviders} total
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Clinic-maintained directory entries
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Patient Insurance Profiles
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {analytics.verifiedProfiles} Verified
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.pendingProfileVerifications} pending review · {analytics.expiringProfilesCount} expiring soon · {analytics.expiredProfilesCount} expired
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Pre-Authorizations &amp; Queries
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {analytics.totalPreAuths} Pre-Auths
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.preAuthStatusCounts.Approved + analytics.preAuthStatusCounts['Partially Approved']} approved · {analytics.openInsurerQueriesCount} open insurer queries
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Claimed vs Approved Amount
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatInsurancePaise(analytics.totalApprovedPaise)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Submitted: {formatInsurancePaise(analytics.totalSubmittedPaise)} · Deducted: {formatInsurancePaise(analytics.totalDeductedPaise)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Reconciled Settlement vs Pending Receivable
              </div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                {formatInsurancePaise(analytics.totalSettledPaise)}
              </div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                Pending Bank Settlement Receivable: {formatInsurancePaise(analytics.totalPendingSettlementReceivablePaise)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Estimated Patient Payable Balance
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {formatInsurancePaise(analytics.totalPatientPayablePaise)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {analytics.rejectedOrAppealedClaimsCount} rejected or appealed claims
              </div>
            </div>
          </div>

          {/* Branch Breakdown & Insurer Breakdown Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-bold text-xs text-slate-900 dark:text-white">
                Branch-Wise Claims Summary
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Branch</th>
                      <th className="px-4 py-2.5 text-right">Claims</th>
                      <th className="px-4 py-2.5 text-right">Approved</th>
                      <th className="px-4 py-2.5 text-right">Settled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.branchBreakdown.map((b) => (
                      <tr key={b.branchId}>
                        <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                          {branches.find((br) => br.id === b.branchId)?.name || b.branchId}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{b.claimsCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatInsurancePaise(b.approvedPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatInsurancePaise(b.settledPaise)}
                        </td>
                      </tr>
                    ))}
                    {analytics.branchBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                          {t.insuranceClaims.noRecordsFound}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-bold text-xs text-slate-900 dark:text-white">
                Insurer / TPA Performance Breakdown
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Provider</th>
                      <th className="px-4 py-2.5 text-right">Claims</th>
                      <th className="px-4 py-2.5 text-right">Approved</th>
                      <th className="px-4 py-2.5 text-right">Settled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {analytics.providerBreakdown.map((p) => (
                      <tr key={p.providerId}>
                        <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                          {p.providerName}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{p.claimsCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatInsurancePaise(p.approvedPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatInsurancePaise(p.settledPaise)}
                        </td>
                      </tr>
                    ))}
                    {analytics.providerBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                          {t.insuranceClaims.noRecordsFound}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INSURER & TPA DIRECTORY */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredProviders.map((prov) => (
              <div
                key={prov.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {prov.providerCode} · v{prov.version} · {prov.providerType}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                      {prov.name}
                    </h3>
                    {prov.tpaName && (
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        TPA: {prov.tpaName}
                      </div>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                      prov.status === 'Active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                    }`}
                  >
                    {prov.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase">Supported Claims</div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {prov.supportedClaimTypes.join(', ')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase">Branches</div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {prov.applicableBranchIds.includes('all')
                        ? 'All Branches'
                        : prov.applicableBranchIds.join(', ')}
                    </div>
                  </div>
                  {prov.contactPhone && (
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Desk Phone</div>
                      <div className="font-mono text-slate-700 dark:text-slate-300">
                        {prov.contactPhone}
                      </div>
                    </div>
                  )}
                  {prov.supportDeskHours && (
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Hours</div>
                      <div className="text-slate-700 dark:text-slate-300">{prov.supportDeskHours}</div>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                  <div>
                    <strong>Policy Docs:</strong> {prov.requiredDocumentsPolicy.join(', ') || '—'}
                  </div>
                  <div>
                    <strong>Pre-Auth Docs:</strong> {prov.requiredDocumentsPreAuth.join(', ') || '—'}
                  </div>
                  <div>
                    <strong>Claim Docs:</strong> {prov.requiredDocumentsClaim.join(', ') || '—'}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setHistoryProvider(prov)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>History ({prov.configHistory.length})</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openProviderForm(prov)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {filteredProviders.length === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              {t.insuranceClaims.noRecordsFound}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PATIENT INSURANCE PROFILES */}
      {activeTab === 'profiles' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{INSURANCE_VERIFICATION_DISCLOSURE}</span>
          </div>

          <div className="space-y-3">
            {filteredProfiles.map((prof) => {
              const expired = isInsuranceProfileExpired(prof, todayIso);
              const expiringSoon = isInsuranceProfileExpiringSoon(prof, todayIso, 30);
              return (
                <div
                  key={prof.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                          {prof.profileCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${verificationStatusClass(
                            expired && prof.verificationStatus === 'Verified'
                              ? 'Expired'
                              : prof.verificationStatus
                          )}`}
                        >
                          {expired && prof.verificationStatus === 'Verified'
                            ? 'Expired'
                            : prof.verificationStatus}
                        </span>
                        {expiringSoon && (
                          <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                            Expiring &lt;30d
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {prof.patientName} ({prof.patientCode}) — {prof.providerName}
                      </h3>
                      <div className="text-xs text-slate-500">
                        Policy Ref: <span className="font-mono">{prof.policyReferenceMasked}</span> ·{' '}
                        {prof.policyType} · Holder: {prof.policyholderName} ({prof.dependentRelationship})
                      </div>
                    </div>

                    <div className="text-left sm:text-right text-xs">
                      <div className="text-slate-500">Recorded Coverage Limit</div>
                      <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatInsurancePaise(prof.recordedCoverageLimitPaise)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Valid: {formatDate(prof.policyStartDate)} to {formatDate(prof.policyExpiryDate)}
                      </div>
                    </div>
                  </div>

                  {prof.verificationReason && (
                    <div className="text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300">
                      <strong>Verification Note ({prof.verifiedByName || 'Reviewer'}):</strong>{' '}
                      {prof.verificationReason}
                    </div>
                  )}

                  {/* Linked Private Documents */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500 font-semibold">Private Docs:</span>
                    {prof.documentRefs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleDownloadLinkedDoc(d.documentId, d.sanitizedFilename)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-teal-600" />
                        <span>{d.category}: {d.sanitizedFilename}</span>
                        <Download className="w-3 h-3 text-slate-400" />
                      </button>
                    ))}
                    {prof.documentRefs.length === 0 && (
                      <span className="text-slate-400">No private policy documents uploaded yet.</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {isCoordinatorStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setDocCategory('Insurance Policy Document');
                          setDocAttachTarget({
                            entityType: 'Profile',
                            entityId: prof.id,
                            patientId: prof.patientId,
                            label: prof.profileCode,
                          });
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Private Doc</span>
                      </button>
                    )}
                    {isAccountantOrAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewProfileTarget(prof);
                          setReviewProfileDecision('Verified');
                          setReviewProfileReason('');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1 cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Verify / Review</span>
                      </button>
                    )}
                    {isCoordinatorStaff &&
                      prof.verificationStatus === 'Verified' &&
                      !expired && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaProfileId(prof.id);
                            setPreAuthModalOpen(true);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Pre-Auth</span>
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
            {filteredProfiles.length === 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                {t.insuranceClaims.noRecordsFound}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PRE-AUTHORIZATIONS */}
      {activeTab === 'preAuths' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {INSURANCE_DECISION_DISCLOSURE}
            </div>
            {isCoordinatorStaff && (
              <button
                type="button"
                onClick={() => {
                  const firstVerified = patientInsuranceProfiles.find(
                    (p) => p.verificationStatus === 'Verified'
                  );
                  setPaProfileId(firstVerified?.id || '');
                  setPreAuthModalOpen(true);
                }}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.insuranceClaims.newPreAuthBtn}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {filteredPreAuths.map((pa) => (
              <div
                key={pa.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                        {pa.preAuthNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${preAuthStatusClass(
                          pa.status
                        )}`}
                      >
                        {pa.status}
                      </span>
                      <span className="text-[11px] text-slate-500">{pa.encounterType}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                      {pa.patientName} ({pa.patientCode}) — {pa.requestedServiceSummary}
                    </h3>
                    <div className="text-xs text-slate-500">
                      {pa.providerName} {pa.tpaName ? `(${pa.tpaName})` : ''} · Profile {pa.profileCode}
                      {pa.authorizationReferenceNumber && (
                        <> · Auth Ref: <span className="font-mono">{pa.authorizationReferenceNumber}</span></>
                      )}
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs tabular-nums">
                    <div className="text-slate-500">
                      Estimated: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatInsurancePaise(pa.estimatedCostPaise)}</span>
                    </div>
                    <div className="text-base font-bold text-teal-700 dark:text-teal-400">
                      Authorized: {formatInsurancePaise(pa.authorizedAmountPaise)}
                    </div>
                    {pa.validityEndDate && (
                      <div className="text-[11px] text-slate-500">
                        Valid until {formatDate(pa.validityEndDate)}
                      </div>
                    )}
                  </div>
                </div>

                {pa.clinicalJustificationNote && (
                  <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200">
                    <strong>Doctor Clinical Justification ({pa.clinicalSupportingUpdatedByName || 'Physician'}):</strong>{' '}
                    {pa.clinicalJustificationNote}
                  </div>
                )}

                {pa.queries.length > 0 && (
                  <div className="space-y-1.5">
                    {pa.queries.map((q) => (
                      <div
                        key={q.id}
                        className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-amber-900 dark:text-amber-200">
                            Insurer Query {q.queryReference ? `(${q.queryReference})` : ''} · {q.status}
                          </span>
                          {q.status === 'Open' && (
                            <button
                              type="button"
                              onClick={() =>
                                setQueryTarget({
                                  entityType: 'PreAuth',
                                  entityId: pa.id,
                                  label: pa.preAuthNumber,
                                  mode: 'respond',
                                  queryId: q.id,
                                })
                              }
                              className="px-2 py-0.5 rounded bg-amber-600 text-white font-semibold cursor-pointer"
                            >
                              Record Response
                            </button>
                          )}
                        </div>
                        <div className="text-slate-800 dark:text-slate-200">{q.queryMessage}</div>
                        {q.responseMessage && (
                          <div className="text-emerald-800 dark:text-emerald-300">
                            <strong>Response ({q.respondedByName}):</strong> {q.responseMessage}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {pa.supportingDocRefs.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {pa.supportingDocRefs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => handleDownloadLinkedDoc(d.documentId, d.sanitizedFilename)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-teal-600" />
                        <span>{d.sanitizedFilename}</span>
                        <Download className="w-3 h-3 text-slate-400" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setDocCategory(isDoctor ? 'Supporting Invoice / Clinical Report' : 'Pre-Authorization Document');
                      setDocAttachTarget({
                        entityType: 'PreAuth',
                        entityId: pa.id,
                        patientId: pa.patientId,
                        label: pa.preAuthNumber,
                      });
                    }}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Supporting Doc</span>
                  </button>
                  {isDoctor && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaClinicalTarget(pa);
                        setPaClinicalText(pa.clinicalJustificationNote || '');
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Clinical Justification</span>
                    </button>
                  )}
                  {isCoordinatorStaff && (
                    <button
                      type="button"
                      onClick={() =>
                        setQueryTarget({
                          entityType: 'PreAuth',
                          entityId: pa.id,
                          label: pa.preAuthNumber,
                          mode: 'raise',
                        })
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Log Insurer Query</span>
                    </button>
                  )}
                  {(isAccountantOrAdmin || (role === 'Receptionist' && pa.status === 'Draft')) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaDecisionTarget(pa);
                        setPaNextStatus(
                          isAccountantOrAdmin
                            ? 'Approved'
                            : 'Submitted'
                        );
                        setPaAuthRupees(String(fromPaise(pa.estimatedCostPaise)));
                        setPaAuthRef(pa.authorizationReferenceNumber || '');
                        setPaValidStart(pa.validityStartDate || todayIso);
                        setPaValidEnd(pa.validityEndDate || '');
                        setPaDecisionReason('');
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isAccountantOrAdmin ? 'Record Decision / Status' : 'Submit / Update Status'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filteredPreAuths.length === 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                {t.insuranceClaims.noRecordsFound}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CASHLESS & REIMBURSEMENT CLAIMS + SETTLEMENT RECONCILIATION */}
      {activeTab === 'claims' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              {INSURANCE_ACCOUNTING_SEPARATION_NOTICE}
            </div>
            {isCoordinatorStaff && (
              <button
                type="button"
                onClick={() => {
                  const firstInv = eligibleInvoicesForClaims[0];
                  setClmInvoiceId(firstInv?.id || '');
                  const firstProf = patientInsuranceProfiles.find(
                    (p) => p.verificationStatus === 'Verified'
                  );
                  setClmProfileId(firstProf?.id || '');
                  setClmReqRupees(firstInv ? String(firstInv.grandTotal || 0) : '');
                  setClaimModalOpen(true);
                }}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.insuranceClaims.newClaimBtn}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {filteredClaims.map((clm) => {
              const remainingReceivable = Math.max(0, clm.approvedAmountPaise - clm.settledAmountPaise);
              return (
                <div
                  key={clm.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {clm.claimNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${claimStatusClass(
                            clm.status
                          )}`}
                        >
                          {clm.status}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                          {clm.claimType}
                        </span>
                        {clm.settlementReconciled ? (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Remittance Reconciled
                          </span>
                        ) : clm.approvedAmountPaise > 0 ? (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            Approved — Pending Bank Remittance
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {clm.patientName} ({clm.patientCode}) — Invoice #{clm.invoiceNumber}
                      </h3>
                      <div className="text-xs text-slate-500">
                        {clm.providerName} {clm.tpaName ? `(${clm.tpaName})` : ''} · Profile {clm.profileCode}
                        {clm.preAuthNumber ? ` · Pre-Auth ${clm.preAuthNumber}` : ''}
                        {clm.claimReferenceNumber ? ` · Insurer Ref: ${clm.claimReferenceNumber}` : ''}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg">
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Invoice Total</div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {formatInsurancePaise(clm.invoiceGrandTotalPaise)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Requested / Appr</div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {formatInsurancePaise(clm.requestedAmountPaise)} /{' '}
                          <span className="text-teal-700 dark:text-teal-400">
                            {formatInsurancePaise(clm.approvedAmountPaise)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Settled / Due</div>
                        <div className="font-bold text-emerald-700 dark:text-emerald-400">
                          {formatInsurancePaise(clm.settledAmountPaise)}{' '}
                          <span className="text-slate-500 font-normal">
                            (Rem: {formatInsurancePaise(remainingReceivable)})
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Est. Patient Balance</div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {formatInsurancePaise(clm.patientPayablePaise)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {clm.deductionReason && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>Deduction Note:</strong> {clm.deductionReason} (Deducted:{' '}
                      {formatInsurancePaise(clm.deductedAmountPaise)})
                    </div>
                  )}

                  {clm.queries.length > 0 && (
                    <div className="space-y-1.5">
                      {clm.queries.map((q) => (
                        <div
                          key={q.id}
                          className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-900 dark:text-amber-200">
                              Insurer Claim Query · {q.status}
                            </span>
                            {q.status === 'Open' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQueryTarget({
                                    entityType: 'Claim',
                                    entityId: clm.id,
                                    label: clm.claimNumber,
                                    mode: 'respond',
                                    queryId: q.id,
                                  })
                                }
                                className="px-2 py-0.5 rounded bg-amber-600 text-white font-semibold cursor-pointer"
                              >
                                Record Response
                              </button>
                            )}
                          </div>
                          <div>{q.queryMessage}</div>
                          {q.responseMessage && (
                            <div className="text-emerald-800 dark:text-emerald-300">
                              <strong>Response ({q.respondedByName}):</strong> {q.responseMessage}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {clm.supportingDocRefs.length > 0 && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      {clm.supportingDocRefs.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleDownloadLinkedDoc(d.documentId, d.sanitizedFilename)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-teal-600" />
                          <span>{d.sanitizedFilename}</span>
                          <Download className="w-3 h-3 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setDetailClaim(clm)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Timeline ({clm.statusHistory.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDocCategory(isDoctor ? 'Supporting Invoice / Clinical Report' : 'Insurance Claim Form');
                        setDocAttachTarget({
                          entityType: 'Claim',
                          entityId: clm.id,
                          patientId: clm.patientId,
                          label: clm.claimNumber,
                        });
                      }}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Attach Doc</span>
                    </button>
                    {isCoordinatorStaff &&
                      (clm.status === 'Draft' || clm.status === 'Ready for Submission') && (
                        <button
                          type="button"
                          onClick={() => submitInsuranceClaim(clm.id)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white cursor-pointer"
                        >
                          Submit Claim
                        </button>
                      )}
                    {isCoordinatorStaff && (
                      <button
                        type="button"
                        onClick={() =>
                          setQueryTarget({
                            entityType: 'Claim',
                            entityId: clm.id,
                            label: clm.claimNumber,
                            mode: 'raise',
                          })
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Log Query</span>
                      </button>
                    )}
                    {isCoordinatorStaff &&
                      (clm.status === 'Rejected' || clm.status === 'Partially Approved') && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppealTarget(clm);
                            setAppealRupees(String(fromPaise(clm.requestedAmountPaise)));
                            setAppealReason('');
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 text-amber-800 dark:text-amber-300 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Appeal / Resubmit</span>
                        </button>
                      )}
                    {isAccountantOrAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setClmDecisionTarget(clm);
                          setClmDecisionType('Approved');
                          setClmApprovedRupees(String(fromPaise(clm.submittedAmountPaise || clm.requestedAmountPaise)));
                          setClmDeductionReason('');
                          setClmRejectionReason('');
                          setClmRefNumber(clm.claimReferenceNumber || '');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer"
                      >
                        Record Decision
                      </button>
                    )}
                    {isAccountantOrAdmin &&
                      (clm.status === 'Approved' ||
                        clm.status === 'Partially Approved' ||
                        clm.status === 'Partially Settled') &&
                      remainingReceivable > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettleTarget(clm);
                            setSettleAmountRupees(String(fromPaise(remainingReceivable)));
                            setSettleTdsRupees('0');
                            setSettleDate(todayIso);
                            setSettleRef('');
                            setSettleNotes('');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Landmark className="w-3.5 h-3.5" />
                          <span>{t.insuranceClaims.reconcileSettlementBtn}</span>
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
            {filteredClaims.length === 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                {t.insuranceClaims.noRecordsFound}
              </div>
            )}
          </div>

          {/* Reconciled Settlement Ledger */}
          {!isDoctor && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Reconciled Insurer Settlement Remittances (Separate from Counter Cash Collections)
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {filteredSettlements.length} entries
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Settlement</th>
                      <th className="px-4 py-2.5">Claim / Invoice</th>
                      <th className="px-4 py-2.5">Reference &amp; Mode</th>
                      <th className="px-4 py-2.5 text-right">Settled</th>
                      <th className="px-4 py-2.5 text-right">TDS / Adj</th>
                      <th className="px-4 py-2.5 text-right">Net Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredSettlements.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-bold">{s.settlementCode}</div>
                          <div className="text-[11px] text-slate-500">{formatDate(s.settlementDate)}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold">{s.claimNumber}</div>
                          <div className="text-[11px] text-slate-500">Inv #{s.invoiceNumber} · {s.patientName}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-mono">{s.settlementReference}</div>
                          <div className="text-[11px] text-slate-500">{s.settlementMode} · By {s.reconciledByName}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatInsurancePaise(s.settlementAmountPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatInsurancePaise(s.tdsOrAdjustmentPaise)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatInsurancePaise(s.netReceivedPaise)}
                        </td>
                      </tr>
                    ))}
                    {filteredSettlements.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          No reconciled insurer remittance entries recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: AUDIT TRAIL (ADMIN / ACCOUNTANT ONLY) */}
      {activeTab === 'audits' && isAccountantOrAdmin && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Privacy-Safe Immutable Insurance Audit Log
            </span>
            <select
              value={auditFilterType}
              onChange={(e) => setAuditFilterType(e.target.value)}
              className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Entities</option>
              <option value="Provider">Provider</option>
              <option value="Profile">Profile</option>
              <option value="PreAuth">PreAuth</option>
              <option value="Claim">Claim</option>
              <option value="Settlement">Settlement</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Ref &amp; Entity</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {insuranceAudits
                  .filter((a) => auditFilterType === 'all' || a.entityType === auditFilterType)
                  .slice(0, 100)
                  .map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2 font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {a.timestamp.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="px-4 py-2 font-mono font-semibold">
                        {a.referenceCode} ({a.entityType})
                      </td>
                      <td className="px-4 py-2 font-semibold">{a.action}</td>
                      <td className="px-4 py-2">
                        {a.actorName} ({a.actorRole})
                      </td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{a.details}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT INSURER OR TPA (ADMIN ONLY) */}
      {providerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 text-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingProvider ? `Edit ${editingProvider.providerCode}` : 'Add Insurer / TPA'}
              </h3>
              <button type="button" onClick={() => setProviderModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveProvider} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Provider Name *</label>
                  <input
                    required
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Type *</label>
                  <select
                    value={provType}
                    onChange={(e) => setProvType(e.target.value as InsuranceProviderType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Combined Insurer & TPA">Combined Insurer &amp; TPA</option>
                    <option value="Insurer">Insurer</option>
                    <option value="TPA">TPA</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">TPA Name</label>
                  <input
                    value={provTpa}
                    onChange={(e) => setProvTpa(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Contact Phone</label>
                  <input
                    value={provContactPhone}
                    onChange={(e) => setProvContactPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <span className="font-semibold">Supported Claims:</span>
                {INSURANCE_CLAIM_TYPES.map((ct) => (
                  <label key={ct} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={provClaimTypes.includes(ct)}
                      onChange={(e) =>
                        setProvClaimTypes((prev) =>
                          e.target.checked ? [...prev, ct] : prev.filter((x) => x !== ct)
                        )
                      }
                    />
                    <span>{ct}</span>
                  </label>
                ))}
              </div>
              <div>
                <label className="block font-semibold mb-1">Required Policy Docs (comma-separated)</label>
                <input
                  value={provReqPolicy}
                  onChange={(e) => setProvReqPolicy(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Required Claim Docs (comma-separated)</label>
                <input
                  value={provReqClaim}
                  onChange={(e) => setProvReqClaim(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {editingProvider && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Status</label>
                    <select
                      value={provStatus}
                      onChange={(e) => setProvStatus(e.target.value as InsuranceDirectoryStatus)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Change Summary *</label>
                    <input
                      required
                      value={provChangeSummary}
                      onChange={(e) => setProvChangeSummary(e.target.value)}
                      placeholder="Reason for directory revision"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProviderModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Insurer / TPA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PROVIDER VERSION HISTORY */}
      {historyProvider && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {historyProvider.providerCode} — Configuration History
              </h3>
              <button type="button" onClick={() => setHistoryProvider(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {historyProvider.configHistory.map((h) => (
                <div
                  key={h.version}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1"
                >
                  <div className="flex justify-between font-bold">
                    <span>Version {h.version} ({h.status})</span>
                    <span className="font-mono text-[11px]">{h.updatedAt.slice(0, 10)}</span>
                  </div>
                  <div>{h.summaryOfChanges}</div>
                  <div className="text-[11px] text-slate-500">By {h.updatedByName}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE PATIENT INSURANCE PROFILE */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 text-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.insuranceClaims.newProfileBtn}
              </h3>
              <button type="button" onClick={() => setProfileModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateProfile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select
                    required
                    value={profPatientId}
                    onChange={(e) => {
                      const pat = patients.find((p) => p.id === e.target.value);
                      setProfPatientId(e.target.value);
                      if (pat) setProfHolderName(pat.name);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Patient...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.patientId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Insurer / TPA *</label>
                  <select
                    required
                    value={profProviderId}
                    onChange={(e) => setProfProviderId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Insurer...</option>
                    {insuranceProviders
                      .filter((p) => p.status === 'Active')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Policy / Member Ref *</label>
                  <input
                    required
                    value={profPolicyNum}
                    onChange={(e) => setProfPolicyNum(e.target.value)}
                    placeholder="e.g. POL-2026-4821"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Policy Type *</label>
                  <select
                    value={profPolicyType}
                    onChange={(e) => setProfPolicyType(e.target.value as InsurancePolicyType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {INSURANCE_POLICY_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={profStartDate}
                    onChange={(e) => setProfStartDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={profExpiryDate}
                    onChange={(e) => setProfExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Recorded Coverage Limit (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={profCoverageRupees}
                    onChange={(e) => setProfCoverageRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Relationship *</label>
                  <select
                    value={profRel}
                    onChange={(e) => setProfRel(e.target.value as InsuranceDependentRelationship)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {INSURANCE_DEPENDENT_RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Policyholder Name *</label>
                <input
                  required
                  value={profHolderName}
                  onChange={(e) => setProfHolderName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profSubmitReview}
                  onChange={(e) => setProfSubmitReview(e.target.checked)}
                />
                <span>Submit immediately for clinic document verification</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Create Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY / REJECT INSURANCE PROFILE (ACCOUNTANT / ADMIN ONLY) */}
      {reviewProfileTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Verify Clinic Insurance Documents — {reviewProfileTarget.profileCode}
              </h3>
              <button type="button" onClick={() => setReviewProfileTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="text-[11px] text-slate-500">{INSURANCE_VERIFICATION_DISCLOSURE}</div>
            <form onSubmit={handleReviewProfile} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Verification Status *</label>
                <select
                  value={reviewProfileDecision}
                  onChange={(e) =>
                    setReviewProfileDecision(
                      e.target.value as 'Under Review' | 'Verified' | 'Rejected' | 'Expired'
                    )
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Under Review">Under Review</option>
                  <option value="Verified">Verified (Clinic Document Check)</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reason / Reviewer Note *</label>
                <textarea
                  rows={3}
                  required
                  value={reviewProfileReason}
                  onChange={(e) => setReviewProfileReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewProfileTarget(null)}
                  className="px-4 py-2 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRIVATE DOCUMENT UPLOAD */}
      {docAttachTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Upload Private Insurance Document — {docAttachTarget.label}
              </h3>
              <button type="button" onClick={() => setDocAttachTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="text-[11px] text-slate-500">
              Stored via private patient document storage with SHA-256 verification and strict role access controls (no public URLs). Max 10MB (PDF, PNG, JPEG, WEBP).
            </div>
            <form onSubmit={handleAttachPrivateDocument} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Document Category *</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {INSURANCE_DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Select File *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="w-full text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Notes</label>
                <input
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocAttachTarget(null)}
                  className="px-4 py-2 rounded-lg text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !docFile}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Upload &amp; Link Privately
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE PRE-AUTHORIZATION */}
      {preAuthModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.insuranceClaims.newPreAuthBtn}
              </h3>
              <button type="button" onClick={() => setPreAuthModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreatePreAuth} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Verified Insurance Profile *</label>
                  <select
                    required
                    value={paProfileId}
                    onChange={(e) => setPaProfileId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Profile...</option>
                    {patientInsuranceProfiles
                      .filter((p) => p.verificationStatus === 'Verified')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.patientName} — {p.profileCode} ({p.policyReferenceMasked})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Encounter Type *</label>
                  <select
                    value={paEncounterType}
                    onChange={(e) =>
                      setPaEncounterType(e.target.value as InsurancePreAuthRecord['encounterType'])
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Procedure">Procedure</option>
                    <option value="Consultation">Consultation</option>
                    <option value="Diagnostic / Imaging">Diagnostic / Imaging</option>
                    <option value="Admission">Admission</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Planned Service / Procedure Summary *</label>
                <input
                  required
                  value={paServiceSummary}
                  onChange={(e) => setPaServiceSummary(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Estimated Cost (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={paEstimatedRupees}
                  onChange={(e) => setPaEstimatedRupees(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                />
              </div>
              {isDoctor && (
                <div>
                  <label className="block font-semibold mb-1">Clinical Justification Note</label>
                  <textarea
                    rows={2}
                    value={paClinicalNote}
                    onChange={(e) => setPaClinicalNote(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={paSubmitImmediate}
                  onChange={(e) => setPaSubmitImmediate(e.target.checked)}
                />
                <span>Submit pre-authorization immediately</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPreAuthModalOpen(false)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                  Create Pre-Auth
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRE-AUTH DECISION / STATUS */}
      {paDecisionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Pre-Auth {paDecisionTarget.preAuthNumber}
              </h3>
              <button type="button" onClick={() => setPaDecisionTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSavePreAuthDecision} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Next Status *</label>
                <select
                  value={paNextStatus}
                  onChange={(e) => setPaNextStatus(e.target.value as InsurancePreAuthStatus)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  {isAccountantOrAdmin && (
                    <>
                      <option value="Approved">Approved (Insurer Decision)</option>
                      <option value="Partially Approved">Partially Approved (Insurer Decision)</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Expired">Expired</option>
                    </>
                  )}
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              {(paNextStatus === 'Approved' || paNextStatus === 'Partially Approved') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Authorized Amount (₹) *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={paAuthRupees}
                        onChange={(e) => setPaAuthRupees(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Insurer Auth Ref *</label>
                      <input
                        required
                        value={paAuthRef}
                        onChange={(e) => setPaAuthRef(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Valid From</label>
                      <input
                        type="date"
                        value={paValidStart}
                        onChange={(e) => setPaValidStart(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Valid Until</label>
                      <input
                        type="date"
                        value={paValidEnd}
                        onChange={(e) => setPaValidEnd(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className="block font-semibold mb-1">Decision / Status Reason</label>
                <textarea
                  rows={2}
                  value={paDecisionReason}
                  onChange={(e) => setPaDecisionReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPaDecisionTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                  Save Pre-Auth Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DOCTOR CLINICAL JUSTIFICATION */}
      {paClinicalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Doctor Clinical Justification — {paClinicalTarget.preAuthNumber}
              </h3>
              <button type="button" onClick={() => setPaClinicalTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveDoctorClinicalNote} className="space-y-3">
              <textarea
                rows={4}
                required
                value={paClinicalText}
                onChange={(e) => setPaClinicalText(e.target.value)}
                placeholder="Document medical necessity and clinical justification for insurer pre-auth..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPaClinicalTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer">
                  Save Clinical Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INSURER QUERY LOG / RESPONSE */}
      {queryTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {queryTarget.mode === 'raise'
                  ? `Log Insurer Query — ${queryTarget.label}`
                  : `Respond to Insurer Query — ${queryTarget.label}`}
              </h3>
              <button type="button" onClick={() => setQueryTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveQuery} className="space-y-3">
              {queryTarget.mode === 'raise' && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Insurer Query Ref</label>
                    <input
                      value={queryRef}
                      onChange={(e) => setQueryRef(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Requested Documents (comma-separated)</label>
                    <input
                      value={queryDocsStr}
                      onChange={(e) => setQueryDocsStr(e.target.value)}
                      placeholder="e.g. Lab Report, Discharge Summary"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block font-semibold mb-1">
                  {queryTarget.mode === 'raise' ? 'Query Details *' : 'Clarification Response *'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={queryMsg}
                  onChange={(e) => setQueryMsg(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setQueryTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE CLAIM */}
      {claimModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t.insuranceClaims.newClaimBtn}
              </h3>
              <button type="button" onClick={() => setClaimModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateClaim} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Finalized Active Invoice *</label>
                <select
                  required
                  value={clmInvoiceId}
                  onChange={(e) => {
                    const inv = eligibleInvoicesForClaims.find((x) => x.id === e.target.value);
                    setClmInvoiceId(e.target.value);
                    if (inv) {
                      setClmReqRupees(String(inv.grandTotal || 0));
                      const patProf = patientInsuranceProfiles.find(
                        (p) => p.patientId === inv.patientId && p.verificationStatus === 'Verified'
                      );
                      if (patProf) setClmProfileId(patProf.id);
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select Finalized Invoice...</option>
                  {eligibleInvoicesForClaims.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      #{inv.invoiceNumber} — {inv.patientName} (₹{inv.grandTotal})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Verified Insurance Profile *</label>
                  <select
                    required
                    value={clmProfileId}
                    onChange={(e) => setClmProfileId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">Select Verified Profile...</option>
                    {patientInsuranceProfiles
                      .filter((p) => p.verificationStatus === 'Verified')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.patientName} — {p.profileCode} ({p.policyReferenceMasked})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Claim Type *</label>
                  <select
                    value={clmType}
                    onChange={(e) => setClmType(e.target.value as InsuranceClaimType)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Cashless">Cashless</option>
                    <option value="Reimbursement">Reimbursement</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Linked Pre-Authorization (Optional)</label>
                  <select
                    value={clmPreAuthId}
                    onChange={(e) => setClmPreAuthId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="">None</option>
                    {insurancePreAuths
                      .filter((pa) => !clmProfileId || pa.insuranceProfileId === clmProfileId)
                      .map((pa) => (
                        <option key={pa.id} value={pa.id}>
                          {pa.preAuthNumber} ({pa.status} · Auth {formatInsurancePaise(pa.authorizedAmountPaise)})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Claim Requested Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={clmReqRupees}
                    onChange={(e) => setClmReqRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clmSubmitImmediate}
                  onChange={(e) => setClmSubmitImmediate(e.target.checked)}
                />
                <span>Submit claim immediately (otherwise save as Draft)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setClaimModalOpen(false)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                  Create Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CLAIM DECISION (ACCOUNTANT / ADMIN ONLY) */}
      {clmDecisionTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Record Insurer Claim Decision — {clmDecisionTarget.claimNumber}
              </h3>
              <button type="button" onClick={() => setClmDecisionTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="text-[11px] text-amber-700 dark:text-amber-300">
              Recording approval captures insurer admissibility only — bank remittance reconciliation is recorded separately when funds settle.
            </div>
            <form onSubmit={handleSaveClaimDecision} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Insurer Outcome *</label>
                <select
                  value={clmDecisionType}
                  onChange={(e) => setClmDecisionType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="Under Review">Under Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Partially Approved">Partially Approved (With Deduction)</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Closed">Closed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              {(clmDecisionType === 'Approved' || clmDecisionType === 'Partially Approved') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Approved Amount (₹) *</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={clmApprovedRupees}
                      onChange={(e) => setClmApprovedRupees(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Insurer Claim Ref</label>
                    <input
                      value={clmRefNumber}
                      onChange={(e) => setClmRefNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    />
                  </div>
                </div>
              )}
              {clmDecisionType === 'Partially Approved' && (
                <div>
                  <label className="block font-semibold mb-1">Deduction Reason *</label>
                  <input
                    required
                    value={clmDeductionReason}
                    onChange={(e) => setClmDeductionReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
              {clmDecisionType === 'Rejected' && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Rejection Reason *</label>
                    <input
                      required
                      value={clmRejectionReason}
                      onChange={(e) => setClmRejectionReason(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Appeal Allowed Until</label>
                    <input
                      type="date"
                      value={clmAppealUntil}
                      onChange={(e) => setClmAppealUntil(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setClmDecisionTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer">
                  Save Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APPEAL / RESUBMIT CLAIM */}
      {appealTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Appeal / Resubmit — {appealTarget.claimNumber}
              </h3>
              <button type="button" onClick={() => setAppealTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveAppeal} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Resubmitted Claim Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={appealRupees}
                  onChange={(e) => setAppealRupees(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Appeal Grounds &amp; Justification *</label>
                <textarea
                  rows={3}
                  required
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAppealTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer">
                  Submit Appeal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECONCILE INSURER SETTLEMENT (ACCOUNTANT / ADMIN ONLY) */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Reconcile Insurer Remittance — {settleTarget.claimNumber}
              </h3>
              <button type="button" onClick={() => setSettleTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums space-y-1">
              <div>Approved Claim: <strong>{formatInsurancePaise(settleTarget.approvedAmountPaise)}</strong></div>
              <div>Already Settled: <strong>{formatInsurancePaise(settleTarget.settledAmountPaise)}</strong></div>
              <div>
                Max Eligible Remittance:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatInsurancePaise(settleTarget.approvedAmountPaise - settleTarget.settledAmountPaise)}
                </strong>
              </div>
            </div>
            <form onSubmit={handleReconcileSettlement} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">UTR / Settlement Ref *</label>
                  <input
                    required
                    value={settleRef}
                    onChange={(e) => setSettleRef(e.target.value)}
                    placeholder="e.g. NEFT-TPA-99410"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Settlement Date *</label>
                  <input
                    type="date"
                    required
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Settled Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={settleAmountRupees}
                    onChange={(e) => setSettleAmountRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">TDS / Withheld (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={settleTdsRupees}
                    onChange={(e) => setSettleTdsRupees(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Settlement Mode *</label>
                <select
                  value={settleMode}
                  onChange={(e) => setSettleMode(e.target.value as InsuranceSettlementMode)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {INSURANCE_SETTLEMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reconciliation Notes</label>
                <input
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSettleTarget(null)} className="px-4 py-2 rounded-lg text-slate-600">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">
                  Confirm Bank Reconciliation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CLAIM STATUS TIMELINE */}
      {detailClaim && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {detailClaim.claimNumber} — Status History &amp; Appeals
              </h3>
              <button type="button" onClick={() => setDetailClaim(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {detailClaim.statusHistory.map((h) => (
                <div
                  key={h.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-0.5"
                >
                  <div className="flex justify-between font-bold">
                    <span>{h.action} ({h.newStatus})</span>
                    <span className="font-mono text-[11px]">{h.timestamp.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{h.notes}</div>
                  <div className="text-[11px] text-slate-500">By {h.actorName} ({h.actorRole})</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
