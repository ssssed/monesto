import { cn } from '@monesto/rune';
import { Link } from '@tanstack/react-router';
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import { useId, type CSSProperties } from 'react';

export type SettingsRowItem = {
  /** Переход внутри приложения. */
  to?: string;
  /** Действие вместо перехода (экспорт, импорт). */
  onClick?: () => void;
  label: string;
  desc: string;
  icon: LucideIcon;
  /** Пастельные классы для плитки иконки: фон, текст и кольцо. */
  tone: string;
};

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ring)]';

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

function ChildRow({
  item,
  open,
  index,
}: {
  item: SettingsRowItem;
  open: boolean;
  index: number;
}) {
  const Icon = item.icon;
  const style = {
    transitionDelay: open ? `${70 + index * 45}ms` : '0ms',
  } satisfies CSSProperties;
  const rowClass = cn(
    'group/row flex h-full w-full flex-col items-start gap-2.5 rounded-2xl bg-white p-3.5 text-left ring-1 ring-slate-200/70 transition-[background-color,box-shadow,transform] duration-200 hover:ring-slate-300 active:scale-[0.99] active:bg-slate-50 [-webkit-tap-highlight-color:transparent]',
    FOCUS_RING,
  );
  const content = (
    <>
      <span className="flex w-full items-start justify-between gap-2">
        <span
          aria-hidden
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ring-1 ring-inset',
            item.tone,
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <ChevronRight
          aria-hidden
          className="mt-0.5 h-[18px] w-[18px] shrink-0 text-slate-400 transition-transform duration-200 group-active/row:translate-x-0.5"
          strokeWidth={2}
        />
      </span>
      <span className="min-w-0 w-full">
        <span className="block text-[15px] leading-snug font-semibold text-slate-900">
          {item.label}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">
          {item.desc}
        </span>
      </span>
    </>
  );

  return (
    <div
      style={style}
      className={cn(
        'h-full transition-[opacity,transform] duration-300',
        EASE,
        open ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0',
        'motion-reduce:translate-y-0 motion-reduce:transition-none',
      )}
    >
      {item.to ? (
        <Link to={item.to} className={rowClass}>
          {content}
        </Link>
      ) : (
        <button type="button" onClick={item.onClick} className={rowClass}>
          {content}
        </button>
      )}
    </div>
  );
}

export function SettingsGroup({
  icon: Icon,
  title,
  subtitle,
  items,
  open,
  onToggle,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  items: SettingsRowItem[];
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  const buttonId = `${id}-button`;
  const panelId = `${id}-panel`;

  return (
    <div>
      <h3 className="m-0">
        <button
          id={buttonId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className={cn(
            'flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors duration-200 hover:bg-slate-50/80 active:bg-slate-100/70 [-webkit-tap-highlight-color:transparent]',
            FOCUS_RING,
          )}
        >
          <span
            aria-hidden
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-[var(--color-navy)] text-white shadow-[0_10px_20px_-12px_rgba(15,23,42,0.7)]"
          >
            <Icon className="h-[21px] w-[21px]" strokeWidth={1.9} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-snug font-semibold text-slate-900">
              {title}
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">
              {subtitle}
            </span>
          </span>
          <span aria-hidden className="flex shrink-0 items-center gap-2">
            <span className="hidden h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600 tabular-nums min-[360px]:inline-flex">
              {items.length}
            </span>
            <span
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-300',
                open
                  ? 'bg-[var(--color-navy)] text-white'
                  : 'bg-slate-100 text-slate-500',
              )}
            >
              <ChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-300',
                  EASE,
                  open && 'rotate-180',
                )}
                strokeWidth={2.2}
              />
            </span>
          </span>
        </button>
      </h3>

      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300',
          EASE,
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          'motion-reduce:transition-none',
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t border-slate-100 bg-slate-50/75 p-3">
            <div className="grid grid-cols-2 gap-2">
              {items.map((item, index) => (
                <ChildRow
                  key={item.label}
                  item={item}
                  open={open}
                  index={index}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsDirectRow({
  item,
}: {
  item: SettingsRowItem & { to: string };
}) {
  const Icon = item.icon;

  return (
    <Link
      to={item.to}
      className={cn(
        'group/row flex items-center gap-3.5 px-4 py-4 transition-colors duration-200 hover:bg-slate-50/80 active:bg-slate-100/70 [-webkit-tap-highlight-color:transparent]',
        FOCUS_RING,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex h-11 w-11 shrink-0 items-center justify-center rounded-[15px] ring-1 ring-inset',
          item.tone,
        )}
      >
        <Icon className="h-[21px] w-[21px]" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base leading-snug font-semibold text-slate-900">
          {item.label}
        </span>
        <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">
          {item.desc}
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="h-[18px] w-[18px] shrink-0 text-slate-400 transition-transform duration-200 group-active/row:translate-x-0.5"
        strokeWidth={2}
      />
    </Link>
  );
}
