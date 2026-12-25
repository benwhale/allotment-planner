import { monthOf } from '../domain/dates';
import type { DateWindow, ISODate } from '../domain/types';
import { cn } from './cn';
import { MONTH_LETTERS, percent, shareOfYear, yearSpans } from './year';

/** Under cover is hatched and outdoors is solid. Picking is ink. Frost is a band along the foot. */
export type YearBarLook = 'indoors' | 'outdoors' | 'harvest' | 'frost';

export interface YearBar {
  /** What is done: "Sow indoors". */
  label: string;
  /** The same dates in words: "mid Feb to early Apr". */
  when: string;
  look: YearBarLook;
  /** Any year will do. A window may run over the new year. */
  windows: readonly DateWindow[];
}

const looks: Record<YearBarLook, string> = {
  indoors: 'inset-y-0 hatch border-(length:--stroke) border-leaf text-leaf',
  outdoors: 'inset-y-0 bg-leaf',
  harvest: 'inset-y-0 bg-ink',
  frost: 'bottom-0 h-1/2 hatch border-t-(length:--stroke) border-ink text-ink',
};

/**
 * When a crop is sown, planted and picked, on one line of twelve months for each. The dates stand
 * beside each name in words, so the bars are for the eye alone.
 */
export function YearChart({ bars, today }: { bars: readonly YearBar[]; today?: ISODate }) {
  const now = today && percent(shareOfYear(today));
  return (
    <div>
      <ul className="flex flex-col gap-2">
        {bars.map(({ label, when, look, windows }) => (
          <li key={label}>
            <p className="flex items-baseline justify-between gap-3 text-small">
              <span className="font-semibold">{label}</span>
              <span className="text-right">{when}</span>
            </p>
            <div aria-hidden className="relative mt-1 h-4">
              <div className="grid h-full grid-cols-12 divide-x divide-line border-x border-line">
                {MONTH_LETTERS.map((_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the months never change places
                  <span key={i} />
                ))}
              </div>
              {windows.flatMap(yearSpans).map(([start, end]) => (
                <span
                  key={`${start}-${end}`}
                  className={cn('absolute min-w-1', looks[look])}
                  style={{ left: percent(start), width: percent(end - start) }}
                />
              ))}
              {now && (
                <span
                  className="absolute -inset-y-0.5 w-1.5 -translate-x-1/2 border-x-2 border-ground bg-ink"
                  style={{ left: now }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      <div
        aria-hidden
        className="mt-1 grid grid-cols-12 border-t-(length:--stroke) border-rule text-center text-label font-semibold"
      >
        {MONTH_LETTERS.map((letter, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the months never change places
            key={i}
            className={cn('py-0.5', today && monthOf(today) === i + 1 && 'bg-ink text-ground')}
          >
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}
