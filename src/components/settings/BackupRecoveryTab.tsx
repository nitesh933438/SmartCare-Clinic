import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { BackupCategory, BackupFileFormat } from '../../types/clinic';
import { ALL_BACKUP_CATEGORIES, RestoreValidationReport } from '../../lib/backupManager';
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
} from 'lucide-react';

export const BackupRecoveryTab: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    backupHistory,
    exportClinicBackup,
    validateRestoreBundle,
    applyValidatedRestore,
    formatDateTime,
  } = useData();

  const isAdmin = currentUser?.role === 'Admin';

  const [selectedCategories, setSelectedCategories] = useState<BackupCategory[]>(
    ALL_BACKUP_CATEGORIES.map((c) => c.id)
  );
  const [exportFormat, setExportFormat] = useState<BackupFileFormat>('JSON');
  const [exporting, setExporting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  // Restore validation state
  const [rawRestoreJson, setRawRestoreJson] = useState<string>('');
  const [uploadedFilename, setUploadedFilename] = useState<string>('');
  const [validationReport, setValidationReport] = useState<RestoreValidationReport | null>(null);
  const [validating, setValidating] = useState(false);
  const [confirmSafetyChecked, setConfirmSafetyChecked] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [applyingRestore, setApplyingRestore] = useState(false);

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Backup &amp; Recovery Restricted to Clinic Admins
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Only active Clinic Admins can export clinic datasets, view backup history, or run backup restore validation.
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
    if (selectedCategories.length === 0) {
      setStatusError('Select at least one data category to export.');
      return;
    }

    setExporting(true);
    try {
      const { record, content, filename } = await exportClinicBackup(
        selectedCategories,
        exportFormat
      );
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
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setValidationReport(null);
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
    if (!rawRestoreJson.trim()) {
      setStatusError('Upload a SmartCare JSON backup file before validating.');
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
    try {
      const res = await applyValidatedRestore(validationReport, confirmText);
      setStatusSuccess(
        `Non-destructive restore applied: ${res.addedCount} new record(s) merged; ${res.skippedDuplicates} existing record(s) and audit logs preserved untouched.`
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

  return (
    <div className="space-y-5">
      {/* Free-tier limitation notice */}
      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Free-Tier Spark Mode: Manual Verified Exports Only</p>
          <p className="text-[11px] opacity-90 mt-0.5">
            Automated background cloud scheduling (Cloud Scheduler / Cloud Functions) is not enabled on the Firebase free plan. Download verified JSON/CSV backups regularly and store them securely offline. All exports automatically strip credentials, tokens, and secret keys.
          </p>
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

      {/* Manual Data Export Builder */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Structured Clinic Backup &amp; Export
            </h3>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {ALL_BACKUP_CATEGORIES.map((cat) => {
            const checked = selectedCategories.includes(cat.id);
            return (
              <label
                key={cat.id}
                className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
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

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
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
                ? 'Generating Checksum...'
                : `Export ${exportFormat} (${selectedCategories.length} categories)`}
            </span>
          </button>
        </div>
      </div>

      {/* Safe Restore Validation & Recovery */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <FileCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Safe Restore Validation &amp; Non-Destructive Recovery
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Validates schema version, SHA-256 integrity checksum, and duplicate IDs before merging only missing records. Audit logs are never modified or erased.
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
            {validating ? 'Validating Checksum...' : 'Validate Backup Integrity'}
          </button>
        </div>

        {validationReport && (
          <div
            className={`p-4 rounded-xl border space-y-3 text-xs ${
              validationReport.valid
                ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {validationReport.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-800 dark:text-emerald-300">
                      Backup Integrity Verified (SHA-256 Match)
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
                Schema: {validationReport.schemaVersion}
              </span>
            </div>

            {validationReport.errors.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-rose-700 dark:text-rose-300">
                {validationReport.errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            )}

            {validationReport.categorySummary.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] text-slate-500">Records in File</div>
                  <div className="font-mono font-bold tabular-nums text-sm">
                    {validationReport.totalRecordsInFile}
                  </div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] text-slate-500">New Records to Add</div>
                  <div className="font-mono font-bold tabular-nums text-sm text-emerald-600">
                    {validationReport.newNonDuplicateCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] text-slate-500">Duplicates Skipped</div>
                  <div className="font-mono font-bold tabular-nums text-sm text-amber-600">
                    {validationReport.duplicateIdsCount}
                  </div>
                </div>
                <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] text-slate-500">Checksum Status</div>
                  <div className="font-semibold text-xs mt-0.5">
                    {validationReport.checksumMatched ? 'Matched' : 'Mismatch'}
                  </div>
                </div>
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
                    I confirm this non-destructive merge will preserve existing clinic records and audit logs untouched and only import {validationReport.newNonDuplicateCount} missing record(s).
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
                    {applyingRestore ? 'Applying Merge...' : 'Apply Safe Restore'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Backup & Validation History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <History className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Backup &amp; Restore Verification History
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
                <th className="py-2.5 px-4 font-semibold">Status &amp; Verification</th>
                <th className="py-2.5 px-4 font-semibold text-right">Records</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {backupHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No backup exports or restore validations recorded yet.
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
