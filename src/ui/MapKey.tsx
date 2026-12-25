import type { ReactNode } from 'react';
import { cn } from './cn';

/** What the marks of a layer on the map mean. It takes its height from the map, so keep it short. */
export const MapKey = ({ children }: { children: ReactNode }) => (
  <ul className="flex flex-wrap gap-x-4 pb-1 text-small">{children}</ul>
);

/** A small bed as the layer draws it, beside what that means. */
export function MapKeyItem({
  fill,
  letter,
  children,
}: {
  /** A colour of the map, such as `var(--rot-legume)`. Without one the bed is white and dashed. */
  fill?: string;
  /** What such a bed has on its plate. */
  letter?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-1.5">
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
      {letter && <b>{letter}</b>}
      {children}
    </li>
  );
}
