import type { ExpenseCategoryId } from '@/kernel/types';

export interface ExpenseCategory {
  id: ExpenseCategoryId;
  name: string;
  /** Цвет для бейджей и графиков. */
  color: string;
}

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  { id: 'housing', name: 'Жильё', color: '#2563eb' },
  { id: 'food', name: 'Продукты', color: '#16a34a' },
  { id: 'transport', name: 'Транспорт', color: '#0891b2' },
  { id: 'utilities', name: 'Связь и ЖКХ', color: '#6366f1' },
  { id: 'health', name: 'Здоровье', color: '#db2777' },
  { id: 'entertainment', name: 'Развлечения', color: '#d97706' },
  { id: 'shopping', name: 'Покупки', color: '#9333ea' },
  { id: 'gifts', name: 'Подарки', color: '#e11d48' },
  { id: 'subscriptions', name: 'Подписки', color: '#0d9488' },
  { id: 'credit', name: 'Кредиты', color: '#dc2626' },
  { id: 'other', name: 'Другое', color: '#64748b' },
] as const;

const BY_ID = new Map<ExpenseCategoryId, ExpenseCategory>(
  EXPENSE_CATEGORIES.map((category) => [category.id, category]),
);

export function getExpenseCategory(
  id: ExpenseCategoryId | null | undefined,
): ExpenseCategory | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

export function expenseCategoryName(
  id: ExpenseCategoryId | null | undefined,
): string {
  return getExpenseCategory(id)?.name ?? 'Без категории';
}
