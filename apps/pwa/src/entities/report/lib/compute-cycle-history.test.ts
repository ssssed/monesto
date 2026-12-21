import { describe, expect, it } from 'vitest';

import {
  computeCycleHistory,
  summarizeCycleHistory,
} from './compute-cycle-history';
import { listReportCyclesAhead } from './date-window';
import type { Expense, IncomeSource } from '@/kernel/types';

const primary: IncomeSource = {
  id: 1,
  name: 'Зарплата',
  currency: 'rub',
  income_kind: 'fixed',
  amount: 200_000,
  monthly_amount: null,
  is_one_time: false,
  recurrence: 'monthly',
  payment_day: 25,
  is_primary: true,
  primary_payment_day: 25,
  specific_date: null,
  salary_tranches: null,
};

const expenses: Expense[] = [
  {
    id: 1,
    name: 'Аренда',
    currency: 'rub',
    amount: 60_000,
    recurrence: 'monthly',
    due_day: 5,
    specific_date: null,
    linked_asset_id: null,
  },
];

describe('computeCycleHistory', () => {
  it('пусто без основного дохода', () => {
    const points = computeCycleHistory({
      incomes: [],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
    });
    expect(points).toEqual([]);
  });

  it('за 6 месяцев по ежемесячному графику — 6 точек, от старых к новым', () => {
    const points = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26), // 26 августа 2026
      monthsBack: 6,
    });

    expect(points).toHaveLength(6);
    // Хронологический порядок: март → август.
    expect(points.map((p) => p.payoutDate.getMonth())).toEqual([2, 3, 4, 5, 6, 7]);
    expect(points[points.length - 1]?.cycleKey).toBe('2026-08-25');

    // Ни одна точка не будущая относительно today.
    for (const p of points) {
      expect(p.payoutDate.getTime()).toBeLessThanOrEqual(new Date(2026, 7, 26).getTime());
    }
  });

  it('доход/расход в каждой точке равны фиксированной сумме дохода/расхода', () => {
    const points = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
      monthsBack: 3,
    });
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) {
      expect(p.totalIncome).toBe(200_000);
      expect(p.totalExpenses).toBe(60_000);
      expect(p.remainder).toBe(140_000);
    }
  });

  it('trackingStartedAt позже 6-месячного окна — не придумывает историю до него', () => {
    const points = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26), // 26 августа 2026
      monthsBack: 6,
      trackingStartedAt: new Date(2026, 5, 1), // учёт начат 1 июня 2026
    });

    // Без ограничения было бы 6 точек (март—август); с учётом — только с июня.
    expect(points).toHaveLength(3);
    expect(points.map((p) => p.payoutDate.getMonth())).toEqual([5, 6, 7]);
    for (const p of points) {
      expect(p.payoutDate.getTime()).toBeGreaterThanOrEqual(
        new Date(2026, 5, 1).getTime(),
      );
    }
  });

  it('trackingStartedAt раньше 6-месячного окна ничего не меняет', () => {
    const withoutTracking = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
      monthsBack: 6,
    });
    const withOldTracking = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
      monthsBack: 6,
      trackingStartedAt: new Date(2020, 0, 1),
    });
    expect(withOldTracking).toHaveLength(withoutTracking.length);
  });

  it('средние приводятся к месяцу для зарплаты дважды в месяц', () => {
    const bimonthly: IncomeSource = {
      ...primary,
      amount: null,
      income_kind: 'bimonthly_salary',
      monthly_amount: 150_000,
      primary_payment_day: 25,
    };
    const points = computeCycleHistory({
      incomes: [bimonthly],
      expenses: [{ ...expenses[0]!, amount: 38_000, due_day: 5 }],
      rules: [],
      assets: [],
      today: new Date(2026, 11, 20),
      monthsBack: 6,
    });
    expect(points.length).toBeGreaterThan(6);
    const summary = summarizeCycleHistory(points, 2);
    expect(Math.round(summary.monthlyIncome)).toBe(150_000);
    expect(Math.round(summary.monthlyExpenses)).toBe(38_000);
    expect(Math.round(summary.monthlyFreeMoney)).toBe(112_000);
    // Среднее за один цикл — половина месяца, а не итоговое «среднее в месяц».
    expect(Math.round(summary.avgCycleIncome)).toBe(75_000);
  });

  it('учитывает регулярный доход с другим числом месяца в истории', () => {
    const sideIncome: IncomeSource = {
      ...primary,
      id: 2,
      name: 'Подработка',
      amount: 10_000,
      is_primary: false,
      payment_day: 1,
      primary_payment_day: null,
    };
    const points = computeCycleHistory({
      incomes: [primary, sideIncome],
      expenses: [],
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
      monthsBack: 2,
    });
    const total = points.reduce((sum, p) => sum + p.totalIncome, 0);
    expect(total).toBe(points.length * 210_000);
  });

  it('listReportCyclesAhead отдаёт текущий и несколько будущих планов', () => {
    const cycles = listReportCyclesAhead(
      new Date(2026, 7, 26),
      [25],
      undefined,
      4,
    );
    expect(cycles).toHaveLength(5);
    expect(cycles[0]?.isPreview).toBe(false);
    expect(cycles.slice(1).every((c) => c.isPreview)).toBe(true);
    expect(cycles.map((c) => c.nominalDate.getMonth())).toEqual([7, 8, 9, 10, 11]);
  });

  it('поддерживает периоды: 3 месяца, год, 5 лет и всё время', () => {
    const base = {
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 26),
    };
    expect(
      computeCycleHistory({ ...base, period: '3m' }).map((p) => p.cycleKey),
    ).toEqual(['2026-06-25', '2026-07-25', '2026-08-25']);

    const year = computeCycleHistory({ ...base, period: '1y' });
    expect(year).toHaveLength(12);
    expect(year[0]?.cycleKey).toBe('2025-09-25');

    const fiveYears = computeCycleHistory({ ...base, period: '5y' });
    expect(fiveYears).toHaveLength(60);
    expect(fiveYears[0]?.cycleKey).toBe('2021-09-25');

    const allTime = computeCycleHistory({
      ...base,
      period: 'all',
      trackingStartedAt: new Date(2024, 0, 1),
    });
    expect(allTime).toHaveLength(32);
    expect(allTime[0]?.cycleKey).toBe('2024-01-25');
    expect(allTime[allTime.length - 1]?.cycleKey).toBe('2026-08-25');
  });

  it('якорь не берёт будущий план — последняя точка не позже today', () => {
    // 1-е число — день сразу после начала месяца, обычный сценарий "план на 25-е ещё впереди".
    const points = computeCycleHistory({
      incomes: [primary],
      expenses,
      rules: [],
      assets: [],
      today: new Date(2026, 7, 1), // 1 августа 2026
      monthsBack: 6,
    });
    const last = points[points.length - 1];
    expect(last).toBeTruthy();
    expect(last!.payoutDate.getTime()).toBeLessThanOrEqual(new Date(2026, 7, 1).getTime());
  });
});
