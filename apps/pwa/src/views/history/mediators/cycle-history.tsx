import { Tabs, TabsList, TabsTrigger } from '@monesto/rune';
import { useEffect, useMemo, useState } from 'react';

import { PageHeader, PageTitle } from '@/shared/ui/page-header';
import * as db from '@/kernel/db';
import { ROUTES } from '@/shared/config/routes';
import {
  CYCLE_HISTORY_PERIODS,
  computeCycleHistory,
  cycleHistoryPeriodSubtitle,
  findPrimaryIncome,
  scheduleDaysFromPrimary,
  summarizeCycleHistory,
  type CycleHistoryPeriod,
  type CycleHistoryPoint,
} from '@/entities/report';
import { formatRub } from '@/shared/lib/format';
import { useExchangeRateStore } from '@/entities/exchange';
import type {
  Asset,
  Birthday,
  DistributionRule,
  Expense,
  IncomeSource,
  VacationPeriod,
} from '@/kernel/types';

const nestedShell = 'mx-auto w-full px-5 pt-6 pb-10';

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const COLORS = {
  paper: '#ffffff',
  ink: '#0f172a',
  muted: '#94a3b8',
  rule: '#e2e8f0',
  income: 'var(--color-income)',
  expense: 'var(--color-expense)',
  freeMoney: 'var(--color-primary)',
};

function compactRub(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} млн`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} тыс.`;
  return String(Math.round(value));
}

function pointXLabel(point: CycleHistoryPoint): string {
  return `${point.nominalDate.getDate()} ${MONTHS_SHORT[point.nominalDate.getMonth()]}`;
}

function HistoryChart({
  points,
  selectedKey,
  onSelect,
  maxValue,
}: {
  points: CycleHistoryPoint[];
  selectedKey: string;
  onSelect: (key: string) => void;
  maxValue: number;
}) {
  const safeMax = maxValue > 0 ? maxValue : 1;

  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-max gap-1.5 pr-1">
        <div className="sticky left-0 z-[2] flex w-11 shrink-0 flex-col justify-between bg-white pb-6 pt-0.5 text-right text-[10px] tabular-nums text-slate-400">
          <span>{compactRub(safeMax)}</span>
          <span>{compactRub(safeMax / 2)}</span>
          <span>0</span>
        </div>

        <div className="relative flex flex-1 items-stretch">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[176px]"
          >
            <div className="absolute inset-x-0 top-0 border-t border-slate-200" />
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/80" />
            <div className="absolute inset-x-0 bottom-0 border-t border-slate-300" />
          </div>

          {points.map((point) => {
            const active = point.cycleKey === selectedKey;
            const incomeHeight = Math.max(
              point.totalIncome > 0 ? 3 : 0,
              (point.totalIncome / safeMax) * 176,
            );
            const expenseHeight = Math.max(
              point.totalExpenses > 0 ? 3 : 0,
              (point.totalExpenses / safeMax) * 176,
            );
            const freeMoneyHeight = Math.max(
              point.freeMoney > 0 ? 3 : 0,
              (Math.max(0, point.freeMoney) / safeMax) * 176,
            );

            return (
              <button
                key={point.cycleKey}
                type="button"
                onClick={() => onSelect(point.cycleKey)}
                aria-label={`${point.label}: доход ${formatRub(point.totalIncome)}, расход ${formatRub(point.totalExpenses)}, свободно ${formatRub(point.freeMoney)}`}
                aria-pressed={active}
                className="group relative flex w-[52px] shrink-0 flex-col items-center outline-none"
              >
                <div
                  className={[
                    'relative flex h-[176px] w-full items-end justify-center gap-[3px] px-1 pb-[2px] transition-colors',
                    active ? 'bg-slate-900/[0.045]' : 'group-hover:bg-slate-900/[0.025]',
                  ].join(' ')}
                >
                  <span
                    className="w-[11px] rounded-t-[2px] transition-opacity"
                    style={{
                      height: `${incomeHeight}px`,
                      backgroundColor: COLORS.income,
                      opacity: active ? 1 : 0.72,
                    }}
                  />
                  <span
                    className="w-[11px] rounded-t-[2px] transition-opacity"
                    style={{
                      height: `${expenseHeight}px`,
                      backgroundColor: COLORS.expense,
                      opacity: active ? 1 : 0.72,
                    }}
                  />
                  <span
                    className="w-[11px] rounded-t-[2px] transition-opacity"
                    style={{
                      height: `${freeMoneyHeight}px`,
                      backgroundColor: COLORS.freeMoney,
                      opacity: active ? 1 : 0.72,
                    }}
                  />
                  {active ? (
                    <span className="absolute inset-x-1.5 bottom-0 h-[2px] bg-slate-900" />
                  ) : null}
                </div>
                <span
                  className={[
                    'mt-1.5 pb-0.5 text-[10px] leading-none tabular-nums',
                    active
                      ? 'font-semibold text-slate-900'
                      : 'text-slate-400',
                  ].join(' ')}
                >
                  {pointXLabel(point)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface HistorySource {
  incomes: IncomeSource[];
  expenses: Expense[];
  rules: DistributionRule[];
  assets: Asset[];
  vacations: VacationPeriod[];
  birthdays: Birthday[];
  cyclesPerMonth: number;
}

export function CycleHistory() {
  const rate = useExchangeRateStore((s) => s.usdRubRate) ?? 82;
  const [source, setSource] = useState<HistorySource | null>(null);
  const [period, setPeriod] = useState<CycleHistoryPeriod>('6m');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      db.getAllIncomes(),
      db.getAllExpenses(),
      db.getAllRules(),
      db.getAllAssets(),
      db.getAllVacations(),
      db.getAllBirthdays(),
    ]).then(([incomes, expenses, rules, assets, vacations, birthdays]) => {
      const primary = findPrimaryIncome(incomes);
      const cyclesPerMonth = Math.max(
        1,
        scheduleDaysFromPrimary(primary).length,
      );
      setSource({
        incomes,
        expenses,
        rules,
        assets,
        vacations,
        birthdays,
        cyclesPerMonth,
      });
    });
  }, []);

  const points = useMemo<CycleHistoryPoint[]>(() => {
    if (!source) return [];
    return computeCycleHistory({
      incomes: source.incomes,
      expenses: source.expenses,
      rules: source.rules,
      assets: source.assets,
      vacations: source.vacations,
      birthdays: source.birthdays,
      today: new Date(),
      usdRubRate: rate,
      period,
      trackingStartedAt: db.getTrackingStartedAtSync(),
    });
  }, [source, period, rate]);

  const summary = useMemo(
    () => summarizeCycleHistory(points, source?.cyclesPerMonth ?? 1),
    [points, source],
  );

  if (!source) {
    return (
      <main className={nestedShell}>
        <PageHeader title="Средние показатели" backTo={ROUTES.home} />
        <p className="text-slate-400">Считаем историю…</p>
      </main>
    );
  }

  const selected =
    points.find((point) => point.cycleKey === selectedKey) ??
    points[points.length - 1] ??
    null;
  const maxValue = points.reduce(
    (max, p) =>
      Math.max(max, p.totalIncome, p.totalExpenses, Math.max(0, p.freeMoney)),
    0,
  );

  return (
    <main className={`${nestedShell} space-y-5`}>
      <PageHeader title="Средние показатели" backTo={ROUTES.home} />
      <PageTitle
        title="Доходы и расходы"
        subtitle={`Средние за месяц и динамика по циклам ${cycleHistoryPeriodSubtitle(period)}`}
      />

      <Tabs
        size="small"
        value={period}
        onValueChange={(value) => {
          setPeriod(value as CycleHistoryPeriod);
          setSelectedKey(null);
        }}
      >
        <TabsList className="grid w-full grid-cols-5">
          {CYCLE_HISTORY_PERIODS.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className="min-w-0 px-1 text-[11px]"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {points.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center">
          <p className="font-semibold text-slate-700">
            За этот период истории нет
          </p>
          <p className="mx-auto mt-1.5 max-w-[260px] text-sm leading-snug text-slate-400">
            Выберите период подольше или дождитесь первого завершённого цикла
          </p>
        </div>
      ) : (
        <>
          <section className="rounded-2xl bg-white px-4 pb-4 pt-4 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] text-slate-500">Выбранный цикл</p>
                <p className="mt-0.5 text-[17px] font-bold text-slate-900">
                  {selected ? pointXLabel(selected) : '—'}
                </p>
              </div>
              <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <i
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: COLORS.income }}
                  />
                  доход
                </span>
                <span className="flex items-center gap-1.5">
                  <i
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: COLORS.expense }}
                  />
                  расход
                </span>
                <span className="flex items-center gap-1.5">
                  <i
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: COLORS.freeMoney }}
                  />
                  свободно
                </span>
              </div>
            </div>

            <div className="mt-4">
              <HistoryChart
                points={points}
                selectedKey={selected?.cycleKey ?? ''}
                onSelect={setSelectedKey}
                maxValue={maxValue}
              />
            </div>

            {selected ? (
              <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden border-t border-slate-200 bg-slate-200 sm:grid-cols-4">
                <div className="bg-white p-3">
                  <p className="text-[11px] text-slate-500">Доход</p>
                  <p
                    className="mt-0.5 text-[15px] font-bold tabular-nums"
                    style={{ color: COLORS.income }}
                  >
                    {formatRub(selected.totalIncome)}
                  </p>
                </div>
                <div className="bg-white p-3">
                  <p className="text-[11px] text-slate-500">Расход</p>
                  <p
                    className="mt-0.5 text-[15px] font-bold tabular-nums"
                    style={{ color: COLORS.expense }}
                  >
                    {formatRub(selected.totalExpenses)}
                  </p>
                </div>
                <div className="bg-white p-3">
                  <p className="text-[11px] text-slate-500">Остаток</p>
                  <p
                    className={[
                      'mt-0.5 text-[15px] font-bold tabular-nums',
                      selected.remainder >= 0
                        ? 'text-slate-900'
                        : 'text-rose-700',
                    ].join(' ')}
                  >
                    {selected.remainder >= 0 ? '+' : ''}
                    {formatRub(selected.remainder)}
                  </p>
                </div>
                <div className="bg-white p-3">
                  <p className="text-[11px] text-slate-500">Свободно</p>
                  <p
                    className={[
                      'mt-0.5 text-[15px] font-bold tabular-nums',
                      selected.freeMoney >= 0
                        ? 'text-[var(--color-primary)]'
                        : 'text-rose-700',
                    ].join(' ')}
                  >
                    {selected.freeMoney >= 0 ? '+' : ''}
                    {formatRub(selected.freeMoney)}
                  </p>
                </div>
              </div>
            ) : null}
          </section>

          <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="grid grid-cols-2 divide-x divide-slate-100">
            <div className="px-4 py-4">
              <p className="text-[12px] text-slate-500">Средний доход в месяц</p>
              <p
                className="mt-1 text-[20px] font-bold leading-tight tracking-tight tabular-nums"
                style={{ color: COLORS.income }}
              >
                {formatRub(summary.monthlyIncome)}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                {summary.cyclesPerMonth > 1
                  ? `по ${summary.cyclesCount} циклам, ${summary.cyclesPerMonth} выплаты в месяц`
                  : `по ${summary.cyclesCount} циклам`}
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="text-[12px] text-slate-500">Средний расход в месяц</p>
              <p
                className="mt-1 text-[20px] font-bold leading-tight tracking-tight tabular-nums"
                style={{ color: COLORS.expense }}
              >
                {formatRub(summary.monthlyExpenses)}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                {summary.cyclesPerMonth > 1
                  ? 'расходы приведены к месяцу'
                  : 'по всем циклам окна'}
              </p>
            </div>
            </div>
            <div className="flex items-end justify-between gap-3 border-t border-slate-100 px-4 py-4">
              <div>
                <p className="text-[12px] text-slate-500">
                  Свободные деньги в месяц
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">
                  в среднем остаётся после расходов и правил
                </p>
              </div>
              <p
                className={[
                  'shrink-0 text-[20px] font-bold leading-tight tracking-tight tabular-nums',
                  summary.monthlyFreeMoney < 0
                    ? 'text-rose-700'
                    : 'text-slate-900',
                ].join(' ')}
              >
                {formatRub(summary.monthlyFreeMoney)}
              </p>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
