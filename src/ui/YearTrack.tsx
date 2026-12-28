/** Many things along one year: a head with its months, and under it a row with a track for each. */
import type { ReactNode } from 'react';
import type { ISODate } from '../domain/types';
import { List } from './Card';
import { cn } from './cn';
import type { FrostBand } from './MonthStrip';
import { alongYear, MONTH_LETTERS, percent, yearSpans } from './year';

/** A picture, and beside it what is on the scale of the year. */
const columns = 'grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3';

/**
 * Goes round a `YearHead` and its `YearRow`s. Where that is wider than a page on a phone or a tablet
 * ever is, the words of a row stand at the left of its track, so that many more rows are in sight.
 */
export const YearTable = ({ children }: { children: ReactNode }) => (
  <div className="@container/year">{children}</div>
);
const besideTrack = '@min-[41rem]/year:grid @min-[41rem]/year:grid-cols-[15rem_minmax(0,1fr)]';

/** The months over a list of `YearRow`s, with frost along their foot. */
export function YearHead({
  year,
  today,
  frost = [],
  isGrouped = false,
}: {
  year: number;
  today: ISODate;
  frost?: readonly FrostBand[];
  /** The rows are in `YearGroup`s. */
  isGrouped?: boolean;
}) {
  return (
    <div aria-hidden className={cn(columns, isGrouped && '@min-[50rem]/year:ml-[7rem]')}>
      <span className="self-center text-small font-semibold">{year}</span>
      <div className="relative h-7 border-y-(length:--stroke) border-rule @min-[41rem]/year:ml-[15rem]">
        <div className="grid grid-cols-12 divide-x divide-line text-center text-label font-semibold">
          {MONTH_LETTERS.map((letter, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the months never change places
            <span key={i}>{letter}</span>
          ))}
        </div>
        {frost.flatMap(({ window, risk }) =>
          yearSpans(window).map(([from, to]) => (
            <span
              key={`${risk}:${from}`}
              className={cn(
                'absolute bottom-0 h-1.5 border-t-(length:--stroke) border-ink',
                risk === 'usual' ? 'hatch' : 'border-x-(length:--stroke)',
              )}
              style={{ left: percent(from), width: percent(to - from) }}
            />
          )),
        )}
        <Today year={year} today={today} />
      </div>
    </div>
  );
}

function Today({ year, today }: { year: number; today: ISODate }) {
  const at = alongYear(today, year);
  if (at < 0 || at >= 1) return null;
  return (
    <span
      className="absolute inset-y-0 w-1.5 -translate-x-1/2 border-x-2 border-ground bg-ink"
      style={{ left: percent(at) }}
    />
  );
}

/** In pots is a hatched box, in the ground is a line, and harvest is a block. */
export type YearSpanLook = 'raised' | 'ground' | 'harvest';

/** A stretch of time, up to the day that it ends. Null = since long before, or for good. */
export interface YearSpan {
  look: YearSpanLook;
  /** Only an intention: dashed, and empty. */
  isPlanned?: boolean;
  from: ISODate | null;
  to: ISODate | null;
}

const outline = 'border-(length:--stroke) border-dashed';
const looks: Record<YearSpanLook, { real: string; planned: string }> = {
  raised: {
    real: 'hatch h-3.5 border-(length:--stroke) border-leaf text-leaf',
    planned: cn('hatch h-3.5 border-leaf text-leaf', outline),
  },
  ground: { real: 'h-1.5 bg-leaf', planned: cn('h-2 border-leaf', outline) },
  // The planned one is the higher, so that it shows round one that is in its place.
  harvest: { real: 'h-3 bg-ink', planned: cn('h-5 border-ink bg-ground', outline) },
};
const lookOf = ({ look, isPlanned }: Pick<YearSpan, 'look' | 'isPlanned'>) =>
  looks[look][isPlanned ? 'planned' : 'real'];

/**
 * What one thing does over a year, on the scale of the `YearHead` above it. Spans are drawn in the
 * order given. It is for the eye alone, so the row it stands in says the same in words.
 */
export function YearTrack({
  year,
  spans,
  today,
}: {
  year: number;
  spans: readonly YearSpan[];
  today: ISODate;
}) {
  return (
    <div aria-hidden className="relative h-6 overflow-hidden border-line border-b">
      <div className="absolute inset-0 grid grid-cols-12 divide-x divide-line">
        {MONTH_LETTERS.map((_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the months never change places
          <span key={i} />
        ))}
      </div>
      {spans.map((span) => {
        // One that runs on into another year has no end here, so its own edge is out of sight.
        const start = Math.max(-0.02, span.from ? alongYear(span.from, year) : -1);
        const end = Math.min(1.02, span.to ? alongYear(span.to, year) : 2);
        if (start >= 1 || end < 0 || (end === 0 && start < 0)) return null;
        return (
          <span
            key={`${span.look} ${span.isPlanned} ${span.from}`}
            data-span={`${span.isPlanned ? 'planned ' : ''}${span.look}`}
            className="absolute inset-y-0 flex min-w-1 items-center"
            style={{ left: percent(start), width: percent(end - start) }}
          >
            <span className={cn('w-full', lookOf(span))} />
          </span>
        );
      })}
      <Today year={year} today={today} />
    </div>
  );
}

/** One thing in a list with its year. The whole row is the target. */
export function YearRow({
  picture,
  title,
  aside,
  detail,
  spoken,
  onSelect,
  children,
}: {
  picture: ReactNode;
  title: string;
  /** A few words at the end of the line, such as where it stands. */
  aside?: string | undefined;
  detail: string;
  /** What the track shows, for a screen reader. */
  spoken?: string | undefined;
  onSelect: () => void;
  /** The `YearTrack`. */
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          columns,
          'w-full py-2.5 text-left hover:bg-wash active:bg-wash @min-[41rem]/year:py-1',
        )}
      >
        {picture}
        <span className={cn(besideTrack, '@min-[41rem]/year:items-center')}>
          <span className="block min-w-0 @min-[41rem]/year:pr-4">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-semibold">{title}</span>
              {aside && <span className="shrink-0 text-small">{aside}</span>}
            </span>
            <span
              // On one line there, and in full for a mouse that rests on it.
              title={detail}
              className="mb-1.5 block text-small @min-[41rem]/year:mb-0 @min-[41rem]/year:truncate"
            >
              {detail}
            </span>
            {spoken && <span className="sr-only">{spoken}</span>}
          </span>
          {children}
        </span>
      </button>
    </li>
  );
}

/** The rows of one bed. Its name is a heading over them or, with the room for it, stands at their left. */
export const YearGroup = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="border-t-(length:--stroke) border-rule pt-3 @min-[50rem]/year:grid @min-[50rem]/year:grid-cols-[7rem_minmax(0,1fr)] @min-[50rem]/year:pt-0">
    <h2 className="mb-2 text-heading @min-[50rem]/year:mb-0 @min-[50rem]/year:pt-3 @min-[50rem]/year:pr-3 @min-[50rem]/year:text-body @min-[50rem]/year:font-semibold">
      {name}
    </h2>
    <List label={name}>{children}</List>
  </section>
);

/** What each look on a `YearTrack` stands for. */
export function YearKey({
  items,
}: {
  items: readonly (Pick<YearSpan, 'look' | 'isPlanned'> & { label: string })[];
}) {
  return (
    <ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-1 text-small">
      {items.map(({ label, ...item }) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden className={cn('w-6 shrink-0', lookOf(item))} />
          {label}
        </li>
      ))}
    </ul>
  );
}
