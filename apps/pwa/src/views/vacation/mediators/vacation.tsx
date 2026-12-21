import { Card } from '@monesto/rune';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { PageHeader, PageTitle } from '@/shared/ui/page-header';
import { PageTransition } from '@/shared/ui/page-transition';
import { FadeIn } from '@/shared/ui/fade-in';
import { SwipeToDelete } from '@/shared/ui/swipe-to-delete';
import * as db from '@/kernel/db';
import { findPrimaryIncome, scheduleDaysFromPrimary } from '@/entities/report';
import { ROUTES } from '@/shared/config/routes';
import {
  averageWorkingDaysPerMonth,
  calculateVacationPayout,
  calendarDaysInclusive,
  normalizeVacationRange,
  parseIsoDate,
  toIsoDate,
  vacationDayRate,
} from '@/entities/report';
import type { VacationPeriod } from '@/kernel/types';
import { formatRub } from '@/shared/lib/format';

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

const formShell =
  'mx-auto flex h-full min-h-0 w-full flex-col px-5 pt-6 pb-[max(16px,env(safe-area-inset-bottom))]';
const formScroll =
  'min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-1 pb-4';

type DraftPeriod = { start_date: string; end_date: string };

function formatPeriodLabel(start: string, end: string): string {
  const from = parseIsoDate(start);
  const to = parseIsoDate(end);
  const monthName = MONTHS[from.getMonth()]!.toLowerCase();

  if (from.getTime() === to.getTime()) {
    return `${from.getDate()} ${monthName}`;
  }

  if (from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth()) {
    return `${from.getDate()}–${to.getDate()} ${monthName}`;
  }

  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  return `${from.toLocaleDateString('ru-RU', opts)} – ${to.toLocaleDateString('ru-RU', opts)}`;
}

function isInPeriod(iso: string, period: DraftPeriod): boolean {
  return iso >= period.start_date && iso <= period.end_date;
}

function monthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const startPad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startPad; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(new Date(year, month, d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function periodDays(period: DraftPeriod): number {
  return calendarDaysInclusive(
    parseIsoDate(period.start_date),
    parseIsoDate(period.end_date),
  );
}

function periodWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'период';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'периода';
  return 'периодов';
}

export function Vacation() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const maxPlanYear = currentYear + 1;
  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(now.getMonth());
  const [periods, setPeriods] = useState<DraftPeriod[] | null>(null);
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [monthlyAmount, setMonthlyAmount] = useState(0);
  const [scheduleDays, setScheduleDays] = useState<number[]>([10, 25]);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const [yearStripWidth, setYearStripWidth] = useState(0);
  const [yearPill, setYearPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const persistReady = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const yearStripRef = useRef<HTMLDivElement>(null);
  const yearTrackRef = useRef<HTMLDivElement>(null);
  const yearCenteredOnceRef = useRef(false);

  useEffect(() => {
    void Promise.all([db.getAllVacations(), db.getAllIncomes()]).then(
      ([vacations, incomes]) => {
        setPeriods(
          vacations.map((v) => ({
            start_date: v.start_date,
            end_date: v.end_date,
          })),
        );
        const primary = findPrimaryIncome(incomes);
        setMonthlyAmount(primary?.monthly_amount ?? primary?.amount ?? 0);
        if (primary) {
          setScheduleDays(scheduleDaysFromPrimary(primary));
        }
        // Skip first persist after load
        requestAnimationFrame(() => {
          persistReady.current = true;
        });
      },
    );
  }, []);

  const persist = useCallback((next: DraftPeriod[]) => {
    if (!persistReady.current) return;
    void db.replaceAllVacations(next);
  }, []);

  const avgDays = useMemo(() => averageWorkingDaysPerMonth(year), [year]);
  const dayRate = useMemo(
    () => vacationDayRate(monthlyAmount, year),
    [monthlyAmount, year],
  );

  const yearPeriods = useMemo(() => {
    if (!periods) return [];
    return periods.filter(
      (p) =>
        p.start_date.startsWith(String(year)) ||
        p.end_date.startsWith(String(year)),
    );
  }, [periods, year]);

  const availableYears = useMemo(() => {
    const periodYears = (periods ?? []).flatMap((p) => [
      parseIsoDate(p.start_date).getFullYear(),
      parseIsoDate(p.end_date).getFullYear(),
    ]);
    const earliest = periodYears.length
      ? Math.min(...periodYears)
      : currentYear;
    const latest = periodYears.length ? Math.max(...periodYears) : currentYear;
    const min = Math.min(currentYear, earliest);
    const max = Math.max(maxPlanYear, latest);
    const years: number[] = [];
    for (let y = min; y <= max; y += 1) years.push(y);
    return years;
  }, [periods, currentYear, maxPlanYear]);

  const yearSidePadding = Math.max(0, (yearStripWidth - 64) / 2);

  const measureYearPill = useCallback(() => {
    const track = yearTrackRef.current;
    if (!track) return;
    const active = track.querySelector<HTMLElement>(
      '[data-active-year="true"]',
    );
    if (!active) {
      setYearPill(null);
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    setYearPill({
      left: activeRect.left - trackRect.left,
      top: activeRect.top - trackRect.top,
      width: activeRect.width,
      height: activeRect.height,
    });
  }, []);

  useLayoutEffect(() => {
    const strip = yearStripRef.current;
    if (!strip) return;
    const update = () => setYearStripWidth(strip.clientWidth);
    update();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(update)
        : null;
    observer?.observe(strip);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [periods]);

  useLayoutEffect(() => {
    measureYearPill();
  }, [year, yearStripWidth, availableYears, measureYearPill]);

  const periodsCountByYear = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of periods ?? []) {
      const from = parseIsoDate(p.start_date).getFullYear();
      const to = parseIsoDate(p.end_date).getFullYear();
      for (let y = from; y <= to; y += 1) {
        map.set(y, (map.get(y) ?? 0) + 1);
      }
    }
    return map;
  }, [periods]);

  useEffect(() => {
    const strip = yearStripRef.current;
    const active = strip?.querySelector<HTMLElement>('[data-active-year="true"]');
    if (!strip || !active || yearStripWidth <= 0) return;
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const target =
      strip.scrollLeft +
      (activeRect.left - stripRect.left) +
      activeRect.width / 2 -
      strip.clientWidth / 2;
    strip.scrollTo({
      left: Math.max(0, target),
      behavior: yearCenteredOnceRef.current ? 'smooth' : 'auto',
    });
    yearCenteredOnceRef.current = true;
  }, [year, yearStripWidth, availableYears]);

  const isPastYear = year < currentYear;
  const isFutureYear = year > currentYear;
  const isBeyondPlan = year > maxPlanYear;
  const canPlanYear = !isPastYear && !isBeyondPlan;

  const totalDays = useMemo(
    () => yearPeriods.reduce((n, p) => n + periodDays(p), 0),
    [yearPeriods],
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    if (d.getFullYear() > maxPlanYear) return;
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const selectYear = (nextYear: number) => {
    setYear(nextYear);
    setMonth(nextYear === currentYear ? now.getMonth() : 0);
    setRangeStart(null);
  };

  const removePeriod = (indexInYear: number) => {
    if (!periods) return;
    const target = yearPeriods[indexInYear];
    if (!target) return;
    const next = periods.filter(
      (p) =>
        !(p.start_date === target.start_date && p.end_date === target.end_date),
    );
    setPeriods(next);
    persist(next);
    setRangeStart(null);
  };

  const onDayClick = (date: Date) => {
    if (!periods || !canPlanYear) return;
    const iso = toIsoDate(date);

    if (!rangeStart) {
      setRangeStart(iso);
      return;
    }

    const draft = normalizeVacationRange(rangeStart, iso);
    const overlap = periods.some(
      (p) => draft.start_date <= p.end_date && draft.end_date >= p.start_date,
    );
    if (!overlap) {
      const next = [...periods, draft];
      setPeriods(next);
      persist(next);
      const key = `${draft.start_date}-${draft.end_date}`;
      setJustAddedKey(key);
      requestAnimationFrame(() => {
        listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      window.setTimeout(() => setJustAddedKey(null), 700);
    }
    setRangeStart(null);
  };

  if (!periods) {
    return (
      <main className={formShell}>
        <p className="text-slate-400">Загрузка…</p>
      </main>
    );
  }

  const cells = monthCells(year, month);

  return (
    <PageTransition fill>
      <main className={formShell}>
        <PageHeader title="Отпуск" backTo={ROUTES.settings.index} />
        <PageTitle
          title="Отпуска"
          subtitle="Отметьте периоды — отпускные придут примерно за неделю до начала"
        />

        <div className={formScroll}>
          <FadeIn>
            <div className="border-b border-stone-200 pb-3">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold text-stone-800">Год</p>
                <p className="text-[11px] text-stone-400">
                  {isPastYear
                    ? 'история'
                    : isFutureYear
                      ? 'планирование'
                      : 'текущий год'}
                </p>
              </div>
              <div
                ref={yearStripRef}
                className="relative w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain py-1.5"
              >
                <div
                  ref={yearTrackRef}
                  className="relative flex w-max items-center gap-2"
                  style={{
                    paddingLeft: yearSidePadding,
                    paddingRight: yearSidePadding,
                  }}
                >
                  {yearPill ? (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-stone-900 shadow-[0_6px_16px_rgb(15_23_42/0.18)] transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        width: yearPill.width,
                        height: yearPill.height,
                        transform: `translate(${yearPill.left}px, ${yearPill.top}px)`,
                      }}
                    />
                  ) : null}
                  {availableYears.map((itemYear) => {
                    const active = itemYear === year;
                    const count = periodsCountByYear.get(itemYear) ?? 0;
                    return (
                      <button
                        key={itemYear}
                        type="button"
                        data-active-year={active ? 'true' : 'false'}
                        onClick={() => selectYear(itemYear)}
                        className={[
                          'relative z-[1] flex h-[52px] w-16 shrink-0 snap-center flex-col items-center justify-center rounded-xl px-2 text-center transition-colors',
                          active
                            ? 'text-white'
                            : itemYear < currentYear
                              ? 'text-stone-400 hover:bg-stone-100'
                              : 'text-stone-700 hover:bg-stone-100',
                        ].join(' ')}
                      >
                        <span className="block text-[15px] font-semibold tabular-nums leading-none">
                          {itemYear}
                        </span>
                        <span
                          className={[
                            'mt-1.5 block h-1 w-1 rounded-full',
                            count > 0
                              ? active
                                ? 'bg-amber-300'
                                : 'bg-amber-500'
                              : 'bg-transparent',
                          ].join(' ')}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </FadeIn>

          <FadeIn index={1}>
            <div className="grid grid-cols-2 gap-3">
              <Card className="overflow-hidden border-stone-200/90 p-0 shadow-none">
                <div className="bg-[#FFFCF7] px-3.5 py-3.5">
                  <p className="text-[11px] text-stone-500">1 день отпуска</p>
                  <p className="mt-1 text-xl font-bold tabular-nums tracking-tight text-stone-900">
                    {monthlyAmount > 0 ? formatRub(Math.round(dayRate)) : '—'}
                  </p>
                  <p className="mt-1 text-[10px] leading-snug text-stone-400">
                    оклад ÷ {avgDays.toFixed(1)} р.д.
                  </p>
                </div>
              </Card>

              <Card className="overflow-hidden border-stone-200/90 p-0 shadow-none">
                <div className="bg-[#FFFCF7] px-3.5 py-3.5">
                  <p className="text-[11px] text-stone-500">Выбрано дней</p>
                  <p className="mt-1 text-xl font-bold tabular-nums tracking-tight text-stone-900">
                    {totalDays}
                    <span className="ml-1 text-sm font-semibold text-stone-400">
                      дн.
                    </span>
                  </p>
                  <p className="mt-1 text-[10px] leading-snug text-stone-400">
                    {yearPeriods.length
                      ? `${yearPeriods.length} ${periodWord(yearPeriods.length)} · ${year}`
                      : `пока пусто · ${year}`}
                  </p>
                </div>
              </Card>
            </div>
          </FadeIn>

          <FadeIn index={2}>
            <Card className="border-stone-200/90 bg-[#FFFCF7] p-4 shadow-none">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-600"
                  aria-label="Предыдущий месяц"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="text-center">
                  <p className="text-[15px] font-bold text-slate-900">
                    {MONTHS[month]} {year}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    {isPastYear
                      ? 'Прошлый год — только история'
                      : isBeyondPlan
                        ? 'Дальше следующего года планировать нельзя'
                        : rangeStart
                          ? 'Выберите конец периода'
                          : 'Нажмите начало, затем конец'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-600"
                  aria-label="Следующий месяц"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 gap-1">
                {WEEKDAYS.map((d) => (
                  <div
                    key={d}
                    className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {cells.map((date, i) => {
                  if (!date) {
                    return <div key={`e-${i}`} className="aspect-square" />;
                  }
                  const iso = toIsoDate(date);
                  const inVacation = periods.some((p) => isInPeriod(iso, p));
                  const isStart = rangeStart === iso;
                  const isWeekend = date.getDay() === 0 || date.getDay() === 6;

                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={!canPlanYear}
                      onClick={() => onDayClick(date)}
                      className={[
                        'aspect-square rounded-lg text-sm font-semibold transition-colors duration-150 disabled:cursor-default',
                        inVacation
                          ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-200'
                          : isStart
                            ? 'bg-stone-900 text-white ring-2 ring-amber-300'
                            : isWeekend
                              ? 'text-stone-400 hover:bg-stone-100 disabled:hover:bg-transparent'
                              : 'text-stone-800 hover:bg-stone-100 disabled:hover:bg-transparent',
                      ].join(' ')}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>

              {rangeStart ? (
                <button
                  type="button"
                  onClick={() => setRangeStart(null)}
                  className="mt-3 w-full text-center text-xs font-medium text-slate-400"
                >
                  Отменить выбор
                </button>
              ) : null}
            </Card>
          </FadeIn>

          <div ref={listRef} className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <p className="text-sm font-semibold text-stone-900">
                {isPastYear
                  ? `История · ${year}`
                  : isFutureYear
                    ? `План · ${year}`
                    : `Периоды ${year}`}
              </p>
              {yearPeriods.length ? (
                <p className="text-[11px] text-stone-400">
                  {isPastYear ? 'архив' : 'свайп влево — удалить'}
                </p>
              ) : null}
            </div>

            {!yearPeriods.length ? (
              <div
                key="empty"
                className="animate-in fade-in-0 zoom-in-95 duration-300 ease-out"
              >
                <Card className="border-dashed border-stone-300 bg-[#FFFCF7] p-5 text-center shadow-none">
                  <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                    <Plus className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-stone-700">
                    {isPastYear
                      ? 'За этот год отпусков не было'
                      : 'Выберите даты в календаре'}
                  </p>
                  <p className="mt-1 text-xs leading-snug text-stone-400">
                    {isPastYear
                      ? 'Выберите другой год выше, чтобы посмотреть историю или запланировать отпуск'
                      : 'Зарплата за дни отпуска не дублируется — отпускные приходят заранее'}
                  </p>
                </Card>
              </div>
            ) : (
              <div
                key="list"
                className="space-y-2 animate-in fade-in-0 slide-in-from-bottom-2 duration-500 ease-out"
              >
                {yearPeriods.map((period, index) => {
                  const key = `${period.start_date}-${period.end_date}`;
                  const fake: VacationPeriod = {
                    id: index,
                    start_date: period.start_date,
                    end_date: period.end_date,
                  };
                  const payout =
                    monthlyAmount > 0
                      ? calculateVacationPayout(
                          fake,
                          monthlyAmount,
                          scheduleDays,
                        )
                      : null;
                  const isNew = justAddedKey === key;

                  return (
                    <div
                      key={key}
                      className={
                        isNew
                          ? 'animate-in fade-in-0 slide-in-from-bottom-3 zoom-in-95 duration-500 ease-out'
                          : undefined
                      }
                    >
                      <SwipeToDelete
                        borderRadius={16}
                        enabled={!isPastYear}
                        onDelete={() => removePeriod(index)}
                      >
                        <Card className="border-0 bg-[#FFFCF7] p-4 shadow-none ring-1 ring-stone-200/80">
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-700">
                              {periodDays(period)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-900">
                                {formatPeriodLabel(
                                  period.start_date,
                                  period.end_date,
                                )}
                              </p>
                              {payout ? (
                                <p className="mt-0.5 text-sm text-slate-400">
                                  {formatRub(payout.amount)} · выплата около{' '}
                                  {payout.paymentDate.toLocaleDateString(
                                    'ru-RU',
                                    {
                                      day: 'numeric',
                                      month: 'short',
                                    },
                                  )}
                                </p>
                              ) : (
                                <p className="mt-0.5 text-sm text-slate-400">
                                  Укажите зарплату в доходах для расчёта
                                </p>
                              )}
                            </div>
                          </div>
                        </Card>
                      </SwipeToDelete>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </PageTransition>
  );
}
