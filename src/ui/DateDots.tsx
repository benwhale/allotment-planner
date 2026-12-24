import { addDays, daysBetween } from '../domain/dates';
import { formatMonth, formatRange, plural } from '../domain/reasons';
import type { ISODate } from '../domain/types';
import { cn } from './cn';

const DOT_PX = 10;
/** The narrowest the chart gets, on a 360 px phone. Dots that fit there fit everywhere. */
const NARROWEST_PX = 320;
const MARGIN_DAYS = 3;
/** The widest flag, as a share of the narrowest chart. */
const FLAG_SHARE = 0.36;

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

/**
 * The rows of the flags, from the top down, and the side to which each one flies. `places` are where
 * they stand, from 0 to 1. A pole runs down through the rows under its flag, so the flags all fly
 * away from the poles of those above them, if there is room for it.
 */
export function flyFlags(places: readonly number[]): { n: number; isLeft: boolean }[] {
  const order = places.map((place, n) => ({ n, place })).sort((a, b) => a.place - b.place);
  const [first = 0, last = 0] = [order[0]?.place, order.at(-1)?.place];
  const allLeft = first >= FLAG_SHARE;
  const allRight = !allLeft && last <= 1 - FLAG_SHARE;
  const rows = allRight ? order : order.reverse();
  return rows.map(({ n, place }) => ({ n, isLeft: allLeft || (!allRight && place > 0.5) }));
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
  const rows = flyFlags(marks.map((m) => daysBetween(from, m.date) / span));
  const [earliest, latest] = [dates[0], dates.at(-1)];
  const spread =
    earliest && latest
      ? `${label} in ${plural(dates.length, 'past year')}, ${earliest === latest ? 'on' : 'from'} ${formatRange({ from: earliest, to: latest })}`
      : `${label}: no years on record`;

  return (
    <div
      role="img"
      aria-label={`${[spread, ...flags.map((f) => f.words)].join('. ')}.`}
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
            {formatMonth(date).slice(0, 3)}
          </span>
        ))}
      </div>
      {rows.map(({ n, isLeft }, row) => {
        const flag = flags[n];
        return (
          flag && (
            <div
              key={flag.words}
              className="absolute bottom-6 border-l-(length:--stroke) border-rule"
              style={{ left: at(flag.date), top: `${row * 1.5}rem` }}
            >
              <span
                className={cn(
                  'absolute top-0 bg-ink px-1.5 py-0.5 whitespace-nowrap text-ground',
                  isLeft ? 'right-0' : 'left-0',
                )}
              >
                {flag.words}
              </span>
            </div>
          )
        );
      })}
    </div>
  );
}
