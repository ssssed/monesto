import { startOfDay } from './calendar/working-days';
import type { Birthday, ReportExpenseLine } from '@/kernel/types';

export interface BirthdayOccurrence {
  birthday: Birthday;
  date: Date;
  age: number | null;
}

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

function parseBirthDate(iso: string): { year: number; month: number; day: number } | null {
  const parts = iso.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/** Дата праздника в конкретном году. 29 февраля в невисокосный год — 28 февраля. */
export function birthdayOccurrenceInYear(
  birthDateIso: string,
  year: number,
): Date | null {
  const parsed = parseBirthDate(birthDateIso);
  if (!parsed) return null;
  const lastDay = new Date(year, parsed.month, 0).getDate();
  const day = Math.min(parsed.day, lastDay);
  return startOfDay(new Date(year, parsed.month - 1, day));
}

export function birthdayAge(
  birthDateIso: string,
  onDate: Date,
): number | null {
  const parsed = parseBirthDate(birthDateIso);
  if (!parsed) return null;
  const occurrence = birthdayOccurrenceInYear(birthDateIso, onDate.getFullYear());
  if (!occurrence) return null;
  let age = onDate.getFullYear() - parsed.year;
  if (startOfDay(onDate) < occurrence) age -= 1;
  return age >= 0 && age < 150 ? age : null;
}

/** Все праздники, попадающие в [rangeStart, rangeEndExclusive). */
export function listBirthdayOccurrences(
  birthdays: Birthday[],
  rangeStart: Date,
  rangeEndExclusive: Date,
): BirthdayOccurrence[] {
  const start = startOfDay(rangeStart);
  const end = startOfDay(rangeEndExclusive);
  if (end <= start || !birthdays.length) return [];

  const result: BirthdayOccurrence[] = [];
  for (const birthday of birthdays) {
    for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) {
      const date = birthdayOccurrenceInYear(birthday.birth_date, year);
      if (!date || date < start || date >= end) continue;
      result.push({ birthday, date, age: birthdayAge(birthday.birth_date, date) });
    }
  }
  return result.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Подарки на дни рождения как строки расходов цикла. */
export function expandBirthdaysToExpenseLines(
  birthdays: Birthday[],
  rangeStart: Date,
  rangeEndExclusive: Date,
): ReportExpenseLine[] {
  return listBirthdayOccurrences(birthdays, rangeStart, rangeEndExclusive)
    .filter((item) => item.birthday.amount > 0)
    .map((item) => {
      const month = MONTHS_SHORT[item.date.getMonth()] ?? '';
      return {
        name: `День рождения · ${item.birthday.name}`,
        amount: item.birthday.amount,
        detail: `${item.date.getDate()} ${month} · подарок`,
        kind: 'birthday' as const,
        category: 'gifts' as const,
      };
    });
}
