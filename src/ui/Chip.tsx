import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { dashedWhenDisabled, inkWhenPressed, washedWhenPointedAt } from './Button';
import { cn } from './cn';

export interface ChipProps extends ComponentProps<'button'> {
  /** For filters and choices. The chosen one is ink reversed to white, so it shows without colour. */
  selected?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
}

/**
 * A small block that can be tapped: a filter, a choice or a quick action. Each one is its own
 * switch. For one choice out of a few, use `SegmentedControl`.
 */
export function Chip({
  selected,
  icon: Icon,
  className,
  children,
  type = 'button',
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-12 shrink-0 items-center gap-2 rounded-control border-(length:--stroke) border-control-line px-4 text-small font-semibold',
        selected ? 'bg-ink text-ground' : cn('bg-surface text-ink', washedWhenPointedAt),
        dashedWhenDisabled,
        inkWhenPressed,
        className,
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden className="size-5 shrink-0" />}
      {children}
    </button>
  );
}

type Tone = 'neutral' | 'leaf' | 'water' | 'amber' | 'alert';

/** The tone colours the icon only. The label itself is always ink on white. */
const marks: Record<Tone, string> = {
  neutral: 'text-ink',
  leaf: 'text-leaf',
  water: 'text-water',
  amber: 'text-amber',
  alert: 'text-alert',
};

/**
 * A fact, written on a plant label with a point at one end: "Manured in November", "Covered".
 * It only informs. A state that may need action is a `Stamp`.
 */
export function Tag({
  tone = 'neutral',
  icon: Icon,
  children,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className="plant-label inline-flex items-center gap-1.5 text-small font-semibold text-ink">
      {Icon && <Icon aria-hidden className={cn('size-5 shrink-0', marks[tone])} />}
      {children}
    </span>
  );
}

/** A row of chips that scrolls sideways when it does not fit. */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be a scrolling flex row
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
    >
      {children}
    </div>
  );
}
