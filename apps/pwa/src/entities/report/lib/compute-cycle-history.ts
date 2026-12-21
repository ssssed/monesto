import { startOfDay } from './calendar/working-days';
import { calculateReport, isReportError } from './calculate-report';
import {
  findPreviousReportCycle,
  findPrimaryIncome,
  formatReportDate,
  listReportCycles,
  scheduleDaysFromPrimary,
  type ReportCycle,
} from './date-window';
import type {
  Asset,
  Birthday,
  DistributionRule,
  Expense,
  IncomeSource,
  VacationPeriod,
} from '@/kernel/types';

export type CycleHistoryPeriod = 'all' | '5y' | '1y' | '6m' | '3m';

export const CYCLE_HISTORY_PERIODS: readonly {
  value: CycleHistoryPeriod;
  label: string;
}[] = [
  { value: 'all', label: 'Всё время' },
  { value: '5y', label: '5 лет' },
  { value: '1y', label: 'Год' },
  { value: '6m', label: 'Полгода' },
  { value: '3m', label: '3 месяца' },
];

export interface CycleHistoryPoint {
  cycleKey: string;
  label: string;
  nominalDate: Date;
  payoutDate: Date;
  totalIncome: number;
  totalExpenses: number;
  remainder: number;
  freeMoney: number;
}

function historyCutoff(
  today: Date,
  period: CycleHistoryPeriod | undefined,
  monthsBack: number | undefined,
): Date | null {
  if (period === 'all') return null;
  const cutoff = new Date(today);
  if (period === '5y') {
    cutoff.setFullYear(cutoff.getFullYear() - 5);
    return cutoff;
  }
  if (period === '1y') {
    cutoff.setFullYear(cutoff.getFullYear() - 1);
    return cutoff;
  }
  const months =
    period === '3m'
      ? 3
      : period === '6m'
        ? 6
        : (monthsBack ?? 6);
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
}

/**
 * Прошлые циклы (без плана), доход/расход по каждому.
 * Период задаётся `period` (всё время / 5 лет / год / полгода / 3 месяца)
 * либо старым `monthsBack` (по умолчанию 6 месяцев).
 */
export function computeCycleHistory(input: {
  incomes: IncomeSource[];
  expenses: Expense[];
  rules: DistributionRule[];
  assets: Asset[];
  vacations?: VacationPeriod[];
  birthdays?: Birthday[];
  today: Date;
  usdRubRate?: number;
  monthsBack?: number;
  period?: CycleHistoryPeriod;
  /** Не показывать циклы раньше начала учёта — не придумываем историю до него. */
  trackingStartedAt?: Date | null;
}): CycleHistoryPoint[] {
  const primary = findPrimaryIncome(input.incomes);
  if (!primary) return [];

  const vacations = input.vacations ?? [];
  const scheduleDays = scheduleDaysFromPrimary(primary);
  const vacationCtx =
    primary.income_kind === 'bimonthly_salary' && vacations.length
      ? {
          vacations,
          monthlyAmount: primary.monthly_amount ?? 0,
          tranches: primary.salary_tranches,
        }
      : undefined;

  const cycles = listReportCycles(input.today, scheduleDays, vacationCtx);
  let cursor: ReportCycle | null = cycles.find((c) => !c.isPreview) ?? cycles[0] ?? null;
  // Якорь не должен быть будущим планом — историю считаем только по уже наступившим циклам.
  if (cursor?.isPreview) {
    cursor = findPreviousReportCycle(
      input.today,
      cursor.nominalDate,
      scheduleDays,
      vacationCtx,
    );
  }
  if (!cursor) return [];

  const cutoff = historyCutoff(input.today, input.period, input.monthsBack);

  const trackingStart = input.trackingStartedAt
    ? startOfDay(input.trackingStartedAt)
    : null;
  const effectiveCutoff =
    trackingStart && (cutoff == null || trackingStart > cutoff)
      ? trackingStart
      : cutoff;
  const maxCycles =
    input.period === 'all'
      ? 1200
      : input.period === '5y'
        ? 240
        : 200;

  const chain: ReportCycle[] = [];
  let safety = 0;
  while (
    cursor &&
    (effectiveCutoff == null || cursor.nominalDate >= effectiveCutoff) &&
    safety < maxCycles
  ) {
    chain.push(cursor);
    const previous = findPreviousReportCycle(
      input.today,
      cursor.nominalDate,
      scheduleDays,
      vacationCtx,
    );
    if (!previous || previous.nominalDate.getTime() >= cursor.nominalDate.getTime()) {
      break;
    }
    cursor = previous;
    safety += 1;
  }

  const points: CycleHistoryPoint[] = [];
  for (const cycle of chain) {
    const report = calculateReport({
      incomes: input.incomes,
      expenses: input.expenses,
      rules: input.rules,
      assets: input.assets,
      vacations,
      birthdays: input.birthdays,
      today: input.today,
      cyclePaymentDay: cycle.paymentDay,
      cycleNominalDate: cycle.nominalDate,
      usdRubRate: input.usdRubRate,
      carryInRub: 0,
    });
    if (isReportError(report)) continue;
    points.push({
      cycleKey: report.cycleKey,
      label: formatReportDate(cycle.payoutDate),
      nominalDate: cycle.nominalDate,
      payoutDate: cycle.payoutDate,
      totalIncome: report.totalIncome,
      totalExpenses: report.totalExpenses,
      remainder: report.remainder,
      freeMoney: report.freeMoney,
    });
  }

  return points.reverse(); // от старых к новым
}

export interface CycleHistorySummary {
  cyclesCount: number;
  cyclesPerMonth: number;
  avgCycleIncome: number;
  avgCycleExpenses: number;
  avgCycleFreeMoney: number;
  /** Средний доход за календарный месяц (циклы 10/25 приводятся к месяцу). */
  monthlyIncome: number;
  /** Средний расход за календарный месяц. */
  monthlyExpenses: number;
  /** Сколько свободных денег в среднем остаётся за месяц после правил. */
  monthlyFreeMoney: number;
}

/**
 * Средние по истории. Если зарплата приходит дважды в месяц, один цикл —
 * это половина месяца, поэтому среднее за цикл домножается на число
 * выплат в месяце: иначе «средний доход» показывает половину зарплаты.
 */
export function summarizeCycleHistory(
  points: CycleHistoryPoint[],
  scheduleDaysCount = 1,
): CycleHistorySummary {
  const cyclesPerMonth = Math.max(1, Math.min(4, Math.round(scheduleDaysCount)));
  const count = points.length;
  const sumIncome = points.reduce((sum, p) => sum + p.totalIncome, 0);
  const sumExpenses = points.reduce((sum, p) => sum + p.totalExpenses, 0);
  const sumFreeMoney = points.reduce((sum, p) => sum + p.freeMoney, 0);
  const avgCycleIncome = count ? sumIncome / count : 0;
  const avgCycleExpenses = count ? sumExpenses / count : 0;
  const avgCycleFreeMoney = count ? sumFreeMoney / count : 0;
  return {
    cyclesCount: count,
    cyclesPerMonth,
    avgCycleIncome,
    avgCycleExpenses,
    avgCycleFreeMoney,
    monthlyIncome: avgCycleIncome * cyclesPerMonth,
    monthlyExpenses: avgCycleExpenses * cyclesPerMonth,
    monthlyFreeMoney: avgCycleFreeMoney * cyclesPerMonth,
  };
}

const PERIOD_SUBTITLE: Record<CycleHistoryPeriod, string> = {
  all: 'за всё время',
  '5y': 'за 5 лет',
  '1y': 'за год',
  '6m': 'за полгода',
  '3m': 'за 3 месяца',
};

export function cycleHistoryPeriodSubtitle(period: CycleHistoryPeriod): string {
  return PERIOD_SUBTITLE[period];
}
