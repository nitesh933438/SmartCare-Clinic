import React from 'react';

interface ModuleLoadingSkeletonProps {
  label?: string;
}

export const ModuleLoadingSkeleton: React.FC<ModuleLoadingSkeletonProps> = ({
  label = 'Loading clinic module...',
}) => {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label={label}>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-52 bg-slate-200 dark:bg-slate-800 rounded-lg" />
          <div className="h-3.5 w-80 max-w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
        </div>
        <div className="h-9 w-32 bg-slate-200 dark:bg-slate-800 rounded-lg hidden sm:block" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
          >
            <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-6 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="h-4 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-10 w-full bg-slate-100 dark:bg-slate-800/60 rounded-lg" />
        ))}
      </div>
    </div>
  );
};
