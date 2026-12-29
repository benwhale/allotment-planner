/** A year with a row for each bed: what is in it, what follows what, and when it is free. */
import { TriangleAlert } from 'lucide-react';
import { type PointerEvent, type ReactNode, useRef } from 'react';
import { addDays } from '../domain/dates';
import { formatRange } from '../domain/reasons/format';
import type { DateWindow, ISODate } from '../domain/types';
import { cn } from './cn';
import { type FrostBand, MonthStrip } from './MonthStrip';
import {
  alongYear,
  dayAtShare,
  MONTH_LETTERS,
  nearestWeek,
  percent,
  shareOfYear,
  weekStartsIn,
} from './year';

/** How much of the year is in sight at once. */
export type Zoom = 'year' | 'quarter' | 'month';
const TIMES: Record<Zoom, number> = { year: 1, quarter: 4, month: 12 };

export interface CalendarBar {
  id: string;
  name: string;
  /** The crop's tile. Without one it is ground, or words, and no crop. */
  picture?: ReactNode;
  /** Null = since long before, or for good. */
  from: ISODate | null;
  to: ISODate | null;
  /** Only an idea so far: its outline is dashed. */
  isDraft?: boolean;
  /** It stands there already. */
  isGrowing?: boolean;
  /** There is something to say against it. */
  hasCaution?: boolean;
  picks?: readonly DateWindow[];
}

export interface CalendarRow {
  id: string;
  name: string;
  /** Under each other, what is there at the same time. */
  lanes: readonly (readonly CalendarBar[])[];
  /** All that it shows, for a screen reader. */
  spoken: string;
}

const dayWords = (day: ISODate) => formatRange({ from: day, to: day });

/** The name of a bed, and beside it what is on the scale of time. */
const columns = 'grid grid-cols-[4.75rem_minmax(0,1fr)] computer:grid-cols-[7rem_minmax(0,1fr)]';
/** A finger that has gone this far to the side is not tapping. */
const DRAG_PX = 8;

/**
 * The strip of the year over the rows is the way through time: the line under its flag runs through
 * all of the rows. Closer in, the rows show the time around that line, and follow the flag, or a
 * finger that pulls them to the side. A row is one target.
 */
export function BedCalendar({
  year,
  date,
  today,
  zoom,
  frost,
  rows,
  onDate,
  onSelect,
}: {
  year: number;
  /** The day of the flag, in that year. */
  date: ISODate;
  today: ISODate;
  zoom: Zoom;
  frost?: readonly FrostBand[] | undefined;
  rows: readonly CalendarRow[];
  onDate: (date: ISODate) => void;
  onSelect: (id: string) => void;
}) {
  const times = TIMES[zoom];
  const at = shareOfYear(date);
  // So the line stands under the flag however close in it is, and both ends of the year are reached.
  const first = at * (1 - 1 / times);
  const place = (share: number) => (share - first) * times;
  const now = place(alongYear(today, year));

  const pull = useRef<{ x: number; at: number; width: number } | null>(null);
  const wasPulled = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    wasPulled.current = false;
    if (times === 1 || !e.isPrimary || e.button !== 0) return;
    const name = e.currentTarget.querySelector('[data-bed]')?.getBoundingClientRect().width ?? 0;
    pull.current = { x: e.clientX, at, width: Math.max(1, e.currentTarget.clientWidth - name) };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pull.current) return;
    const gone = e.clientX - pull.current.x;
    if (!wasPulled.current) {
      if (Math.abs(gone) < DRAG_PX) return;
      wasPulled.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const share = pull.current.at - gone / pull.current.width / (times - 1);
    const day = nearestWeek(dayAtShare(year, share), today);
    if (day !== date) onDate(day);
  };
  const onRelease = () => {
    pull.current = null;
  };

  return (
    <div>
      <div className="sticky top-0 z-10 bg-ground pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1">
        <div className={columns}>
          <span aria-hidden className="self-end pb-1 text-small font-semibold">
            {year}
          </span>
          <MonthStrip
            label="Day on the calendar"
            date={date}
            today={today}
            flagOn={dayWords}
            spoken={`${dayWords(date)} ${year}`}
            frost={frost}
            onChange={onDate}
          />
        </div>
        {times > 1 && <Weeks year={year} zoom={zoom} place={place} />}
      </div>
      <div
        className={cn('relative select-none', times > 1 && 'touch-pan-y')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        onClickCapture={(e) => {
          if (wasPulled.current && e.detail > 0) e.stopPropagation();
          wasPulled.current = false;
        }}
      >
        <div aria-hidden className={cn('pointer-events-none absolute inset-0', columns)}>
          <div className="relative col-start-2 overflow-hidden">
            {linesOf(year, zoom).map(({ share, isMonth }) => {
              const x = place(share);
              return x > 0 && x < 1 ? (
                <span
                  key={share}
                  className={cn(
                    'absolute inset-y-0 border-line border-l',
                    !isMonth && 'border-dotted',
                  )}
                  style={{ left: percent(x) }}
                />
              ) : null;
            })}
            {now >= 0 && now < 1 && today !== date && (
              <span
                className="absolute inset-y-0 border-l-2 border-ink border-dotted"
                style={{ left: percent(now) }}
              />
            )}
            <span
              data-line
              className="absolute inset-y-0 -translate-x-1/2 border-l-(length:--stroke) border-ink"
              style={{ left: percent(at) }}
            />
          </div>
        </div>
        <ul aria-label={`Beds in ${year}`} className="relative">
          {rows.map((row) => (
            <li key={row.id} className="border-line border-b">
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className={cn(
                  columns, // Clear of the strip that stays at the top, when a key comes to it.
                  'min-h-12 w-full scroll-mt-32 items-center py-2 text-left',
                )}
              >
                <span
                  data-bed
                  className="line-clamp-3 pr-1 text-label font-semibold hyphens-auto computer:text-small"
                >
                  {row.name}
                </span>
                <span className="sr-only">{row.spoken}</span>
                <span aria-hidden className="flex min-w-0 flex-col gap-1">
                  {row.lanes.map((lane) => (
                    <span
                      key={lane.map(({ id }) => id).join()}
                      className="relative block h-7 overflow-hidden"
                    >
                      {lane.map((bar) => (
                        <Bar key={bar.id} bar={bar} year={year} place={place} />
                      ))}
                    </span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Where a stretch is in sight, from 0 to 1, or null when none of it is. */
function inSight(
  { from, to }: { from: ISODate | null; to: ISODate | null },
  year: number,
  place: (share: number) => number,
): [number, number] | null {
  const start = Math.max(0, from ? place(alongYear(from, year)) : 0);
  const end = Math.min(1, to ? place(alongYear(to, year)) : 1);
  return end > start ? [start, end] : null;
}

/**
 * A bar with the crop's tile, and its name where there is room for a good part of it. It begins where
 * the bar comes into sight, so that it can still be read when the start of that is not.
 */
function Bar({
  bar: { name, picture, from, to, isDraft, isGrowing, hasCaution, picks = [] },
  year,
  place,
}: {
  bar: CalendarBar;
  year: number;
  place: (share: number) => number;
}) {
  const seen = inSight({ from, to }, year, place);
  if (!seen) return null;
  const [start, end] = seen;
  const style = { left: percent(start), width: percent(end - start) };
  if (!picture) {
    return (
      <span
        className="absolute inset-y-0 flex flex-wrap overflow-hidden pl-0.5 text-label leading-7"
        style={style}
      >
        {/* Words that are wider than the ground go to a second line, which is out of sight. */}
        <span className="h-7" />
        <span className="whitespace-nowrap bg-ground pl-0.5">{name}</span>
      </span>
    );
  }
  return (
    <span
      data-bar={isDraft ? 'draft' : 'plan'}
      className={cn(
        'absolute inset-y-0 min-w-1.5 overflow-hidden border-(length:--stroke) border-ink bg-ground',
        isDraft && 'border-dashed',
        // It goes on out of sight.
        start === 0 && 'border-l-0',
        end === 1 && 'border-r-0',
      )}
      style={style}
    >
      {/* What finds no room beside the tile goes to a second line, which is out of sight. */}
      <span className="flex h-[19px] flex-wrap items-center gap-x-1 overflow-hidden">
        {/* First, so that it is in sight on the shortest bar. */}
        {hasCaution && <TriangleAlert className="size-[18px] shrink-0 text-alert" />}
        <span className="h-[19px]">{picture}</span>
        <span className="h-[19px] min-w-0 flex-[1_1_3rem] truncate text-label font-semibold leading-[19px]">
          {name}
        </span>
      </span>
      {isGrowing && <span className="absolute inset-x-0 bottom-0 h-[5px] bg-leaf" />}
      {picks.map((pick) => {
        const ready = inSight(pick, year, place);
        if (!ready) return null;
        const left = (ready[0] - start) / (end - start);
        const width = (ready[1] - ready[0]) / (end - start);
        return (
          <span
            key={pick.from}
            className="absolute bottom-0 h-[5px] min-w-1 bg-ink"
            style={{ left: percent(left), width: percent(width) }}
          />
        );
      })}
    </span>
  );
}

const linesOf = (year: number, zoom: Zoom): { share: number; isMonth: boolean }[] => [
  ...MONTH_LETTERS.map((_, i) => ({ share: i / 12, isMonth: true })),
  ...(zoom === 'year'
    ? []
    : weekStartsIn(year).map((day) => ({ share: shareOfYear(day), isMonth: false }))),
];

/** The months in sight by name, and the Mondays in them. */
function Weeks({
  year,
  zoom,
  place,
}: {
  year: number;
  zoom: Zoom;
  place: (share: number) => number;
}) {
  const cut = 'absolute inset-y-0 overflow-hidden whitespace-nowrap pl-1';
  return (
    <div aria-hidden className={cn(columns, 'text-label')}>
      <span className="self-end text-small">Week of</span>
      <div className="border-line border-b">
        <div className="relative h-5 overflow-hidden font-semibold">
          {MONTH_LETTERS.map((_, i) => {
            const month = `${year}-${String(i + 1).padStart(2, '0')}-01`;
            const next = i === 11 ? null : `${year}-${String(i + 2).padStart(2, '0')}-01`;
            const seen = inSight({ from: month, to: next }, year, place);
            if (!seen) return null;
            const [start, end] = seen;
            return (
              <span
                key={month}
                className={cut}
                style={{ left: percent(start), width: percent(end - start) }}
              >
                {new Date(`${month}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short' })}
              </span>
            );
          })}
        </div>
        <div className="relative h-5 overflow-hidden">
          {weekStartsIn(year).map((day) => {
            const seen = inSight({ from: day, to: addDays(day, 7) }, year, place);
            if (!seen || place(shareOfYear(day)) < 0) return null;
            return (
              <span
                key={day}
                className={cut}
                style={{ left: percent(seen[0]), width: percent(seen[1] - seen[0]) }}
              >
                {zoom === 'month' ? dayWords(day) : Number(day.slice(8))}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** What the bars of a `BedCalendar` say. Only the looks that are on it are listed. */
export function BedCalendarKey({ rows }: { rows: readonly CalendarRow[] }) {
  const bars = rows.flatMap(({ lanes }) => lanes.flat()).filter(({ picture }) => picture);
  const box =
    'relative inline-block h-5 w-8 shrink-0 border-(length:--stroke) border-ink bg-ground';
  const items: { label: string; isShown: boolean; sign: ReactNode }[] = [
    {
      label: 'In your plan',
      isShown: bars.some(({ isDraft }) => !isDraft),
      sign: <span className={box} />,
    },
    {
      label: 'Only in the draft',
      isShown: bars.some(({ isDraft }) => isDraft),
      sign: <span className={cn(box, 'border-dashed')} />,
    },
    {
      label: 'Planted already',
      isShown: bars.some(({ isGrowing }) => isGrowing),
      sign: (
        <span className={box}>
          <span className="absolute inset-x-0 bottom-0 h-[5px] bg-leaf" />
        </span>
      ),
    },
    {
      label: 'Ready to pick',
      isShown: bars.some(({ picks = [] }) => picks.length > 0),
      sign: (
        <span className={box}>
          <span className="absolute right-0 bottom-0 h-[5px] w-1/2 bg-ink" />
        </span>
      ),
    },
    {
      label: 'Read why first',
      isShown: bars.some(({ hasCaution }) => hasCaution),
      sign: <TriangleAlert className="size-[18px] shrink-0 text-alert" />,
    },
  ];
  return (
    <ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-1 text-small">
      {items
        .filter(({ isShown }) => isShown)
        .map(({ label, sign }) => (
          <li key={label} className="flex items-center gap-2">
            <span aria-hidden className="flex">
              {sign}
            </span>
            {label}
          </li>
        ))}
    </ul>
  );
}
