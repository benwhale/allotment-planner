import { addDays, daysBetween, monthOf } from '../domain/dates';
import { formatMonth, formatRange } from '../domain/reasons';
import type { ISODate } from '../domain/types';
import { cn } from './cn';

const DOT_PX = 10;
/** The narrowest the chart gets, on a 360 px phone. Dots that fit there fit everywhere. */
const NARROWEST_PX = 320;
const MARGIN_DAYS = 3;

/** How high each dot sits, so that none covers its neighbours. `days` must be in order. */
export function stackDots(days: readonly number[], gap: number): number[] {
  const lastOnLevel: number[] = [];
  return days.map((day) => {
    const free = lastOnLevel.findIndex((last) => day - last >= gap);
    const level = free === -1 ? lastOnLevel.length : free;
    lastOnLevel[level] = day;
    return level;
  });
}

export interface DateMark {
  date: ISODate;
  /** "Usually", "Safe from". The date is added. */
  label: string;
}

/**
 * When something happened in each year on record, such as the last frost: one dot a year on a line
 * of dates, with flags for the dates that matter. It shows how sure a date is, which a date alone
 * does not. `dates` are the years' days, earliest first, all put in the same year.
 */
export function DateDots({
  label,
  dates,
  marks,
}: {
  /** What a dot is: "Last frost in spring". */
  label: string;
  dates: readonly ISODate[];
  marks: readonly DateMark[];
}) {
  const all = [...dates, ...marks.map((m) => m.date)].sort();
  const [first, last] = [all[0], all.at(-1)];
  if (!first || !last) return null;

  const from = addDays(first, -MARGIN_DAYS);
  const span = daysBetween(from, last) + MARGIN_DAYS;
  const at = (date: ISODate) => `${(daysBetween(from, date) / span) * 100}%`;
  const levels = stackDots(
    dates.map((date) => daysBetween(from, date)),
    (span * DOT_PX) / NARROWEST_PX,
  );
  const height = (Math.max(0, ...levels) + 1) * DOT_PX + 4;
  const months = Array.from({ length: span + 1 }, (_, n) => addDays(from, n)).filter(
    // The name of a month that starts at the very edge would not fit.
    (date) => date.endsWith('-01') && daysBetween(from, date) / span < 0.92,
  );
  const day = (date: ISODate) => formatRange({ from: date, to: date });
  const flags = marks.map((m) => ({ ...m, words: `${m.label} ${day(m.date)}` }));

  return (
    <div
      role="img"
      aria-label={`${label} in ${dates.length} past years, from ${day(first)} to ${day(last)}. ${flags.map((f) => f.words).join('. ')}.`}
      className="relative text-label font-semibold"
    >
      <div style={{ height: `${marks.length * 1.5}rem` }} />
      <svg
        aria-hidden
        className="block w-full overflow-visible border-b-(length:--stroke) border-rule fill-ink"
        height={height}
      >
        {dates.map((date, n) => {
          const level = levels[n] ?? 0;
          // Two years can share a date, but never a place in the chart.
          return (
            <circle
              key={`${date}/${level}`}
              cx={at(date)}
              cy={height - 3 - DOT_PX / 2 - level * DOT_PX}
              r={4}
            />
          );
        })}
      </svg>
      <div className="relative h-6">
        {months.map((date) => (
          <span
            key={date}
            className="absolute top-0 border-l-(length:--stroke) border-rule pt-1 pl-1"
            style={{ left: at(date) }}
          >
            {monthOf(date) === 1 ? formatMonth(date) : formatMonth(date).slice(0, 3)}
          </span>
        ))}
      </div>
      {flags.map(({ date, words }, n) => {
        const isRight = daysBetween(from, date) / span > 0.5;
        return (
          <div
            key={words}
            className="absolute bottom-6 border-l-(length:--stroke) border-rule"
            style={{ left: at(date), top: `${n * 1.5}rem` }}
          >
            <span
              className={cn(
                'absolute top-0 bg-ink px-1.5 py-0.5 whitespace-nowrap text-ground',
                isRight ? 'right-0' : 'left-0',
              )}
            >
              {words}
            </span>
          </div>
        );
      })}
    </div>
  );
}
