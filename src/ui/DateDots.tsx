import { addDays, daysBetween } from '../domain/dates';
import { formatMonth, formatRange, plural } from '../domain/reasons';
import type { ISODate } from '../domain/types';
import { cn } from './cn';

const DOT_PX = 10;
/** A letter in a flag, on average. */
const LETTER_PX = 7;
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

/** Where a flag stands on the line and how wide it is, both as a share of the chart's width. */
interface Flag {
  at: number;
  width: number;
}

/**
 * The rows of the flags, from the top down, and the side to which each one flies. A pole runs down
 * through the rows under its flag, and no flag there may hide it. So the lowest row is filled first,
 * each time with the flag that has room beside the poles that are left.
 */
export function flyFlags(flags: readonly Flag[]): { n: number; isLeft: boolean }[] {
  const rows: { n: number; isLeft: boolean }[] = [];
  const left = flags.map((flag, n) => ({ ...flag, n }));
  while (left.length > 0) {
    const [best] = left
      .flatMap((flag) =>
        [true, false].map((isLeft) => ({ flag, isLeft, excess: excessOf(flag, isLeft, left) })),
      )
      .sort((a, b) => a.excess - b.excess);
    if (!best) break;
    rows.unshift({ n: best.flag.n, isLeft: best.isLeft });
    left.splice(left.indexOf(best.flag), 1);
  }
  return rows;
}

/** By how much a flag is too long for its side: past the end of the chart, or past a pole. */
function excessOf({ at, width }: Flag, isLeft: boolean, all: readonly Flag[]): number {
  const roomTo = (place: number) => (isLeft ? at - place : place - at);
  const poles = all.map((flag) => roomTo(flag.at)).filter((room) => room > 0);
  return Math.max(0, width - Math.min(roomTo(isLeft ? 0 : 1), ...poles));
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
  const rows = flyFlags(
    flags.map(({ date, words }) => ({
      at: daysBetween(from, date) / span,
      width: (words.length * LETTER_PX + 12) / NARROWEST_PX,
    })),
  );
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
