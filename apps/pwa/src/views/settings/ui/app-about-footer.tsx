import { Send } from 'lucide-react';

const APP_VERSION = __APP_VERSION__;
const TELEGRAM_URL = import.meta.env.VITE_TELEGRAM_URL ?? 'https://t.me/monesto_news';
const TELEGRAM_NAME = import.meta.env.VITE_TELEGRAM_NAME ?? '@monesto';

/** Compact about strip — mirrors webapp settings info-section. */
export function AppAboutFooter() {
  return (
    <footer className="mt-auto flex flex-col items-center gap-1 pt-7 pb-1">
      <span className="text-xs font-medium text-slate-500 tabular-nums">
        Monesto v{APP_VERSION}
      </span>
      <a
        href={TELEGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-white/70 hover:text-blue-600 focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:outline-none"
      >
        <Send className="h-3.5 w-3.5" strokeWidth={2} />
        {TELEGRAM_NAME}
      </a>
    </footer>
  );
}
