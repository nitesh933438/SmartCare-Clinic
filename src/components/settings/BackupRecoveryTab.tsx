import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { BackupCategory, BackupFileFormat } from '../../types/clinic';
import {
  ALL_BACKUP_CATEGORIES,
  BackupDomainGroup,
  BackupManifest,
  RecoveryVerificationReport,
  RestoreExecutionProgress,
  RestoreExecutionSummary,
  RestoreValidationReport,
} from '../../lib/backupManager';
import {
  Database,
  Download,
  Upload,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileCheck,
  History,
  Info,
  ShieldCheck,
  Play,
  Lock,
} from 'lucide-react';

const DOMAIN_ORDER: BackupDomainGroup[] = [
  'Clinical & Continuity',
  'Pharmacy & Procurement',
  'Finance & Payroll',
  'Staff Operations',
  'Consent, Documents & Audit',
  'Clinic Settings',
];

export const BackupRecoveryTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    backupHistory,
    exportClinicBackup,
    validateRestoreBundle,
    applyValidatedRestore,
    runSafeRecoveryVerification,
    formatDateTime,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';

  const [selectedCategories, setSelectedCategories] = useState<BackupCategory[]>(
    ALL_BACKUP_CATEGORIES.map((c) => c.id)
  );
  const [exportFormat, setExportFormat] = useState<BackupFileFormat>('JSON');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string>('');
  const [lastManifest, setLastManifest] = useState<BackupManifest | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Staged Restore workflow state
  const [rawRestoreJson, setRawRestoreJson] = useState<string>('');
  const [uploadedFilename, setUploadedFilename] = useState<string>('');
  const [validationReport, setValidationReport] = useState<RestoreValidationReport | null>(null);
  const [validating, setValidating] = useState(false);
  const [confirmSafetyChecked, setConfirmSafetyChecked] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [applyingRestore, setApplyingRestore] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<RestoreExecutionProgress | null>(null);
  const [restoreSummary, setRestoreSummary] = useState<RestoreExecutionSummary | null>(null);

  // Safe synthetic verification state
  const [runningVerification, setRunningVerification] = useState(false);
  const [verificationReport, setVerificationReport] = useState<RecoveryVerificationReport | null>(null);

  const groupedCategories = useMemo(() => {
    const map = new Map<BackupDomainGroup, typeof ALL_BACKUP_CATEGORIES>();
    DOMAIN_ORDER.forEach((d) => map.set(d, []));
    ALL_BACKUP_CATEGORIES.forEach((cat) => {
      const list = map.get(cat.domain) || [];
      list.push(cat);
      map.set(cat.domain, list);
    });
    return map;
  }, []);

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Backup &amp; Recovery Restricted to Clinic Admins
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Only active Clinic Admins can export clinic datasets, view backup manifests, run recovery verification, or execute staged restores.
        </p>
      </div>
    );
  }

  const toggleCategory = (cat: BackupCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleExport = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    setLastManifest(null);
    if (selectedCategories.length === 0) {
      setStatusError('Select at least one data category to export.');
      return;
    }

    setExporting(true);
    setExportProgress('Starting paginated export...');
    try {
      const { record, content, filename, manifest } = await exportClinicBackup(
        selectedCategories,
        exportFormat,
        (label, completed, total) => {
          setExportProgress(`Reading ${label} (${completed}/${total})...`);
        }
      );

      if (manifest) {
        setLastManifest(manifest);
      }

      const mimeType =
        exportFormat === 'JSON' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8';
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setStatusSuccess(
        `Generated ${record.format} backup ${record.backupId} (${record.totalRecords} records, SHA-256: ${record.checksumSha256.slice(0, 12)}...).`
      );
    } catch (err: any) {
      setStatusError(err?.message || 'Backup export failed.');
    } finally {
      setExporting(false);
      setExportProgress('');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setValidationReport(null);
    setRestoreProgress(null);
    setRestoreSummary(null);
    setConfirmSafetyChecked(false);
    setConfirmText('');
    setStatusError(null);
    setStatusSuccess(null);

    if (!file) return;
    setUploadedFilename(file.name);
    const text = await file.text();
    setRawRestoreJson(text);
  };

  const handleValidateRestore = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    setRestoreSummary(null);
    if (!rawRestoreJson.trim()) {
      setStatusError('Upload a SmartCare JSON backup file before running integrity checks.');
      return;
    }
    setValidating(true);
    try {
      const report = await validateRestoreBundle(rawRestoreJson);
      setValidationReport(report);
    } catch (err: any) {
      setStatusError(err?.message || 'Restore validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleApplyRestore = async () => {
    if (!validationReport?.valid) return;
    setStatusError(null);
    setStatusSuccess(null);
    setApplyingRestore(true);
    setRestoreProgress(null);
    try {
      const summary = await applyValidatedRestore(validationReport, confirmText, (prog) => {
        setRestoreProgress(prog);
      });
      setRestoreSummary(summary);
      setStatusSuccess(
        `Staged restore ${summary.backupId} [${summary.status}]: ${summary.addedCount} added, ${summary.updatedCount} updated, ${summary.skippedDuplicates} skipped.`
      );
      setValidationReport(null);
      setRawRestoreJson('');
      setUploadedFilename('');
      setConfirmSafetyChecked(false);
      setConfirmText('');
    } catch (err: any) {
      setStatusError(err?.message || 'Restore execution failed.');
    } finally {
      setApplyingRestore(false);
    }
  };

  const handleRunSafeVerification = async () => {
    setStatusError(null);
    setStatusSuccess(null);
    setRunningVerification(true);
    try {
      const report = await runSafeRecoveryVerification();
      setVerificationReport(report);
      setStatusSuccess(
        `Synthetic recovery verification ${report.runId} completed (${report.checks.filter((c) => c.passed).length}/${report.checks.length} checks passed; zero production writes).`
      );
    } catch (err: any) {
      setStatusError(err?.message || 'Recovery verification suite failed.');
    } finally {
      setRunningVerification(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Honest Free-Tier, Plaintext & R2 Separation Disclosure */}
      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 space-y-2 text-xs text-amber-950 dark:text-amber-200">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Spark Free Tier &amp; Security Disclosure (Manual Exports · Unencrypted Plaintext · Metadata-Only Documents)
            </p>
            <ul className="list-disc pl-4 text-[11px] space-y-0.5 opacity-95">
              <li>
                <strong>No Automated Cloud Scheduling:</strong> Firebase Spark free tier does not run scheduled Cloud Functions. Perform manual exports here regularly.
              </li>
              <li>
                <strong>Plaintext Verified via SHA-256 (Not Encrypted):</strong> Exports are unencrypted structured JSON/CSV files signed with a canonical SHA-256 tamper-detection checksum. Store downloaded backup files in encrypted offline storage. Passwords, OAuth tokens, and API secrets are always stripped.
              </li>
              <li>
                <strong>R2 Attachment Files Excluded from JSON/CSV:</strong> Patient document metadata (<code>patientDocuments</code> + SHA-256 checksums + R2 object keys) is included, while raw binary attachment files in Cloudflare R2 must be backed up separately at the R2 bucket level.
              </li>
              <li>
                <strong>Governance, Retention Holds &amp; DR Drills:</strong> Policy definitions, retention holds, versioned Disaster Recovery Plans, isolated recovery drills, and continuity incidents are managed in the <strong>Business Continuity &amp; Recovery</strong> workspace.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {statusError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}
      {statusSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusSuccess}</span>
        </div>
      )}

      {/* 1. Paginated Data Export Builder */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Complete Paginated Clinic Backup &amp; Manifest Export
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Uses cursor pagination across all {ALL_BACKUP_CATEGORIES.length} clinic domains including patient visit subcollections, follow-ups, consents, and document metadata.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedCategories(ALL_BACKUP_CATEGORIES.map((c) => c.id))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer"
            >
              Select All ({ALL_BACKUP_CATEGORIES.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-rose-400 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {DOMAIN_ORDER.map((domain) => {
            const items = groupedCategories.get(domain) || [];
            if (items.length === 0) return null;
            return (
              <div key={domain} className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {domain} ({items.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {items.map((cat) => {
                    const checked = selectedCategories.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-teal-50/40 dark:bg-teal-950/20 border-teal-300 dark:border-teal-800'
                            : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat.id)}
                          className="mt-0.5 rounded border-slate-300 text-teal-600"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {cat.label}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {cat.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Export Format:</span>
            {(['JSON', 'CSV'] as BackupFileFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setExportFormat(fmt)}
                className={`px-3 py-1.5 rounded-lg border font-mono font-semibold cursor-pointer ${
                  exportFormat === fmt
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-600'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {fmt}
              </button>
            ))}
            {exportProgress && (
              <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
                {exportProgress}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={exporting || selectedCategories.length === 0}
            onClick={handleExport}
            className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>
              {exporting
                ? 'Exporting & Hashing...'
                : `Export ${exportFormat} (${selectedCategories.length} categories)`}
            </span>
          </button>
        </div>

        {lastManifest && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>Manifest {lastManifest.backupId}</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                {lastManifest.schemaVersion} · {lastManifest.pagination.mode}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
              <div>
                <span className="text-slate-400">Total Records: </span>
                <strong>{lastManifest.totalRecords}</strong>
              </div>
              <div>
                <span className="text-slate-400">Collections: </span>
                <strong>{lastManifest.collectionsIncluded.length}</strong>
              </div>
              <div>
                <span className="text-slate-400">Encrypted: </span>
                <strong className="text-amber-600">False (Plaintext)</strong>
              </div>
              <div className="truncate">
                <span className="text-slate-400">SHA-256: </span>
                <strong>{lastManifest.checksumSha256.slice(0, 14)}…</strong>
              </div>
            </div>
            {lastManifest.warnings.length > 0 && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5">
                {lastManifest.warnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. Safe Recovery Verification Suite */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Safe Recovery Verification Mode (Fictional Test Dataset)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Verifies export bundle generation, secret redaction, SHA-256 tamper rejection, orphan-reference detection, and staged dry-run counts in memory without modifying production records.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={runningVerification}
            onClick={handleRunSafeVerification}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningVerification ? 'Verifying...' : 'Run Safe Recovery Verification'}</span>
          </button>
        </div>

        {verificationReport && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold flex items-center gap-1.5">
                {verificationReport.overallPassed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                )}
                <span>
                  Verification {verificationReport.runId}:{' '}
                  {verificationReport.overallPassed ? 'ALL CHECKS PASSED' : 'FAILURES DETECTED'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Bundle: {verificationReport.syntheticBundleId} · {verificationReport.syntheticRecordCount} fictional records
              </span>
            </div>

            <div className="space-y-1.5">
              {verificationReport.checks.map((chk, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{chk.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{chk.details}</div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-bold shrink-0 ${
                      chk.passed ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {chk.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Staged Non-Destructive Restore Workflow */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <FileCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Staged Non-Destructive Restore Workflow
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              10-stage integrity pipeline: selects file → verifies SHA-256 &amp; schema → checks cross-domain references → previews create/update/skip counts → applies bounded batches with explicit Admin confirmation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 cursor-pointer font-medium">
            <Upload className="w-4 h-4 text-teal-600" />
            <span>{uploadedFilename || 'Select JSON Backup File...'}</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelected}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={!rawRestoreJson || validating}
            onClick={handleValidateRestore}
            className="px-4 py-2 rounded-lg bg-slate-800 dark:bg-slate-700 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {validating ? 'Running Integrity & Reference Checks...' : 'Validate & Preview Restore'}
          </button>
        </div>

        {validationReport && (
          <div
            className={`p-4 rounded-xl border space-y-4 text-xs ${
              validationReport.valid
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {validationReport.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-800 dark:text-emerald-300">
                      Integrity &amp; Referential Checks Passed ({validationReport.backupId || 'v1/v2'})
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span className="text-rose-800 dark:text-rose-300">
                      Backup Validation Rejected
                    </span>
                  </>
                )}
              </div>
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {validationReport.schemaVersion} · {validationReport.encryptionStatus}
              </span>
            </div>

            {validationReport.errors.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-rose-700 dark:text-rose-300">
                {validationReport.errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Records in File</div>
                <div className="font-mono font-bold tabular-nums text-sm">
                  {validationReport.totalRecordsInFile}
                </div>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">New Creates</div>
                <div className="font-mono font-bold tabular-nums text-sm text-emerald-600">
                  {validationReport.createCount}
                </div>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Safe Config Updates</div>
                <div className="font-mono font-bold tabular-nums text-sm text-teal-600">
                  {validationReport.updateCount}
                </div>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Protected / Skips</div>
                <div className="font-mono font-bold tabular-nums text-sm text-amber-600">
                  {validationReport.skipCount}
                </div>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">SHA-256 Checksum</div>
                <div className="font-semibold text-xs mt-0.5">
                  {validationReport.checksumMatched ? 'Matched' : 'Mismatch'}
                </div>
              </div>
            </div>

            {validationReport.categorySummary.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Category</th>
                      <th className="py-2 px-3 font-semibold text-right">Incoming</th>
                      <th className="py-2 px-3 font-semibold text-right">Create</th>
                      <th className="py-2 px-3 font-semibold text-right">Update</th>
                      <th className="py-2 px-3 font-semibold text-right">Skip</th>
                      <th className="py-2 px-3 font-semibold">Protection Policy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {validationReport.categorySummary.map((row) => (
                      <tr key={row.category}>
                        <td className="py-1.5 px-3 font-mono font-semibold">{row.category}</td>
                        <td className="py-1.5 px-3 text-right font-mono">{row.incomingCount}</td>
                        <td className="py-1.5 px-3 text-right font-mono text-emerald-600 font-semibold">
                          {row.createCount}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-teal-600 font-semibold">
                          {row.updateCount}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-amber-600 font-semibold">
                          {row.skipCount}
                        </td>
                        <td className="py-1.5 px-3 text-slate-500">{row.protectionPolicy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {validationReport.warnings.length > 0 && (
              <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                {validationReport.warnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            )}

            {validationReport.valid && (
              <div className="pt-3 border-t border-emerald-200 dark:border-emerald-800 space-y-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmSafetyChecked}
                    onChange={(e) => setConfirmSafetyChecked(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600"
                  />
                  <span className="text-slate-800 dark:text-slate-200">
                    I confirm this non-destructive staged restore will preserve existing clinical, financial, and audit records untouched and only add {validationReport.createCount} missing record(s) and {validationReport.updateCount} newer setting document(s).
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="Type RESTORE to confirm"
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={
                      !confirmSafetyChecked ||
                      confirmText.trim() !== 'RESTORE' ||
                      applyingRestore
                    }
                    onClick={handleApplyRestore}
                    className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {applyingRestore ? 'Executing Batches...' : 'Apply Staged Restore'}
                  </button>
                </div>

                {restoreProgress && (
                  <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]">
                    Stage: {restoreProgress.stage} · Batches: {restoreProgress.completedBatches}/{restoreProgress.totalBatches} · Added: {restoreProgress.addedCount} · Updated: {restoreProgress.updatedCount} · Skipped: {restoreProgress.skippedCount} · Errors: {restoreProgress.errorCount}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {restoreSummary && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-xs space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">
              Restore Summary ({restoreSummary.backupId}): {restoreSummary.status}
            </div>
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
              Added: {restoreSummary.addedCount} · Updated: {restoreSummary.updatedCount} · Skipped Protected/Existing: {restoreSummary.skippedDuplicates} · Batches: {restoreSummary.completedBatches}/{restoreSummary.totalBatches}
            </div>
            {restoreSummary.errors.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5">
                {restoreSummary.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* 4. Backup & Restore Verification History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <History className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Backup &amp; Recovery Verification History
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Backup ID</th>
                <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                <th className="py-2.5 px-4 font-semibold">Format / Scope</th>
                <th className="py-2.5 px-4 font-semibold">Initiated By</th>
                <th className="py-2.5 px-4 font-semibold">Status &amp; Integrity</th>
                <th className="py-2.5 px-4 font-semibold text-right">Records</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {backupHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No backup exports, restore validations, or recovery verifications recorded yet.
                  </td>
                </tr>
              ) : (
                backupHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                      <div>{item.backupId}</div>
                      <div className="text-[10px] text-slate-400 font-normal truncate max-w-44">
                        {item.fileReference}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {formatDateTime(item.exportDate)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {item.format}
                      </span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.categories.length} category(ies)
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {item.initiatedByName}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.status}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {item.verificationStatus} · {item.checksumSha256.slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {item.totalRecords}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
