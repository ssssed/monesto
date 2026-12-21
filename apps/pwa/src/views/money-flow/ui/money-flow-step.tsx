import {
  Badge,
  Button,
  DatePicker,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SlidingToggleGroup,
  cn
} from '@monesto/rune';
import { useNavigate } from '@tanstack/react-router';
import { ROUTES } from '@/shared/config/routes';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X
} from 'lucide-react';
import { useMemo, useRef, useState, useCallback, useEffect, useId, type ReactNode } from 'react';

import { BrandLogo } from '@/shared/ui/brand-logo';
import { SwipeToDelete } from '@/shared/ui/swipe-to-delete';
import { UndoToast } from '@/shared/ui/undo-toast';
import { CarryoverEditSheet, CarryoverIncomeCard } from '@/entities/report';
import { reportCycleKey } from '@/entities/report';
import * as db from '@/kernel/db';
import {
  calculateSalaryPaymentAmount,
  createDefaultTranche,
  createEmptyBimonthlyTranches,
  detectSalarySchedulePreset,
  normalizeSalaryTranches,
  tranchesFromPreset,
  type SalarySchedulePresetId
} from '@/entities/report';
import {
  findPrimaryIncome,
  listReportCyclesAhead,
  parseDate,
  scheduleDaysFromPrimary
} from '@/entities/report';
import { startOfDay } from '@/entities/report';
import { resolveCarryIn, type CarryInResult } from '@/entities/report';
import type {
  Asset,
  ExpenseCategoryId,
  MoneyFlowEntry,
  MoneyFlowCurrency,
  SalaryPaymentDay,
  SalaryTranche
} from '@/kernel/types';
import { EXPENSE_CATEGORIES } from '@/entities/expense-category';
import { EXPENSE_TEMPLATES, mergeExpenseTemplates } from '../lib/templates';
import { formatRub, formatUsd } from '@/shared/lib/format';
import { createEmptyExpenseEntry, createEmptyIncomeEntry, entryAmountRub } from '@/entities/report';
import { useExchangeRateStore } from '@/entities/exchange';

type Mode = 'income' | 'expense';

const SCHEDULE_PRESETS: {
  id: Exclude<SalarySchedulePresetId, 'custom'>;
  title: string;
  hint: string;
  payments: { day: number; label: string; period: string }[];
}[] = [
  {
    id: '10-25',
    title: '10-го и 25-го',
    hint: 'Самый частый график в РФ',
    payments: [
      {
        day: 10,
        label: 'Аванс',
        period: 'за 16–31 прошлого месяца'
      },
      {
        day: 25,
        label: 'Зарплата',
        period: 'за 1–15 текущего месяца'
      }
    ]
  },
  {
    id: '5-20',
    title: '5-го и 20-го',
    hint: 'Тот же смысл, другие даты',
    payments: [
      {
        day: 5,
        label: 'Аванс',
        period: 'за 16–31 прошлого месяца'
      },
      {
        day: 20,
        label: 'Зарплата',
        period: 'за 1–15 текущего месяца'
      }
    ]
  }
];

function dayInput(value: number | string | undefined): string {
  if (value == null || value === '') return '';
  return String(value);
}

/** Ввод дня месяца: пусто или 1–31. */
function clampDayField(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const n = Number(digits);
  if (!Number.isFinite(n)) return '';
  return String(Math.min(31, Math.max(1, Math.round(n))));
}

function isValidMonthDay(raw: string | undefined): boolean {
  const day = Number(raw);
  return Boolean(raw?.trim()) && Number.isFinite(day) && day >= 1 && day <= 31;
}

function formatTranchesPreview(tranches: SalaryTranche[]): string {
  const normalized = normalizeSalaryTranches(tranches);
  return normalized
    .map((t) => {
      const month = t.periodMonthOffset === -1 ? 'прошл.' : 'тек.';
      return `${t.paymentDay}-е ← ${t.periodFromDay}–${t.periodToDay} (${month})`;
    })
    .join(' · ');
}

function entriesWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'запись';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return 'записи';
  }
  return 'записей';
}

function DayInput({
  id,
  value,
  onValueChange,
  suffix = 'число',
  className,
  ariaLabel
}: {
  id?: string;
  value: string;
  onValueChange: (raw: string) => void;
  suffix?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        aria-label={ariaLabel}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={2}
        className={cn(
          'h-12 bg-slate-50 tabular-nums focus-visible:bg-white',
          suffix && 'pr-[4.75rem]',
          className
        )}
        value={value}
        onChange={(e) => onValueChange(clampDayField(e.target.value))}
        placeholder={suffix ? '1–31' : ''}
      />
      {suffix ? (
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-medium text-slate-500">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

function MoneyInput({
  id,
  value,
  onChange,
  currency
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  currency: MoneyFlowCurrency;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="flex h-14 cursor-text items-center rounded-2xl border border-slate-200/80 bg-slate-50 pl-4 pr-3.5 transition-colors focus-within:border-blue-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/15"
    >
      <Input
        ref={inputRef}
        id={id}
        format="money"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        className="h-full w-auto min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 py-0 pr-2 text-[26px] font-bold leading-none tracking-tight tabular-nums shadow-none focus-visible:ring-0"
      />
      <span aria-hidden className="shrink-0 text-xl font-semibold text-slate-500">
        {currency === 'usd' ? '$' : '₽'}
      </span>
    </div>
  );
}

function FieldLabel({
  htmlFor,
  required,
  children,
  className
}: {
  htmlFor?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Label
      htmlFor={htmlFor}
      required={required}
      className={cn(
        'mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500',
        className
      )}
    >
      {children}
    </Label>
  );
}

function SchedulePresetPicker({
  activeId,
  onSelect,
  onManual
}: {
  activeId: SalarySchedulePresetId;
  onSelect: (id: Exclude<SalarySchedulePresetId, 'custom'>) => void;
  onManual: () => void;
}) {
  const activePreset =
    activeId === 'custom'
      ? null
      : (SCHEDULE_PRESETS.find((preset) => preset.id === activeId) ?? null);

  return (
    <div className="space-y-2">
      <div>
        <FieldLabel className="mb-0">Дни выплат</FieldLabel>
        <p className="mt-0.5 text-[12px] leading-4 text-slate-500">
          Зарплату платят дважды в месяц — выберите ваши даты
        </p>
      </div>

      <div className="space-y-2">
        {SCHEDULE_PRESETS.map((preset) => {
          const active = activeId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(preset.id)}
              className={cn(
                'flex min-h-[60px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors [-webkit-tap-highlight-color:transparent] active:scale-[0.995]',
                active
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-slate-200 bg-white active:bg-slate-50'
              )}
            >
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl text-[11px] font-bold leading-[11px] transition-colors',
                  active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                )}
              >
                {preset.payments.map((payment) => (
                  <span key={payment.day}>{payment.day}</span>
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    'block text-[15px] font-semibold leading-5',
                    active ? 'text-blue-700' : 'text-slate-900'
                  )}
                >
                  {preset.title}
                </span>
                <span
                  className={cn(
                    'mt-0.5 block text-[12px] leading-4',
                    active ? 'text-blue-700' : 'text-slate-500'
                  )}
                >
                  Аванс {preset.payments[0]?.day}-го, зарплата {preset.payments[1]?.day}-го
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                  active ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
                )}
              >
                {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
      </div>

      {activePreset ? (
        <div className="space-y-1 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[12px] leading-4 text-slate-500">
          {activePreset.payments.map((payment) => (
            <p key={payment.day}>
              <span className="font-semibold text-slate-700">
                {payment.label} {payment.day}-го
              </span>{' '}
              — {payment.period}
            </p>
          ))}
        </div>
      ) : null}

      {activePreset ? (
        <button
          type="button"
          onClick={onManual}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl text-[13px] font-semibold text-blue-600 transition-opacity active:opacity-60 [-webkit-tap-highlight-color:transparent]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2.2} />
          Настроить даты вручную
        </button>
      ) : (
        <p className="text-[12px] leading-4 text-slate-500">
          Настройте даты выплат и периоды работы вручную — или выберите пресет выше.
        </p>
      )}
    </div>
  );
}

function formatEntryAmount(amount: number, currency: MoneyFlowCurrency): string {
  return currency === 'usd' ? formatUsd(amount) : formatRub(amount);
}

function previewLine(entry: MoneyFlowEntry, mode: Mode, usdRubRate: number): string {
  const currency = entry.currency ?? 'rub';
  if (
    !entry.name.trim() &&
    !Number(entry.amount) &&
    !Number(entry.monthlyAmount) &&
    !entry.paymentDay &&
    !entry.dueDay &&
    !entry.specificDate
  ) {
    return 'Заполните поля ниже';
  }
  if (entry.isBimonthlySalary) {
    const monthly = Number(entry.monthlyAmount ?? entry.amount ?? 0);
    const preset = detectSalarySchedulePreset(entry.salaryTranches);
    const schedule =
      preset === '10-25'
        ? '10 и 25 числа'
        : preset === '5-20'
          ? '5 и 20 числа'
          : formatTranchesPreview(entry.salaryTranches ?? createEmptyBimonthlyTranches());
    const amountLabel = monthly ? formatEntryAmount(monthly, currency) : '';
    const rubHint =
      currency === 'usd' && monthly
        ? ` ≈ ${formatRub(entryAmountRub(entry, usdRubRate, { monthly: true }))}`
        : '';
    return monthly ? `${amountLabel}${rubHint} / мес · ${schedule}` : schedule;
  }
  if (entry.isOneTime) {
    const amount = Number(entry.amount || 0);
    const date = entry.specificDate || 'дата не указана';
    const amountLabel = amount ? formatEntryAmount(amount, currency) : '';
    const rubHint =
      currency === 'usd' && amount ? ` ≈ ${formatRub(entryAmountRub(entry, usdRubRate))}` : '';
    return amount ? `${amountLabel}${rubHint} · ${date}` : date;
  }
  const amount = Number(entry.amount || 0);
  const day = mode === 'income' ? entry.paymentDay : entry.dueDay;
  const dayLabel = day ? `${day}-е` : 'день?';
  const amountLabel = amount ? formatEntryAmount(amount, currency) : '';
  const rubHint =
    currency === 'usd' && amount ? ` ≈ ${formatRub(entryAmountRub(entry, usdRubRate))}` : '';
  return amount ? `${amountLabel}${rubHint} · ${dayLabel}` : dayLabel;
}

function MoneyFlowSummary({
  mode,
  entries,
  usdRubRate,
  carryInRub = 0
}: {
  mode: Mode;
  entries: MoneyFlowEntry[];
  usdRubRate: number;
  carryInRub?: number;
}) {
  const filled = entries.filter((entry) => entry.name.trim());
  const isIncome = mode === 'income';

  const monthlyTotal =
    mode === 'income'
      ? entries.reduce((sum, entry) => {
          if (entry.isOneTime) return sum;
          if (entry.isBimonthlySalary) {
            return sum + entryAmountRub(entry, usdRubRate, { monthly: true });
          }
          return sum + entryAmountRub(entry, usdRubRate);
        }, 0)
      : entries.reduce((sum, entry) => {
          if (entry.isOneTime) return sum;
          return sum + entryAmountRub(entry, usdRubRate);
        }, 0);

  const oneTimeTotal = entries.reduce((sum, entry) => {
    if (!entry.isOneTime) return sum;
    return sum + entryAmountRub(entry, usdRubRate);
  }, 0);

  const payoutParts: string[] | null = (() => {
    const salary = entries.find((entry) => entry.isBimonthlySalary && entry.name.trim());
    if (!salary) return null;
    const monthly = Number(salary.monthlyAmount ?? salary.amount);
    const tranches = normalizeSalaryTranches(salary.salaryTranches);
    if (!monthly || !tranches.length) return null;
    const now = new Date();
    return tranches.map((tranche) => {
      const calc = calculateSalaryPaymentAmount(
        monthly,
        tranche.paymentDay,
        new Date(now.getFullYear(), now.getMonth(), tranche.paymentDay),
        tranches
      );
      const rubAmount =
        (salary.currency ?? 'rub') === 'usd'
          ? entryAmountRub({ ...salary, amount: String(calc.amount) }, usdRubRate)
          : calc.amount;
      return `${tranche.paymentDay}-е ≈ ${formatRub(rubAmount)}`;
    });
  })();

  const sourceCount = filled.length + (isIncome && carryInRub > 0 ? 1 : 0);

  return (
    <div className="rounded-2xl bg-[var(--color-navy)] px-4 pb-4 pt-3.5 text-white shadow-[0_8px_24px_rgb(15_23_42/0.14)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-white/60">
            {isIncome ? 'Доходы за месяц' : 'Расходы за месяц'}
          </p>
          <p className="mt-1 text-[28px] font-bold leading-none tracking-tight tabular-nums">
            {isIncome && carryInRub > 0 ? (
              <>
                <span>{formatRub(monthlyTotal)}</span>
                <span className="text-[18px] font-semibold text-amber-300">
                  {' '}
                  + {formatRub(carryInRub)}
                </span>
              </>
            ) : (
              formatRub(monthlyTotal)
            )}
          </p>
        </div>
        <span className="mt-0.5 shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/80">
          {sourceCount} {entriesWord(sourceCount)}
        </span>
      </div>

      {oneTimeTotal > 0 || payoutParts ? (
        <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2.5 text-[11px] leading-4 text-white/65">
          {oneTimeTotal > 0 ? (
            <p className="tabular-nums">+ разовые {formatRub(oneTimeTotal)}</p>
          ) : null}
          {payoutParts ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-white/55">Выплаты</span>
              {payoutParts.map((part) => (
                <span
                  key={part}
                  className="rounded-md bg-white/10 px-1.5 py-0.5 tabular-nums text-white/80"
                >
                  {part}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function TrancheEditor({
  tranche,
  index,
  canRemove,
  onChange,
  onRemove
}: {
  tranche: SalaryTranche;
  index: number;
  canRemove: boolean;
  onChange: (next: SalaryTranche) => void;
  onRemove: () => void;
}) {
  const id = useId();
  return (
    <div className="rounded-2xl bg-slate-50 p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Выплата {index + 1}
        </p>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="min-h-11 rounded-lg px-2 text-[13px] font-semibold text-red-600 active:bg-red-50 [-webkit-tap-highlight-color:transparent]"
          >
            Удалить
          </button>
        ) : null}
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2">
        <div className="min-w-0">
          <FieldLabel htmlFor={`${id}-payment`} className="mb-1 text-[10px]">
            День
          </FieldLabel>
          <DayInput
            id={`${id}-payment`}
            value={dayInput(tranche.paymentDay)}
            suffix=""
            ariaLabel="День выплаты"
            className="h-11 rounded-lg bg-white px-2 text-center text-base font-semibold"
            onValueChange={(raw) =>
              onChange({
                ...tranche,
                paymentDay: raw ? Number(raw) : 1
              })
            }
          />
        </div>
        <div className="min-w-0">
          <FieldLabel htmlFor={`${id}-period-from`} className="mb-1 text-[10px]">
            Период с
          </FieldLabel>
          <DayInput
            id={`${id}-period-from`}
            value={dayInput(tranche.periodFromDay)}
            suffix=""
            ariaLabel="Период с числа"
            className="h-11 rounded-lg bg-white px-2 text-center text-base font-semibold"
            onValueChange={(raw) =>
              onChange({
                ...tranche,
                periodFromDay: raw ? Number(raw) : 1
              })
            }
          />
        </div>
        <div className="min-w-0">
          <FieldLabel htmlFor={`${id}-period-to`} className="mb-1 text-[10px]">
            По
          </FieldLabel>
          <DayInput
            id={`${id}-period-to`}
            value={dayInput(tranche.periodToDay)}
            suffix=""
            ariaLabel="Период по число"
            className="h-11 rounded-lg bg-white px-2 text-center text-base font-semibold"
            onValueChange={(raw) =>
              onChange({
                ...tranche,
                periodToDay: raw ? Number(raw) : 1
              })
            }
          />
        </div>
      </div>

      <SlidingToggleGroup
        size="sm"
        className="rounded-xl"
        pillClassName="rounded-lg"
        value={tranche.periodMonthOffset === -1 ? 'prev' : 'current'}
        onValueChange={(key) =>
          onChange({
            ...tranche,
            periodMonthOffset: key === 'prev' ? -1 : 0
          })
        }
        options={[
          {
            value: 'prev',
            label: 'Прошлый месяц',
            className: 'min-h-9'
          },
          {
            value: 'current',
            label: 'Этот месяц',
            className: 'min-h-9'
          }
        ]}
      />
      <p className="mt-2 text-[11px] leading-4 text-slate-500">
        Сумма = оклад × (раб. дни периода / раб. дни месяца периода)
      </p>
    </div>
  );
}

function EntryRow({
  entry,
  mode,
  index,
  expanded,
  preview,
  onToggle,
  onChange,
  onRemove,
  canRemove,
  creditAssets,
  usdRubRate
}: {
  entry: MoneyFlowEntry;
  mode: Mode;
  index: number;
  expanded: boolean;
  preview?: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<MoneyFlowEntry>) => void;
  onRemove: () => void;
  canRemove: boolean;
  creditAssets: Asset[];
  usdRubRate: number;
}) {
  const update = (patch: Partial<MoneyFlowEntry>) => onChange(patch);
  const isIncome = mode === 'income';
  const currency = entry.currency ?? 'rub';
  const fieldId = useId();
  const title = entry.name.trim() || (isIncome ? `Доход ${index + 1}` : `Расход ${index + 1}`);
  const linkedCredit = creditAssets.find((a) => String(a.id) === entry.linkedAssetId);

  const scheduleKey = entry.isOneTime
    ? 'one_time'
    : entry.isBimonthlySalary
      ? 'periods'
      : 'monthly';

  const tranches = normalizeSalaryTranches(entry.salaryTranches ?? createEmptyBimonthlyTranches());
  const trancheCount = entry.isBimonthlySalary
    ? Math.min(2, Math.max(1, entry.salaryTranches?.length ?? 2))
    : 2;

  const detectedPreset = detectSalarySchedulePreset(entry.salaryTranches);
  const [manualOverride, setManualOverride] = useState(() => detectedPreset === 'custom');
  const [pickingCredit, setPickingCredit] = useState(false);
  const activePreset: SalarySchedulePresetId = manualOverride ? 'custom' : detectedPreset;
  const showManualEditors = activePreset === 'custom';

  useEffect(() => {
    if (!expanded) setPickingCredit(false);
  }, [expanded]);

  const setTranches = (next: SalaryTranche[]) => {
    const normalized = normalizeSalaryTranches(next);
    const primary =
      entry.primaryPaymentDay && normalized.some((t) => t.paymentDay === entry.primaryPaymentDay)
        ? entry.primaryPaymentDay
        : normalized[normalized.length - 1]?.paymentDay;
    setManualOverride(true);
    update({
      salaryTranches: normalized,
      primaryPaymentDay: primary
    });
  };

  const applyPreset = (id: Exclude<SalarySchedulePresetId, 'custom'>) => {
    const next = tranchesFromPreset(id);
    const laterDay = Math.max(...next.map((t) => t.paymentDay));
    setManualOverride(false);
    update({
      isBimonthlySalary: true,
      isOneTime: false,
      salaryTranches: next,
      primaryPaymentDay: laterDay as SalaryPaymentDay
    });
  };

  const startManual = () => {
    const nextTranches = entry.salaryTranches?.length
      ? normalizeSalaryTranches(entry.salaryTranches)
      : normalizeSalaryTranches(tranches);
    const primary =
      entry.primaryPaymentDay && nextTranches.some((t) => t.paymentDay === entry.primaryPaymentDay)
        ? entry.primaryPaymentDay
        : (nextTranches[nextTranches.length - 1]?.paymentDay ?? 25);
    setManualOverride(true);
    update({
      isBimonthlySalary: true,
      isOneTime: false,
      salaryTranches: nextTranches,
      primaryPaymentDay: primary as SalaryPaymentDay
    });
  };

  const toneSoft = isIncome
    ? 'bg-[var(--color-income-soft)] text-[var(--color-income)]'
    : 'bg-[var(--color-expense-soft)] text-[var(--color-expense)]';
  const toneExpandedRing = isIncome
    ? 'ring-[var(--color-income)]/20'
    : 'ring-[var(--color-expense)]/20';
  const toneMoneyText = isIncome ? 'text-[var(--color-income)]' : 'text-[var(--color-expense)]';

  const amountValue =
    entry.isBimonthlySalary && isIncome ? (entry.monthlyAmount ?? entry.amount) : entry.amount;

  const rowSummary = (
    <>
      <span
        className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]', toneSoft)}
      >
        {isIncome ? (
          <ArrowDown className="h-4 w-4" strokeWidth={2.2} />
        ) : (
          <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-5 text-slate-900">
            {title}
          </span>
          {entry.isPrimary ? (
            <Badge variant="soft" className="shrink-0 px-1.5 py-0 text-[10px] font-bold leading-4">
              ОСН.
            </Badge>
          ) : null}
          {linkedCredit ? (
            <Badge
              variant="soft"
              className="shrink-0 bg-[var(--color-expense-soft)] px-1.5 py-0 text-[10px] font-bold leading-4 text-[var(--color-expense)]"
            >
              КРЕДИТ
            </Badge>
          ) : null}
        </span>
        <span
          className={cn(
            'mt-0.5 block truncate text-[13px] font-medium leading-4 tabular-nums',
            toneMoneyText
          )}
        >
          {previewLine(entry, mode, usdRubRate)}
        </span>
      </span>
    </>
  );

  return (
    <SwipeToDelete
      enabled={canRemove && !expanded && !preview}
      onDelete={onRemove}
      borderRadius={16}
      className="mb-2.5"
    >
      <div
        id={`entry-${entry.id ?? index}`}
        className={cn(
          'scroll-mt-2 overflow-hidden rounded-2xl bg-white transition-shadow',
          expanded ? cn('ring-2', toneExpandedRing) : 'ring-1 ring-slate-200/70'
        )}
      >
        {preview ? (
          <div className="flex min-h-[64px] w-full items-center gap-3 px-3.5 py-3 text-left">
            {rowSummary}
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`${fieldId}-editor`}
            onClick={onToggle}
            className="flex min-h-[68px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-slate-50 [-webkit-tap-highlight-color:transparent]"
          >
            {rowSummary}
            {expanded ? (
              <ChevronUp className="h-[18px] w-[18px] shrink-0 text-slate-500" />
            ) : (
              <ChevronDown className="h-[18px] w-[18px] shrink-0 text-slate-500" />
            )}
          </button>
        )}

        {expanded && !preview ? (
          <div
            id={`${fieldId}-editor`}
            className="space-y-4 border-t border-slate-100 px-4 pb-4 pt-4"
          >
            <div>
              <FieldLabel htmlFor={`${fieldId}-name`} required>
                Название
              </FieldLabel>
              <Input
                id={`${fieldId}-name`}
                inputMode="text"
                autoComplete="off"
                className="h-12 bg-slate-50 text-base focus-visible:bg-white"
                value={entry.name}
                onChange={(e) => update({ name: e.target.value })}
                placeholder={isIncome ? 'Например, Зарплата' : 'Например, Аренда'}
              />
            </div>

            {!isIncome ? (
              <div>
                <FieldLabel htmlFor={`${fieldId}-category`}>Категория</FieldLabel>
                <Select
                  value={entry.category ?? 'none'}
                  onValueChange={(value) =>
                    update({
                      category:
                        value === 'none' ? null : (value as ExpenseCategoryId)
                    })
                  }
                >
                  <SelectTrigger
                    id={`${fieldId}-category`}
                    className="h-12 border-0 bg-slate-50 shadow-none ring-1 ring-slate-200 focus:bg-white"
                  >
                    <SelectValue placeholder="Без категории" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Без категории</SelectItem>
                    {EXPENSE_CATEGORIES.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-3">
              <div>
                <FieldLabel>Тип</FieldLabel>
                <SlidingToggleGroup
                  size="md"
                  value={entry.isOneTime ? 'one_time' : 'recurring'}
                  onValueChange={(key) => {
                    if (isIncome && key === 'one_time') {
                      update({
                        isOneTime: true,
                        isBimonthlySalary: false,
                        isPrimary: false,
                        amount: entry.amount || entry.monthlyAmount || ''
                      });
                      return;
                    }
                    update(
                      isIncome
                        ? {
                            isOneTime: false,
                            isBimonthlySalary: entry.isBimonthlySalary
                          }
                        : { isOneTime: false }
                    );
                  }}
                  options={
                    isIncome
                      ? [
                          { value: 'recurring', label: 'Регулярный' },
                          { value: 'one_time', label: 'Разовый' }
                        ]
                      : [
                          { value: 'recurring', label: 'Ежемесячный' },
                          { value: 'one_time', label: 'Разовый' }
                        ]
                  }
                />
              </div>

              {isIncome && !entry.isOneTime ? (
                <div>
                  <FieldLabel>График</FieldLabel>
                  <SlidingToggleGroup
                    size="md"
                    value={scheduleKey === 'periods' ? 'periods' : 'monthly'}
                    onValueChange={(key) => {
                      if (key !== 'periods') {
                        update({
                          isBimonthlySalary: false,
                          isOneTime: false,
                          amount: entry.amount || entry.monthlyAmount || ''
                        });
                        return;
                      }
                      const nextTranches = entry.salaryTranches?.length
                        ? normalizeSalaryTranches(entry.salaryTranches)
                        : createEmptyBimonthlyTranches();
                      const laterDay = Math.max(...nextTranches.map((t) => t.paymentDay));
                      const syncedAmount = entry.monthlyAmount || entry.amount || '';
                      setManualOverride(false);
                      update({
                        isBimonthlySalary: true,
                        isOneTime: false,
                        monthlyAmount: syncedAmount,
                        amount: syncedAmount,
                        salaryTranches: nextTranches,
                        primaryPaymentDay: laterDay as SalaryPaymentDay
                      });
                    }}
                    options={[
                      { value: 'monthly', label: 'Фикс. день' },
                      { value: 'periods', label: 'По периодам' }
                    ]}
                  />
                  <p className="mt-1.5 text-[12px] leading-4 text-slate-500">
                    {scheduleKey === 'periods'
                      ? 'Два раза в месяц — пресет или ручная настройка'
                      : 'Одна сумма в день получения'}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <FieldLabel htmlFor={`${fieldId}-amount`} required className="mb-0">
                    {entry.isBimonthlySalary && isIncome ? 'Оклад на руки / мес' : 'Сумма'}
                  </FieldLabel>
                  <SlidingToggleGroup
                    size="sm"
                    className="w-[84px] shrink-0 rounded-xl"
                    pillClassName="rounded-lg"
                    value={currency}
                    onValueChange={(key) => update({ currency: key as MoneyFlowCurrency })}
                    options={[
                      { value: 'rub', label: '₽', className: 'min-h-9' },
                      { value: 'usd', label: '$', className: 'min-h-9' }
                    ]}
                  />
                </div>
                <MoneyInput
                  id={`${fieldId}-amount`}
                  value={amountValue}
                  onChange={(value) =>
                    entry.isBimonthlySalary && isIncome
                      ? update({ monthlyAmount: value, amount: value })
                      : update({ amount: value })
                  }
                  currency={currency}
                />
                {currency === 'usd' && Number(amountValue) > 0 ? (
                  <p className="mt-1.5 text-[12px] leading-4 tabular-nums text-slate-500">
                    ≈{' '}
                    {formatRub(
                      entryAmountRub(
                        entry,
                        usdRubRate,
                        entry.isBimonthlySalary && isIncome ? { monthly: true } : undefined
                      )
                    )}{' '}
                    по курсу {usdRubRate.toFixed(2)} ₽/$
                  </p>
                ) : null}
              </div>

              {!entry.isOneTime && !entry.isBimonthlySalary ? (
                <div>
                  <FieldLabel htmlFor={`${fieldId}-day`} required>
                    {isIncome ? 'День получения' : 'День платежа'}
                  </FieldLabel>
                  <DayInput
                    id={`${fieldId}-day`}
                    value={isIncome ? (entry.paymentDay ?? '') : (entry.dueDay ?? '')}
                    onValueChange={(raw) =>
                      update(isIncome ? { paymentDay: raw } : { dueDay: raw })
                    }
                    suffix="число"
                  />
                  <p className="mt-1.5 text-[12px] leading-4 text-slate-500">
                    {isIncome
                      ? 'Число месяца, когда приходят эти деньги'
                      : 'Число месяца, когда списывается платёж'}
                  </p>
                </div>
              ) : null}

              {entry.isOneTime ? (
                <div>
                  <FieldLabel htmlFor={`${fieldId}-date`} required>
                    Дата
                  </FieldLabel>
                  <DatePicker
                    id={`${fieldId}-date`}
                    aria-label="Дата"
                    className="h-12 bg-slate-50 text-base focus-within:bg-white"
                    value={entry.specificDate ?? ''}
                    onChange={(e) => update({ specificDate: e.target.value })}
                  />
                </div>
              ) : null}
            </div>

            {isIncome && entry.isBimonthlySalary ? (
              <div className="space-y-3">
                <SchedulePresetPicker
                  activeId={activePreset}
                  onSelect={applyPreset}
                  onManual={startManual}
                />

                {showManualEditors ? (
                  <div className="space-y-3">
                    <div>
                      <FieldLabel>Выплат в месяц</FieldLabel>
                      <SlidingToggleGroup
                        size="sm"
                        className="rounded-xl"
                        pillClassName="rounded-lg"
                        value={String(trancheCount)}
                        onValueChange={(key) => {
                          if (key === '1') {
                            setTranches([tranches[0] ?? createDefaultTranche(25)]);
                          } else {
                            setTranches(
                              tranches.length >= 2
                                ? tranches.slice(0, 2)
                                : createEmptyBimonthlyTranches()
                            );
                          }
                        }}
                        options={[
                          { value: '1', label: '1 дата', className: 'min-h-9' },
                          { value: '2', label: '2 даты', className: 'min-h-9' }
                        ]}
                      />
                    </div>

                    {tranches.slice(0, trancheCount).map((tranche, i) => (
                      <TrancheEditor
                        key={`${i}-${tranche.paymentDay}`}
                        tranche={tranche}
                        index={i}
                        canRemove={trancheCount > 1}
                        onChange={(next) => {
                          const copy = [...tranches];
                          copy[i] = next;
                          setTranches(copy.slice(0, trancheCount));
                        }}
                        onRemove={() => {
                          setTranches([tranches[i === 0 ? 1 : 0]!]);
                        }}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {isIncome && !entry.isOneTime ? (
              <div>
                <button
                  type="button"
                  aria-pressed={Boolean(entry.isPrimary)}
                  onClick={() => {
                    if (entry.isPrimary) return;
                    const laterDay = tranches.length
                      ? Math.max(...tranches.map((t) => t.paymentDay))
                      : 25;
                    update({
                      isPrimary: true,
                      primaryPaymentDay: (showManualEditors
                        ? (entry.primaryPaymentDay ?? laterDay)
                        : laterDay) as SalaryPaymentDay
                    });
                  }}
                  className={cn(
                    'flex min-h-[52px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors active:scale-[0.995] [-webkit-tap-highlight-color:transparent]',
                    entry.isPrimary
                      ? 'border-blue-200 bg-blue-50'
                      : 'border-slate-200 bg-white active:bg-slate-50'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                      entry.isPrimary ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                    )}
                  >
                    {entry.isPrimary ? (
                      <Check className="h-3 w-3 text-white" strokeWidth={3} />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold leading-5 text-slate-900">
                      Основная зарплата
                    </span>
                    <span
                      className={cn(
                        'mt-0.5 block text-[12px] leading-4',
                        entry.isPrimary ? 'text-blue-700' : 'text-slate-500'
                      )}
                    >
                      По её периодам и датам строится план цикла
                    </span>
                  </span>
                </button>

                {entry.isPrimary && entry.isBimonthlySalary && showManualEditors ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {tranches.map((tranche) => {
                      const active = entry.primaryPaymentDay === tranche.paymentDay;
                      return (
                        <button
                          key={tranche.paymentDay}
                          type="button"
                          onClick={() =>
                            update({
                              primaryPaymentDay: tranche.paymentDay as SalaryPaymentDay
                            })
                          }
                          className={cn(
                            'min-h-11 rounded-xl px-2 text-[13px] font-semibold transition-colors active:scale-[0.98] [-webkit-tap-highlight-color:transparent]',
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 active:bg-slate-200'
                          )}
                        >
                          Ориентир {tranche.paymentDay}-е
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            {!isIncome && creditAssets.length > 0 && !entry.isOneTime ? (
              linkedCredit && !pickingCredit ? (
                <div className="flex min-h-[52px] items-center gap-2 rounded-2xl bg-[var(--color-expense-soft)] px-3.5 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-expense)]">
                      Кредит
                    </p>
                    <p className="truncate text-[14px] font-semibold text-slate-900">
                      {linkedCredit.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPickingCredit(true)}
                    className="min-h-11 shrink-0 rounded-lg px-2 text-[13px] font-semibold text-slate-600 active:bg-white/70 [-webkit-tap-highlight-color:transparent]"
                  >
                    Сменить
                  </button>
                  <button
                    type="button"
                    aria-label="Отвязать кредит"
                    onClick={() => update({ linkedAssetId: undefined })}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors active:bg-white/70"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : pickingCredit ? (
                <div>
                  <FieldLabel htmlFor={`${fieldId}-credit`}>Платёж по кредиту</FieldLabel>
                  <Select
                    value={entry.linkedAssetId ?? 'none'}
                    onValueChange={(value) => {
                      update({
                        linkedAssetId: value === 'none' ? undefined : value
                      });
                      setPickingCredit(false);
                    }}
                  >
                    <SelectTrigger
                      id={`${fieldId}-credit`}
                      className="h-12 border-0 bg-slate-50 shadow-none ring-1 ring-slate-200"
                    >
                      <SelectValue placeholder="Выберите кредит" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Не привязан</SelectItem>
                      {creditAssets.map((credit) => (
                        <SelectItem key={credit.id} value={String(credit.id)}>
                          {credit.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <button
                    type="button"
                    onClick={() => setPickingCredit(false)}
                    className="mt-1 min-h-11 w-full rounded-xl text-center text-[13px] font-semibold text-slate-500 active:bg-slate-50"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPickingCredit(true)}
                  className="min-h-11 w-full rounded-xl border border-dashed border-slate-200 text-center text-[13px] font-semibold text-slate-500 transition-colors active:bg-slate-50 [-webkit-tap-highlight-color:transparent]"
                >
                  Привязать к кредиту
                </button>
              )
            ) : null}

            {canRemove ? (
              <button
                type="button"
                onClick={onRemove}
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-red-50/70 text-[14px] font-semibold text-red-600 transition-colors active:bg-red-50 [-webkit-tap-highlight-color:transparent]"
              >
                <Trash2 className="h-4 w-4" />
                Удалить
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </SwipeToDelete>
  );
}

const UNDO_MS = 7000;

export function MoneyFlowStep({
  mode,
  title,
  subtitle,
  initialEntries,
  submitLabel,
  onSubmit,
  onboarding = false,
  preview = false,
  cycleKey
}: {
  mode: Mode;
  title: string;
  subtitle?: string;
  initialEntries: MoneyFlowEntry[];
  submitLabel: string;
  onSubmit: (entries: MoneyFlowEntry[]) => Promise<void> | void;
  onboarding?: boolean;
  preview?: boolean;
  cycleKey?: string;
}) {
  const navigate = useNavigate();
  const usdRubRate = useExchangeRateStore((s) => s.usdRubRate) ?? 82;
  const [entries, setEntries] = useState<MoneyFlowEntry[]>(() => {
    if (initialEntries.length) return initialEntries;
    if (mode === 'income') {
      return [
        {
          ...createEmptyIncomeEntry(),
          isPrimary: true,
          primaryPaymentDay: 25
        }
      ];
    }
    return [createEmptyExpenseEntry()];
  });
  const [expandedId, setExpandedId] = useState<string | null>(() => {
    if (preview) return null;
    if (onboarding || entries.length === 1) return entries[0]?.id ?? null;
    return null;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ id: string; name: string } | null>(null);
  const [creditAssets, setCreditAssets] = useState<Asset[]>([]);
  const [carryIn, setCarryIn] = useState<CarryInResult | null>(null);
  const [carryCycleKey, setCarryCycleKey] = useState<string | null>(null);
  const [carryTick, setCarryTick] = useState(0);
  const [carryEditOpen, setCarryEditOpen] = useState(false);
  const [carryDraft, setCarryDraft] = useState('');
  const [cyclePeriod, setCyclePeriod] = useState<{
    start: Date;
    endExclusive: Date;
  } | null>(null);
  const pendingRef = useRef(
    new Map<
      string,
      { entry: MoneyFlowEntry; timer: ReturnType<typeof setTimeout>; index: number }
    >()
  );
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== 'expense') return;
    void db.getAllAssets().then((assets) => {
      setCreditAssets(assets.filter((a) => a.provider === 'credit'));
    });
  }, [mode]);

  useEffect(() => {
    if (!preview) {
      setCarryIn(null);
      setCarryCycleKey(null);
      setCyclePeriod(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const [incomes, expenses, rules, assets, vacations, birthdays] = await Promise.all([
        db.getAllIncomes(),
        db.getAllExpenses(),
        db.getAllRules(),
        db.getAllAssets(),
        db.getAllVacations(),
        db.getAllBirthdays()
      ]);
      const primary = findPrimaryIncome(incomes);
      const vacationCtx =
        primary?.income_kind === 'bimonthly_salary'
          ? {
              vacations,
              monthlyAmount: primary.monthly_amount ?? 0,
              tranches: primary.salary_tranches
            }
          : undefined;
      const today = new Date();
      const scheduleDays = scheduleDaysFromPrimary(primary);
      const cycles = listReportCyclesAhead(today, scheduleDays, vacationCtx, 6);
      const selected =
        (cycleKey ? cycles.find((c) => reportCycleKey(c) === cycleKey) : undefined) ??
        cycles.find((c) => !c.isPreview) ??
        cycles[0] ??
        null;
      if (!selected || cancelled) return;
      setCyclePeriod({
        start: startOfDay(selected.expenseStart),
        endExclusive: startOfDay(selected.expenseEndExclusive)
      });
      if (mode !== 'income') {
        setCarryIn(null);
        setCarryCycleKey(null);
        return;
      }
      const anchor = cycles.find((c) => !c.isPreview) ?? cycles[0] ?? selected;
      const trackingStartedAt = db.ensureTrackingStartedAt(anchor.nominalDate);
      const next = resolveCarryIn({
        today,
        cycle: selected,
        scheduleDays,
        vacationCtx,
        incomes,
        expenses,
        rules,
        assets,
        vacations,
        birthdays,
        usdRubRate,
        getOverride: db.getCarryoverOverrideSync,
        getRejectedIds: db.getRejectedRuleIdsSync,
        trackingStartedAt
      });
      if (cancelled) return;
      setCarryIn(next);
      setCarryCycleKey(reportCycleKey(selected));
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, mode, usdRubRate, carryTick, cycleKey]);

  const visibleEntries = useMemo(() => {
    if (!preview || !cyclePeriod) return entries;
    return entries.filter((entry) => {
      if (!entry.isOneTime) return true;
      if (!entry.specificDate) return false;
      const date = parseDate(entry.specificDate);
      return date >= cyclePeriod.start && date < cyclePeriod.endExclusive;
    });
  }, [preview, entries, cyclePeriod]);

  const canRemove = useMemo(
    () => entries.filter((e) => e.name.trim()).length > 0 || entries.length > 1,
    [entries]
  );

  useEffect(() => {
    if (preview || expandedId) return;
    const only = entries.length === 1 ? entries[0] : null;
    if (only && !only.name.trim() && !only.amount) {
      setExpandedId(only.id ?? null);
    }
  }, [entries, expandedId, preview]);

  function scrollToEntry(id: string | undefined) {
    if (!id) return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const scroller = scrollRef.current;
        const target = document.getElementById(`entry-${id}`);
        if (!scroller || !target) return;
        const top =
          target.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop -
          2;
        scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      });
    });
  }

  function failValidation(message: string, entryId?: string) {
    setError(message);
    if (entryId) {
      setExpandedId(entryId);
      scrollToEntry(entryId);
    }
  }

  function updateEntry(id: string | undefined, patch: Partial<MoneyFlowEntry>) {
    if (!id) return;
    setError('');
    setEntries((prev) => {
      const hasPrimaryAfterPatch =
        patch.isPrimary === true || prev.some((item) => item.id !== id && item.isPrimary);
      const applied: Partial<MoneyFlowEntry> =
        mode === 'income' && patch.isOneTime === false && !hasPrimaryAfterPatch
          ? { ...patch, isPrimary: true }
          : patch;
      return prev.map((item) => {
        if (item.id === id) return { ...item, ...applied };
        if (applied.isPrimary && mode === 'income') {
          return { ...item, isPrimary: false };
        }
        return item;
      });
    });
  }

  function add() {
    const next =
      mode === 'income'
        ? {
            ...createEmptyIncomeEntry(),
            isPrimary: !entries.some((entry) => entry.isPrimary)
          }
        : createEmptyExpenseEntry();
    setError('');
    setEntries((prev) => [...prev, next]);
    setExpandedId(next.id ?? null);
    scrollToEntry(next.id);
  }

  const scheduleRemove = useCallback(
    (id: string | undefined) => {
      if (!id) return;

      setEntries((prev) => {
        const index = prev.findIndex((e) => e.id === id);
        const entry = index >= 0 ? prev[index] : undefined;
        if (!entry) return prev;

        const existing = pendingRef.current.get(id);
        if (existing) clearTimeout(existing.timer);

        const timer = setTimeout(() => {
          pendingRef.current.delete(id);
          setToast((current) => (current?.id === id ? null : current));
        }, UNDO_MS);

        pendingRef.current.set(id, { entry, timer, index });
        setToast({
          id,
          name: entry.name.trim() || (mode === 'income' ? 'Доход' : 'Расход')
        });

        const next = prev.filter((e) => e.id !== id);
        return next.length
          ? next
          : [mode === 'income' ? createEmptyIncomeEntry() : createEmptyExpenseEntry()];
      });
      setExpandedId((current) => (current === id ? null : current));
    },
    [mode]
  );

  const undoRemove = useCallback(() => {
    if (!toast) return;
    const pending = pendingRef.current.get(toast.id);
    if (!pending) {
      setToast(null);
      return;
    }
    clearTimeout(pending.timer);
    pendingRef.current.delete(toast.id);
    setEntries((prev) => {
      const onlyPlaceholder =
        prev.length === 1 &&
        !prev[0]?.name.trim() &&
        !Number(prev[0]?.amount) &&
        !Number(prev[0]?.monthlyAmount);
      const base = onlyPlaceholder ? [] : [...prev];
      const insertAt = Math.min(pending.index, base.length);
      base.splice(insertAt, 0, pending.entry);
      return base;
    });
    setToast(null);
  }, [toast]);

  async function handleSubmit() {
    const filled = entries.filter((e) => e.name.trim());
    if (!filled.length) {
      failValidation('Добавьте хотя бы одну запись', entries[0]?.id);
      return;
    }
    for (const entry of filled) {
      if (entry.isBimonthlySalary) {
        if (!Number(entry.monthlyAmount ?? entry.amount)) {
          failValidation(`Укажите оклад для «${entry.name}»`, entry.id);
          return;
        }
        const tranches = normalizeSalaryTranches(entry.salaryTranches);
        if (!tranches.length) {
          failValidation(`Укажите график выплат для «${entry.name}»`, entry.id);
          return;
        }
        const days = tranches.map((t) => t.paymentDay);
        if (new Set(days).size !== days.length) {
          failValidation(`Дни выплат в «${entry.name}» не должны совпадать`, entry.id);
          return;
        }
      } else if (!Number(entry.amount)) {
        failValidation(`Укажите сумму для «${entry.name}»`, entry.id);
        return;
      }

      if (entry.isOneTime) {
        const date = entry.specificDate?.trim() ?? '';
        if (!date) {
          failValidation(`Укажите дату для «${entry.name}»`, entry.id);
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          failValidation(`Дата для «${entry.name}» должна быть в формате ГГГГ-ММ-ДД`, entry.id);
          return;
        }
      } else if (!entry.isBimonthlySalary) {
        const dayRaw = mode === 'income' ? entry.paymentDay : entry.dueDay;
        if (!isValidMonthDay(dayRaw)) {
          failValidation(`Укажите день (1–31) для «${entry.name}»`, entry.id);
          return;
        }
      }
    }
    const recurring = filled.filter((entry) => !entry.isOneTime);
    if (mode === 'income' && recurring.length > 0 && !recurring.some((entry) => entry.isPrimary)) {
      failValidation('Отметьте основную зарплату', recurring[0]?.id);
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSubmit(
        filled.map((entry) => {
          const withCurrency = {
            ...entry,
            currency: entry.currency ?? 'rub'
          };
          return entry.isBimonthlySalary
            ? {
                ...withCurrency,
                salaryTranches: normalizeSalaryTranches(entry.salaryTranches)
              }
            : withCurrency;
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить. Попробуйте ещё раз');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <UndoToast
        visible={toast != null}
        message={toast ? `Удалено «${toast.name}»` : ''}
        durationMs={UNDO_MS}
        onUndo={undoRemove}
        onDismiss={() => setToast(null)}
      />

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-6 pt-0.5 [-webkit-overflow-scrolling:touch]"
      >
        {onboarding ? (
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <BrandLogo className="text-[13px] font-bold tracking-[0.22em] text-blue-600" />
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-600 ring-1 ring-blue-100">
                Шаг {mode === 'income' ? '3' : '4'} из 4
              </span>
            </div>
            <h2 className="text-[26px] font-bold leading-8 tracking-tight text-slate-900">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 text-[14px] leading-5 text-slate-500">{subtitle}</p>
            ) : null}
          </div>
        ) : null}

        <MoneyFlowSummary
          mode={mode}
          entries={visibleEntries}
          usdRubRate={usdRubRate}
          carryInRub={preview && mode === 'income' ? (carryIn?.amountRub ?? 0) : 0}
        />

        {preview ? (
          <div className="flex items-center gap-3 rounded-2xl bg-blue-50 px-4 py-3.5 ring-1 ring-blue-100">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">
                {mode === 'income' ? 'Изменить доходы' : 'Изменить расходы'}
              </p>
              <p className="mt-0.5 text-[12px] leading-4 text-slate-500">
                {mode === 'income'
                  ? 'Отредактируйте источники или добавьте новые поступления'
                  : 'Отредактируйте платежи или добавьте новые расходы'}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              onClick={() =>
                void navigate({
                  to: mode === 'income' ? ROUTES.settings.income : ROUTES.settings.expenses,
                  search: {},
                  replace: true
                })
              }
            >
              <Pencil className="h-3.5 w-3.5" />
              Изменить
            </Button>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <h3 className="shrink-0 text-[13px] font-semibold uppercase tracking-wide text-slate-500">
              {mode === 'income' ? 'Источники' : 'Статьи'}
            </h3>
            {!preview && visibleEntries.length > 1 ? (
              <span className="truncate text-[11px] text-slate-500">смахните влево</span>
            ) : null}
          </div>
          {preview ? null : (
            <button
              type="button"
              onClick={add}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-[14px] font-semibold text-blue-600 transition-colors active:bg-blue-50 [-webkit-tap-highlight-color:transparent]"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
              Добавить
            </button>
          )}
        </div>

        {onboarding && mode === 'expense' && !preview ? (
          <div className="space-y-2">
            <p className="text-[12px] font-medium text-slate-500">Быстро добавить «как у всех»</p>
            <div className="flex flex-wrap gap-2">
              {EXPENSE_TEMPLATES.map((template) => {
                const taken = entries.some(
                  (e) => e.name.trim().toLowerCase() === template.name.trim().toLowerCase()
                );
                return (
                  <button
                    key={template.id}
                    type="button"
                    disabled={taken}
                    onClick={() => {
                      setError('');
                      setEntries((prev) => mergeExpenseTemplates(prev, [template]));
                    }}
                    className={cn(
                      'min-h-10 rounded-full px-3.5 py-2 text-[13px] font-semibold ring-1 transition-colors [-webkit-tap-highlight-color:transparent]',
                      taken
                        ? 'bg-slate-50 text-slate-400 ring-slate-100'
                        : 'bg-white text-slate-700 ring-slate-200 active:bg-slate-50'
                    )}
                  >
                    {template.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div>
          {preview &&
          mode === 'income' &&
          carryIn?.hasPreviousCycle &&
          (carryIn.amountRub > 0 || carryIn.isOverride) ? (
            <div className="mb-3">
              <CarryoverIncomeCard
                amountRub={carryIn.amountRub}
                isOverride={carryIn.isOverride}
                onEdit={() => {
                  setCarryDraft(String(carryIn.amountRub || ''));
                  setCarryEditOpen(true);
                }}
              />
            </div>
          ) : null}
          {visibleEntries.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              mode={mode}
              index={index}
              expanded={!preview && expandedId === entry.id}
              preview={preview}
              onToggle={() => {
                if (preview) return;
                const opening = expandedId !== entry.id;
                setExpandedId(opening ? (entry.id ?? null) : null);
                if (opening) scrollToEntry(entry.id);
              }}
              onChange={(patch) => updateEntry(entry.id, patch)}
              onRemove={() => scheduleRemove(entry.id)}
              canRemove={canRemove}
              creditAssets={creditAssets}
              usdRubRate={usdRubRate}
            />
          ))}
        </div>

        {preview && mode === 'income' && carryCycleKey ? (
          <CarryoverEditSheet
            open={carryEditOpen}
            onOpenChange={(open) => {
              setCarryEditOpen(open);
              if (!open) setCarryDraft('');
            }}
            suggestedRub={carryIn?.suggestedRub ?? 0}
            isOverride={Boolean(carryIn?.isOverride)}
            draft={carryDraft}
            onDraftChange={setCarryDraft}
            onSave={() => {
              const amount = Math.max(0, Number(carryDraft.replace(',', '.')) || 0);
              void db.setCarryoverOverride(carryCycleKey, amount).then(() => {
                setCarryTick((n) => n + 1);
                setCarryEditOpen(false);
              });
            }}
            onReset={() => {
              void db.clearCarryoverOverride(carryCycleKey).then(() => {
                setCarryTick((n) => n + 1);
                setCarryEditOpen(false);
              });
            }}
          />
        ) : null}
      </div>

      {preview ? null : (
        <div className="shrink-0 space-y-2.5 border-t border-slate-200/70 bg-[#f8fafc]/95 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
          {error ? (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3 py-2 text-[13px] font-medium leading-4 text-red-700 ring-1 ring-red-100"
            >
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            variant={onboarding ? 'navy' : 'default'}
            size="lg"
            className="w-full touch-manipulation active:scale-[0.99]"
            disabled={saving}
            onClick={handleSubmit}
          >
            {saving ? 'Сохраняем…' : submitLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
