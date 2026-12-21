import { Button, cn } from '@monesto/rune';
import { Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const DEFAULT_TEXT = 'Очистить все данные';
const CONFIRM_TEXT = 'Вы уверены?';
const TYPEWRITER_MS = 45;

type Props = {
  onConfirm: () => Promise<void> | void;
  className?: string;
};

/** Two-step clear with typewriter confirm — mirrors webapp danger-zone. */
export function DangerClearButton({ onConfirm, className }: Props) {
  const [loading, setLoading] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [buttonText, setButtonText] = useState(DEFAULT_TEXT);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTypewriter = () => {
    if (timerRef.current != null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTypewriter = (text: string) => {
    clearTypewriter();
    setButtonText('');
    let index = 0;
    timerRef.current = setInterval(() => {
      index += 1;
      setButtonText(text.slice(0, index));
      if (index >= text.length) clearTypewriter();
    }, TYPEWRITER_MS);
  };

  const resetConfirmation = () => {
    clearTypewriter();
    setIsConfirming(false);
    setButtonText(DEFAULT_TEXT);
  };

  useEffect(() => () => clearTypewriter(), []);

  useEffect(() => {
    if (!isConfirming) return;

    const onPointerDown = (event: PointerEvent) => {
      if (buttonRef.current?.contains(event.target as Node)) return;
      resetConfirmation();
    };

    const timeoutId = window.setTimeout(() => {
      document.addEventListener('pointerdown', onPointerDown);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isConfirming]);

  const handleClick = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (loading) return;

    if (!isConfirming) {
      setIsConfirming(true);
      startTypewriter(CONFIRM_TEXT);
      return;
    }

    try {
      setLoading(true);
      await onConfirm();
      resetConfirmation();
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-labelledby="settings-danger-title"
      className={cn(
        'rounded-[24px] border border-red-100 bg-red-50 p-4',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-red-100 text-red-600 ring-1 ring-red-200/70 ring-inset"
        >
          <Trash2 className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h3
            id="settings-danger-title"
            className="text-[15px] leading-snug font-semibold text-red-700"
          >
            Опасная зона
          </h3>
          <p className="mt-0.5 text-[13px] leading-snug text-red-700/80">
            Все активы, правила и история будут удалены
          </p>
        </div>
      </div>

      <Button
        ref={buttonRef}
        variant="destructive"
        size="lg"
        className={cn(
          'mt-3.5 w-full border-red-200 bg-white/90 shadow-[0_1px_2px_rgba(127,29,29,0.06)] hover:border-red-300 hover:bg-white',
          isConfirming &&
            'border-red-600 bg-red-600 text-white hover:border-red-700 hover:bg-red-700 hover:text-white',
        )}
        disabled={loading}
        onClick={(e) => void handleClick(e)}
      >
        <Trash2 className="h-4 w-4" />
        {buttonText}
      </Button>

      <p
        role="status"
        aria-live="polite"
        className="mt-2 text-center text-xs font-medium text-red-700/70"
      >
        {isConfirming
          ? 'Нажмите ещё раз, чтобы подтвердить'
          : 'Потребуется повторное подтверждение'}
      </p>
    </section>
  );
}
