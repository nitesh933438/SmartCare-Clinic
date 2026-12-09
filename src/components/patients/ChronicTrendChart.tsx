import React, { useState } from 'react';
import { Activity, Info, AlertCircle } from 'lucide-react';
import { ChronicTrendPoint, ChronicTrendSeries } from '../../types/clinic';

interface ChronicTrendChartProps {
  series: ChronicTrendSeries;
  primaryColor?: string;
  secondaryColor?: string;
  compact?: boolean;
}

function buildContiguousSegments<T extends { x: number; y: number | null }>(
  coords: T[]
): Array<Array<T & { y: number }>> {
  const segments: Array<Array<T & { y: number }>> = [];
  let current: Array<T & { y: number }> = [];
  for (const pt of coords) {
    if (pt.y === null) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(pt as T & { y: number });
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments;
}

function provenanceTagClasses(provenance?: ChronicTrendPoint['provenance']): string {
  switch (provenance) {
    case 'Doctor Verified':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
    case 'Laboratory Generated':
      return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800';
    case 'Staff Recorded':
      return 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800';
    case 'Patient Reported':
    default:
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
  }
}

export const ChronicTrendChart: React.FC<ChronicTrendChartProps> = ({
  series,
  primaryColor = '#0D9488',
  secondaryColor = '#6366F1',
  compact = false,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const visiblePoints = series.points.slice(-16);
  const validNumeric = visiblePoints.flatMap((pt) => {
    const arr: number[] = [];
    if (pt.value !== null) arr.push(pt.value);
    if (pt.secondaryValue !== undefined && pt.secondaryValue !== null) arr.push(pt.secondaryValue);
    return arr;
  });

  const rawMin = validNumeric.length > 0 ? Math.min(...validNumeric) : 0;
  const rawMax = validNumeric.length > 0 ? Math.max(...validNumeric) : 100;
  const span = Math.max(4, rawMax - rawMin);
  const yMin = Math.max(0, Math.floor(rawMin - span * 0.15));
  const yMax = Math.ceil(rawMax + span * 0.15);
  const yRange = Math.max(1, yMax - yMin);

  const width = 560;
  const height = compact ? 156 : 184;
  const padLeft = 42;
  const padRight = 22;
  const padTop = 20;
  const padBottom = 26;

  const toY = (val: number | null | undefined): number | null => {
    if (val === null || val === undefined || !Number.isFinite(val)) return null;
    const ratio = (val - yMin) / yRange;
    return height - padBottom - ratio * (height - padTop - padBottom);
  };

  const coords = visiblePoints.map((pt, idx) => {
    const x =
      visiblePoints.length <= 1
        ? (padLeft + (width - padRight)) / 2
        : padLeft + (idx / (visiblePoints.length - 1)) * (width - padLeft - padRight);
    return {
      ...pt,
      idx,
      x,
      yPrimary: toY(pt.value),
      ySecondary: toY(pt.secondaryValue),
    };
  });

  const primarySegments = buildContiguousSegments(
    coords.map((c) => ({ x: c.x, y: c.yPrimary }))
  );
  const secondarySegments = series.secondaryLabel
    ? buildContiguousSegments(coords.map((c) => ({ x: c.x, y: c.ySecondary })))
    : [];

  const activePoint =
    selectedIdx !== null && coords[selectedIdx] && coords[selectedIdx].value !== null
      ? coords[selectedIdx]
      : [...coords].reverse().find((c) => c.value !== null) || null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
      {/* Header + Summary Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>{series.title}</span>
            <span className="text-[11px] font-mono font-normal text-slate-500 dark:text-slate-400">
              ({series.unit})
            </span>
          </h4>
          <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-0.5 inline-block"
                style={{ backgroundColor: primaryColor }}
              />
              <span>{series.secondaryLabel ? 'Systolic' : 'Recorded Value'}</span>
            </span>
            {series.secondaryLabel && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-0.5 inline-block border-b-2 border-dashed"
                  style={{ borderColor: secondaryColor }}
                />
                <span>{series.secondaryLabel}</span>
              </span>
            )}
            <span className="font-mono tabular-nums">
              {series.validPointCount} reading{series.validPointCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums shrink-0">
          <div className="px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400 mr-1">Latest:</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {series.latestValue !== null
                ? series.latestSecondaryValue !== undefined && series.latestSecondaryValue !== null
                  ? `${series.latestValue}/${series.latestSecondaryValue} ${series.unit}`
                  : `${series.latestValue} ${series.unit}`
                : '—'}
            </span>
          </div>
          {series.minValue !== null && series.maxValue !== null && (
            <div className="hidden md:block px-2.5 py-1 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              Range: {series.minValue}–{series.maxValue} {series.unit}
            </div>
          )}
        </div>
      </div>

      {/* Sparse / Single Observation Notice */}
      {series.validPointCount === 1 && (
        <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
          <span>
            Single recorded observation shown. Additional chronological readings are needed to visualize a longitudinal trajectory.
          </span>
        </div>
      )}

      {/* Chart Canvas */}
      {series.validPointCount === 0 ? (
        <div className="h-32 flex flex-col items-center justify-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-500 dark:text-slate-400 px-4 text-center">
          <span>No observations recorded for {series.title} yet.</span>
          <span className="text-[11px] text-slate-400 mt-0.5">
            Missing measurements are left unplotted rather than zero-filled.
          </span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[360px] h-auto overflow-visible"
              role="img"
              aria-label={`${series.title} longitudinal chart`}
            >
              {/* Horizontal Y-Axis Reference Lines */}
              {[0, 0.5, 1].map((frac) => {
                const y = height - padBottom - frac * (height - padTop - padBottom);
                const valLabel = Math.round(yMin + frac * yRange);
                return (
                  <g key={frac}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={frac > 0 ? '3 3' : undefined}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[9px] font-mono tabular-nums"
                    >
                      {valLabel}
                    </text>
                  </g>
                );
              })}

              {/* Primary Series Segments (Breaks across null missing-date gaps) */}
              {primarySegments.map((seg, segIdx) =>
                seg.length > 1 ? (
                  <polyline
                    key={`p-${segIdx}`}
                    fill="none"
                    stroke={primaryColor}
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={seg.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                  />
                ) : null
              )}

              {/* Secondary Series Segments (e.g. Diastolic BP) */}
              {secondarySegments.map((seg, segIdx) =>
                seg.length > 1 ? (
                  <polyline
                    key={`s-${segIdx}`}
                    fill="none"
                    stroke={secondaryColor}
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={seg.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                  />
                ) : null
              )}

              {/* Data Nodes & X-axis Date Labels */}
              {coords.map((pt) => (
                <g key={`${pt.date}-${pt.idx}`}>
                  <text
                    x={pt.x}
                    y={height - 7}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[9px] font-mono tabular-nums"
                  >
                    {pt.label}
                  </text>
                  {pt.yPrimary !== null && (
                    <g
                      className="cursor-pointer"
                      onClick={() => setSelectedIdx(pt.idx)}
                      onMouseEnter={() => setSelectedIdx(pt.idx)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.yPrimary}
                        r={activePoint?.idx === pt.idx ? 5.5 : 4}
                        fill={
                          pt.provenance === 'Patient Reported'
                            ? '#FFFFFF'
                            : primaryColor
                        }
                        stroke={primaryColor}
                        strokeWidth={pt.provenance === 'Patient Reported' ? '2.5' : '1.5'}
                      />
                      <text
                        x={pt.x}
                        y={pt.yPrimary - 8}
                        textAnchor="middle"
                        className="fill-slate-700 dark:fill-slate-200 text-[9px] font-mono font-semibold tabular-nums"
                      >
                        {pt.secondaryValue !== undefined && pt.secondaryValue !== null
                          ? `${pt.value}/${pt.secondaryValue}`
                          : pt.value}
                      </text>
                    </g>
                  )}
                  {pt.ySecondary !== null && (
                    <circle
                      cx={pt.x}
                      cy={pt.ySecondary}
                      r={3.25}
                      fill={
                        pt.provenance === 'Patient Reported' ? '#FFFFFF' : secondaryColor
                      }
                      stroke={secondaryColor}
                      strokeWidth="2"
                    />
                  )}
                </g>
              ))}
            </svg>
          </div>

          {/* Active Point Provenance Inspector */}
          {activePoint && (
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {activePoint.date}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {activePoint.secondaryValue !== undefined && activePoint.secondaryValue !== null
                    ? `${activePoint.value}/${activePoint.secondaryValue} ${activePoint.unit}`
                    : `${activePoint.value} ${activePoint.unit}`}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${provenanceTagClasses(activePoint.provenance)}`}>
                  {activePoint.provenance || 'Recorded'}
                </span>
              </div>
              {activePoint.sourceSummary && (
                <span className="text-slate-500 dark:text-slate-400 truncate max-w-full">
                  {activePoint.sourceSummary}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mandatory Clinical Monitoring Disclaimer */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
        <span>{series.disclaimer}</span>
      </div>
    </div>
  );
};
