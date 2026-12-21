import { Snowflake } from 'lucide-react';
import type { CSSProperties } from 'react';

import { getAppDesignMode } from '@/kernel/features';

interface SnowflakeSpec {
  left: number;
  top: number;
  size: number;
  opacity: number;
  duration: number;
  delay: number;
  drift: number;
}

/** 26 снежинок: заметно на фоне, но только CSS-transform без JS-цикла. */
const SNOWFLAKES: readonly SnowflakeSpec[] = Array.from(
  { length: 26 },
  (_, index) => {
    const duration = 18 + ((index * 13) % 16);
    return {
      left: (index * 37 + 5) % 96,
      top: (index * 53 + 9) % 88,
      size: 12 + ((index * 7) % 15),
      opacity: Number((0.45 + ((index * 11) % 8) * 0.045).toFixed(3)),
      duration,
      delay: -((index * 19) % duration),
      drift: (index % 2 === 0 ? 1 : -1) * (10 + ((index * 5) % 16)),
    };
  },
);

export function WinterSnow() {
  if (getAppDesignMode() !== 'winter') return null;

  return (
    <div
      aria-hidden
      className="winter-snow-layer pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {SNOWFLAKES.map((flake, index) => (
        <Snowflake
          key={index}
          className="winter-snowflake absolute text-sky-400"
          strokeWidth={1.65}
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
              '--snow-top': `${flake.top}%`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
