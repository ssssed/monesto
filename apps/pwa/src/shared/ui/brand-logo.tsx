import { cn } from '@monesto/rune';
import { Snowflake } from 'lucide-react';

import { getAppDesignMode } from '@/kernel/features';

/**
 * Текстовый логотип Monesto. В зимнем режиме к слову добавляются снежинки —
 * как знак сезонного оформления приложения.
 */
export function BrandLogo({ className }: { className?: string }) {
  const winter = getAppDesignMode() === 'winter';

  return (
    <span className={cn('relative inline-flex items-center whitespace-nowrap', className)}>
      <span>MONESTO</span>
      {winter ? (
        <>
          <span
            aria-hidden
            className="brand-logo-snow pointer-events-none absolute -right-3.5 -top-2.5 flex h-[0.7em] w-[0.7em] items-center justify-center text-sky-500"
          >
            <Snowflake className="h-full w-full drop-shadow-[0_0_5px_rgba(56,189,248,0.55)]" strokeWidth={2.25} />
          </span>
          <span
            aria-hidden
            className="brand-logo-snow pointer-events-none absolute -bottom-1.5 -left-2 h-[0.36em] w-[0.36em] text-sky-300 [animation-delay:1.2s]"
          >
            <Snowflake className="h-full w-full" strokeWidth={2.4} />
          </span>
        </>
      ) : null}
    </span>
  );
}
