import { startOfDay, toPayoutDate } from './calendar/working-days';
import { convertToRub } from '@/entities/exchange';
import { applyRules } from './apply-rules';
import {
  clampIncomeStart,
  expandExpensesToLines,
  expandIncomeToLines,
  findPrimaryIncome,
  resolveExpenseEndExclusive,
  resolveReportCycle,
  scheduleDaysFromPrimary,
} from './date-window';
import type {
  Asset,
  Birthday,
  DistributionRule,
  Expense,
  IncomeSource,
  ReportError,
  ReportResult,
  SalaryPaymentDay,
  VacationPeriod,
} from '@/kernel/types';

function toCycleKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CARRYOVER_INCOME_NAME = 'Остаток с прошлого цикла';

export function calculateReport(input: {
  incomes: IncomeSource[];
  expenses: Expense[];
  rules: DistributionRule[];
  assets: Asset[];
  today: Date;
  usdRubRate?: number;
  /** Якорь цикла. По умолчанию — primary_payment_day. */
  cyclePaymentDay?: SalaryPaymentDay;
  /** Номинальная дата цикла (если цикл сдвинут из‑за отпуска). */
  cycleNominalDate?: Date;
  vacations?: VacationPeriod[];
  birthdays?: Birthday[];
  carryInRub?: number;
}): ReportResult | ReportError {
  const primary = findPrimaryIncome(input.incomes);
  if (!primary) {
    return {
      code: 'NO_PRIMARY_SALARY',
      message: 'Не указана основная зарплата',
    };
  }

  const vacations = input.vacations ?? [];
  const scheduleDays = scheduleDaysFromPrimary(primary);
  const cyclePaymentDay =
    input.cyclePaymentDay ??
    primary.primary_payment_day ??
    scheduleDays[scheduleDays.length - 1] ??
    25;

  const vacationCtx =
    primary.income_kind === 'bimonthly_salary' && vacations.length
      ? {
          vacations,
          monthlyAmount: primary.monthly_amount ?? 0,
          tranches: primary.salary_tranches,
        }
      : undefined;

  let cycle = resolveReportCycle(input.today, cyclePaymentDay, scheduleDays);
  if (
    input.cycleNominalDate &&
    input.cycleNominalDate.getTime() !== cycle.nominalDate.getTime()
  ) {
    const todayStart = startOfDay(input.today);
    const nominalDate = startOfDay(input.cycleNominalDate);
    const payoutDate = toPayoutDate(nominalDate);
    const rawIncomeStart =
      todayStart <= nominalDate ? todayStart : nominalDate;
    const incomeStart = clampIncomeStart(
      rawIncomeStart,
      nominalDate,
      scheduleDays,
    );
    cycle = {
      paymentDay: nominalDate.getDate(),
      nominalDate,
      payoutDate,
      expenseEndExclusive: resolveExpenseEndExclusive(
        nominalDate,
        scheduleDays,
        vacationCtx,
      ),
      incomeStart,
      expenseStart: payoutDate,
      isPreview: todayStart < payoutDate,
    };
  } else if (vacationCtx) {
    cycle = {
      ...cycle,
      expenseEndExclusive: resolveExpenseEndExclusive(
        cycle.nominalDate,
        scheduleDays,
        vacationCtx,
      ),
    };
  }

  const needsUsd =
    input.rules.some(
      (rule) =>
        rule.rule_type === 'fixed' &&
        rule.currency === 'asset' &&
        rule.target_asset_id != null &&
        input.assets.find((a) => a.id === rule.target_asset_id)?.provider ===
          'usd',
    ) ||
    input.assets.some((asset) => asset.provider === 'usd') ||
    input.incomes.some((income) => (income.currency ?? 'rub') === 'usd') ||
    input.expenses.some((expense) => (expense.currency ?? 'rub') === 'usd');

  if (needsUsd && input.usdRubRate == null) {
    return {
      code: 'MISSING_USD_RATE',
      message: 'Курс USD/RUB ещё не загружен',
    };
  }

  const usdRubRate = input.usdRubRate ?? 82;

  const incomeLines = expandIncomeToLines(
    input.incomes,
    input.today,
    cycle.nominalDate,
    cycle.incomeStart,
    vacations,
    usdRubRate,
    {
      start: cycle.expenseStart,
      endExclusive: cycle.expenseEndExclusive,
    },
  );
  const carryInRub = Math.max(0, Math.round(input.carryInRub ?? 0));
  if (carryInRub > 0) {
    incomeLines.unshift({
      name: CARRYOVER_INCOME_NAME,
      amount: carryInRub,
      detail: 'свободные деньги прошлого цикла',
      paymentDate: cycle.incomeStart,
      kind: 'carryover',
    });
  }
  const expenseLines = expandExpensesToLines(
    input.expenses,
    cycle.expenseStart,
    cycle.expenseEndExclusive,
    usdRubRate,
    input.birthdays ?? [],
  );

  const totalIncome = incomeLines.reduce((sum, line) => sum + line.amount, 0);
  const totalExpenses = expenseLines.reduce(
    (sum, line) => sum + line.amount,
  0,
  );
  const remainder = totalIncome - totalExpenses;
  const remainderForRules = Math.max(0, remainder - carryInRub);

  const allocations = applyRules(
    remainderForRules,
    input.rules,
    input.assets,
    usdRubRate,
  );
  const totalAllocations = allocations.reduce(
    (sum, item) => sum + item.amountRub,
    0,
  );
  const freeMoney = remainder - totalAllocations;

  const incomingByAsset = new Map<number, number>();
  for (const allocation of allocations) {
    if (allocation.targetAssetId == null) continue;
    incomingByAsset.set(
      allocation.targetAssetId,
      (incomingByAsset.get(allocation.targetAssetId) ?? 0) +
        allocation.amountRub,
    );
  }

  const assetSummary = input.assets.map((asset) => ({
    id: asset.id,
    name: asset.name,
    nativeAmount: asset.current_amount,
    rubEquivalent:
      asset.provider === 'usd'
        ? convertToRub(asset.current_amount, 'usd', usdRubRate)
        : asset.current_amount,
    provider: asset.provider,
    icon: asset.icon,
    bg_color: asset.bg_color,
    icon_color: asset.icon_color,
    incomingRub: incomingByAsset.get(asset.id) ?? 0,
  }));

  return {
    targetDate: cycle.payoutDate,
    nominalDate: cycle.nominalDate,
    payoutDate: cycle.payoutDate,
    paymentDay: cycle.paymentDay,
    isPreview: cycle.isPreview,
    cycleKey: toCycleKey(cycle.nominalDate),
    incomeLines,
    totalIncome,
    expenseLines,
    totalExpenses,
    remainder,
    allocations,
    totalAllocations,
    freeMoney,
    carryInRub,
    assetSummary,
  };
}

export function isReportError(
  result: ReportResult | ReportError,
): result is ReportError {
  return 'code' in result;
}
