import { Link } from '@tanstack/react-router';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Minus,
  Sparkles,
} from 'lucide-react';

import {
  YEAR_TONE_THEME,
  type YearMoneyComparison,
  type YearMoneyTrend,
  type YearSummary,
} from '@/entities/year-summary';
import { ROUTES } from '@/shared/config/routes';
import { formatRub } from '@/shared/lib/format';

function trendLabel(
  trend: YearMoneyTrend,
  kind: 'income' | 'expense' | 'free',
): string {
  if (trend === 'same') return 'ровно';
  if (kind === 'expense') return trend === 'more' ? 'выше' : 'ниже';
  return trend === 'more' ? 'больше' : 'меньше';
}

function MiniMetric({
  label,
  comparison,
  kind,
}: {
  label: string;
  comparison: YearMoneyComparison;
  kind: 'income' | 'expense' | 'free';
}) {
  const Icon =
    comparison.trend === 'more'
      ? ArrowUpRight
      : comparison.trend === 'less'
        ? ArrowDownRight
        : Minus;
  const isGood =
    comparison.trend === 'same'
      ? null
      : kind === 'expense'
        ? comparison.trend === 'less'
        : comparison.trend === 'more';
  const color =
    isGood == null
      ? 'text-white/50'
      : isGood
        ? 'text-emerald-300'
        : 'text-rose-300';

  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-semibold">
      <span className="text-white/40">{label}</span>
      <Icon className={`h-3 w-3 ${color}`} strokeWidth={2.4} />
      <span className={color}>{trendLabel(comparison.trend, kind)}</span>
    </span>
  );
}

export function YearSummaryBanner({ summary }: { summary: YearSummary }) {
  const theme = YEAR_TONE_THEME[summary.tone];
  const hasComparison =
    summary.hasYearOverYear &&
    summary.incomeComparison &&
    summary.expenseComparison &&
    summary.freeMoneyComparison;
  const deltaSign = summary.deltaRub > 0 ? '+' : '';

  return (
    <Link
      to={ROUTES.yearSummary}
      className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      aria-label={`Итоги ${summary.year}: ${summary.headline}`}
    >
      <div
        className={`relative overflow-hidden rounded-2xl ${theme.surface} ${theme.shadow} px-3.5 py-3 text-white ring-1 ring-white/10 transition-transform duration-200 active:scale-[0.995]`}
      >
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
          viewBox="0 0 360 96"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-20 28 C 46 4, 104 44, 172 22 S 292 8, 388 32"
            stroke={theme.accent}
            strokeWidth="1"
          />
          <path
            d="M-20 64 C 58 36, 116 82, 186 56 S 306 40, 388 68"
            stroke={theme.accent}
            strokeWidth="1"
          />
        </svg>

        <div className="relative flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Sparkles
                className="h-3 w-3 shrink-0"
                strokeWidth={2}
                style={{ color: theme.accent }}
              />
              <span className="text-[11px] font-semibold text-white/65">
                Итоги {summary.year}
              </span>
              <span
                className="max-w-[56%] truncate rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold leading-tight"
                style={{
                  backgroundColor: theme.accentSoft,
                  color: theme.accent,
                }}
              >
                {summary.bannerHint}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <p className="truncate text-[15px] font-bold leading-tight tracking-tight">
                {summary.headline}
              </p>
              <p
                className="shrink-0 text-[11.5px] font-bold leading-tight tabular-nums"
                style={{ color: theme.accent }}
              >
                {deltaSign}
                {formatRub(summary.deltaRub)}
              </p>
            </div>
            <p className="mt-0.5 truncate text-[10.5px] text-white/50">
              Сейчас {formatRub(summary.totalNowRub)} · на старте{' '}
              {formatRub(summary.totalAtYearStartRub)}
            </p>
          </div>
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-white/15"
            style={{ backgroundColor: theme.accentSoft }}
          >
            <ChevronRight
              className="h-4 w-4"
              strokeWidth={2.2}
              style={{ color: theme.accent }}
            />
          </span>
        </div>

        {hasComparison ? (
          <div className="relative mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
            <span className="shrink-0 text-[9.5px] text-white/35">
              к {summary.year - 1}
            </span>
            <div className="flex min-w-0 items-center gap-2">
              <MiniMetric
                label="доходы"
                comparison={summary.incomeComparison!}
                kind="income"
              />
              <MiniMetric
                label="расходы"
                comparison={summary.expenseComparison!}
                kind="expense"
              />
              <MiniMetric
                label="свободные"
                comparison={summary.freeMoneyComparison!}
                kind="free"
              />
            </div>
          </div>
        ) : null}
      </div>
    </Link>
  );
}
