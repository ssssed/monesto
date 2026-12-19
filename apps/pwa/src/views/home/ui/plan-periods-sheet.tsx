import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, cn } from '@monesto/rune';
import { Check, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import type { ReportCycle } from '@/entities/report';
import { formatReportDate } from '@/entities/report';
import type { ReportResult } from '@/kernel/types';
import { formatRub } from '@/shared/lib/format';

export interface PlanPeriodRow {
  cycle: ReportCycle;
  cycleKey: string;
  report: ReportResult;
  freeMoney: number;
}

function PeriodRow({
  row,
  active,
  onSelect,
}: {
  row: PlanPeriodRow;
  active: boolean;
  onSelect: () => void;
}): ReactNode {
  const { cycle, report, freeMoney } = row;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-2xl border px-4 py-3.5 text-left transition-colors',
        active
          ? 'border-blue-200 bg-blue-50/70'
          : 'border-slate-100 bg-white hover:bg-slate-50',
      )}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[15px] font-semibold text-slate-900">
              {formatReportDate(cycle.payoutDate)}
            </p>
            <span
              className={cn(
                'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase',
                cycle.isPreview
                  ? 'bg-blue-50 text-blue-600'
                  : 'bg-emerald-50 text-emerald-700',
              )}
            >
              {cycle.isPreview ? 'план' : 'сейчас'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Доход {formatRub(report.totalIncome)} · расход{' '}
            {formatRub(report.totalExpenses)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] text-slate-400">Свободно</p>
          <p
            className={cn(
              'text-sm font-bold tabular-nums',
              freeMoney >= 0 ? 'text-slate-900' : 'text-rose-600',
            )}
          >
            {formatRub(freeMoney)}
          </p>
        </div>
        {active ? (
          <Check className="h-4 w-4 shrink-0 text-blue-600" strokeWidth={2.5} />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
        )}
      </div>
    </button>
  );
}

export function PlanPeriodsSheet({
  open,
  onOpenChange,
  rows,
  selectedKey,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: PlanPeriodRow[];
  selectedKey: string;
  onSelect: (key: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>План по периодам</SheetTitle>
        </SheetHeader>
        <SheetBody className="space-y-3 pt-1">
          <p className="text-sm leading-relaxed text-slate-500">
            Выберите период — откроется его доходы, расходы и распределение на
            главной.
          </p>
          <div className="space-y-2">
            {rows.map((row) => (
              <PeriodRow
                key={row.cycleKey}
                row={row}
                active={row.cycleKey === selectedKey}
                onSelect={() => {
                  onSelect(row.cycleKey);
                  onOpenChange(false);
                }}
              />
            ))}
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
