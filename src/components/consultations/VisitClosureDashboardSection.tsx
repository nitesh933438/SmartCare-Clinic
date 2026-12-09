import React from 'react';
import { VisitClosureDashboardMetrics } from '../../types/clinic';
import { Building2, ClipboardCheck, FileWarning, FlaskConical, IndianRupee, CalendarCheck2, FileSignature } from 'lucide-react';

interface VisitClosureDashboardSectionProps {
  metrics: VisitClosureDashboardMetrics;
}

export const VisitClosureDashboardSection: React.FC<VisitClosureDashboardSectionProps> = ({
  metrics,
}) => {
  const cards: Array<{
    label: string;
    value: number | null;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      label: 'Awaiting Closure',
      value: metrics.visitsAwaitingClosure,
      icon: <ClipboardCheck className="w-3.5 h-3.5" />,
      accentClass: 'text-amber-700 dark:text-amber-300',
    },
    {
      label: 'Closed Today',
      value: metrics.visitsClosedToday,
      icon: <Building2 className="w-3.5 h-3.5" />,
      accentClass: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      label: 'Missing Docs',
      value: metrics.missingDocumentationCount,
      icon: <FileWarning className="w-3.5 h-3.5" />,
      accentClass: 'text-rose-700 dark:text-rose-300',
    },
    {
      label: 'Pending Investigations',
      value: metrics.pendingInvestigationsCount,
      icon: <FlaskConical className="w-3.5 h-3.5" />,
      accentClass: 'text-blue-700 dark:text-blue-300',
    },
    {
      label: 'Open Billing Items',
      value: metrics.outstandingBillingItemsCount,
      icon: <IndianRupee className="w-3.5 h-3.5" />,
      accentClass: 'text-slate-800 dark:text-slate-200',
    },
    {
      label: 'Follow-ups Scheduled',
      value: metrics.followUpsScheduledCount,
      icon: <CalendarCheck2 className="w-3.5 h-3.5" />,
      accentClass: 'text-teal-700 dark:text-teal-300',
    },
    {
      label: 'Summaries Draft',
      value: metrics.dischargeSummariesAwaitingApprovalCount,
      icon: <FileSignature className="w-3.5 h-3.5" />,
      accentClass: 'text-indigo-700 dark:text-indigo-300',
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Visit Closure &amp; Post-Consultation Operations
          </h2>
          <p className="text-[11px] text-slate-500">
            Zero-PII operational counts for {metrics.branchScopeLabel} · {metrics.date}
          </p>
        </div>
        {metrics.unavailableSources.length > 0 && (
          <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
            Restricted sources excluded: {metrics.unavailableSources.join(', ')}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {cards.map((card) => (
          <div
            key={card.label}
            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              <span className="truncate">{card.label}</span>
              <span className="text-slate-400 shrink-0">{card.icon}</span>
            </div>
            <div className={`mt-1 text-base font-bold font-mono tabular-nums ${card.accentClass}`}>
              {card.value === null ? 'Unavailable' : card.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
