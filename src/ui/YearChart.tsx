import { addDays, daysBetween, monthOf, yearOf } from '../domain/dates';
import type { DateWindow, ISODate } from '../domain/types';
import { cn } from './cn';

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

const MONTHS = 'JFMAMJJASOND'.split('');

/** Where a day stands in a year of twelve equal months, from 0 to 1. */
function shareOfYear(date: ISODate): number {
  const first = `${date.slice(0, 8)}01`;
  const next = addDays(first, 32).slice(0, 8);
  const share = daysBetween(first, date) / daysBetween(first, `${next}01`);
  return (monthOf(date) - 1 + share) / 12;
}

/** The parts of the year that a window covers: two when it runs over the new year. */
export function yearSpans({ from, to }: DateWindow): [number, number][] {
  if (daysBetween(from, to) >= 365) return [[0, 1]];
  const start = shareOfYear(from);
  // The last day counts in full, and the end of December is the end of the chart.
  const end = to.endsWith('-12-31') ? 1 : shareOfYear(addDays(to, 1));
  if (yearOf(from) === yearOf(to)) return [[start, end]];
  return [
    [0, end],
    [start, 1],
  ];
}

const percent = (share: number) => `${Math.round(share * 1e4) / 100}%`;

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
                {MONTHS.map((_, i) => (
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
        {MONTHS.map((letter, i) => (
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
