import type {
  Asset,
  AssetTransaction,
  Birthday,
  Expense,
  ExpenseCategoryId,
  IncomeSource,
  VacationPeriod,
} from '@/kernel/types';
import { formatRub } from '@/shared/lib/format';
import {
  expandExpensesToLines,
  expandIncomeToLines,
} from '@/entities/report';
import { expenseCategoryName } from '@/entities/expense-category';

export type YearSummaryTone = 'growth' | 'stable' | 'decline';

/** Порог в ₽: меньше — считаем нейтральным. */
export const YEAR_SUMMARY_DELTA_EPS = 100;

export interface YearSummaryAssetRow {
  id: number;
  name: string;
  provider: Asset['provider'];
  icon: string;
  bgColor: string;
  iconColor: string;
  startRub: number;
  nowRub: number;
  deltaRub: number;
  deltaPercent: number | null;
  nativeNow: number;
}

export type YearMoneyTrend = 'more' | 'less' | 'same';

export interface YearMoneyComparison {
  /** Среднее в месяц в текущем году. */
  currentMonthly: number;
  /** Среднее в месяц в прошлом году. */
  previousMonthly: number;
  /** currentMonthly - previousMonthly. */
  deltaMonthly: number;
  deltaPercent: number | null;
  trend: YearMoneyTrend;
  message: string;
}

export interface YearJourneyPoint {
  /** ISO-дата точки на маршруте года. */
  date: string;
  /** Короткая подпись месяца или «сейчас». */
  label: string;
  valueRub: number;
  kind: 'start' | 'month' | 'now';
}

export interface YearExpenseCategoryComparison {
  category: ExpenseCategoryId | null;
  name: string;
  currentMonthly: number;
  previousMonthly: number;
  deltaMonthly: number;
  deltaPercent: number | null;
  trend: YearMoneyTrend;
}

export interface YearSummary {
  year: number;
  totalNowRub: number;
  totalAtYearStartRub: number;
  deltaRub: number;
  deltaPercent: number | null;
  netDepositsRub: number;
  savingsCount: number;
  usdRubRate: number;
  assets: YearSummaryAssetRow[];
  tone: YearSummaryTone;
  headline: string;
  message: string;
  bannerHint: string;
  closingTitle: string;
  closingMessage: string;
  /** Пользователь пользуется приложением больше года — есть сравнение с прошлым годом. */
  hasYearOverYear: boolean;
  incomeComparison: YearMoneyComparison | null;
  expenseComparison: YearMoneyComparison | null;
  freeMoneyComparison: YearMoneyComparison | null;
  expenseCategories: YearExpenseCategoryComparison[];
  /** Маршрут накоплений: от 1 января до сегодняшнего дня. */
  journey: YearJourneyPoint[];
}

function startOfDate(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function monthsCovered(start: Date, endExclusive: Date): number {
  if (endExclusive <= start) return 0;
  const last = new Date(endExclusive);
  last.setDate(last.getDate() - 1);
  return (
    (last.getFullYear() - start.getFullYear()) * 12 +
    (last.getMonth() - start.getMonth()) +
    1
  );
}

function moneyTrend(deltaMonthly: number): YearMoneyTrend {
  if (deltaMonthly > YEAR_SUMMARY_DELTA_EPS) return 'more';
  if (deltaMonthly < -YEAR_SUMMARY_DELTA_EPS) return 'less';
  return 'same';
}

function comparisonMessage(
  kind: 'income' | 'expense' | 'free',
  trend: YearMoneyTrend,
  deltaMonthly: number,
): string {
  const abs = formatRub(Math.abs(deltaMonthly));
  if (kind === 'free') {
    if (trend === 'more') {
      return `Свободные деньги выросли: в среднем на ${abs} в месяц больше остаётся после трат. Это ваш запас для целей — и его уже можно направить на следующую.`;
    }
    if (trend === 'less') {
      return `Свободных денег стало меньше: в среднем на ${abs} в месяц. Это не окончательный приговор — выберите одну небольшую цель на следующий год и начните с маленького шага.`;
    }
    return `Свободные деньги держатся на том же уровне. Это спокойная база, от которой легко сделать следующий шаг — например, откладывать небольшую сумму с каждого дохода.`;
  }
  if (kind === 'expense') {
    if (trend === 'more') {
      return `В этом году расходы выше, чем в прошлом: в среднем на ${abs} в месяц больше. Это не приговор — просто картина, с которой можно работать. Загляните в категории: там видно, где прибавилось сильнее всего.`;
    }
    if (trend === 'less') {
      return `В этом году вы тратите меньше, чем в прошлом: в среднем на ${abs} в месяц. Отличный запас — эти деньги уже можно направить на цели.`;
    }
    return 'Расходы держатся примерно на уровне прошлого года — стабильный ритм, от которого удобно строить планы.';
  }

  if (trend === 'more') {
    return `Доходы выросли: в среднем на ${abs} в месяц больше, чем в прошлом году. Вы большой молодец — рост даётся усилиями, и это стоит отметить.`;
  }
  if (trend === 'less') {
    return `Доходы стали меньше, чем в прошлом году: в среднем на ${abs} в месяц. Это бывает, и это не делает вас хуже. Опирайтесь на то, что есть, и двигайтесь маленькими шагами.`;
  }
  return 'Доходы держатся примерно на уровне прошлого года — надёжная опора, от которой можно планировать дальше.';
}

function buildComparison(
  kind: 'income' | 'expense' | 'free',
  currentMonthly: number,
  previousMonthly: number,
): YearMoneyComparison {
  const deltaMonthly = currentMonthly - previousMonthly;
  const trend = moneyTrend(deltaMonthly);
  const base = kind === 'free' ? Math.abs(previousMonthly) : previousMonthly;
  return {
    currentMonthly,
    previousMonthly,
    deltaMonthly,
    deltaPercent:
      base > 0
        ? (deltaMonthly / base) * 100
        : currentMonthly > 0
          ? 100
          : null,
    trend,
    message: comparisonMessage(kind, trend, deltaMonthly),
  };
}

function yearMoneyTotals(input: {
  incomes: IncomeSource[];
  expenses: Expense[];
  vacations: VacationPeriod[];
  birthdays: Birthday[];
  start: Date;
  endExclusive: Date;
  usdRubRate: number;
}): {
  income: number;
  expenses: number;
  byCategory: Map<ExpenseCategoryId | null, number>;
} {
  const { start, endExclusive } = input;
  const byCategory = new Map<ExpenseCategoryId | null, number>();
  if (endExclusive <= start) {
    return { income: 0, expenses: 0, byCategory };
  }

  const lastDay = new Date(endExclusive);
  lastDay.setDate(lastDay.getDate() - 1);

  const incomeLines = expandIncomeToLines(
    input.incomes,
    start,
    lastDay,
    start,
    input.vacations,
    input.usdRubRate,
    { start, endExclusive },
  );
  const expenseLines = expandExpensesToLines(
    input.expenses,
    start,
    endExclusive,
    input.usdRubRate,
    input.birthdays,
  );

  const income = incomeLines.reduce((sum, line) => sum + line.amount, 0);
  const expenses = expenseLines.reduce((sum, line) => sum + line.amount, 0);
  for (const line of expenseLines) {
    const key = line.category ?? null;
    byCategory.set(key, (byCategory.get(key) ?? 0) + line.amount);
  }

  return { income, expenses, byCategory };
}

function earliestUsageStart(input: {
  now: Date;
  trackingStartedAt?: Date | null;
  transactions: AssetTransaction[];
  incomes: IncomeSource[];
  expenses: Expense[];
}): Date | null {
  const now = startOfDate(input.now);
  const candidates: Date[] = [];
  const add = (date: Date | null) => {
    if (!date || Number.isNaN(date.getTime())) return;
    const day = startOfDate(date);
    if (day <= now) candidates.push(day);
  };

  if (input.trackingStartedAt) add(input.trackingStartedAt);
  for (const tx of input.transactions) {
    const parsed = new Date(tx.created_at);
    if (!Number.isNaN(parsed.getTime())) add(parsed);
  }
  const addIso = (iso: string | null | undefined) => {
    if (!iso) return;
    const parts = iso.slice(0, 10).split('-').map(Number);
    if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) return;
    add(new Date(parts[0], parts[1] - 1, parts[2]));
  };
  for (const expense of input.expenses) {
    if (expense.recurrence === 'one_time') addIso(expense.specific_date);
  }
  for (const income of input.incomes) {
    if (income.is_one_time || income.recurrence === 'one_time') {
      addIso(income.specific_date);
    }
  }

  if (!candidates.length) return null;
  return new Date(Math.min(...candidates.map((date) => date.getTime())));
}

function buildYearComparisons(input: {
  year: number;
  now: Date;
  incomes: IncomeSource[];
  expenses: Expense[];
  vacations: VacationPeriod[];
  birthdays: Birthday[];
  transactions: AssetTransaction[];
  trackingStartedAt?: Date | null;
  usdRubRate: number;
}): Pick<
  YearSummary,
  | 'hasYearOverYear'
  | 'incomeComparison'
  | 'expenseComparison'
  | 'freeMoneyComparison'
  | 'expenseCategories'
> {
  const empty = {
    hasYearOverYear: false,
    incomeComparison: null,
    expenseComparison: null,
    freeMoneyComparison: null,
    expenseCategories: [],
  } satisfies Pick<
    YearSummary,
    | 'hasYearOverYear'
    | 'incomeComparison'
    | 'expenseComparison'
    | 'freeMoneyComparison'
    | 'expenseCategories'
  >;

  const tracking = earliestUsageStart({
    now: input.now,
    trackingStartedAt: input.trackingStartedAt,
    transactions: input.transactions,
    incomes: input.incomes,
    expenses: input.expenses,
  });
  if (!tracking) return empty;

  const overYearMs = 365 * 24 * 60 * 60 * 1000;
  if (input.now.getTime() - tracking.getTime() < overYearMs) return empty;

  const currentYearStart = new Date(input.year, 0, 1);
  const nextYearStart = new Date(input.year + 1, 0, 1);
  const previousYearStart = new Date(input.year - 1, 0, 1);

  const currentStart =
    tracking > currentYearStart ? tracking : currentYearStart;
  const previousStart =
    tracking > previousYearStart ? tracking : previousYearStart;

  const currentMonths = monthsCovered(currentStart, nextYearStart);
  const previousMonths = monthsCovered(previousStart, currentYearStart);
  if (!currentMonths || !previousMonths) return empty;

  const current = yearMoneyTotals({
    incomes: input.incomes,
    expenses: input.expenses,
    vacations: input.vacations,
    birthdays: input.birthdays,
    start: currentStart,
    endExclusive: nextYearStart,
    usdRubRate: input.usdRubRate,
  });
  const previous = yearMoneyTotals({
    incomes: input.incomes,
    expenses: input.expenses,
    vacations: input.vacations,
    birthdays: input.birthdays,
    start: previousStart,
    endExclusive: currentYearStart,
    usdRubRate: input.usdRubRate,
  });

  const currentIncomeMonthly = current.income / currentMonths;
  const previousIncomeMonthly = previous.income / previousMonths;
  const currentExpenseMonthly = current.expenses / currentMonths;
  const previousExpenseMonthly = previous.expenses / previousMonths;

  const hasAnyMoney =
    currentIncomeMonthly > 0 ||
    previousIncomeMonthly > 0 ||
    currentExpenseMonthly > 0 ||
    previousExpenseMonthly > 0;
  if (!hasAnyMoney) return empty;

  const categories = new Set<ExpenseCategoryId | null>([
    ...current.byCategory.keys(),
    ...previous.byCategory.keys(),
  ]);
  const expenseCategories: YearExpenseCategoryComparison[] = [];
  for (const category of categories) {
    const currentMonthly =
      (current.byCategory.get(category) ?? 0) / currentMonths;
    const previousMonthly =
      (previous.byCategory.get(category) ?? 0) / previousMonths;
    if (currentMonthly <= 0 && previousMonthly <= 0) continue;
    const deltaMonthly = currentMonthly - previousMonthly;
    expenseCategories.push({
      category,
      name: expenseCategoryName(category),
      currentMonthly,
      previousMonthly,
      deltaMonthly,
      deltaPercent:
        previousMonthly > 0
          ? (deltaMonthly / previousMonthly) * 100
          : currentMonthly > 0
            ? 100
            : null,
      trend: moneyTrend(deltaMonthly),
    });
  }
  expenseCategories.sort(
    (a, b) =>
      Math.max(b.currentMonthly, b.previousMonthly) -
        Math.max(a.currentMonthly, a.previousMonthly) ||
      Math.abs(b.deltaMonthly) - Math.abs(a.deltaMonthly),
  );

  return {
    hasYearOverYear: true,
    incomeComparison: buildComparison(
      'income',
      currentIncomeMonthly,
      previousIncomeMonthly,
    ),
    expenseComparison: buildComparison(
      'expense',
      currentExpenseMonthly,
      previousExpenseMonthly,
    ),
    freeMoneyComparison: buildComparison(
      'free',
      currentIncomeMonthly - currentExpenseMonthly,
      previousIncomeMonthly - previousExpenseMonthly,
    ),
    expenseCategories,
  };
}

const MONTH_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

function buildJourney(input: {
  assets: Asset[];
  transactions: AssetTransaction[];
  yearStart: Date;
  now: Date;
  usdRubRate: number;
  startTotalRub: number;
}): YearJourneyPoint[] {
  const { yearStart, now, assets, transactions, usdRubRate } = input;
  const end = now > yearStart ? now : yearStart;
  const baselines = new Map<number, number>();
  const openedDuringYear = new Map<number, boolean>();

  for (const asset of assets) {
    baselines.set(asset.id, yearBaselineBalance(asset, transactions, yearStart));
    const first = earliestAssetTx(asset.id, transactions);
    openedDuringYear.set(
      asset.id,
      first != null && new Date(first.created_at).getTime() > yearStart.getTime(),
    );
  }

  const firstTxByAsset = new Map<number, number>();
  for (const asset of assets) {
    const first = earliestAssetTx(asset.id, transactions);
    if (first) firstTxByAsset.set(asset.id, new Date(first.created_at).getTime());
  }

  const totalAt = (at: Date): number => {
    let total = 0;
    const atMs = at.getTime();
    for (const asset of assets) {
      const startNative = baselines.get(asset.id) ?? 0;
      const opened = openedDuringYear.get(asset.id) ?? false;
      const createdMs = firstTxByAsset.get(asset.id) ?? 0;
      let delta = 0;
      for (const tx of transactions) {
        if (tx.asset_id !== asset.id) continue;
        const t = new Date(tx.created_at).getTime();
        if (t > atMs) continue;
        if (opened ? t > createdMs : t >= yearStart.getTime()) delta += tx.amount_delta;
      }
      const native = Math.max(0, startNative + delta);
      total += toRub(asset, native, usdRubRate);
    }
    return total;
  };

  const points: YearJourneyPoint[] = [
    {
      date: yearStart.toISOString(),
      label: 'старт',
      valueRub: input.startTotalRub,
      kind: 'start',
    },
  ];

  const currentMonth = end.getMonth();
  for (let month = 0; month <= currentMonth; month += 1) {
    const isCurrent = month === currentMonth;
    const date = isCurrent
      ? end
      : new Date(yearStart.getFullYear(), month + 1, 0, 23, 59, 59, 999);
    if (date.getTime() <= yearStart.getTime()) continue;
    points.push({
      date: date.toISOString(),
      label: isCurrent ? 'сейчас' : MONTH_SHORT[month]!,
      valueRub: isCurrent ? totalAt(end) : totalAt(date),
      kind: isCurrent ? 'now' : 'month',
    });
  }

  if (!points.some((point) => point.kind === 'now')) {
    points.push({
      date: end.toISOString(),
      label: 'сейчас',
      valueRub: totalAt(end),
      kind: 'now',
    });
  }

  return points;
}

function toRub(asset: Asset, amount: number, usdRubRate: number): number {
  if (asset.provider === 'usd') return amount * usdRubRate;
  return amount;
}

function balanceAt(
  asset: Asset,
  transactions: AssetTransaction[],
  at: Date,
): number {
  const after = transactions
    .filter(
      (tx) =>
        tx.asset_id === asset.id && new Date(tx.created_at).getTime() > at.getTime(),
    )
    .reduce((sum, tx) => sum + tx.amount_delta, 0);
  return Math.max(0, asset.current_amount - after);
}

function earliestAssetTx(
  assetId: number,
  transactions: AssetTransaction[],
): AssetTransaction | null {
  let earliest: AssetTransaction | null = null;
  for (const tx of transactions) {
    if (tx.asset_id !== assetId) continue;
    if (
      !earliest ||
      new Date(tx.created_at).getTime() < new Date(earliest.created_at).getTime()
    ) {
      earliest = tx;
    }
  }
  return earliest;
}

/**
 * База для итогов года:
 * — если актив уже был до 1 января — баланс на 1 января;
 * — если создан в течение года с начальной суммой — эта начальная сумма
 *   (а не ноль «до создания»).
 */
export function yearBaselineBalance(
  asset: Asset,
  transactions: AssetTransaction[],
  yearStart: Date,
): number {
  const first = earliestAssetTx(asset.id, transactions);
  if (first && new Date(first.created_at).getTime() > yearStart.getTime()) {
    return balanceAt(asset, transactions, new Date(first.created_at));
  }
  return balanceAt(asset, transactions, yearStart);
}

export function resolveYearSummaryTone(deltaRub: number): YearSummaryTone {
  if (deltaRub > YEAR_SUMMARY_DELTA_EPS) return 'growth';
  if (deltaRub < -YEAR_SUMMARY_DELTA_EPS) return 'decline';
  return 'stable';
}

export function yearSummaryCopy(
  tone: YearSummaryTone,
  deltaRub: number,
  deltaPercent: number | null,
): Pick<
  YearSummary,
  'headline' | 'message' | 'bannerHint' | 'closingTitle' | 'closingMessage'
> {
  const abs = formatRub(Math.abs(deltaRub));

  if (tone === 'growth') {
    const pctHint =
      deltaPercent != null && deltaPercent > 0
        ? `+${deltaPercent.toFixed(0)}% за год`
        : `+${abs} за год`;
    return {
      headline: 'Вы большой молодец',
      message:
        deltaPercent != null && Math.abs(deltaPercent) < 5
          ? `Даже если разница почти незаметна — она есть: +${abs}. Большое дело складывается из маленьких шагов, и вы уже их делаете.`
          : `Ваши накопления выросли на ${abs}. Вы большой молодец: большая разница начинается с маленьких шагов, и вы уже на этом пути.`,
      bannerHint: pctHint,
      closingTitle: 'Так держать — маленькими шагами',
      closingMessage:
        'Продолжайте в том же духе: следующий цикл уже ждёт на главной.',
    };
  }

  if (tone === 'decline') {
    const pct =
      deltaPercent != null ? `${Math.abs(deltaPercent).toFixed(0)}%` : null;
    return {
      headline: 'Мы рядом',
      message: pct
        ? `По всем активам стало меньше на ${abs} (${pct}). Это бывает — и это не провал. Вы всё ещё смотрите на свои деньги прямо, а значит остаётесь в игре.`
        : `По всем активам стало меньше на ${abs}. Это бывает — и это не провал. Вы всё ещё смотрите на свои деньги прямо, а значит остаётесь в игре.`,
      bannerHint: pct ? `−${pct} · поддержка рядом` : 'Поддержка в итогах года',
      closingTitle: 'Следующий год начинается с ясной картины',
      closingMessage:
        'Вернитесь к циклу — вы уже ведёте учёт, а это важная опора.',
    };
  }

  return {
    headline: 'Вам нравится стабильность',
    message:
      'За год сумма почти не изменилась — видимо, вы цените спокойствие и предсказуемость. Самое время мягко сдвинуться: начать учитывать доходы и расходы и откладывать хотя бы чуть-чуть.',
    bannerHint: 'Стабильный год · можно шагнуть дальше',
    closingTitle: 'Стабильность — хорошая база',
    closingMessage:
      'Откройте цикл на главной и начните замечать, куда уходят деньги.',
  };
}

export function computeYearSummary(input: {
  assets: Asset[];
  transactions: AssetTransaction[];
  usdRubRate: number;
  now?: Date;
  incomes?: IncomeSource[];
  expenses?: Expense[];
  vacations?: VacationPeriod[];
  birthdays?: Birthday[];
  trackingStartedAt?: Date | null;
}): YearSummary {
  const now = input.now ?? new Date();
  const year = now.getFullYear();
  const yearStart = new Date(year, 0, 1, 0, 0, 0, 0);
  const savings = input.assets.filter((a) => a.provider !== 'credit');
  const rate = input.usdRubRate > 0 ? input.usdRubRate : 82;

  let totalNowRub = 0;
  let totalAtYearStartRub = 0;
  let netDepositsRub = 0;
  const rows: YearSummaryAssetRow[] = [];

  for (const asset of savings) {
    const nowNative = asset.current_amount;
    const startNative = yearBaselineBalance(asset, input.transactions, yearStart);
    const nowRub = toRub(asset, nowNative, rate);
    const startRub = toRub(asset, startNative, rate);
    const deltaRub = nowRub - startRub;
    const deltaPercent =
      startRub > 0 ? (deltaRub / startRub) * 100 : nowRub > 0 ? 100 : null;

    totalNowRub += nowRub;
    totalAtYearStartRub += startRub;

    const first = earliestAssetTx(asset.id, input.transactions);
    const openedDuringYear =
      first != null && new Date(first.created_at).getTime() > yearStart.getTime();
    const ytdNative = input.transactions
      .filter((tx) => {
        if (tx.asset_id !== asset.id) return false;
        const t = new Date(tx.created_at).getTime();
        if (openedDuringYear && first) {
          return t > new Date(first.created_at).getTime();
        }
        return t >= yearStart.getTime();
      })
      .reduce((sum, tx) => sum + tx.amount_delta, 0);
    netDepositsRub += toRub(asset, ytdNative, rate);

    rows.push({
      id: asset.id,
      name: asset.name,
      provider: asset.provider,
      icon: asset.icon,
      bgColor: asset.bg_color,
      iconColor: asset.icon_color,
      startRub,
      nowRub,
      deltaRub,
      deltaPercent,
      nativeNow: nowNative,
    });
  }

  rows.sort((a, b) => Math.abs(b.deltaRub) - Math.abs(a.deltaRub));

  const deltaRub = totalNowRub - totalAtYearStartRub;
  const deltaPercent =
    totalAtYearStartRub > 0
      ? (deltaRub / totalAtYearStartRub) * 100
      : totalNowRub > 0
        ? 100
        : null;

  const tone = resolveYearSummaryTone(deltaRub);
  const copy = yearSummaryCopy(tone, deltaRub, deltaPercent);
  const comparisons = buildYearComparisons({
    year,
    now,
    incomes: input.incomes ?? [],
    expenses: input.expenses ?? [],
    vacations: input.vacations ?? [],
    birthdays: input.birthdays ?? [],
    transactions: input.transactions,
    trackingStartedAt: input.trackingStartedAt,
    usdRubRate: rate,
  });
  const journey = buildJourney({
    assets: savings,
    transactions: input.transactions,
    yearStart,
    now,
    usdRubRate: rate,
    startTotalRub: totalAtYearStartRub,
  });

  return {
    year,
    totalNowRub,
    totalAtYearStartRub,
    deltaRub,
    deltaPercent,
    netDepositsRub,
    savingsCount: savings.length,
    usdRubRate: rate,
    assets: rows,
    tone,
    ...copy,
    ...comparisons,
    journey,
  };
}
