import React from 'react';
import { TrendPoint } from '../../lib/analyticsEngine';

interface BarTrendChartProps {
  title: string;
  subtitle: string;
  data: TrendPoint[];
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor?: string;
  secondaryColor?: string;
  valuePrefix?: string;
  emptyText?: string;
  isLoading?: boolean;
}

export const BarTrendChart: React.FC<BarTrendChartProps> = ({
  title,
  subtitle,
  data,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#0D9488',
  secondaryColor = '#0F172A',
  valuePrefix = '',
  emptyText = 'No activity recorded in the selected filter window.',
  isLoading = false,
}) => {
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primary, d.secondary ?? 0))
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
          <span className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: primaryColor }}
            />
            {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: secondaryColor }}
              />
              {secondaryLabel}
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="h-44 flex items-end gap-2 pt-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-t animate-pulse"
              style={{ height: `${30 + ((i * 19) % 60)}%` }}
            />
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="h-44 flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-400 text-center px-4">
          {emptyText}
        </div>
      ) : (
        <div className="h-44 flex items-end gap-2 pt-6 pb-1 px-1 border-b border-slate-100 dark:border-slate-800 overflow-x-auto">
          {data.slice(-14).map((pt) => {
            const h1 = Math.max(4, Math.round((pt.primary / maxVal) * 124));
            const h2 =
              pt.secondary !== undefined
                ? Math.max(4, Math.round((pt.secondary / maxVal) * 124))
                : 0;

            const summaryLabel = `${pt.date}: ${primaryLabel} ${valuePrefix}${pt.primary.toLocaleString('en-IN')}${
              secondaryLabel && pt.secondary !== undefined
                ? `, ${secondaryLabel} ${valuePrefix}${pt.secondary.toLocaleString('en-IN')}`
                : ''
            }`;

            return (
              <div
                key={pt.date}
                tabIndex={0}
                aria-label={summaryLabel}
                className="flex-1 min-w-[26px] flex flex-col items-center justify-end h-full group relative rounded focus:outline-hidden"
              >
                <div className="absolute -top-9 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-focus:opacity-100 transition-opacity bg-slate-900 dark:bg-slate-800 text-white text-[10px] py-1 px-2 rounded pointer-events-none whitespace-nowrap z-10 font-mono shadow-md">
                  <div>{pt.date}</div>
                  <div>
                    {primaryLabel}: {valuePrefix}
                    {pt.primary.toLocaleString('en-IN')}
                  </div>
                  {secondaryLabel && pt.secondary !== undefined && (
                    <div>
                      {secondaryLabel}: {valuePrefix}
                      {pt.secondary.toLocaleString('en-IN')}
                    </div>
                  )}
                </div>

                <div className="w-full flex items-end justify-center gap-1">
                  <div
                    className="w-3 sm:w-4 rounded-t transition-all duration-300"
                    style={{ height: `${h1}px`, backgroundColor: primaryColor }}
                  />
                  {secondaryLabel && pt.secondary !== undefined && (
                    <div
                      className="w-3 sm:w-4 rounded-t transition-all duration-300 opacity-85"
                      style={{ height: `${h2}px`, backgroundColor: secondaryColor }}
                    />
                  )}
                </div>

                <span className="mt-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface SvgLineChartProps {
  title: string;
  subtitle: string;
  data: TrendPoint[];
  strokeColor?: string;
  valuePrefix?: string;
  emptyText?: string;
}

export const SvgLineTrendChart: React.FC<SvgLineChartProps> = ({
  title,
  subtitle,
  data,
  strokeColor = '#0D9488',
  valuePrefix = '',
  emptyText = 'No trend points available in this period.',
}) => {
  const sliced = data.slice(-14);
  const maxVal = Math.max(1, ...sliced.map((d) => d.primary));
  const width = 420;
  const height = 140;
  const padX = 18;
  const padY = 16;

  const points = sliced.map((d, idx) => {
    const x =
      sliced.length === 1
        ? width / 2
        : padX + (idx / (sliced.length - 1)) * (width - padX * 2);
    const y = height - padY - (d.primary / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
      <div className="mb-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      {sliced.length === 0 ? (
        <div className="h-36 flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-400 text-center px-4">
          {emptyText}
        </div>
      ) : (
        <div>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-36 overflow-visible"
            role="img"
            aria-label={title}
          >
            <line
              x1={padX}
              y1={height - padY}
              x2={width - padX}
              y2={height - padY}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeWidth="1"
            />
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineStr}
              />
            )}
            {points.map((p) => (
              <g key={p.date}>
                <circle cx={p.x} cy={p.y} r="4" fill={strokeColor} />
                <text
                  x={p.x}
                  y={p.y - 8}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[9px] font-mono"
                >
                  {valuePrefix}
                  {p.primary.toLocaleString('en-IN')}
                </text>
              </g>
            ))}
          </svg>
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-2 mt-1">
            {sliced.map((d) => (
              <span key={d.date}>{d.label}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface BreakdownBarsCardProps {
  title: string;
  subtitle: string;
  items: Array<{ label: string; value: number; displayValue: string; color: string }>;
  emptyText?: string;
}

export const BreakdownBarsCard: React.FC<BreakdownBarsCardProps> = ({
  title,
  subtitle,
  items,
  emptyText = 'No breakdown data in the selected range.',
}) => {
  const total = items.reduce((s, i) => s + i.value, 0);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
      </div>

      {total <= 0 ? (
        <div className="mt-4 h-32 flex items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-400 text-center px-4">
          {emptyText}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            return (
              <div key={item.label} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                    {item.label}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                    {item.displayValue}{' '}
                    <span className="text-slate-400 font-normal">({pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, pct)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
