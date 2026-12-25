import { useLayoutEffect, useRef } from 'react';
import { useMapStore } from '@/map';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { dayOf, PARTS, type Part, partOf } from '../season';
import { SIGNS, type Sign, signWords } from '../signs';
import { SignPicture } from './marks';

const LABELS: Record<Part, string> = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

/**
 * Over the plot: what grows in which part of the season. While a crop is in hand it is the key to
 * the signs on the beds instead, as high as before, so that nothing moves.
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
          <SegmentedControl<Part | ''>
            label="What grows in"
            value={(date && partOf(date, season)) || ''}
            options={PARTS.map((part) => ({ value: part, label: LABELS[part] }))}
            onChange={(part) => part && setDate(dayOf(part, season))}
          />
        </div>
      )}
    </div>
  );
}
