import { describe, expect, it } from 'vitest';

import {
  birthdayAge,
  birthdayOccurrenceInYear,
  expandBirthdaysToExpenseLines,
} from './birthdays';
import { calculateReport, isReportError } from './calculate-report';
import type { Birthday, IncomeSource } from '@/kernel/types';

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

const mom: Birthday = {
  id: 1,
  name: 'Мама',
  birth_date: '1970-09-10',
  amount: 5_000,
  note: null,
};

describe('birthdays in expenses', () => {
  it('29 февраля в невисокосный год переносится на 28 февраля', () => {
    const date = birthdayOccurrenceInYear('2000-02-29', 2026);
    expect(date?.getMonth()).toBe(1);
    expect(date?.getDate()).toBe(28);
    expect(birthdayAge('2000-02-29', new Date(2026, 1, 28))).toBe(26);
  });

  it('подарок попадает только в тот цикл, где наступает праздник', () => {
    const lines = expandBirthdaysToExpenseLines(
      [mom],
      new Date(2026, 7, 25),
      new Date(2026, 8, 25),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      name: 'День рождения · Мама',
      amount: 5_000,
      kind: 'birthday',
    });

    const nextLines = expandBirthdaysToExpenseLines(
      [mom],
      new Date(2026, 8, 25),
      new Date(2026, 9, 25),
    );
    expect(nextLines).toHaveLength(0);
  });

  it('учитывает подарок в totalExpenses отчёта', () => {
    const report = calculateReport({
      incomes: [primary],
      expenses: [],
      rules: [],
      assets: [],
      birthdays: [mom],
      today: new Date(2026, 8, 26),
      cyclePaymentDay: 25,
      cycleNominalDate: new Date(2026, 7, 25),
    });
    expect(isReportError(report)).toBe(false);
    if (isReportError(report)) return;
    expect(report.totalExpenses).toBe(5_000);
    expect(report.remainder).toBe(195_000);
  });

  it('день рождения с нулевой суммой не создаёт строку расхода', () => {
    const lines = expandBirthdaysToExpenseLines(
      [{ ...mom, amount: 0 }],
      new Date(2026, 8, 1),
      new Date(2026, 9, 1),
    );
    expect(lines).toEqual([]);
  });
});
