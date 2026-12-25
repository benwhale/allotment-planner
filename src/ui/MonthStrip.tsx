import {
  type MouseEvent,
  type PointerEvent,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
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
  flagOn,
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
  /** The words on the flag for a day: "Plan, 10 Sep". */
  flagOn: (date: ISODate) => string;
  /** The same for a screen reader, with the year: "10 September 2027, the plan". */
  spoken: string;
  /** Has a mark of its own in its year. The days to choose from are whole weeks away from it. */
  today: ISODate;
  frost?: readonly FrostBand[] | undefined;
  /**
   * While `isMoving` the flag follows the finger by itself, so a day that takes long to show may come
   * later, or be left out for a newer one. The day that it is let go on always counts.
   */
  onChange: (date: ISODate, isMoving: boolean) => void;
  onOpen?: (() => void) | undefined;
  className?: string;
}) {
  const months = useRef<HTMLDivElement>(null);
  const pressedAt = useRef<number | null>(null);
  const flag = useRef<HTMLDivElement>(null);
  /** The strip on the screen, since the finger came down. */
  const place = useRef<DOMRect | null>(null);
  /** Where the finger has the flag. The day in the props may come after it. */
  const held = useRef<ISODate | null>(null);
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
    // Closed by a key or by Back while the finger is still down: that pull is over.
    if (isAtRest) {
      pressedAt.current = null;
      held.current = null;
      setDragging(false);
    }
    if (document.activeElement === document.body) takeFocus(inside.current);
  }, [isAtRest]);

  /** Not by way of React, which would drop what it is drawing for the last day to do this first. */
  const placeFlag = (day: ISODate) => {
    const share = shareOfYear(day);
    const words = flag.current?.lastElementChild;
    if (!flag.current || !words) return;
    flag.current.style.left = percent(share);
    // In place: the browser looks at the styles of the whole page again for another piece of text.
    if (words.firstChild) words.firstChild.nodeValue = flagOn(day);
    else words.textContent = flagOn(day);
    words.toggleAttribute('data-late', share > 0.5);
  };
  // The phone can be turned with a finger on it.
  useEffect(() => {
    const forget = () => {
      place.current = null;
    };
    window.addEventListener('resize', forget);
    return () => window.removeEventListener('resize', forget);
  }, []);
  // What React draws during a pull is of an earlier day.
  useLayoutEffect(() => placeFlag(held.current ?? date));

  const goTo = (x: number, isMoving: boolean) => {
    // Once in a pull, because the browser has to lay the page out for it.
    place.current ??= months.current?.getBoundingClientRect() ?? null;
    const { left = 0, width = 1 } = place.current ?? {};
    const day = nearestWeek(dayAtShare(year, (x - left) / width), today);
    if (day === (held.current ?? date)) return;
    if (isMoving) {
      held.current = day;
      placeFlag(day);
    }
    onChange(day, isMoving);
  };
  const onPointerMove = ({ clientX }: PointerEvent) => {
    if (pressedAt.current === null) return;
    if (!wasDragged.current && Math.abs(clientX - pressedAt.current) < DRAG_PX) return;
    wasDragged.current = true;
    setDragging(true);
    goTo(clientX, true);
  };
  const onRelease = () => {
    pressedAt.current = null;
    if (held.current !== null) onChange(held.current, false);
    held.current = null;
    setDragging(false);
  };
  const onClick = ({ clientX, detail }: MouseEvent) => {
    const isByKey = detail === 0;
    if (wasDragged.current && !isByKey) return;
    if (onOpen) onOpen();
    else if (!isByKey) goTo(clientX, false);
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
        place.current = null;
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
        ref={flag}
        isDragging={isDragging}
      />
      {onOpen ? (
        <button
          ref={inside}
          type="button"
          aria-label={`${flagOn(date)}. Show another date`}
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
          onChange={(e) => onChange(addDays(first, Number(e.target.value) * 7), false)}
          className={cn(
            control,
            'appearance-none bg-transparent [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0',
          )}
        />
      )}
    </div>
  );
}

/**
 * Hangs to the right of its pole in the first half of the year, and then to the left of it. The strip
 * puts it in its place, with the words on it.
 */
const Flag = ({ ref, isDragging }: { ref: Ref<HTMLDivElement>; isDragging: boolean }) => (
  <div
    ref={ref}
    aria-hidden
    className={cn(
      'absolute inset-y-0',
      !isDragging && 'transition-[left] duration-150 ease-ui motion-reduce:transition-none',
    )}
  >
    <span className="absolute inset-y-0 w-[calc(var(--stroke)+2px)] -translate-x-1/2 border-x border-ground bg-ink" />
    <span className="absolute top-0 left-[calc(var(--stroke)/-2)] flex h-5 items-center bg-ink px-2 text-label font-semibold whitespace-nowrap text-ground data-late:right-[calc(var(--stroke)/-2)] data-late:left-auto" />
  </div>
);
