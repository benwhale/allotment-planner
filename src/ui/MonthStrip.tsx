import { type MouseEvent, type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { addDays, yearOf } from '../domain/dates';
import type { DateWindow, ISODate } from '../domain/types';
import { cn } from './cn';
import { takeFocus } from './focus';
import {
  dayAtShare,
  MONTH_LETTERS,
  nearestWeek,
  percent,
  shareOfYear,
  weekOfYear,
  yearSpans,
} from './year';

export interface FrostBand {
  /** Any year will do. A window may run over the new year. */
  window: DateWindow;
  /** Hatched where frost is usual, and an empty box where it may still come. */
  risk: 'usual' | 'may';
}

/** A finger that has gone this far to the side is not tapping. */
const DRAG_PX = 8;

/**
 * The year at a glance, with a flag on one day of it. The flag follows a finger, or goes where one
 * taps, and stops a week apart. With `onOpen` the strip is at rest: a tap only says that another day
 * is wanted, so a drop of rain cannot change it, and a pull to the side moves the flag at once.
 */
export function MonthStrip({
  label,
  date,
  flag,
  spoken,
  today,
  frost = [],
  onChange,
  onOpen,
  className,
}: {
  /** What the day is for: "Date shown on the plot". */
  label: string;
  date: ISODate;
  /** The words on the flag: "Plan, 10 Sep". */
  flag: string;
  /** The same for a screen reader, with the year: "10 September 2027, the plan". */
  spoken: string;
  /** Has a mark of its own in its year. The days to choose from are whole weeks away from it. */
  today: ISODate;
  frost?: readonly FrostBand[] | undefined;
  onChange: (date: ISODate) => void;
  onOpen?: (() => void) | undefined;
  className?: string;
}) {
  const months = useRef<HTMLDivElement>(null);
  const pressedAt = useRef<number | null>(null);
  const wasDragged = useRef(false);
  const [isDragging, setDragging] = useState(false);
  const year = yearOf(date);
  const { first, week } = weekOfYear(date, today);

  // The button gives way to the slider when the strip is opened, and comes back afterwards. The
  // focus goes with it, unless something else has taken it.
  const inside = useRef<HTMLInputElement & HTMLButtonElement>(null);
  const isAtRest = onOpen !== undefined;
  const wasAtRest = useRef(isAtRest);
  useLayoutEffect(() => {
    if (wasAtRest.current === isAtRest) return;
    wasAtRest.current = isAtRest;
    if (document.activeElement === document.body) takeFocus(inside.current);
  }, [isAtRest]);

  const goTo = (x: number) => {
    const { left = 0, width = 1 } = months.current?.getBoundingClientRect() ?? {};
    const day = nearestWeek(dayAtShare(year, (x - left) / width), today);
    if (day !== date) onChange(day);
  };
  const onPointerMove = ({ clientX }: PointerEvent) => {
    if (pressedAt.current === null) return;
    if (!wasDragged.current && Math.abs(clientX - pressedAt.current) < DRAG_PX) return;
    wasDragged.current = true;
    setDragging(true);
    goTo(clientX);
  };
  const onRelease = () => {
    pressedAt.current = null;
    setDragging(false);
  };
  const onClick = ({ clientX, detail }: MouseEvent) => {
    const isByKey = detail === 0;
    if (wasDragged.current && !isByKey) return;
    if (onOpen) onOpen();
    else if (!isByKey) goTo(clientX);
  };

  // What stands below the strip would hide the foot of a ring around it.
  const control = 'pointer-events-none absolute inset-0 size-full -outline-offset-3';
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it hears the finger for the control inside
    // biome-ignore lint/a11y/useKeyWithClickEvents: the control inside has the keys
    <div
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        // Not on what is inside, which changes when the strip is opened.
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pressedAt.current = e.clientX;
        wasDragged.current = false;
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onClick={onClick}
      className={cn('relative h-12 cursor-pointer touch-none select-none', className)}
    >
      <div
        ref={months}
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-7 border-y-(length:--stroke) border-rule"
      >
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
              data-frost={risk}
              className={cn(
                'absolute bottom-0 h-1.5 border-t-(length:--stroke) border-ink',
                risk === 'usual' ? 'hatch' : 'border-x-(length:--stroke)',
              )}
              style={{ left: percent(from), width: percent(to - from) }}
            />
          )),
        )}
        {today !== date && yearOf(today) === year && (
          <span
            className="absolute inset-y-0 w-2 -translate-x-1/2 border-x-2 border-ground bg-ink"
            style={{ left: percent(shareOfYear(today)) }}
          />
        )}
      </div>
      <Flag
        // A new one in another year, or it would slide back through this one.
        key={year}
        share={shareOfYear(date)}
        isDragging={isDragging}
      >
        {flag}
      </Flag>
      {onOpen ? (
        <button
          ref={inside}
          type="button"
          aria-label={`${flag}. Show another date`}
          className={control}
        />
      ) : (
        <input
          ref={inside}
          type="range"
          aria-label={label}
          aria-valuetext={spoken}
          max={weekOfYear(`${year}-12-31`, today).week}
          value={week}
          onChange={(e) => onChange(addDays(first, Number(e.target.value) * 7))}
          className={cn(
            control,
            'appearance-none bg-transparent [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0',
          )}
        />
      )}
    </div>
  );
}

/** Hangs to the right of its pole in the first half of the year, and then to the left of it. */
const Flag = ({
  share,
  isDragging,
  children,
}: {
  share: number;
  isDragging: boolean;
  children: string;
}) => (
  <div
    aria-hidden
    className={cn(
      'absolute inset-y-0',
      !isDragging && 'transition-[left] duration-150 ease-ui motion-reduce:transition-none',
    )}
    style={{ left: percent(share) }}
  >
    <span className="absolute inset-y-0 w-[calc(var(--stroke)+2px)] -translate-x-1/2 border-x border-ground bg-ink" />
    <span
      className={cn(
        'absolute top-0 flex h-5 items-center bg-ink px-2 text-label font-semibold whitespace-nowrap text-ground',
        share > 0.5 ? 'right-[calc(var(--stroke)/-2)]' : 'left-[calc(var(--stroke)/-2)]',
      )}
    >
      {children}
    </span>
  </div>
);
