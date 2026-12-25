import type { LucideIcon } from 'lucide-react';
import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

/** What a button at one end does. Without `onPress` the range ends there. */
interface Way {
  label: string;
  onPress: (() => void) | undefined;
}

/**
 * Less and more, joined to what they change: for something that nobody types, such as a year. In
 * the rail of a screen with room beside the page it stands upright, with more at the top.
 */
export function StepBetween({
  label,
  less,
  more,
  children,
}: {
  label: string;
  less: Way;
  more: Way;
  /** What it stands at. */
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: these are buttons, not the fields of a form
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 items-stretch rounded-control border-(length:--stroke) border-control-line bg-surface font-semibold text-ink beside:flex-col-reverse beside:self-stretch"
    >
      <End
        {...less}
        icon={Minus}
        className="rounded-l-tag border-r-(length:--stroke) beside:rounded-t-none beside:rounded-b-tag beside:border-t-(length:--stroke) beside:border-r-0"
      />
      <span className="flex items-center justify-center px-[5px] text-body tabular-nums beside:min-h-7 beside:text-small">
        {children}
      </span>
      <End
        {...more}
        icon={Plus}
        className="rounded-r-tag border-l-(length:--stroke) beside:rounded-t-tag beside:rounded-b-none beside:border-b-(length:--stroke) beside:border-l-0"
      />
    </div>
  );
}

const End = ({
  label,
  onPress,
  icon: Icon,
  className,
}: Way & { icon: LucideIcon; className: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={!onPress}
    onClick={onPress}
    className={cn(
      // An icon does not grow with the letters, and the row that this is in is a full one.
      'flex h-12 w-[48px] items-center justify-center border-control-line enabled:active:bg-ink enabled:active:text-ground disabled:border-dashed disabled:text-ink-muted beside:w-full',
      className,
    )}
  >
    <Icon aria-hidden className="size-6" />
  </button>
);
