import type { ComponentProps, ReactNode } from 'react';
import { dashedWhenDisabled, inkWhenPressed, washedWhenPointedAt } from './Button';
import { cn } from './cn';

export interface TileProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** 48 px wide: the tile of a crop. */
  picture: ReactNode;
  name: string;
  /** Tells two of the same name apart, such as the variety. */
  detail?: string | undefined;
  /** The chosen one is ink reversed to white. */
  selected?: boolean;
}

/**
 * A block with a picture over its name, for something that is picked by its looks: a crop to put in
 * a bed. Each one is its own switch. A name has room for two lines, or for one with a detail.
 */
export function Tile({
  picture,
  name,
  detail,
  selected,
  className,
  type = 'button',
  ...props
}: TileProps) {
  const line = 'block w-full truncate';
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'flex w-25.5 shrink-0 flex-col items-center gap-1 rounded-control border-(length:--stroke) border-control-line px-1 pt-1.5 pb-1 text-center text-label font-semibold select-none',
        selected ? 'bg-ink text-ground' : cn('bg-surface text-ink', washedWhenPointedAt),
        dashedWhenDisabled,
        inkWhenPressed,
        className,
      )}
      {...props}
    >
      {picture}
      {/* Two lines high in any case, so that the pictures of a row stand level. */}
      <span lang="en-GB" className="flex min-h-9 w-full flex-col justify-center">
        {detail ? (
          <>
            <span className={line}>{name}</span>
            <span className={line}>{detail}</span>
          </>
        ) : (
          <span className="line-clamp-2 wrap-break-word hyphens-auto">{name}</span>
        )}
      </span>
    </button>
  );
}

/**
 * Tiles side by side. The row scrolls sideways when they do not fit, and leaves a pull up or down to
 * whoever wants it, so that a tile can be pulled out of the row.
 */
export function TileRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be a scrolling flex row
    <div
      role="group"
      aria-label={label}
      className="flex touch-pan-x gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
    >
      {children}
    </div>
  );
}

/** The same in as many rows as it takes, for a panel, which leaves a pull to the side. */
export function TileGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: like the row
    <div role="group" aria-label={label} className="flex touch-pan-y flex-wrap gap-2">
      {children}
    </div>
  );
}
