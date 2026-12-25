import type { ReactNode } from 'react';
import { cn } from './cn';

/**
 * What the marks of a layer on the map mean, in one line. It takes its height from the map, which
 * would grow and shrink with it if it wrapped. What does not fit is a swipe away.
 */
export const MapKey = ({ children }: { children: ReactNode }) => (
  <ul className="flex gap-x-4 overflow-x-auto pb-1 text-small whitespace-nowrap [scrollbar-width:none]">
    {children}
  </ul>
);

/** A small bed as the layer draws it, beside what that means. */
export function MapKeyItem({
  fill,
  mark,
  letter,
  children,
}: {
  /** A colour of the map, such as `var(--rot-legume)`. Without one the bed is white and dashed. */
  fill?: string;
  /** Another mark than a bed. */
  mark?: ReactNode;
  /** What such a bed has on its plate. */
  letter?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex shrink-0 items-center gap-1.5">
      {mark ?? (
        <span
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 border-(length:--stroke)',
            fill
              ? 'border-rule'
              : 'border-dashed border-(--map-plate-ink) bg-(--map-plate) outline-1 outline-(--map-plate)',
          )}
          style={{ background: fill }}
        />
      )}
      {letter && <b>{letter}</b>}
      {children}
    </li>
  );
}
