import { useLayoutEffect, useRef } from 'react';
import { useToday } from '@/app/shell';
import { onYear, yearOf } from '@/domain/dates';
import { dayOf } from '@/domain/grow-list/season-days';
import { formatRange } from '@/domain/reasons';
import type { ISODate, MonthDay } from '@/domain/types';
import { useMapStore } from '@/map';
import { MonthStrip } from '@/ui/MonthStrip';
import { SIGNS, type Sign, signWords } from '../signs';
import { SignPicture } from './SignPicture';

const dayWords = (day: ISODate) => formatRange({ from: day, to: day });

/**
 * Over the plot: the year, with a flag on the day that the plot is drawn on. While a crop is in hand
 * it is the key to the signs on the beds instead, as high as before, so that nothing moves.
 */
export function SeasonStrip({
  season,
  signs,
}: {
  season: number;
  /** Those on the beds, while something is in hand. */
  signs: Readonly<Record<string, Sign>> | null;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const date = useMapStore((s) => s.date);
  const today = useToday();
  const day = date ?? dayOf('summer', season);
  const isElsewhen = yearOf(day) !== season;
  const { setDate, setInsets } = useMapStore.getState();
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const makeRoom = () => setInsets('sketch-top', { top: el.offsetHeight });
    makeRoom(); // before the first picture, so that the plot comes in at its place
    const observer = new ResizeObserver(makeRoom);
    observer.observe(el);
    return () => {
      observer.disconnect();
      setInsets('sketch-top', null);
    };
  }, [setInsets]);

  const used = new Set(Object.values(signs ?? {}));
  return (
    <div
      ref={strip}
      className="pointer-events-auto absolute inset-x-0 top-0 flex h-16 items-center border-b-(length:--stroke) border-rule bg-surface px-4"
    >
      {signs ? (
        <ul aria-label="What the signs mean" className="flex flex-wrap gap-x-4 gap-y-1">
          {SIGNS.filter((sign) => used.has(sign)).map((sign) => (
            <li key={sign} className="flex items-center gap-1.5 text-small font-semibold">
              <SignPicture sign={sign} />
              {signWords[sign]}
            </li>
          ))}
        </ul>
      ) : (
        <div className="min-w-0 flex-1">
          <MonthStrip
            label="Day shown on the plot"
            date={day}
            today={today}
            flagOn={(on) => (isElsewhen ? `${dayWords(on)} ${yearOf(on)}` : dayWords(on))}
            spoken={`${dayWords(day)} ${yearOf(day)}`}
            // The flag follows a finger by itself. The plot is slower to draw, and comes after it.
            // A plan that was too late can have turned the plot to the year after, and this leads back.
            onChange={(to, isMoving) =>
              !isMoving && setDate(onYear(to.slice(5) as MonthDay, season))
            }
          />
        </div>
      )}
    </div>
  );
}
