import { Button } from '@monesto/rune';
import { Link } from '@tanstack/react-router';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { AssetAvatar } from '@/entities/asset';
import { getExpenseCategory } from '@/entities/expense-category';
import { PageHeader } from '@/shared/ui/page-header';
import { FadeIn } from '@/shared/ui/fade-in';
import * as db from '@/kernel/db';
import { assetSlug } from '@/shared/lib/slug';
import { ROUTES } from '@/shared/config/routes';
import {
  computeYearSummary,
  YEAR_TONE_THEME,
  YearJourneyChart,
  type YearExpenseCategoryComparison,
  type YearMoneyComparison,
  type YearMoneyTrend,
  type YearSummary,
  type YearSummaryAssetRow,
} from '@/entities/year-summary';
import { formatRub, formatUsd } from '@/shared/lib/format';
import { useExchangeRateStore } from '@/entities/exchange';

const nestedShell = 'mx-auto w-full max-w-lg px-5 pt-4 pb-10';

function formatDelta(amount: number): string {
  if (amount > 0) return `+${formatRub(amount)}`;
  return formatRub(amount);
}

function formatDeltaPct(pct: number | null): string | null {
  if (pct == null) return null;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(0)}%`;
}

function TrendIcon({
  trend,
  className,
}: {
  trend: YearMoneyTrend;
  className?: string;
}) {
  if (trend === 'more') return <ArrowUpRight className={className} strokeWidth={2.2} />;
  if (trend === 'less') return <ArrowDownRight className={className} strokeWidth={2.2} />;
  return <Minus className={className} strokeWidth={2.2} />;
}

function AssetYearRow({ row }: { row: YearSummaryAssetRow }) {
  const pct = formatDeltaPct(row.deltaPercent);
  const deltaClass =
    row.deltaRub > 100
      ? 'text-emerald-700'
      : row.deltaRub < -100
        ? 'text-rose-700'
        : 'text-slate-500';

  return (
    <Link
      to={ROUTES.assets.detail}
      params={{ slug: assetSlug({ id: row.id, name: row.name }) }}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors active:bg-slate-50"
    >
      <AssetAvatar
        icon={row.icon}
        bgColor={row.bgColor}
        iconColor={row.iconColor}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-slate-900">
          {row.name}
        </p>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {row.provider === 'usd'
            ? `${formatUsd(row.nativeNow)} · ${formatRub(row.nowRub)}`
            : formatRub(row.nowRub)}
          {row.startRub > 0 ? ` · на старте ${formatRub(row.startRub)}` : ' · новый'}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-sm font-bold tabular-nums ${deltaClass}`}>
          {formatDelta(row.deltaRub)}
        </p>
        {pct ? (
          <p className={`mt-0.5 text-[11px] font-medium tabular-nums ${deltaClass}`}>
            {pct}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

function verdictText(
  trend: YearMoneyTrend,
  kind: 'income' | 'expense',
  deltaMonthly: number,
): string {
  if (trend === 'same') return 'без изменений';
  const abs = formatRub(Math.abs(deltaMonthly));
  if (kind === 'income') {
    return trend === 'more' ? `выросли на ${abs}` : `снизились на ${abs}`;
  }
  return trend === 'more' ? `выросли на ${abs}` : `снизились на ${abs}`;
}

function toneForComparison(
  trend: YearMoneyTrend,
  kind: 'income' | 'expense',
): { text: string; bar: string; chip: string } {
  if (trend === 'same') {
    return {
      text: 'text-slate-500',
      bar: 'bg-slate-400',
      chip: 'bg-slate-100 text-slate-600',
    };
  }
  const good = kind === 'income' ? trend === 'more' : trend === 'less';
  if (good) {
    return {
      text: 'text-emerald-700',
      bar: 'bg-emerald-500',
      chip: 'bg-emerald-50 text-emerald-700',
    };
  }
  return {
    text: 'text-rose-700',
    bar: 'bg-rose-400',
    chip: 'bg-rose-50 text-rose-700',
  };
}

function ComparisonRow({
  label,
  kind,
  comparison,
}: {
  label: string;
  kind: 'income' | 'expense';
  comparison: YearMoneyComparison;
}) {
  const colors = toneForComparison(comparison.trend, kind);
  const max = Math.max(
    Math.abs(comparison.currentMonthly),
    Math.abs(comparison.previousMonthly),
    1,
  );
  const prevWidth = Math.max(
    comparison.previousMonthly === 0 ? 0 : 3,
    (Math.abs(comparison.previousMonthly) / max) * 100,
  );
  const currentWidth = Math.max(
    comparison.currentMonthly === 0 ? 0 : 3,
    (Math.abs(comparison.currentMonthly) / max) * 100,
  );
  const sign = comparison.deltaMonthly > 0 ? '+' : '';

  return (
    <div className="px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-slate-500">{label}</p>
          <p className="mt-0.5 text-[22px] font-bold leading-tight tracking-tight tabular-nums text-slate-900">
            {formatRub(comparison.currentMonthly)}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
            год назад — {formatRub(comparison.previousMonthly)}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${colors.chip}`}
        >
          <TrendIcon trend={comparison.trend} className="h-3.5 w-3.5" />
          {comparison.trend === 'same'
            ? 'стабильно'
            : `${sign}${formatRub(comparison.deltaMonthly)}`}
        </span>
      </div>

      <div className="mt-3 space-y-1.5" aria-hidden>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-slate-300"
            style={{ width: `${prevWidth}%` }}
          />
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full ${colors.bar}`}
            style={{ width: `${currentWidth}%` }}
          />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-[11.5px]">
        <span className={`font-semibold ${colors.text}`}>
          {verdictText(comparison.trend, kind, comparison.deltaMonthly)}
        </span>
        {comparison.deltaPercent != null &&
        comparison.trend !== 'same' ? (
          <span className="tabular-nums text-slate-500">
            {comparison.deltaPercent > 0 ? '+' : ''}
            {comparison.deltaPercent.toFixed(0)}% к прошлому году
          </span>
        ) : null}
      </div>
    </div>
  );
}

function FreeMoneyCard({
  comparison,
  tone,
}: {
  comparison: YearMoneyComparison;
  tone: YearSummary['tone'];
}) {
  const theme = YEAR_TONE_THEME[tone];
  const sign = comparison.deltaMonthly > 0 ? '+' : '';
  const iconColor =
    comparison.trend === 'same'
      ? 'text-slate-500'
      : comparison.trend === 'more'
        ? 'text-emerald-700'
        : 'text-rose-700';
  const chip =
    comparison.trend === 'same'
      ? 'bg-white/70 text-slate-600'
      : comparison.trend === 'more'
        ? 'bg-emerald-100 text-emerald-800'
        : 'bg-rose-100 text-rose-800';

  return (
    <div
      className={`rounded-[24px] ${theme.tint} p-4 ring-1 ${theme.tintBorder}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[12px] font-semibold ${theme.tintText} opacity-70`}>
            Свободные деньги в месяц
          </p>
          <p
            className={`mt-1 text-[28px] font-bold leading-tight tracking-tight tabular-nums ${theme.tintText}`}
          >
            {formatRub(comparison.currentMonthly)}
          </p>
          <p className={`mt-0.5 text-[11px] tabular-nums ${theme.tintText} opacity-60`}>
            год назад — {formatRub(comparison.previousMonthly)}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${chip}`}
        >
          <TrendIcon trend={comparison.trend} className="h-3.5 w-3.5" />
          {comparison.trend === 'same'
            ? 'без изменений'
            : `${sign}${formatRub(comparison.deltaMonthly)}`}
        </span>
      </div>

      <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-white/65 px-3 py-2.5">
        <TrendIcon
          trend={comparison.trend}
          className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`}
        />
        <p className={`text-[12.5px] leading-relaxed ${theme.tintText} opacity-85`}>
          {comparison.message}
        </p>
      </div>
    </div>
  );
}

function ExpenseCategoriesCard({
  categories,
}: {
  categories: YearExpenseCategoryComparison[];
}) {
  const maxMonthly = Math.max(
    ...categories.map((item) =>
      Math.max(item.currentMonthly, item.previousMonthly),
    ),
    1,
  );

  return (
    <section>
      <div className="mb-2 flex items-end justify-between gap-3">
        <h3 className="text-[15px] font-bold tracking-tight text-slate-900">
          Куда ушли деньги
        </h3>
        <p className="text-[11px] text-slate-500">в среднем в месяц</p>
      </div>
      <div className="overflow-hidden rounded-[24px] bg-white shadow-sm ring-1 ring-slate-200/80">
        {categories.map((item) => {
          const color =
            item.category != null
              ? (getExpenseCategory(item.category)?.color ?? '#94a3b8')
              : '#94a3b8';
          const width = Math.min(
            100,
            Math.max(2, (item.currentMonthly / maxMonthly) * 100),
          );
          const prevWidth = Math.min(
            100,
            Math.max(item.previousMonthly > 0 ? 2 : 0, (item.previousMonthly / maxMonthly) * 100),
          );
          const sign = item.deltaMonthly > 0 ? '+' : '';
          return (
            <div
              key={item.category ?? 'uncategorized'}
              className="border-b border-slate-100 px-4 py-3 last:border-b-0"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <i
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate text-[14px] font-semibold text-slate-900">
                    {item.name}
                  </span>
                </span>
                <span className="shrink-0 text-[14px] font-bold tabular-nums text-slate-900">
                  {formatRub(item.currentMonthly)}
                </span>
              </div>
              <div className="mt-2 space-y-1" aria-hidden>
                <div className="h-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-slate-300"
                    style={{ width: `${prevWidth}%` }}
                  />
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${width}%`, backgroundColor: color }}
                  />
                </div>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-slate-500">
                  год назад — {formatRub(item.previousMonthly)}
                </span>
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    item.trend === 'more'
                      ? 'text-rose-700'
                      : item.trend === 'less'
                        ? 'text-emerald-700'
                        : 'text-slate-500'
                  }`}
                >
                  {item.trend === 'same'
                    ? 'как год назад'
                    : `${sign}${formatRub(item.deltaMonthly)}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function YearSummary() {
  const rate = useExchangeRateStore((s) => s.usdRubRate) ?? 82;
  const [summary, setSummary] = useState<YearSummary | null>(null);

  useEffect(() => {
    void Promise.all([
      db.getAllAssets(),
      db.getAllAssetTransactions(),
      db.getAllIncomes(),
      db.getAllExpenses(),
      db.getAllVacations(),
      db.getAllBirthdays(),
    ]).then(([assets, transactions, incomes, expenses, vacations, birthdays]) => {
      setSummary(
        computeYearSummary({
          assets,
          transactions,
          incomes,
          expenses,
          vacations,
          birthdays,
          trackingStartedAt: db.getTrackingStartedAtSync(),
          usdRubRate: rate,
        }),
      );
    });
  }, [rate]);

  if (!summary) {
    return (
      <main className={`${nestedShell} space-y-4`}>
        <PageHeader title="Итоги года" backTo={ROUTES.home} />
        <div className="rounded-[24px] bg-white p-6 text-center ring-1 ring-slate-200/80">
          <p className="text-sm text-slate-500">Считаем ваш путь за год…</p>
        </div>
      </main>
    );
  }

  const theme = YEAR_TONE_THEME[summary.tone];
  const ToneIcon =
    summary.tone === 'decline'
      ? TrendingDown
      : summary.tone === 'growth'
        ? TrendingUp
        : Minus;

  const deltaLabel = formatDelta(summary.deltaRub);
  const deltaPct = formatDeltaPct(summary.deltaPercent);
  const rateLabel = Math.round(summary.usdRubRate).toLocaleString('ru-RU');
  const hasComparison =
    summary.hasYearOverYear &&
    summary.incomeComparison &&
    summary.expenseComparison &&
    summary.freeMoneyComparison;

  return (
    <main className={`${nestedShell} space-y-7`}>
      <PageHeader title={`Итоги ${summary.year}`} backTo={ROUTES.home} />

      <FadeIn variant="rise" durationClass="duration-700">
        <section
          className={`relative overflow-hidden rounded-[28px] ${theme.surface} ${theme.shadow} p-5 text-white ring-1 ring-white/10`}
          aria-labelledby="year-summary-headline"
        >
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
            viewBox="0 0 360 480"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
          >
            <path
              d="M-20 70 C 50 20, 110 110, 180 60 S 300 28, 390 84"
              stroke={theme.accent}
              strokeWidth="1"
            />
            <path
              d="M-20 128 C 60 74, 124 162, 194 114 S 314 84, 390 140"
              stroke={theme.accent}
              strokeWidth="1"
            />
            <path
              d="M-20 334 C 70 282, 136 368, 208 322 S 324 292, 390 346"
              stroke={theme.accent}
              strokeWidth="1"
            />
            <path
              d="M-20 396 C 74 344, 144 428, 216 386 S 330 356, 390 408"
              stroke={theme.accent}
              strokeWidth="1"
            />
          </svg>

          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[12px] font-semibold text-white/60">
                Путь за {summary.year} год
              </p>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: theme.accentSoft,
                  color: theme.accent,
                }}
              >
                <ToneIcon className="h-3.5 w-3.5" strokeWidth={2.1} />
                {deltaPct ? `${deltaLabel} · ${deltaPct}` : deltaLabel}
              </span>
            </div>

            <h2
              id="year-summary-headline"
              className="mt-2 max-w-[16ch] text-[28px] font-bold leading-[1.08] tracking-tight"
            >
              {summary.headline}
            </h2>

            <div className="mt-3 -mx-1">
              <YearJourneyChart
                points={summary.journey}
                tone={summary.tone}
                ariaLabel={`Маршрут накоплений за ${summary.year} год: на старте ${formatRub(summary.totalAtYearStartRub)}, сейчас ${formatRub(summary.totalNowRub)}`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
              <div>
                <p className="text-[10.5px] font-medium text-white/45">
                  На старте года
                </p>
                <p className="mt-0.5 text-[16px] font-bold leading-tight tabular-nums text-white/80">
                  {formatRub(summary.totalAtYearStartRub)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10.5px] font-medium text-white/45">
                  Сейчас
                </p>
                <p
                  className="mt-0.5 text-[20px] font-bold leading-tight tabular-nums"
                  style={{ color: theme.accent }}
                >
                  {formatRub(summary.totalNowRub)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-white/45">
                  в ₽ · курс $ {rateLabel}
                </p>
              </div>
            </div>

            <div
              className="mt-4 rounded-2xl px-3.5 py-3 text-[13px] leading-relaxed text-white/80"
              style={{ backgroundColor: theme.accentSoft }}
            >
              {summary.message}
            </div>
          </div>
        </section>
      </FadeIn>

      {hasComparison ? (
        <FadeIn index={1}>
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <h3 className="text-[15px] font-bold tracking-tight text-slate-900">
                Что изменилось за год
              </h3>
              <p className="text-[11px] text-slate-500">
                в среднем в месяц
              </p>
            </div>

            <div className="divide-y divide-slate-100 overflow-hidden rounded-[24px] bg-white shadow-sm ring-1 ring-slate-200/80">
              <ComparisonRow
                label="Доходы в месяц"
                kind="income"
                comparison={summary.incomeComparison!}
              />
              <ComparisonRow
                label="Расходы в месяц"
                kind="expense"
                comparison={summary.expenseComparison!}
              />
            </div>

            <FreeMoneyCard
              comparison={summary.freeMoneyComparison!}
              tone={summary.tone}
            />

            {summary.expenseCategories.length > 0 ? (
              <ExpenseCategoriesCard categories={summary.expenseCategories} />
            ) : null}
          </section>
        </FadeIn>
      ) : (
        <FadeIn index={1}>
          <section className="rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-slate-200/80">
            <p className="text-[14px] font-bold tracking-tight text-slate-900">
              Сравнение появится после года учёта
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
              Вы уже идёте по маршруту — на старте было{' '}
              <span className="font-semibold text-slate-900">
                {formatRub(summary.totalAtYearStartRub)}
              </span>
              , сейчас{' '}
              <span className="font-semibold text-slate-900">
                {formatRub(summary.totalNowRub)}
              </span>
              . Когда в приложении накопится год истории, здесь появится
              сравнение доходов, расходов и свободных денег с прошлым годом.
            </p>
          </section>
        </FadeIn>
      )}

      <FadeIn index={hasComparison ? 2 : 2}>
        <section>
          <div className="mb-2 flex items-end justify-between gap-3">
            <h3 className="text-[15px] font-bold tracking-tight text-slate-900">
              По активам
            </h3>
            <p className="text-[11px] text-slate-500">за {summary.year} год</p>
          </div>

          {summary.assets.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-slate-200 px-4 py-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Пока нет накоплений
              </p>
              <p className="mx-auto mt-1 max-w-[240px] text-xs leading-snug text-slate-500">
                Создайте актив — в следующем отчёте здесь будет разбивка по
                каждому.
              </p>
              <Link to={ROUTES.assets.new} className="mt-4 inline-block">
                <Button variant="secondary" size="sm">
                  Создать актив
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[24px] bg-white shadow-sm ring-1 ring-slate-200/80 divide-y divide-slate-100">
              {summary.assets.map((row) => (
                <AssetYearRow key={row.id} row={row} />
              ))}
            </div>
          )}
        </section>
      </FadeIn>

      <FadeIn index={3} variant="fade">
        <section
          className={`relative overflow-hidden rounded-[26px] ${theme.surface} px-5 py-5 text-white ring-1 ring-white/10`}
        >
          <p className="max-w-[22ch] text-[19px] font-bold leading-tight tracking-tight">
            {summary.closingTitle}
          </p>
          <p className="mt-2 max-w-[300px] text-[12.5px] leading-relaxed text-white/60">
            {summary.closingMessage}
          </p>
          <Link
            to={ROUTES.home}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold transition-opacity hover:opacity-80"
            style={{ color: theme.accent }}
          >
            Вернуться к циклу
            <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
          </Link>
        </section>
      </FadeIn>
    </main>
  );
}
