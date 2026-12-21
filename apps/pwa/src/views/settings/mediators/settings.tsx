import {
  Button,
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@monesto/rune';
import { useNavigate } from '@tanstack/react-router';
import { ROUTES } from '@/shared/config/routes';
import {
  ArrowLeftRight,
  Cake,
  CalendarDays,
  DatabaseBackup,
  Download,
  GitBranch,
  History,
  Layers,
  Sparkles,
  TrendingUp,
  Upload,
  Wallet
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { DangerClearButton } from '../ui/danger-clear-button';
import { AppAboutFooter } from '../ui/app-about-footer';
import {
  SettingsGroup,
  type SettingsRowItem
} from '../ui/settings-group';
import { FadeIn } from '@/shared/ui/fade-in';
import * as db from '@/kernel/db';
import { computeCycleHistory } from '@/entities/report';
import { downloadBackup } from '@/shared/lib/download-backup';
import { ExchangeRateBadge, useExchangeRateStore } from '@/entities/exchange';
import { shell } from '@/shared/lib/layout';

const MONEY_ROWS: SettingsRowItem[] = [
  {
    to: ROUTES.settings.income,
    label: 'Доходы',
    desc: 'Зарплата и поступления',
    icon: TrendingUp,
    tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100'
  },
  {
    to: ROUTES.settings.expenses,
    label: 'Расходы',
    desc: 'Обязательные платежи',
    icon: Wallet,
    tone: 'bg-slate-100 text-slate-700 ring-slate-200/80'
  }
];

const PLAN_ROWS: SettingsRowItem[] = [
  {
    to: ROUTES.settings.rules.index,
    label: 'Авто-распределение',
    desc: 'Правила покупки активов',
    icon: GitBranch,
    tone: 'bg-blue-50 text-blue-700 ring-blue-100'
  },
  {
    to: ROUTES.settings.vacation,
    label: 'Отпуск',
    desc: 'Периоды и влияние на выплаты',
    icon: CalendarDays,
    tone: 'bg-amber-50 text-amber-700 ring-amber-100'
  },
  {
    to: ROUTES.settings.birthdays,
    label: 'Дни рождения',
    desc: 'Календарь и бюджет подарков',
    icon: Cake,
    tone: 'bg-rose-50 text-rose-700 ring-rose-100'
  },
  {
    to: ROUTES.wishlist.index,
    label: 'Вишлист',
    desc: 'Хотелки и запланированные траты',
    icon: Sparkles,
    tone: 'bg-pink-50 text-pink-700 ring-pink-100'
  }
];

const ANALYTICS_ROW: SettingsRowItem & { to: string } = {
  to: ROUTES.history,
  label: 'Средние доходы и расходы',
  desc: 'Средние за месяц и динамика по периодам',
  icon: History,
  tone: 'bg-indigo-50 text-indigo-700 ring-indigo-100'
};

const INITIAL_OPEN_GROUPS: Record<string, boolean> = {
  money: true
};

export function Settings() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importDraft, setImportDraft] = useState<string | null>(null);
  const [importError, setImportError] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [hasHistory, setHasHistory] = useState(false);
  const [openGroups, setOpenGroups] = useState(INITIAL_OPEN_GROUPS);
  const rate = useExchangeRateStore((s) => s.usdRubRate) ?? 82;

  useEffect(() => {
    void Promise.all([
      db.getAllIncomes(),
      db.getAllExpenses(),
      db.getAllRules(),
      db.getAllAssets(),
      db.getAllVacations(),
      db.getAllBirthdays(),
    ]).then(([incomes, expenses, rules, assets, vacations, birthdays]) => {
      const points = computeCycleHistory({
        incomes,
        expenses,
        rules,
        assets,
        vacations,
        birthdays,
        today: new Date(),
        usdRubRate: rate,
        monthsBack: 6,
        trackingStartedAt: db.getTrackingStartedAtSync(),
      });
      setHasHistory(points.length > 0);
    });
  }, [rate]);

  const clear = async () => {
    await db.clearAllData();
    await navigate({ to: ROUTES.onboarding.index });
  };

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const pickImportFile = () => {
    setImportError('');
    fileInputRef.current?.click();
  };

  const onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !Array.isArray(parsed.assets) ||
        !Array.isArray(parsed.income_sources)
      ) {
        throw new Error();
      }
    } catch {
      setImportError('Это не похоже на резервную копию Monesto');
      return;
    }
    setImportError('');
    setImportDraft(text);
    setImportOpen(true);
  };

  const confirmImport = async () => {
    if (!importDraft) return;
    setImporting(true);
    try {
      await db.importBackup(importDraft);
      window.location.href = ROUTES.home;
    } catch {
      setImportError('Не удалось импортировать файл');
      setImportOpen(false);
      setImporting(false);
    }
  };

  const moneyRows: SettingsRowItem[] = hasHistory
    ? [...MONEY_ROWS, ANALYTICS_ROW]
    : MONEY_ROWS;

  const backupRows: SettingsRowItem[] = [
    {
      label: 'Экспорт данных',
      desc: 'Скачать резервную копию в файл',
      icon: Download,
      tone: 'bg-sky-50 text-sky-700 ring-sky-100',
      onClick: () => void downloadBackup()
    },
    {
      label: 'Импорт данных',
      desc: 'Восстановить из файла резервной копии',
      icon: Upload,
      tone: 'bg-violet-50 text-violet-700 ring-violet-100',
      onClick: pickImportFile
    }
  ];

  return (
    <main className={`${shell} mx-auto max-w-2xl space-y-5`}>
      <FadeIn variant="fade">
        <header>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight text-slate-900 sm:text-3xl">
              Настройки
            </h1>
            <ExchangeRateBadge compact className="shrink-0" />
          </div>
          <p className="mt-1.5 text-[15px] leading-snug text-slate-500">
            Деньги, планы и данные приложения
          </p>
        </header>
      </FadeIn>

      <FadeIn index={1}>
        <section
          aria-label="Разделы настроек"
          className="overflow-hidden rounded-[28px] border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-24px_rgba(15,23,42,0.18)]"
        >
          <div className="divide-y divide-slate-100">
            <SettingsGroup
              icon={ArrowLeftRight}
              title="Доходы и расходы"
              subtitle="Поступления, траты и средние показатели"
              items={moneyRows}
              open={Boolean(openGroups.money)}
              onToggle={() => toggleGroup('money')}
            />
            <SettingsGroup
              icon={Layers}
              title="Планы и правила"
              subtitle="Правила, отпуск и вишлист"
              items={PLAN_ROWS}
              open={Boolean(openGroups.plans)}
              onToggle={() => toggleGroup('plans')}
            />
            <SettingsGroup
              icon={DatabaseBackup}
              title="Резервные копии"
              subtitle="Экспорт и импорт данных"
              items={backupRows}
              open={Boolean(openGroups.backup)}
              onToggle={() => toggleGroup('backup')}
            />
          </div>
        </section>
      </FadeIn>

      <FadeIn index={2}>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => void onFileSelected(e)}
        />
        {importError ? (
          <p role="alert" className="mb-3 px-1 text-sm text-red-600">
            {importError}
          </p>
        ) : null}
        <DangerClearButton onConfirm={clear} />
      </FadeIn>

      <FadeIn index={3} variant="fade">
        <AppAboutFooter />
      </FadeIn>

      <Sheet open={importOpen} onOpenChange={(o) => { if (!importing) setImportOpen(o); }}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Импортировать данные?</SheetTitle>
          </SheetHeader>
          <SheetBody className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-500">
              Текущие доходы, расходы, активы и правила будут полностью заменены
              содержимым файла. Если хотите сохранить нынешние данные — сначала
              сделайте экспорт.
            </p>
          </SheetBody>
          <SheetFooter className="gap-2 sm:flex-col">
            <Button
              variant="destructive"
              className="w-full"
              size="lg"
              disabled={importing}
              onClick={() => void confirmImport()}
            >
              Импортировать и заменить
            </Button>
            <button
              type="button"
              className="min-h-11 w-full rounded-xl py-2 text-sm text-slate-500 transition-colors hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:outline-none"
              onClick={() => setImportOpen(false)}
              disabled={importing}
            >
              Отмена
            </button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </main>
  );
}
