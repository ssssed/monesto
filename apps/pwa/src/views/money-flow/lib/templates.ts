import type { ExpenseCategoryId, MoneyFlowEntry } from '@/kernel/types';
import { createEmptyExpenseEntry } from '@/entities/report';

export interface ExpenseTemplate {
  id: string;
  name: string;
  /** Месячная сумма по шаблону; если дней несколько — делится между ними. */
  amountHint: number;
  dueDay: number;
  /** Несколько платежей в месяц (например, продукты раз в неделю). */
  dueDays?: readonly number[];
  category?: ExpenseCategoryId;
}

export const EXPENSE_TEMPLATES: readonly ExpenseTemplate[] = [
  { id: 'rent', name: 'Аренда / ипотека', amountHint: 35_000, dueDay: 5, category: 'housing' },
  { id: 'utilities', name: 'Коммуналка', amountHint: 6_000, dueDay: 10, category: 'utilities' },
  { id: 'mobile', name: 'Связь и интернет', amountHint: 1_200, dueDay: 15, category: 'utilities' },
  { id: 'transport', name: 'Проезд / бензин', amountHint: 4_000, dueDay: 1, category: 'transport' },
  { id: 'subscriptions', name: 'Подписки', amountHint: 990, dueDay: 20, category: 'subscriptions' },
  {
    id: 'food',
    name: 'Продукты',
    amountHint: 18_000,
    dueDay: 7,
    category: 'food',
    // Продукты — каждые 7 дней: 7, 14, 21 и 28 числа.
    dueDays: [7, 14, 21, 28],
  },
] as const;

export function expenseTemplateToEntries(
  template: ExpenseTemplate,
): MoneyFlowEntry[] {
  const days = template.dueDays?.length ? template.dueDays : [template.dueDay];
  const perPayment = Math.round(template.amountHint / days.length);
  return days.map((day) => {
    const entry = createEmptyExpenseEntry();
    return {
      ...entry,
      name: template.name,
      amount: String(perPayment),
      dueDay: String(day),
      isOneTime: false,
      category: template.category ?? null,
    };
  });
}

export function expenseTemplateToEntry(template: ExpenseTemplate): MoneyFlowEntry {
  return expenseTemplateToEntries(template)[0]!;
}

export function mergeExpenseTemplates(
  current: MoneyFlowEntry[],
  templates: ExpenseTemplate[],
): MoneyFlowEntry[] {
  const existingNames = new Set(
    current.map((e) => e.name.trim().toLowerCase()).filter(Boolean),
  );
  const added = templates
    .filter((t) => !existingNames.has(t.name.trim().toLowerCase()))
    .flatMap(expenseTemplateToEntries);

  const cleaned = current.filter(
    (e) => e.name.trim() || e.amount.trim() || e.dueDay?.trim(),
  );
  return [...cleaned, ...added];
}
