import { useId } from 'react';

import type {
  YearJourneyPoint,
  YearSummaryTone,
} from '../lib/compute-year-summary';

export interface YearToneTheme {
  /** Тёмная поверхность карточки-маршрута. */
  surface: string;
  /** Мягкая тень под карточкой. */
  shadow: string;
  accent: string;
  accentSoft: string;
  glow: string;
  /** Светлая подложка для поддерживающего текста. */
  tint: string;
  tintBorder: string;
  tintText: string;
  badge: string;
}

export const YEAR_TONE_THEME: Record<YearSummaryTone, YearToneTheme> = {
  growth: {
    surface: 'bg-[#0b1f19]',
    shadow: 'shadow-[0_20px_45px_-24px_rgba(5,120,87,0.65)]',
    accent: '#5eead4',
    accentSoft: 'rgba(94,234,212,0.16)',
    glow: 'rgba(52,211,153,0.28)',
    tint: 'bg-emerald-50',
    tintBorder: 'ring-emerald-200/70',
    tintText: 'text-emerald-900',
    badge: 'bg-emerald-100 text-emerald-800',
  },
  stable: {
    surface: 'bg-[#0e1b33]',
    shadow: 'shadow-[0_20px_45px_-24px_rgba(29,78,216,0.55)]',
    accent: '#93c5fd',
    accentSoft: 'rgba(147,197,253,0.16)',
    glow: 'rgba(96,165,250,0.26)',
    tint: 'bg-blue-50',
    tintBorder: 'ring-blue-200/70',
    tintText: 'text-blue-950',
    badge: 'bg-blue-100 text-blue-800',
  },
  decline: {
    surface: 'bg-[#1b1730]',
    shadow: 'shadow-[0_20px_45px_-24px_rgba(91,64,175,0.55)]',
    accent: '#fcd34d',
    accentSoft: 'rgba(252,211,77,0.15)',
    glow: 'rgba(196,181,253,0.24)',
    tint: 'bg-violet-50',
    tintBorder: 'ring-violet-200/70',
    tintText: 'text-violet-950',
    badge: 'bg-violet-100 text-violet-800',
  },
};

function smoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0]!.x} ${coords[0]!.y}`;
  let path = `M ${coords[0]!.x} ${coords[0]!.y}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const current = coords[i]!;
    const next = coords[i + 1]!;
    const prev = coords[i - 1] ?? current;
    const after = coords[i + 2] ?? next;
    const cp1x = current.x + (next.x - prev.x) / 6;
    const cp1y = current.y + (next.y - prev.y) / 6;
    const cp2x = next.x - (after.x - current.x) / 6;
    const cp2y = next.y - (after.y - current.y) / 6;
    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${next.x} ${next.y}`;
  }
  return path;
}

export function YearJourneyChart({
  points,
  tone,
  compact = false,
  showLabels = true,
  ariaLabel,
}: {
  points: YearJourneyPoint[];
  tone: YearSummaryTone;
  compact?: boolean;
  showLabels?: boolean;
  ariaLabel: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const theme = YEAR_TONE_THEME[tone];
  const width = 320;
  const height = showLabels ? 140 : 84;
  const padX = 8;
  const padTop = 14;
  const padBottom = showLabels ? 30 : 12;

  const safePoints =
    points.length >= 2
      ? points
      : [...points, ...points].map((point, index) => ({
          ...point,
          kind: index === 0 ? ('start' as const) : ('now' as const),
        }));

  const times = safePoints.map((point) => new Date(point.date).getTime());
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const spanTime = maxTime - minTime || 1;
  const values = safePoints.map((point) => point.valueRub);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spanValue = maxValue - minValue;
  const padding = spanValue > 0 ? spanValue * 0.16 : Math.max(1000, maxValue * 0.04);
  const lo = minValue - padding;
  const hi = maxValue + padding;
  const plotHeight = height - padTop - padBottom;

  const coords = safePoints.map((point, index) => {
    const x = padX + ((times[index]! - minTime) / spanTime) * (width - padX * 2);
    const y = padTop + (1 - (point.valueRub - lo) / (hi - lo || 1)) * plotHeight;
    return { x, y };
  });

  const line = smoothPath(coords);
  const last = coords[coords.length - 1]!;
  const area = `${line} L ${last.x} ${height - padBottom} L ${coords[0]!.x} ${height - padBottom} Z`;
  const labelEvery = Math.max(
    1,
    Math.ceil(safePoints.length / (showLabels ? 5 : 2)),
  );
  const labelPoints = safePoints
    .map((point, index) => ({ point, coord: coords[index]!, index }))
    .filter(
      ({ point, index }) =>
        point.kind === 'start' ||
        point.kind === 'now' ||
        (!compact && index % labelEvery === 0),
    );

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      className="block w-full overflow-visible"
      style={{ height: compact ? 84 : showLabels ? 140 : 110 }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={theme.accent} stopOpacity="0.34" />
          <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
        </linearGradient>
      </defs>

      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1={padX}
          x2={width - padX}
          y1={padTop + ratio * plotHeight}
          y2={padTop + ratio * plotHeight}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
          strokeDasharray="2 5"
        />
      ))}

      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={theme.accent}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {coords.map((coord, index) => {
        const point = safePoints[index]!;
        if (point.kind === 'now') {
          return (
            <g key={`${point.date}-${index}`}>
              <circle
                cx={coord.x}
                cy={coord.y}
                r="9"
                fill={theme.glow}
              />
              <circle
                cx={coord.x}
                cy={coord.y}
                r="4"
                fill={theme.accent}
                stroke="#0b1220"
                strokeWidth="1.5"
              />
            </g>
          );
        }
        if (point.kind === 'start') {
          return (
            <circle
              key={`${point.date}-${index}`}
              cx={coord.x}
              cy={coord.y}
              r="3.5"
              fill="#0b1220"
              stroke={theme.accent}
              strokeWidth="2"
            />
          );
        }
        return (
          <circle
            key={`${point.date}-${index}`}
            cx={coord.x}
            cy={coord.y}
            r="1.8"
            fill="rgba(255,255,255,0.55)"
          />
        );
      })}

      {showLabels
        ? labelPoints.map(({ point, coord, index }) => (
            <text
              key={`label-${point.date}-${index}`}
              x={coord.x}
              y={height - 8}
              textAnchor={
                point.kind === 'start'
                  ? 'start'
                  : point.kind === 'now'
                    ? 'end'
                    : 'middle'
              }
              fontSize="9.5"
              fontWeight="600"
              letterSpacing="0.02em"
              fill={
                point.kind === 'now'
                  ? theme.accent
                  : 'rgba(255,255,255,0.45)'
              }
            >
              {point.label}
            </text>
          ))
        : null}
    </svg>
  );
}
