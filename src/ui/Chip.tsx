import type { LucideIcon } from 'lucide-react';
import { Check } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from './cn';

export interface ChipProps extends ComponentProps<'button'> {
  /** For filters and choices. A tick shows it as well as the colour. */
  selected?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
}

/** A chip that can be tapped: a filter, a choice or a quick action. */
export function Chip({
  selected,
  icon,
  className,
  children,
  type = 'button',
  ...props
}: ChipProps) {
  const Icon = selected ? Check : icon;
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border-(length:--stroke) px-4 text-small font-semibold',
        selected ? 'border-leaf bg-leaf text-on-leaf' : 'border-control-line bg-surface text-ink',
        className,
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      {children}
    </button>
  );
}

type Tone = 'neutral' | 'leaf' | 'water' | 'amber' | 'alert';

const tones: Record<Tone, string> = {
  neutral: 'border-line bg-parchment text-ink-muted',
  leaf: 'border-transparent bg-leaf-soft text-leaf',
  water: 'border-transparent bg-water-soft text-water-deep',
  amber: 'border-transparent bg-amber-soft text-amber',
  alert: 'border-transparent bg-alert-soft text-alert',
};

/** A small label that only informs: "Manured Nov '26", "Covered". */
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
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-tag border-(length:--stroke) px-2 py-0.5 text-label font-semibold',
        tones[tone],
      )}
    >
      {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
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
