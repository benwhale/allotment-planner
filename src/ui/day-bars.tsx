/** What charts with a column for each day are made of: boxes, so that words keep the kit's sizes. */
import type { ReactNode } from 'react';
import { formatDay } from '../domain/reasons';
import type { ISODate } from '../domain/types';
import { cn } from './cn';

/** Heights in rem, so that the bars grow with the letters when the phone's text is set larger. */
export const rem = (height: number) => ({ height: `${Math.round(height * 100) / 100}rem` });

/** One column for each day, all as wide. */
export const dayColumns = (days: readonly unknown[]) => ({
  gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
});

/**
 * Joins a dashed level up where it steps: the taller of two days draws the side between them. A step
 * of less than `leastRem` is left open, because a line at every small one would hatch the chart.
 */
export function sides(heights: readonly number[], i: number, leastRem = 0): string {
  const [before = 0, own = 0, after = own] = [heights[i - 1], heights[i], heights[i + 1]];
  return cn(
    own - before > leastRem && 'border-l-(length:--stroke)',
    own - after > leastRem && 'border-r-(length:--stroke)',
  );
}

/** What a kind of bar stands for, over the chart. */
export function Key({ swatch, children }: { swatch: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-3.5', swatch)} />
      {children}
    </span>
  );
}

export const Line = ({ className }: { className?: string }) => (
  <div className={cn('border-t-(length:--stroke) border-rule', className)} />
);

export const Day = ({ className, children }: { className: string; children: ReactNode }) => (
  <div className={cn('flex', className)}>{children}</div>
);

/** Never so low that it cannot be seen. Moves when something is logged. */
export const Bar = ({
  of,
  className,
  style,
}: {
  of: string;
  className: string;
  style: { height: string };
}) => (
  <span
    data-bar={of}
    className={cn('block min-h-0.75 w-full transition-[height] duration-200 ease-ui', className)}
    style={style}
  />
);

/** The first letter of each day along the foot, with today reversed to ink. */
export function DayLetters({
  days,
  ahead,
}: {
  days: readonly { date: ISODate; when: 'past' | 'today' | 'forecast' }[];
  /** What the days to come go by, under their letters. */
  ahead: string;
}) {
  const firstAhead = days.findIndex((d) => d.when === 'forecast') + 1;
  return (
    <div className="grid pt-1 text-center font-semibold" style={dayColumns(days)}>
      {days.map(({ date, when }) => (
        <span
          key={date}
          className={cn('mx-auto w-full max-w-5', when === 'today' && 'bg-ink text-ground')}
        >
          {formatDay(date).charAt(0)}
        </span>
      ))}
      {firstAhead > 0 && (
        <span className="text-left whitespace-nowrap" style={{ gridColumnStart: firstAhead }}>
          {ahead}
        </span>
      )}
    </div>
  );
}
