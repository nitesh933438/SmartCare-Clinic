import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FileLock2,
  FilePlus2,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  CalibrationMeasurementEntry,
  CalibrationOutcome,
  ClinicAssetRecord,
  EquipmentDocumentType,
  EquipmentRiskClassification,
  EquipmentSafetyStatus,
  VendorDocumentVerificationStatus,
  VendorServiceRecordType,
} from '../../types/clinic';
import {
  BIOMEDICAL_DISCLOSURES,
  BiomedicalActorContext,
  canActorApproveReturnToService,
  canActorChangeEquipmentSafetyStatus,
  canActorConfigureEquipmentPolicy,
  canActorManagePreventivePlans,
  canActorManageVendorServices,
  canActorRecordCalibrationDraft,
  canActorUploadEquipmentDocument,
  canActorVerifyCalibration,
  deriveEffectiveEquipmentSafetyStatus,
  isDateOverdue,
} from '../../lib/biomedicalEquipment';

function formatInrFromPaise(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function safetyBadgeClass(status: EquipmentSafetyStatus): string {
  switch (status) {
    case 'Operational':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'Out of Service':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800';
    case 'Restricted Use':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'Calibration Due':
    case 'Maintenance Due':
    case 'Due for Inspection':
      return 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800';
    case 'Under Maintenance':
      return 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
    case 'Retired':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function useBiomedicalActor(): BiomedicalActorContext | null {
  const { currentUser, isPatientSession } = useAuth();
  const { staff } = useData();
  return useMemo(() => {
    if (!currentUser || isPatientSession) return null;
    const matched = staff.find(
      (s) => s.email && currentUser.email && s.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    return {
      uid: currentUser.uid || '',
      name: currentUser.name,
      role: currentUser.role,
      status: currentUser.status,
      branchId: currentUser.branchId,
      branchIds: currentUser.branchIds,
      department: matched?.department,
      labAuthorized: Boolean(currentUser.labAuthorized || matched?.labAuthorized),
      safetyOfficerAuthorized: Boolean(
        currentUser.safetyOfficerAuthorized || matched?.safetyOfficerAuthorized
      ),
      equipmentManagerAuthorized: Boolean(
        currentUser.equipmentManagerAuthorized || matched?.equipmentManagerAuthorized
      ),
      biomedicalTechnicianAuthorized: Boolean(
        currentUser.biomedicalTechnicianAuthorized || matched?.biomedicalTechnicianAuthorized
      ),
    };
  }, [currentUser, isPatientSession, staff]);
}

// ============================================================================
// 1. REUSABLE CLINICAL WARNING BANNER (Laboratory, Radiology, Procedures)
// ============================================================================

export const EquipmentSafetyWarningBanner: React.FC<{
  departmentKeywords: string[];
  departmentLabel: string;
}> = ({ departmentKeywords, departmentLabel }) => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const { getDepartmentEquipmentWarningsForBranch } = useData();

  if (!currentUser || currentUser.role === 'Accountant') return null;

  const warnings = getDepartmentEquipmentWarningsForBranch(departmentKeywords);
  if (warnings.length === 0) return null;

  const criticalCount = warnings.filter((w) => w.severity === 'critical').length;

  return (
    <div
      className={`rounded-xl border p-4 shadow-sm ${
        criticalCount > 0
          ? 'bg-red-50/90 border-red-200 text-red-950 dark:bg-red-950/35 dark:border-red-800/70 dark:text-red-100'
          : 'bg-amber-50/90 border-amber-200 text-amber-950 dark:bg-amber-950/35 dark:border-amber-800/70 dark:text-amber-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`p-2 rounded-lg shrink-0 ${
            criticalCount > 0
              ? 'bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-200'
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-200'
          }`}
        >
          {criticalCount > 0 ? <AlertOctagon className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {departmentLabel} — Equipment Calibration & Safety Alert ({warnings.length})
            </h3>
            <span className="text-xs font-medium px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/60 border border-current/20">
              {criticalCount > 0 ? `${criticalCount} Out of Service / Critical` : 'Action Required'}
            </span>
          </div>
          <p className="text-xs opacity-90">{t.biomedicalEquipment.humanOrderReviewBanner}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {warnings.slice(0, 4).map((w) => (
              <div
                key={w.asset.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-current/15 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">
                    {w.asset.name} ({w.asset.assetCode})
                  </div>
                  <div className="opacity-85 mt-0.5">{w.message}</div>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded border text-[11px] font-semibold ${safetyBadgeClass(
                    w.effectiveStatus
                  )}`}
                >
                  {w.effectiveStatus}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. BIOMEDICAL COMPLIANCE DASHBOARD (Role-Scoped + Accountant Cost-Only Mode)
// ============================================================================

export const BiomedicalDashboardPanel: React.FC<{
  onFeedback: (msg: string, isError?: boolean) => void;
}> = ({ onFeedback }) => {
  const { t } = useLanguage();
  const {
    biomedicalDashboardSummary,
    equipmentComplianceAudits,
    exportBiomedicalZeroPiiCsvReport,
  } = useData();
  const [exporting, setExporting] = useState(false);

  if (!biomedicalDashboardSummary) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-300">
        {t.biomedicalEquipment.noRecordsFound}
      </div>
    );
  }

  const s = biomedicalDashboardSummary;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const csv = await exportBiomedicalZeroPiiCsvReport();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartcare-biomedical-compliance-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onFeedback('Exported privacy-filtered Zero-PII biomedical compliance CSV.');
    } catch (err: any) {
      onFeedback(err?.message || 'CSV export failed.', true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Zero-PII Export */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-xl bg-[#0A2540] text-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-300" />
            {t.biomedicalEquipment.title}
          </h2>
          <p className="text-xs text-slate-200 mt-1">{t.biomedicalEquipment.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 shrink-0"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporting...' : t.biomedicalEquipment.exportCsvBtn}
        </button>
      </div>

      {/* Accountant Cost-Only Notice */}
      {s.accountantCostOnlyMode && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Lock className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{t.biomedicalEquipment.accountantCostOnlyBanner}</span>
        </div>
      )}

      {/* Honest Governance Disclosures */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-[#0A2540] dark:text-teal-300 mb-1">
            Schedule Governance
          </div>
          {t.biomedicalEquipment.noAutoScheduleDisclosure}
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-[#0A2540] dark:text-teal-300 mb-1">
            Manufacturer / Clinic Policy Basis
          </div>
          {t.biomedicalEquipment.noInventedStandardsDisclosure}
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-700 dark:text-slate-300">
          <div className="font-semibold text-[#0A2540] dark:text-teal-300 mb-1">
            Private Compliance Storage
          </div>
          {t.biomedicalEquipment.noUnverifiedEncryptionDisclosure}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Medical Equipment</div>
          <div className="text-2xl font-bold text-[#0A2540] dark:text-white mt-1">
            {s.totalMedicalEquipment}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Branch Scope: {s.branchScope}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Maintenance & Repair Cost</div>
          <div className="text-2xl font-bold text-teal-700 dark:text-teal-300 mt-1">
            {formatInrFromPaise(s.totalMaintenanceAndServiceCostPaise)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Warranty Claims: {s.warrantyClaimCount}
          </div>
        </div>

        {!s.accountantCostOnlyMode && (
          <>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Operational</div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {s.operationalCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Restricted Use: {s.restrictedUseCount}
              </div>
            </div>
            <div className="rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Out of Service</div>
              <div className="text-2xl font-bold text-red-700 dark:text-red-400 mt-1">
                {s.outOfServiceCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Pending Return-to-Service: {s.pendingReturnToServiceCount}
              </div>
            </div>
            <div className="rounded-xl border border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Calibration Due / Overdue</div>
              <div className="text-2xl font-bold text-orange-700 dark:text-orange-400 mt-1">
                {s.dueForCalibrationCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Overdue: {s.overdueCalibrationCount}
              </div>
            </div>
            <div className="rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Failed Calibrations</div>
              <div className="text-2xl font-bold text-red-700 dark:text-red-400 mt-1">
                {s.failedCalibrationCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Escalated for human review</div>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Overdue Preventive Plans</div>
              <div className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1">
                {s.overdueMaintenanceCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Manual schedule review</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active Vendors Logged</div>
              <div className="text-2xl font-bold text-[#0A2540] dark:text-white mt-1">
                {s.vendorActivity.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Clinic-verified activity</div>
            </div>
          </>
        )}
      </div>

      {/* Branch & Department Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white flex items-center gap-2 mb-3">
            <Building2 className="w-4 h-4 text-teal-600" />
            Branch Equipment & Cost Summary
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-slate-500">
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">Equipment</th>
                  {!s.accountantCostOnlyMode && <th className="py-2 pr-3">Out of Service</th>}
                  {!s.accountantCostOnlyMode && <th className="py-2 pr-3">Cal Due</th>}
                  <th className="py-2 text-right">Service Cost</th>
                </tr>
              </thead>
              <tbody>
                {s.byBranch.map((b) => (
                  <tr key={b.branchId} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                      {b.branchId}
                    </td>
                    <td className="py-2 pr-3">{b.total}</td>
                    {!s.accountantCostOnlyMode && (
                      <td className="py-2 pr-3 text-red-600 dark:text-red-400 font-semibold">
                        {b.outOfService}
                      </td>
                    )}
                    {!s.accountantCostOnlyMode && (
                      <td className="py-2 pr-3 text-orange-600 dark:text-orange-400">
                        {b.calibrationDueOrOverdue}
                      </td>
                    )}
                    <td className="py-2 text-right font-semibold text-teal-700 dark:text-teal-300">
                      {formatInrFromPaise(b.maintenanceCostPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white flex items-center gap-2 mb-3">
            <Stethoscope className="w-4 h-4 text-teal-600" />
            {s.accountantCostOnlyMode ? 'Vendor Maintenance Cost Summary' : 'Department Safety Breakdown'}
          </h3>
          {s.accountantCostOnlyMode ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-slate-500">
                    <th className="py-2 pr-3">Vendor</th>
                    <th className="py-2 pr-3">Visits</th>
                    <th className="py-2 pr-3">Warranty</th>
                    <th className="py-2 text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {s.vendorActivity.map((v) => (
                    <tr key={v.vendorId} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-3 font-medium">{v.vendorName}</td>
                      <td className="py-2 pr-3">{v.serviceVisits}</td>
                      <td className="py-2 pr-3">{v.warrantyClaimsCount}</td>
                      <td className="py-2 text-right font-semibold text-teal-700 dark:text-teal-300">
                        {formatInrFromPaise(v.totalCostPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-slate-500">
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 pr-3">Operational</th>
                    <th className="py-2 pr-3">Out of Service</th>
                    <th className="py-2">Cal Due</th>
                  </tr>
                </thead>
                <tbody>
                  {s.byDepartment.map((d) => (
                    <tr key={d.department} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                        {d.department}
                      </td>
                      <td className="py-2 pr-3">{d.total}</td>
                      <td className="py-2 pr-3 text-emerald-700 dark:text-emerald-400">
                        {d.operational}
                      </td>
                      <td className="py-2 pr-3 text-red-600 dark:text-red-400 font-semibold">
                        {d.outOfService}
                      </td>
                      <td className="py-2 text-orange-600 dark:text-orange-400">
                        {d.calibrationDueOrOverdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Immutable Compliance Audit Trail (Admin / Equipment Manager / Safety Officer only) */}
      {!s.accountantCostOnlyMode && equipmentComplianceAudits.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white mb-3 flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-teal-600" />
            Recent Biomedical Compliance Audit Trail ({equipmentComplianceAudits.length})
          </h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {equipmentComplianceAudits.slice(0, 12).map((aud) => (
              <div
                key={aud.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#0A2540] dark:text-teal-300">
                    {aud.action}
                  </span>{' '}
                  <span className="text-slate-500">({aud.referenceCode})</span>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">{aud.summary}</div>
                </div>
                <div className="text-[11px] text-slate-500 shrink-0 sm:text-right">
                  <div>
                    {aud.actorName} ({aud.actorRole})
                  </div>
                  <div>{new Date(aud.timestamp).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. MEDICAL EQUIPMENT REGISTRY & SAFETY STATUS PANEL
// ============================================================================

export const MedicalEquipmentRegistryPanel: React.FC<{
  onFeedback: (msg: string, isError?: boolean) => void;
}> = ({ onFeedback }) => {
  const { t } = useLanguage();
  const actor = useBiomedicalActor();
  const {
    biomedicalAssets,
    equipmentPreventivePlans,
    updateMedicalEquipmentProfileAction,
    transitionEquipmentSafetyStatusAction,
    authorizeReturnToServiceAction,
  } = useData();

  const canConfigure = canActorConfigureEquipmentPolicy(actor);
  const canChangeStatus = canActorChangeEquipmentSafetyStatus(actor);
  const canReturnToService = canActorApproveReturnToService(actor);

  const [selectedPolicyAsset, setSelectedPolicyAsset] = useState<ClinicAssetRecord | null>(null);
  const [riskClassification, setRiskClassification] = useState<EquipmentRiskClassification>('Medium');
  const [commissioningDate, setCommissioningDate] = useState('');
  const [custodianName, setCustodianName] = useState('');
  const [serviceContractNumber, setServiceContractNumber] = useState('');
  const [calibrationPolicySource, setCalibrationPolicySource] = useState('');
  const [calibrationIntervalDays, setCalibrationIntervalDays] = useState('180');
  const [blockProceduresWhenOverdue, setBlockProceduresWhenOverdue] = useState(true);
  const [policyChangeNotes, setPolicyChangeNotes] = useState('');

  const [selectedSafetyAsset, setSelectedSafetyAsset] = useState<ClinicAssetRecord | null>(null);
  const [nextSafetyStatus, setNextSafetyStatus] = useState<EquipmentSafetyStatus>('Out of Service');
  const [safetyReason, setSafetyReason] = useState('');
  const [quarantineReference, setQuarantineReference] = useState('');

  const [selectedRtsAsset, setSelectedRtsAsset] = useState<ClinicAssetRecord | null>(null);
  const [rtsDecision, setRtsDecision] = useState<'Approve' | 'Reject'>('Approve');
  const [rtsSummary, setRtsSummary] = useState('');

  const openPolicyModal = (asset: ClinicAssetRecord) => {
    setSelectedPolicyAsset(asset);
    setRiskClassification(asset.riskClassification || 'Medium');
    setCommissioningDate(asset.commissioningDate || asset.purchaseDate || '');
    setCustodianName(asset.custodianName || '');
    setServiceContractNumber(asset.serviceContractNumber || '');
    setCalibrationPolicySource(asset.calibrationPolicySource || '');
    setCalibrationIntervalDays(String(asset.calibrationIntervalDays || 180));
    setBlockProceduresWhenOverdue(asset.blockProceduresWhenOverdue !== false);
    setPolicyChangeNotes('');
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolicyAsset) return;
    try {
      await updateMedicalEquipmentProfileAction({
        assetId: selectedPolicyAsset.id,
        riskClassification,
        commissioningDate: commissioningDate || undefined,
        custodianName: custodianName || undefined,
        serviceContractNumber: serviceContractNumber || undefined,
        requiresCalibration: selectedPolicyAsset.requiresCalibration,
        calibrationPolicySource: calibrationPolicySource || undefined,
        calibrationIntervalDays: Number(calibrationIntervalDays) || undefined,
        blockProceduresWhenOverdue,
        changeNotes: policyChangeNotes,
      });
      onFeedback(`Updated biomedical policy profile for ${selectedPolicyAsset.assetCode}.`);
      setSelectedPolicyAsset(null);
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to update equipment profile.', true);
    }
  };

  const handleSaveSafetyStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSafetyAsset) return;
    try {
      await transitionEquipmentSafetyStatusAction({
        assetId: selectedSafetyAsset.id,
        nextStatus: nextSafetyStatus,
        reason: safetyReason,
        quarantineReference: quarantineReference || undefined,
      });
      onFeedback(`Safety status updated to ${nextSafetyStatus} for ${selectedSafetyAsset.assetCode}.`);
      setSelectedSafetyAsset(null);
      setSafetyReason('');
      setQuarantineReference('');
    } catch (err: any) {
      onFeedback(err?.message || 'Safety status update failed.', true);
    }
  };

  const handleSaveRts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRtsAsset) return;
    try {
      await authorizeReturnToServiceAction({
        assetId: selectedRtsAsset.id,
        decision: rtsDecision,
        verificationSummary: rtsSummary,
      });
      onFeedback(`Return-to-Service ${rtsDecision}d for ${selectedRtsAsset.assetCode}.`);
      setSelectedRtsAsset(null);
      setRtsSummary('');
    } catch (err: any) {
      onFeedback(err?.message || 'Return-to-Service decision failed.', true);
    }
  };

  if (actor?.role === 'Accountant') {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-200">
        {t.biomedicalEquipment.accountantCostOnlyBanner}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white">
              Medical Equipment Registry & Operational Safety ({biomedicalAssets.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {BIOMEDICAL_DISCLOSURES.humanOrderReviewNotice}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 text-left text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3">Equipment / Serial</th>
                <th className="py-2.5 px-3">Branch & Dept</th>
                <th className="py-2.5 px-3">Risk & Policy</th>
                <th className="py-2.5 px-3">Calibration Due</th>
                <th className="py-2.5 px-3">Safety Status</th>
                <th className="py-2.5 px-3 text-right">Authorized Actions</th>
              </tr>
            </thead>
            <tbody>
              {biomedicalAssets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {t.biomedicalEquipment.noRecordsFound}
                  </td>
                </tr>
              ) : (
                biomedicalAssets.map((asset) => {
                  const effectiveStatus = deriveEffectiveEquipmentSafetyStatus(
                    asset,
                    equipmentPreventivePlans
                  );
                  const calOverdue =
                    asset.requiresCalibration && isDateOverdue(asset.nextCalibrationDueDate);
                  return (
                    <tr
                      key={asset.id}
                      className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {asset.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {asset.assetCode} • {asset.manufacturer || 'Mfr N/A'}{' '}
                          {asset.model || ''} • SN: {asset.serialNumber || 'N/A'}
                        </div>
                        {asset.custodianName && (
                          <div className="text-[11px] text-slate-500">
                            Custodian: {asset.custodianName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {asset.department}
                        </div>
                        <div className="text-[11px] text-slate-500">{asset.branchId}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                          Risk: {asset.riskClassification || 'Unassigned'}
                        </span>
                        <div className="text-[11px] text-slate-500 mt-1 max-w-[220px] truncate">
                          {asset.calibrationPolicySource || 'Policy source pending configuration'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {asset.requiresCalibration ? (
                          <div>
                            <div
                              className={`font-semibold ${
                                calOverdue
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {asset.nextCalibrationDueDate || 'Not Scheduled'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Result: {asset.calibrationResult || 'Pending'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not required</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${safetyBadgeClass(
                            effectiveStatus
                          )}`}
                        >
                          {effectiveStatus}
                        </span>
                        {asset.quarantineReference && (
                          <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                            Quarantine: {asset.quarantineReference}
                          </div>
                        )}
                        {asset.pendingReturnToServiceReview && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300 font-medium mt-0.5">
                            Awaiting Return-to-Service Sign-off
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {canConfigure && (
                            <button
                              type="button"
                              onClick={() => openPolicyModal(asset)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                            >
                              Policy
                            </button>
                          )}
                          {canChangeStatus && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSafetyAsset(asset);
                                setNextSafetyStatus(
                                  effectiveStatus === 'Out of Service'
                                    ? 'Under Maintenance'
                                    : 'Out of Service'
                                );
                                setSafetyReason('');
                                setQuarantineReference(asset.quarantineReference || '');
                              }}
                              className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-medium"
                            >
                              Safety Status
                            </button>
                          )}
                          {canReturnToService &&
                            (effectiveStatus === 'Out of Service' ||
                              effectiveStatus === 'Restricted Use' ||
                              effectiveStatus === 'Under Maintenance' ||
                              asset.pendingReturnToServiceReview) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRtsAsset(asset);
                                  setRtsDecision('Approve');
                                  setRtsSummary('');
                                }}
                                className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-medium"
                              >
                                Return to Service
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Policy Modal */}
      {selectedPolicyAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePolicy}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white">
              Configure Biomedical Policy — {selectedPolicyAsset.assetCode}
            </h3>
            <p className="text-xs text-slate-500">
              {BIOMEDICAL_DISCLOSURES.noInventedStandardsNotice}
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Risk Classification</span>
                <select
                  value={riskClassification}
                  onChange={(e) =>
                    setRiskClassification(e.target.value as EquipmentRiskClassification)
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Commissioning Date</span>
                <input
                  type="date"
                  value={commissioningDate}
                  onChange={(e) => setCommissioningDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Equipment Custodian</span>
                <input
                  type="text"
                  value={custodianName}
                  onChange={(e) => setCustodianName(e.target.value)}
                  placeholder="Assigned biomedical custodian"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Service Contract Ref</span>
                <input
                  type="text"
                  value={serviceContractNumber}
                  onChange={(e) => setServiceContractNumber(e.target.value)}
                  placeholder="e.g. AMC-2026-01"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="font-medium">Calibration Policy Source (Manual / Clinic Policy)</span>
                <input
                  type="text"
                  required={selectedPolicyAsset.requiresCalibration}
                  value={calibrationPolicySource}
                  onChange={(e) => setCalibrationPolicySource(e.target.value)}
                  placeholder="Manufacturer manual section or clinic policy ID"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Interval (Days)</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={calibrationIntervalDays}
                  onChange={(e) => setCalibrationIntervalDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={blockProceduresWhenOverdue}
                onChange={(e) => setBlockProceduresWhenOverdue(e.target.checked)}
              />
              <span>Block selection for NEW clinical procedures when calibration is overdue</span>
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Policy Change Reason (Audit Required)</span>
              <input
                type="text"
                required
                minLength={4}
                value={policyChangeNotes}
                onChange={(e) => setPolicyChangeNotes(e.target.value)}
                placeholder="Reason for updating risk classification or calibration policy"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedPolicyAsset(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                Save Policy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safety Status Transition Modal */}
      {selectedSafetyAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSafetyStatus}
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              Safety Status Transition — {selectedSafetyAsset.assetCode}
            </h3>
            <label className="block text-xs space-y-1">
              <span className="font-medium">New Equipment Safety Status</span>
              <select
                value={nextSafetyStatus}
                onChange={(e) => setNextSafetyStatus(e.target.value as EquipmentSafetyStatus)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              >
                <option value="Due for Inspection">Due for Inspection</option>
                <option value="Calibration Due">Calibration Due</option>
                <option value="Maintenance Due">Maintenance Due</option>
                <option value="Under Maintenance">Under Maintenance</option>
                <option value="Restricted Use">Restricted Use</option>
                <option value="Out of Service">Out of Service</option>
                {actor?.role === 'Admin' && <option value="Retired">Retired (Admin Only)</option>}
              </select>
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Mandatory Reason (No Patient PII)</span>
              <textarea
                required
                minLength={5}
                rows={3}
                value={safetyReason}
                onChange={(e) => setSafetyReason(e.target.value)}
                placeholder="Document technical / safety rationale for this decision..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            {nextSafetyStatus === 'Out of Service' && (
              <label className="block text-xs space-y-1">
                <span className="font-medium">Quarantine Tag / Location Reference</span>
                <input
                  type="text"
                  value={quarantineReference}
                  onChange={(e) => setQuarantineReference(e.target.value)}
                  placeholder="e.g. QRN-2026-LAB-04"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedSafetyAsset(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
              >
                Apply Safety Status
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return-to-Service Modal */}
      {selectedRtsAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRts}
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              Return-to-Service Verification — {selectedRtsAsset.assetCode}
            </h3>
            <p className="text-xs text-slate-500">
              Admin or Safety Officer approval is required. Devices with a failed calibration cannot
              be approved without a verified passing recalibration.
            </p>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Decision</span>
              <select
                value={rtsDecision}
                onChange={(e) => setRtsDecision(e.target.value as 'Approve' | 'Reject')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              >
                <option value="Approve">Approve — Return to Operational Service</option>
                <option value="Reject">Reject — Keep Out of Service / Quarantined</option>
              </select>
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Verification Summary (Audit Logged)</span>
              <textarea
                required
                minLength={5}
                rows={3}
                value={rtsSummary}
                onChange={(e) => setRtsSummary(e.target.value)}
                placeholder="Confirm post-service safety check & calibration verification..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedRtsAsset(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
              >
                Submit Decision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 4. CALIBRATION MANAGEMENT PANEL
// ============================================================================

export const CalibrationManagementPanel: React.FC<{
  onFeedback: (msg: string, isError?: boolean) => void;
}> = ({ onFeedback }) => {
  const { t } = useLanguage();
  const actor = useBiomedicalActor();
  const {
    biomedicalAssets,
    equipmentCalibrations,
    serviceVendors,
    recordEquipmentCalibrationAction,
    verifyEquipmentCalibrationAction,
  } = useData();

  const canRecord = canActorRecordCalibrationDraft(actor);
  const canVerify = canActorVerifyCalibration(actor);

  const [showModal, setShowModal] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [policySource, setPolicySource] = useState('');
  const [intervalDays, setIntervalDays] = useState('180');
  const [calibrationDate, setCalibrationDate] = useState(new Date().toISOString().slice(0, 10));
  const [providerName, setProviderName] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [certificateStorageKey, setCertificateStorageKey] = useState('');
  const [result, setResult] = useState<CalibrationOutcome>('Pass');
  const [paramName, setParamName] = useState('');
  const [measuredVal, setMeasuredVal] = useState('');
  const [unit, setUnit] = useState('');
  const [mfrRef, setMfrRef] = useState('');
  const [withinRange, setWithinRange] = useState(true);
  const [failureSummary, setFailureSummary] = useState('');
  const [conditionalNotes, setConditionalNotes] = useState('');

  const [verifyCalId, setVerifyCalId] = useState<string | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  const handleRecordCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const measurements: CalibrationMeasurementEntry[] = paramName.trim()
        ? [
            {
              parameter: paramName.trim(),
              measuredValue: measuredVal.trim(),
              unit: unit.trim(),
              manufacturerReference: mfrRef.trim() || undefined,
              withinPolicyRange: withinRange,
            },
          ]
        : [];
      const res = await recordEquipmentCalibrationAction({
        assetId,
        policySource,
        intervalDays: Number(intervalDays),
        calibrationDate,
        providerName,
        technicianName,
        certificateNumber,
        certificateStorageKey: certificateStorageKey.trim() || undefined,
        measurements,
        result,
        failureSummary: result === 'Fail' ? failureSummary : undefined,
        conditionalNotes: result === 'Conditional Pass' ? conditionalNotes : undefined,
      });
      onFeedback(
        res.escalatedMaintenanceRequestId
          ? `Calibration ${res.record.calibrationCode} FAILED — equipment flagged Out of Service and Maintenance Request raised.`
          : `Calibration ${res.record.calibrationCode} recorded and submitted for authorized reviewer verification.`
      );
      setShowModal(false);
      setCertificateNumber('');
      setFailureSummary('');
      setConditionalNotes('');
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to record calibration.', true);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCalId) return;
    try {
      const res = await verifyEquipmentCalibrationAction({
        calibrationId: verifyCalId,
        verificationNotes: verifyNotes,
      });
      onFeedback(
        `Calibration ${res.verifiedCalibration.calibrationCode} verified and immutably locked.`
      );
      setVerifyCalId(null);
      setVerifyNotes('');
    } catch (err: any) {
      onFeedback(err?.message || 'Calibration verification failed.', true);
    }
  };

  if (actor?.role === 'Accountant') {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-200">
        {t.biomedicalEquipment.accountantCostOnlyBanner}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white">
            Controlled Calibration Records ({equipmentCalibrations.length})
          </h3>
          <p className="text-xs text-slate-500">
            Verified certificates are immutable. Failed calibrations immediately flag equipment Out
            of Service and escalate to Maintenance.
          </p>
        </div>
        {canRecord && (
          <button
            type="button"
            onClick={() => {
              const first = biomedicalAssets[0];
              if (first) {
                setAssetId(first.id);
                setPolicySource(first.calibrationPolicySource || '');
                setIntervalDays(String(first.calibrationIntervalDays || 180));
              }
              setProviderName(serviceVendors[0]?.name || '');
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            {t.biomedicalEquipment.recordCalibrationBtn}
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 text-left text-slate-500 border-b border-slate-200 dark:border-slate-700">
              <th className="py-2.5 px-3">Ref / Cert</th>
              <th className="py-2.5 px-3">Equipment</th>
              <th className="py-2.5 px-3">Dates & Policy</th>
              <th className="py-2.5 px-3">Provider / Tech</th>
              <th className="py-2.5 px-3">Outcome & Lock</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {equipmentCalibrations.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  {t.biomedicalEquipment.noRecordsFound}
                </td>
              </tr>
            ) : (
              equipmentCalibrations.map((cal) => (
                <tr key={cal.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-[#0A2540] dark:text-teal-300">
                      {cal.calibrationCode}
                    </div>
                    <div className="text-[11px] text-slate-500">Cert: {cal.certificateNumber}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-medium text-slate-900 dark:text-white">{cal.assetName}</div>
                    <div className="text-[11px] text-slate-500">
                      {cal.assetCode} • {cal.department}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div>
                      Calibrated: <strong>{cal.calibrationDate}</strong>
                    </div>
                    <div>
                      Next Due: <strong>{cal.nextDueDate}</strong> ({cal.intervalDays}d)
                    </div>
                    <div className="text-[11px] text-slate-500 max-w-[220px] truncate">
                      {cal.policySource}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div>{cal.providerName}</div>
                    <div className="text-[11px] text-slate-500">{cal.technicianName}</div>
                  </td>
                  <td className="py-3 px-3 space-y-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                        cal.result === 'Pass'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : cal.result === 'Fail'
                          ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300'
                          : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {cal.result}
                    </span>
                    <div className="text-[11px] flex items-center gap-1 text-slate-600 dark:text-slate-300">
                      {cal.immutableLocked ? (
                        <>
                          <Lock className="w-3 h-3 text-teal-600" />
                          <span>{t.biomedicalEquipment.immutableLockedBadge}</span>
                        </>
                      ) : (
                        <span>{cal.status}</span>
                      )}
                    </div>
                    {cal.failureSummary && (
                      <div className="text-[11px] text-red-600 dark:text-red-400">
                        {cal.failureSummary}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {canVerify && !cal.immutableLocked && cal.status !== 'Verified' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setVerifyCalId(cal.id);
                          setVerifyNotes('');
                        }}
                        className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-semibold"
                      >
                        {t.biomedicalEquipment.verifyCalibrationBtn}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {cal.verifiedByName ? `By ${cal.verifiedByName}` : '—'}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record Calibration Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleRecordCalibration}
            className="w-full max-w-xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl my-8"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-teal-600" />
              {t.biomedicalEquipment.recordCalibrationBtn}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Medical Equipment</span>
                <select
                  required
                  value={assetId}
                  onChange={(e) => {
                    setAssetId(e.target.value);
                    const found = biomedicalAssets.find((a) => a.id === e.target.value);
                    if (found) {
                      setPolicySource(found.calibrationPolicySource || '');
                      setIntervalDays(String(found.calibrationIntervalDays || 180));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="">Select equipment...</option>
                  {biomedicalAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.assetCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Calibration Date</span>
                <input
                  type="date"
                  required
                  value={calibrationDate}
                  onChange={(e) => setCalibrationDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Policy Source (Manual / Clinic Policy)</span>
                <input
                  type="text"
                  required
                  value={policySource}
                  onChange={(e) => setPolicySource(e.target.value)}
                  placeholder="Manufacturer manual or clinic policy ref"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Policy Interval (Days)</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={3650}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Calibration Provider</span>
                <input
                  type="text"
                  required
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="Authorized calibration provider"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Technician / Engineer</span>
                <input
                  type="text"
                  required
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  placeholder="Calibrating technician name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Certificate Reference</span>
                <input
                  type="text"
                  required
                  value={certificateNumber}
                  onChange={(e) => setCertificateNumber(e.target.value)}
                  placeholder="e.g. CERT-BIO-2026-205"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Outcome</span>
                <select
                  value={result}
                  onChange={(e) => setResult(e.target.value as CalibrationOutcome)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Pass">Pass</option>
                  <option value="Conditional Pass">Conditional Pass</option>
                  <option value="Fail">Fail (Escalates to Out of Service)</option>
                </select>
              </label>
            </div>

            <label className="block text-xs space-y-1">
              <span className="font-medium">
                Private Certificate Storage Key (Optional — No Public URLs)
              </span>
              <input
                type="text"
                value={certificateStorageKey}
                onChange={(e) => setCertificateStorageKey(e.target.value)}
                placeholder="private/biomedical/branch-main/cert_2026.pdf"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>

            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Recorded Measurement (Optional — Manufacturer Reference Only)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={paramName}
                  onChange={(e) => setParamName(e.target.value)}
                  placeholder="Parameter"
                  className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5"
                />
                <input
                  type="text"
                  value={measuredVal}
                  onChange={(e) => setMeasuredVal(e.target.value)}
                  placeholder="Measured"
                  className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5"
                />
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Unit"
                  className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5"
                />
                <input
                  type="text"
                  value={mfrRef}
                  onChange={(e) => setMfrRef(e.target.value)}
                  placeholder="Manual Ref Range"
                  className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={withinRange}
                  onChange={(e) => setWithinRange(e.target.checked)}
                />
                <span>Measurement within manufacturer/clinic policy range</span>
              </label>
            </div>

            {result === 'Fail' && (
              <label className="block text-xs space-y-1">
                <span className="font-medium text-red-700 dark:text-red-400">
                  Failure Summary (Mandatory — Flags Out of Service & Raises Maintenance Request)
                </span>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  value={failureSummary}
                  onChange={(e) => setFailureSummary(e.target.value)}
                  placeholder="Describe observed drift/failure..."
                  className="w-full rounded-lg border border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            )}

            {result === 'Conditional Pass' && (
              <label className="block text-xs space-y-1">
                <span className="font-medium text-amber-800 dark:text-amber-300">
                  Conditional Operating Limits (Mandatory)
                </span>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  value={conditionalNotes}
                  onChange={(e) => setConditionalNotes(e.target.value)}
                  placeholder="Document operating restrictions pending full recalibration..."
                  className="w-full rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                Save Calibration
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Verify Calibration Modal */}
      {verifyCalId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleVerify}
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-teal-600" />
              Verify & Lock Calibration Certificate
            </h3>
            <p className="text-xs text-slate-500">
              Once verified, this calibration certificate is permanently locked against overwrite.
              Recorders cannot self-verify unless Clinic Admin.
            </p>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Reviewer Verification Notes</span>
              <textarea
                required
                minLength={4}
                rows={3}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Confirm review against manufacturer manual and private certificate..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVerifyCalId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
              >
                Verify & Lock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. PREVENTIVE MAINTENANCE SCHEDULING PANEL
// ============================================================================

export const PreventiveMaintenancePanel: React.FC<{
  onFeedback: (msg: string, isError?: boolean) => void;
}> = ({ onFeedback }) => {
  const { t } = useLanguage();
  const actor = useBiomedicalActor();
  const {
    biomedicalAssets,
    equipmentPreventivePlans,
    savePreventivePlanAction,
    generateWorkOrderFromPreventivePlanAction,
    completePreventivePlanCycleAction,
  } = useData();

  const canManagePlans = canActorManagePreventivePlans(actor);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [planTitle, setPlanTitle] = useState('');
  const [intervalDays, setIntervalDays] = useState('90');
  const [intervalBasis, setIntervalBasis] = useState<'Manufacturer Manual' | 'Clinic Approved Policy'>(
    'Manufacturer Manual'
  );
  const [policyReference, setPolicyReference] = useState('');
  const [nextDueDate, setNextDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [checklistText, setChecklistText] = useState('');

  const [completePlanId, setCompletePlanId] = useState<string | null>(null);
  const [completedDate, setCompletedDate] = useState(new Date().toISOString().slice(0, 10));
  const [performedByName, setPerformedByName] = useState('');
  const [checklistSummary, setChecklistSummary] = useState('');
  const [partsAndServiceNotes, setPartsAndServiceNotes] = useState('');

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const items = checklistText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const saved = await savePreventivePlanAction({
        assetId,
        planTitle,
        intervalDays: Number(intervalDays),
        intervalBasis,
        policyReference,
        nextDueDate,
        checklistItems: items.length > 0 ? items : ['Perform scheduled preventive inspection'],
      });
      onFeedback(`Saved preventive maintenance plan ${saved.planCode}.`);
      setShowPlanModal(false);
      setPlanTitle('');
      setChecklistText('');
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to save preventive plan.', true);
    }
  };

  const handleRaiseWorkOrder = async (planId: string) => {
    try {
      const res = await generateWorkOrderFromPreventivePlanAction(planId);
      onFeedback(
        `Maintenance request raised (${res.maintenanceRequestId}) and linked to ${res.updatedPlan.planCode}.`
      );
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to raise work order.', true);
    }
  };

  const handleCompleteCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completePlanId) return;
    try {
      const updated = await completePreventivePlanCycleAction({
        planId: completePlanId,
        completedDate,
        performedByName,
        checklistSummary,
        partsAndServiceNotes,
      });
      onFeedback(
        `Preventive maintenance cycle completed for ${updated.planCode}. Next due: ${updated.nextDueDate}.`
      );
      setCompletePlanId(null);
      setChecklistSummary('');
      setPartsAndServiceNotes('');
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to complete maintenance cycle.', true);
    }
  };

  if (actor?.role === 'Accountant') {
    return (
      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-200">
        {t.biomedicalEquipment.accountantCostOnlyBanner}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-600" />
            Preventive Maintenance Plans ({equipmentPreventivePlans.length})
          </h3>
          <p className="text-xs text-slate-500">{t.biomedicalEquipment.noAutoScheduleDisclosure}</p>
        </div>
        {canManagePlans && (
          <button
            type="button"
            onClick={() => {
              if (biomedicalAssets[0]) setAssetId(biomedicalAssets[0].id);
              setShowPlanModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            {t.biomedicalEquipment.newPreventivePlanBtn}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {equipmentPreventivePlans.length === 0 ? (
          <div className="col-span-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500">
            {t.biomedicalEquipment.noRecordsFound}
          </div>
        ) : (
          equipmentPreventivePlans.map((plan) => {
            const overdue = plan.status === 'Active' && isDateOverdue(plan.nextDueDate);
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-4 bg-white dark:bg-slate-900 space-y-2.5 ${
                  overdue
                    ? 'border-red-300 dark:border-red-800'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                      {plan.planCode} • {plan.assetCode}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {plan.planTitle}
                    </div>
                    <div className="text-xs text-slate-500">
                      {plan.assetName} ({plan.department} • {plan.branchId})
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                      overdue
                        ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                    }`}
                  >
                    {overdue ? 'Overdue' : plan.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 rounded-lg p-2.5">
                  <div>
                    <span className="text-slate-500">Next Due:</span>{' '}
                    <strong className={overdue ? 'text-red-600 dark:text-red-400' : ''}>
                      {plan.nextDueDate}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Interval:</span>{' '}
                    <strong>{plan.intervalDays} days</strong>
                  </div>
                  <div className="col-span-2 text-[11px] text-slate-500">
                    Policy ({plan.intervalBasis}): {plan.policyReference}
                  </div>
                </div>
                <div className="text-xs">
                  <div className="font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Checklist ({plan.checklistItems.length} items) • Completions:{' '}
                    {plan.completionHistory.length}
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {plan.checklistItems.slice(0, 3).map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {canManagePlans && (
                    <button
                      type="button"
                      onClick={() => handleRaiseWorkOrder(plan.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      {t.biomedicalEquipment.generateWorkOrderBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCompletePlanId(plan.id);
                      setPerformedByName(actor?.name || '');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.biomedicalEquipment.completeCycleBtn}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Plan Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white">
              {t.biomedicalEquipment.newPreventivePlanBtn}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Medical Equipment</span>
                <select
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="">Select equipment...</option>
                  {biomedicalAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.assetCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Next Due Date</span>
                <input
                  type="date"
                  required
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium">Plan Title</span>
                <input
                  type="text"
                  required
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="e.g. Quarterly Optics & Fluidics Preventive Service"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Interval (Days)</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={3650}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Interval Basis</span>
                <select
                  value={intervalBasis}
                  onChange={(e) =>
                    setIntervalBasis(
                      e.target.value as 'Manufacturer Manual' | 'Clinic Approved Policy'
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Manufacturer Manual">Manufacturer Manual</option>
                  <option value="Clinic Approved Policy">Clinic Approved Policy</option>
                </select>
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium">Policy / Manual Reference</span>
                <input
                  type="text"
                  required
                  value={policyReference}
                  onChange={(e) => setPolicyReference(e.target.value)}
                  placeholder="e.g. Service Manual Ch. 5 / Clinic SOP-BIO-02"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Checklist Items (one per line)</span>
              <textarea
                rows={3}
                required
                value={checklistText}
                onChange={(e) => setChecklistText(e.target.value)}
                placeholder={'Inspect power cable & grounding\nClean sensor housing'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                Save Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Complete Cycle Modal */}
      {completePlanId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteCycle}
            className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white">
              Complete Preventive Maintenance Cycle
            </h3>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Completed Date</span>
              <input
                type="date"
                required
                value={completedDate}
                onChange={(e) => setCompletedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Performed By</span>
              <input
                type="text"
                required
                value={performedByName}
                onChange={(e) => setPerformedByName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Checklist Verification Summary</span>
              <textarea
                required
                minLength={5}
                rows={2}
                value={checklistSummary}
                onChange={(e) => setChecklistSummary(e.target.value)}
                placeholder="All preventive inspection steps completed and verified..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Parts & Service Notes</span>
              <input
                type="text"
                value={partsAndServiceNotes}
                onChange={(e) => setPartsAndServiceNotes(e.target.value)}
                placeholder="Parts replaced or consumable notes (optional)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompletePlanId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
              >
                Verify Completion
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 6. VENDOR SERVICE LOGS & PRIVATE COMPLIANCE DOCUMENTS PANEL
// ============================================================================

export const VendorServiceDocumentsPanel: React.FC<{
  onFeedback: (msg: string, isError?: boolean) => void;
}> = ({ onFeedback }) => {
  const { t } = useLanguage();
  const actor = useBiomedicalActor();
  const {
    biomedicalAssets,
    serviceVendors,
    equipmentVendorServices,
    equipmentDocuments,
    recordVendorServiceAction,
    registerPrivateEquipmentDocumentAction,
    logPrivateEquipmentDocumentAccessAction,
  } = useData();

  const canLogVendor = canActorManageVendorServices(actor);
  const canUploadDoc = canActorUploadEquipmentDocument(actor);

  const [showVendorModal, setShowVendorModal] = useState(false);
  const [vendorId, setVendorId] = useState('');
  const [assetId, setAssetId] = useState('');
  const [serviceType, setServiceType] = useState<VendorServiceRecordType>('Calibration Service');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [technicianName, setTechnicianName] = useState('');
  const [docVerificationStatus, setDocVerificationStatus] =
    useState<VendorDocumentVerificationStatus>('Unverified');
  const [authorizationEvidenceRef, setAuthorizationEvidenceRef] = useState('');
  const [warrantyClaimRef, setWarrantyClaimRef] = useState('');
  const [repairCostRupees, setRepairCostRupees] = useState('0');
  const [outcomeSummary, setOutcomeSummary] = useState('');

  const [showDocModal, setShowDocModal] = useState(false);
  const [docAssetId, setDocAssetId] = useState('');
  const [docType, setDocType] = useState<EquipmentDocumentType>('Calibration Certificate');
  const [docTitle, setDocTitle] = useState('');
  const [docStorageKey, setDocStorageKey] = useState('private/biomedical/branch-main/');
  const [docFileName, setDocFileName] = useState('');
  const [docMimeType, setDocMimeType] = useState('application/pdf');
  const [docSizeBytes, setDocSizeBytes] = useState('204800');
  const [docChangeNotes, setDocChangeNotes] = useState('Initial upload');

  const handleLogVendorService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rec = await recordVendorServiceAction({
        vendorId,
        assetId,
        serviceType,
        visitDate,
        technicianName,
        authorizationEvidenceRef: authorizationEvidenceRef.trim() || undefined,
        documentVerificationStatus: docVerificationStatus,
        warrantyClaimReference: warrantyClaimRef.trim() || undefined,
        repairCostPaise: Math.round((Number(repairCostRupees) || 0) * 100),
        outcomeSummary,
        onTimeCompleted: true,
      });
      onFeedback(`Logged vendor service record ${rec.serviceCode}.`);
      setShowVendorModal(false);
      setOutcomeSummary('');
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to record vendor service.', true);
    }
  };

  const handleUploadPrivateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const rec = await registerPrivateEquipmentDocumentAction({
        assetId: docAssetId,
        documentType: docType,
        title: docTitle,
        storageKey: docStorageKey,
        fileName: docFileName,
        mimeType: docMimeType,
        fileSizeBytes: Number(docSizeBytes) || 1024,
        changeNotes: docChangeNotes,
      });
      onFeedback(`Registered private equipment document ${rec.documentCode} (v${rec.versionNumber}).`);
      setShowDocModal(false);
      setDocTitle('');
      setDocFileName('');
    } catch (err: any) {
      onFeedback(err?.message || 'Failed to register private document.', true);
    }
  };

  const handleAccessDoc = async (documentId: string, accessType: 'Viewed' | 'Downloaded') => {
    try {
      const audit = await logPrivateEquipmentDocumentAccessAction({ documentId, accessType });
      onFeedback(`Audited private document ${accessType.toLowerCase()} (${audit.referenceCode}).`);
    } catch (err: any) {
      onFeedback(err?.message || 'Document access denied.', true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Vendor Service Records */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white">
              Authorized Biomedical Vendor Service & Cost Log ({equipmentVendorServices.length})
            </h3>
            <p className="text-xs text-slate-500">
              Reuses clinic Service Vendors. Never fabricates vendor certifications — verification
              requires clinic-recorded evidence reference.
            </p>
          </div>
          {canLogVendor && (
            <button
              type="button"
              onClick={() => {
                if (serviceVendors[0]) setVendorId(serviceVendors[0].id);
                if (biomedicalAssets[0]) setAssetId(biomedicalAssets[0].id);
                setShowVendorModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2540] hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              {t.biomedicalEquipment.logVendorServiceBtn}
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 text-left text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3">Ref / Visit</th>
                <th className="py-2.5 px-3">Vendor & Tech</th>
                <th className="py-2.5 px-3">Equipment / Type</th>
                <th className="py-2.5 px-3">Doc Verification</th>
                <th className="py-2.5 px-3 text-right">Repair / Service Cost</th>
              </tr>
            </thead>
            <tbody>
              {equipmentVendorServices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    {t.biomedicalEquipment.noRecordsFound}
                  </td>
                </tr>
              ) : (
                equipmentVendorServices.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#0A2540] dark:text-teal-300">
                        {s.serviceCode}
                      </div>
                      <div className="text-[11px] text-slate-500">{s.visitDate}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium">{s.vendorName}</div>
                      <div className="text-[11px] text-slate-500">{s.technicianName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium">
                        {s.assetName} ({s.assetCode})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.serviceType}
                        {s.warrantyClaimReference ? ` • Warranty: ${s.warrantyClaimReference}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          s.documentVerificationStatus === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {s.documentVerificationStatus}
                      </span>
                      {s.authorizationEvidenceRef && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Ref: {s.authorizationEvidenceRef}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-teal-700 dark:text-teal-300">
                      {formatInrFromPaise(s.repairCostPaise)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Private Calibration & Maintenance Documents */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <FileLock2 className="w-4 h-4 text-teal-600" />
              Private Calibration & Maintenance Documents ({equipmentDocuments.length})
            </h3>
            <p className="text-xs text-slate-500">
              {t.biomedicalEquipment.noUnverifiedEncryptionDisclosure}
            </p>
          </div>
          {canUploadDoc && (
            <button
              type="button"
              onClick={() => {
                if (biomedicalAssets[0]) setDocAssetId(biomedicalAssets[0].id);
                setShowDocModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
            >
              <FilePlus2 className="w-4 h-4" />
              {t.biomedicalEquipment.uploadPrivateDocBtn}
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 text-left text-slate-500 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3">Code / Version</th>
                <th className="py-2.5 px-3">Title & Type</th>
                <th className="py-2.5 px-3">Equipment</th>
                <th className="py-2.5 px-3">Private Storage Key</th>
                <th className="py-2.5 px-3 text-right">Audited Access</th>
              </tr>
            </thead>
            <tbody>
              {equipmentDocuments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    {t.biomedicalEquipment.noRecordsFound}
                  </td>
                </tr>
              ) : (
                equipmentDocuments.map((d) => (
                  <tr key={d.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#0A2540] dark:text-teal-300">
                        {d.documentCode}
                      </div>
                      <div className="text-[11px] text-slate-500">v{d.versionNumber}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">{d.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {d.documentType} • {d.mimeType} • {(d.fileSizeBytes / 1024).toFixed(0)} KB
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div>{d.assetCode}</div>
                      <div className="text-[11px] text-slate-500">{d.department}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {d.storageKey}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAccessDoc(d.id, 'Viewed')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                        >
                          <Eye className="w-3 h-3" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAccessDoc(d.id, 'Downloaded')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-[11px]"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Vendor Service Modal */}
      {showVendorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleLogVendorService}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white">
              {t.biomedicalEquipment.logVendorServiceBtn}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Authorized Service Vendor</span>
                <select
                  required
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="">Select vendor...</option>
                  {serviceVendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vendorCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Medical Equipment</span>
                <select
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="">Select equipment...</option>
                  {biomedicalAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.assetCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Service Type</span>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as VendorServiceRecordType)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Calibration Service">Calibration Service</option>
                  <option value="Preventive Maintenance">Preventive Maintenance</option>
                  <option value="Corrective Repair">Corrective Repair</option>
                  <option value="Warranty Claim">Warranty Claim</option>
                  <option value="Safety Inspection">Safety Inspection</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Visit Date</span>
                <input
                  type="date"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Service Engineer</span>
                <input
                  type="text"
                  required
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Cost (INR)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={repairCostRupees}
                  onChange={(e) => setRepairCostRupees(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Document Verification Status</span>
                <select
                  value={docVerificationStatus}
                  onChange={(e) =>
                    setDocVerificationStatus(e.target.value as VendorDocumentVerificationStatus)
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Unverified">Unverified</option>
                  <option value="Verified">Verified (Evidence Ref Required)</option>
                  <option value="Expired">Expired</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Evidence / Warranty Ref</span>
                <input
                  type="text"
                  value={
                    serviceType === 'Warranty Claim' ? warrantyClaimRef : authorizationEvidenceRef
                  }
                  onChange={(e) =>
                    serviceType === 'Warranty Claim'
                      ? setWarrantyClaimRef(e.target.value)
                      : setAuthorizationEvidenceRef(e.target.value)
                  }
                  placeholder={
                    serviceType === 'Warranty Claim' ? 'Warranty claim number' : 'AMC / Service report ref'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-medium">Service Outcome Summary</span>
              <textarea
                required
                minLength={5}
                rows={2}
                value={outcomeSummary}
                onChange={(e) => setOutcomeSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowVendorModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-semibold"
              >
                Save Vendor Service
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Register Private Document Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleUploadPrivateDoc}
            className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-base font-semibold text-[#0A2540] dark:text-white flex items-center gap-2">
              <FileLock2 className="w-5 h-5 text-teal-600" />
              {t.biomedicalEquipment.uploadPrivateDocBtn}
            </h3>
            <p className="text-xs text-slate-500">
              Private clinic storage keys only (e.g. private/biomedical/...). Public URLs are
              blocked. Allowed types: PDF, PNG, JPEG (max 10 MB).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Medical Equipment</span>
                <select
                  required
                  value={docAssetId}
                  onChange={(e) => setDocAssetId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="">Select equipment...</option>
                  {biomedicalAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.assetCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Document Type</span>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as EquipmentDocumentType)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="Calibration Certificate">Calibration Certificate</option>
                  <option value="Inspection Report">Inspection Report</option>
                  <option value="Maintenance Work Report">Maintenance Work Report</option>
                  <option value="Service Invoice">Service Invoice</option>
                  <option value="Warranty Document">Warranty Document</option>
                  <option value="Manufacturer Manual">Manufacturer Manual</option>
                </select>
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium">Document Title</span>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Annual Ultrasound Calibration Certificate"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="font-medium">Private Storage Key (No Public URLs)</span>
                <input
                  type="text"
                  required
                  value={docStorageKey}
                  onChange={(e) => setDocStorageKey(e.target.value)}
                  placeholder="private/biomedical/branch-main/cert_usg_2026.pdf"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">File Name</span>
                <input
                  type="text"
                  required
                  value={docFileName}
                  onChange={(e) => setDocFileName(e.target.value)}
                  placeholder="cert_usg_2026.pdf"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">MIME Type</span>
                <select
                  value={docMimeType}
                  onChange={(e) => setDocMimeType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                >
                  <option value="application/pdf">application/pdf</option>
                  <option value="image/png">image/png</option>
                  <option value="image/jpeg">image/jpeg</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">File Size (Bytes, max 10 MB)</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={10485760}
                  value={docSizeBytes}
                  onChange={(e) => setDocSizeBytes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Version Change Notes</span>
                <input
                  type="text"
                  required
                  value={docChangeNotes}
                  onChange={(e) => setDocChangeNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold"
              >
                Register Document
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
