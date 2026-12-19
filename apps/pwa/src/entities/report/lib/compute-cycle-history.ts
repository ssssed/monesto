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

export interface CycleHistoryPoint {
  cycleKey: string;
  label: string;
  nominalDate: Date;
  payoutDate: Date;
  totalIncome: number;
  totalExpenses: number;
  remainder: number;
}

/** Прошлые циклы (без плана) за monthsBack месяцев, доход/расход по каждому. */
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

  const monthsBack = input.monthsBack ?? 6;
  const cutoff = new Date(input.today);
  cutoff.setMonth(cutoff.getMonth() - monthsBack);

  const trackingStart = input.trackingStartedAt
    ? startOfDay(input.trackingStartedAt)
    : null;
  const effectiveCutoff = trackingStart && trackingStart > cutoff ? trackingStart : cutoff;

  const chain: ReportCycle[] = [];
  let safety = 0;
  while (cursor && cursor.nominalDate >= effectiveCutoff && safety < 40) {
    chain.push(cursor);
    cursor = findPreviousReportCycle(
      input.today,
      cursor.nominalDate,
      scheduleDays,
      vacationCtx,
    );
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
    });
  }

  return points.reverse(); // от старых к новым
}

export interface CycleHistorySummary {
  cyclesCount: number;
  cyclesPerMonth: number;
  avgCycleIncome: number;
  avgCycleExpenses: number;
  /** Средний доход за календарный месяц (циклы 10/25 приводятся к месяцу). */
  monthlyIncome: number;
  /** Средний расход за календарный месяц. */
  monthlyExpenses: number;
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
  const avgCycleIncome = count ? sumIncome / count : 0;
  const avgCycleExpenses = count ? sumExpenses / count : 0;
  return {
    cyclesCount: count,
    cyclesPerMonth,
    avgCycleIncome,
    avgCycleExpenses,
    monthlyIncome: avgCycleIncome * cyclesPerMonth,
    monthlyExpenses: avgCycleExpenses * cyclesPerMonth,
  };
}
