import React, { useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { AuditResult } from '../types/clinic';
import {
  History,
  Search,
  Download,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
} from 'lucide-react';

export const AuditLogsPage: React.FC = () => {
  const { t } = useLanguage();
  const { currentUser } = useAuth();
  const { auditLogs, canPerform, logAction, logAccessDenied, userPreferences, formatDateTime } =
    useData();

  const pageSize = userPreferences.tablePageSize || 15;

  const canViewLogs = canPerform('auditLogs', 'view');
  const isAdmin = currentUser?.role === 'Admin';
  const canExportLogs = isAdmin && canPerform('auditLogs', 'export');

  const [searchQuery, setSearchQuery] = useState('');
  const [targetLookup, setTargetLookup] = useState('');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [selectedResult, setSelectedResult] = useState<'all' | AuditResult>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const uniqueModules = useMemo(() => {
    const set = new Set<string>(auditLogs.map((l) => l.module));
    return Array.from(set).sort();
  }, [auditLogs]);

  const uniqueActions = useMemo(() => {
    const set = new Set<string>(auditLogs.map((l) => l.action));
    return Array.from(set).sort();
  }, [auditLogs]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetQ = targetLookup.trim().toLowerCase();

    return auditLogs.filter((log) => {
      if (selectedModule !== 'all' && log.module !== selectedModule) return false;
      if (selectedAction !== 'all' && log.action !== selectedAction) return false;

      const logResult = log.result || 'Success';
      if (selectedResult !== 'all' && logResult !== selectedResult) return false;

      const logDate = log.timestamp.slice(0, 10);
      if (startDate && logDate < startDate) return false;
      if (endDate && logDate > endDate) return false;

      if (targetQ) {
        const tId = (log.targetId || '').toLowerCase();
        if (!tId.includes(targetQ) && !log.details.toLowerCase().includes(targetQ)) return false;
      }

      if (q) {
        const matchesSearch =
          log.action.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          log.userName.toLowerCase().includes(q) ||
          (log.staffId || '').toLowerCase().includes(q) ||
          (log.actorUid || '').toLowerCase().includes(q) ||
          (log.targetId || '').toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [
    auditLogs,
    searchQuery,
    targetLookup,
    selectedModule,
    selectedAction,
    selectedResult,
    startDate,
    endDate,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLogs = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const metrics = useMemo(() => {
    let success = 0;
    let deniedOrFailed = 0;
    let securityAndRbac = 0;
    for (const l of auditLogs) {
      const r = l.result || 'Success';
      if (r === 'Success') success += 1;
      else deniedOrFailed += 1;
      if (
        l.module === 'Staff & Roles' ||
        l.module === 'Security' ||
        l.module === 'Authentication' ||
        l.module === 'Settings'
      ) {
        securityAndRbac += 1;
      }
    }
    return { total: auditLogs.length, success, deniedOrFailed, securityAndRbac };
  }, [auditLogs]);

  const handleExportCsv = async () => {
    if (!canExportLogs) {
      await logAccessDenied('auditLogs', 'export', 'audit_logs_csv');
      return;
    }

    const headers = [
      'ID',
      'Timestamp',
      'Actor UID',
      'Staff ID',
      'Staff Name',
      'Role',
      'Module',
      'Action',
      'Target ID',
      'Result',
      'Reason',
      'Details',
    ];

    const escapeCell = (val: unknown) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = filtered.map((l) =>
      [
        l.id,
        l.timestamp,
        l.actorUid || '',
        l.staffId || '',
        l.userName,
        l.userRole,
        l.module,
        l.action,
        l.targetId || '',
        l.result || 'Success',
        l.reason || '',
        l.details,
      ]
        .map(escapeCell)
        .join(',')
    );

    const csvContent = [headers.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartcare-audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    await logAction(
      'AUDIT_LOGS_EXPORTED',
      'Audit Logs',
      `Exported ${filtered.length} audit log record(s) to CSV.`,
      currentUser?.name,
      { targetId: 'audit_logs_csv', metadata: { exportedCount: filtered.length } }
    );
  };

  if (!canViewLogs) {
    return (
      <div className="max-w-xl mx-auto mt-12 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-8 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Audit Trail Access Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your role ({currentUser?.role}) does not have permission to view immutable clinic audit logs. Contact a Clinic Admin if you require audit access.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span>{t.nav.auditLogs}</span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Append-Only
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Sanitized Clinical, Financial, Security & RBAC Governance Audit Trail (Sensitive tokens/clinical notes excluded)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canExportLogs ? (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV ({filtered.length})</span>
            </button>
          ) : (
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>CSV Export restricted to Clinic Admin</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Logged Events</span>
            <History className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.total}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Successful Operations</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.success}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Denied / Failed Attempts</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.deniedOrFailed}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Auth, RBAC & Settings Events</span>
            <ShieldCheck className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {metrics.securityAndRbac}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search staff, UID, action or details..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <input
            type="text"
            value={targetLookup}
            onChange={(e) => {
              setTargetLookup(e.target.value);
              setPage(1);
            }}
            placeholder="Target Record Lookup (e.g. INV-..., SC-2026-..., SC-EMP-...)"
            className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
          />

          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by audit module"
            value={selectedModule}
            onChange={(e) => {
              setSelectedModule(e.target.value);
              setPage(1);
            }}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <option value="all">All Modules</option>
            {uniqueModules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by audit action"
            value={selectedAction}
            onChange={(e) => {
              setSelectedAction(e.target.value);
              setPage(1);
            }}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <option value="all">All Action Types</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by outcome"
            value={selectedResult}
            onChange={(e) => {
              setSelectedResult(e.target.value as 'all' | AuditResult);
              setPage(1);
            }}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <option value="all">All Results</option>
            <option value="Success">Success</option>
            <option value="Denied">Denied</option>
            <option value="Failure">Failure</option>
          </select>

          {(searchQuery ||
            targetLookup ||
            selectedModule !== 'all' ||
            selectedAction !== 'all' ||
            selectedResult !== 'all' ||
            startDate ||
            endDate) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTargetLookup('');
                setSelectedModule('all');
                setSelectedAction('all');
                setSelectedResult('all');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              className="text-xs text-teal-600 dark:text-teal-400 hover:underline px-2 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Append-only Audit Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                <th className="py-3 px-4 font-mono">Timestamp</th>
                <th className="py-3 px-4">Staff Operator</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target ID</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4">Sanitized Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginatedLogs.map((log) => {
                const outcome = log.result || 'Success';
                return (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {log.userName}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {log.userRole} · {log.staffId || 'SC-EMP-000'}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-teal-700 dark:text-teal-400">
                      {log.module}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {log.targetId || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                          outcome === 'Success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : outcome === 'Denied'
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {outcome === 'Success' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        <span>{outcome}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                      <div>{log.details}</div>
                      {log.reason && (
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Reason: {log.reason}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {paginatedLogs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 text-xs">
                    No audit log entries match your current filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} entries
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              aria-label="Previous audit page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              aria-label="Next audit page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
