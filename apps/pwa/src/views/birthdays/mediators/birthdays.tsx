import {
  Button,
  DatePicker,
  Input,
  Label,
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@monesto/rune';
import { Cake, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { PageHeader, PageTitle } from '@/shared/ui/page-header';
import { SwipeToDelete } from '@/shared/ui/swipe-to-delete';
import * as db from '@/kernel/db';
import type { Birthday } from '@/kernel/types';
import {
  birthdayAge,
  birthdayOccurrenceInYear,
  toIsoDate,
} from '@/entities/report';
import { ROUTES } from '@/shared/config/routes';
import { formatRub } from '@/shared/lib/format';
import { formShell } from '@/shared/lib/layout';

const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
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

function monthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const startPad = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startPad; i += 1) cells.push(null);
  for (let d = 1; d <= days; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function formatBirthdayDate(iso: string, year: number): string {
  const date = birthdayOccurrenceInYear(iso, year);
  if (!date) return iso;
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

function pluralYears(age: number): string {
  const mod10 = age % 10;
  const mod100 = age % 100;
  if (mod10 === 1 && mod100 !== 11) return 'год';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'года';
  return 'лет';
}

export function Birthdays() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [items, setItems] = useState<Birthday[] | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Birthday | null>(null);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setItems(await db.getAllBirthdays());
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const monthBirthdays = useMemo(() => {
    if (!items) return new Map<number, Birthday[]>();
    const map = new Map<number, Birthday[]>();
    for (const item of items) {
      const occurrence = birthdayOccurrenceInYear(item.birth_date, year);
      if (!occurrence || occurrence.getMonth() !== month) continue;
      const day = occurrence.getDate();
      const list = map.get(day) ?? [];
      list.push(item);
      map.set(day, list);
    }
    return map;
  }, [items, year, month]);

  const yearList = useMemo(() => {
    if (!items) return [];
    return items
      .map((item) => ({
        item,
        date: birthdayOccurrenceInYear(item.birth_date, year),
      }))
      .filter(
        (entry): entry is { item: Birthday; date: Date } => entry.date != null,
      )
      .sort(
        (a, b) =>
          a.date.getTime() - b.date.getTime() || a.item.name.localeCompare(b.item.name),
      );
  }, [items, year]);

  const yearTotal = yearList.reduce((sum, entry) => sum + entry.item.amount, 0);
  const nextUpcoming = useMemo(() => {
    if (!items?.length) return null;
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const candidates = items
      .map((item) => {
        for (let offset = 0; offset <= 1; offset += 1) {
          const date = birthdayOccurrenceInYear(item.birth_date, today.getFullYear() + offset);
          if (date && date >= todayStart) return { item, date };
        }
        return null;
      })
      .filter((entry): entry is { item: Birthday; date: Date } => entry != null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    return candidates[0] ?? null;
  }, [items, today]);

  const shiftMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setBirthDate('');
    setAmount('');
    setNote('');
    setError('');
    setSheetOpen(true);
  };

  const openEdit = (item: Birthday) => {
    setEditing(item);
    setName(item.name);
    setBirthDate(item.birth_date);
    setAmount(item.amount ? String(item.amount) : '');
    setNote(item.note ?? '');
    setError('');
    setSheetOpen(true);
  };

  const save = async () => {
    if (!name.trim()) {
      setError('Укажите имя');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setError('Укажите дату рождения');
      return;
    }
    const numericAmount = Math.max(0, Number(amount.replace(',', '.')) || 0);
    if (editing) {
      await db.updateBirthday(editing.id, {
        name: name.trim(),
        birth_date: birthDate,
        amount: numericAmount,
        note: note.trim() || null,
      });
    } else {
      await db.createBirthday({
        name: name.trim(),
        birth_date: birthDate,
        amount: numericAmount,
        note: note.trim() || null,
      });
    }
    setSheetOpen(false);
    await reload();
  };

  const remove = async (item: Birthday) => {
    await db.deleteBirthday(item.id);
    setItems((prev) => (prev ? prev.filter((row) => row.id !== item.id) : prev));
  };

  if (!items) {
    return (
      <main className={formShell}>
        <p className="text-slate-400">Загрузка…</p>
      </main>
    );
  }

  const cells = monthCells(year, month);
  const todayIso = toIsoDate(today);

  return (
    <main className="mx-auto w-full px-5 pt-6 pb-10">
      <PageHeader title="Дни рождения" backTo={ROUTES.settings.index} />
      <PageTitle
        title="Календарь подарков"
        subtitle="Подарки автоматически попадают в расходы того цикла, где наступает праздник"
      />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-slate-200/70 ring-1 ring-slate-200/80">
        <div className="bg-white px-4 py-4">
          <p className="text-[12px] text-slate-500">Подарки на {year}</p>
          <p className="mt-1 text-lg font-bold tabular-nums tracking-tight text-slate-900">
            {formatRub(yearTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {yearList.length ? `${yearList.length} праздник.` : 'пока пусто'}
          </p>
        </div>
        <div className="bg-white px-4 py-4">
          <p className="text-[12px] text-slate-500">Ближайший</p>
          {nextUpcoming ? (
            <>
              <p className="mt-1 truncate text-[15px] font-bold text-slate-900">
                {nextUpcoming.item.name}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {formatBirthdayDate(nextUpcoming.item.birth_date, nextUpcoming.date.getFullYear())}
              </p>
            </>
          ) : (
            <p className="mt-1 text-[15px] font-semibold text-slate-400">—</p>
          )}
        </div>
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between px-4 pt-4">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100"
            aria-label="Предыдущий месяц"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="text-[16px] font-semibold text-slate-900">
              {MONTHS[month]} {year}
            </p>
            <p className="text-[11px] text-slate-400">
              {monthBirthdays.size
                ? `${monthBirthdays.size} отмечено`
                : 'нет праздников'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100"
            aria-label="Следующий месяц"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-1 px-3">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1 text-center text-[11px] font-medium text-slate-400"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 px-3 pb-4">
          {cells.map((date, i) => {
            if (!date) return <div key={`empty-${i}`} className="aspect-square" />;
            const iso = toIsoDate(date);
            const marked = monthBirthdays.get(date.getDate()) ?? [];
            const hasBirthday = marked.length > 0;
            const isToday = iso === todayIso;
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;

            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  if (hasBirthday) openEdit(marked[0]!);
                  else openCreate();
                }}
                className={[
                  'relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-colors',
                  hasBirthday
                    ? 'bg-[var(--color-expense-soft)] font-bold text-[var(--color-expense)] ring-1 ring-[var(--color-expense)]/15 hover:bg-rose-100/70'
                    : isToday
                      ? 'bg-[var(--color-navy)] font-semibold text-white'
                      : isWeekend
                        ? 'text-slate-400 hover:bg-slate-100'
                        : 'text-slate-800 hover:bg-slate-100',
                ].join(' ')}
                aria-label={
                  hasBirthday
                    ? `${date.getDate()} — ${marked.map((b) => b.name).join(', ')}`
                    : String(date.getDate())
                }
              >
                <span>{date.getDate()}</span>
                {hasBirthday ? (
                  <span className="mt-0.5 flex gap-0.5">
                    {marked.slice(0, 3).map((item) => (
                      <span
                        key={item.id}
                        className="h-1 w-1 rounded-full bg-[var(--color-expense)]"
                      />
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-2 flex items-baseline justify-between gap-3 px-0.5">
          <h2 className="text-[15px] font-semibold text-slate-900">
            Все праздники · {year}
          </h2>
          {yearList.length ? (
            <p className="text-[11px] text-slate-400">свайп влево — удалить</p>
          ) : null}
        </div>

        {!yearList.length ? (
          <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-8 text-center">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-expense-soft)] text-[var(--color-expense)]">
              <Cake className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Добавьте первый день рождения
            </p>
            <p className="mt-1 text-xs leading-snug text-slate-400">
              Укажите дату и сумму подарка — расход появится в нужном цикле
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            {yearList.map(({ item, date }) => {
              const age = birthdayAge(item.birth_date, date);
              return (
                <SwipeToDelete
                  key={item.id}
                  borderRadius={0}
                  onDelete={() => void remove(item)}
                >
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/80"
                  >
                    <div className="w-10 shrink-0 text-center">
                      <p className="text-[17px] font-bold leading-none tabular-nums text-slate-900">
                        {date.getDate()}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {MONTHS_SHORT[date.getMonth()]}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {age != null ? `${age} ${pluralYears(age)}` : 'дата рождения'}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-[var(--color-expense)]">
                      {item.amount > 0 ? formatRub(item.amount) : 'без суммы'}
                    </p>
                  </button>
                </SwipeToDelete>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={openCreate}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-navy)] py-3.5 text-sm font-semibold text-white transition-colors hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          Добавить день рождения
        </button>
      </section>

      <Sheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) setError('');
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {editing ? 'Изменить день рождения' : 'Новый день рождения'}
            </SheetTitle>
          </SheetHeader>
          <SheetBody className="space-y-4">
            <div>
              <Label required>Имя</Label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Например, Мама"
              />
            </div>
            <div>
              <Label required>Дата рождения</Label>
              <DatePicker
                value={birthDate}
                onChange={(event) => setBirthDate(event.target.value)}
              />
            </div>
            <div>
              <Label>Бюджет подарка</Label>
              <Input
                format="money"
                suffix="₽"
                withRelativeSuffix
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0"
              />
              <p className="mt-1.5 text-[11px] leading-4 text-slate-400">
                Попадёт в расходы цикла, в который попадает дата праздника
              </p>
            </div>
            <div>
              <Label>Заметка</Label>
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Что подарить"
              />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
          </SheetBody>
          <SheetFooter className="gap-2 sm:flex-col">
            <Button className="w-full" size="lg" onClick={() => void save()}>
              {editing ? 'Сохранить' : 'Добавить'}
            </Button>
            {editing ? (
              <Button
                variant="ghost"
                className="w-full text-red-600"
                onClick={() => {
                  void remove(editing);
                  setSheetOpen(false);
                }}
              >
                Удалить
              </Button>
            ) : null}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </main>
  );
}

