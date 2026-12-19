import { describe, expect, it } from 'vitest';

import {
  EXPENSE_TEMPLATES,
  expenseTemplateToEntries,
  expenseTemplateToEntry,
  mergeExpenseTemplates,
} from './templates';

describe('expense templates', () => {
  it('builds entry from template', () => {
    const entry = expenseTemplateToEntry(EXPENSE_TEMPLATES[0]!);
    expect(entry.name).toBe('Аренда / ипотека');
    expect(entry.amount).toBe('35000');
    expect(entry.dueDay).toBe('5');
  });

  it('продукты — 4 траты каждые 7 дней: 7, 14, 21 и 28 числа', () => {
    const food = EXPENSE_TEMPLATES.find((t) => t.id === 'food')!;
    const entries = expenseTemplateToEntries(food);
    expect(entries).toHaveLength(4);
    expect(entries.map((e) => e.dueDay)).toEqual(['7', '14', '21', '28']);
    expect(entries.every((e) => e.name === 'Продукты')).toBe(true);
    const total = entries.reduce((sum, e) => sum + Number(e.amount), 0);
    expect(total).toBe(18_000);

    const merged = mergeExpenseTemplates([], [food]);
    expect(merged).toHaveLength(4);
  });

  it('merges without duplicating names', () => {
    const first = mergeExpenseTemplates([], [EXPENSE_TEMPLATES[0]!]);
    const second = mergeExpenseTemplates(first, [
      EXPENSE_TEMPLATES[0]!,
      EXPENSE_TEMPLATES[1]!,
    ]);
    expect(second).toHaveLength(2);
    expect(second.map((e) => e.name)).toEqual([
      'Аренда / ипотека',
      'Коммуналка',
    ]);
  });
});
