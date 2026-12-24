import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

/** Quiet states are outlined. The two that ask for action are solid: yellow is soon, red is today. */
export type StampTone = 'quiet' | 'water' | 'soon' | 'today';

const squares: Record<StampTone, string> = {
  quiet: 'bg-surface text-ink',
  water: 'bg-surface text-water',
  soon: 'bg-caution text-on-caution',
  today: 'bg-alert text-on-alert',
};

/**
 * A state in a word, with its mark: "Water today", "Firm", "Test first". The mark sits in a small
 * square and the word stands beside it in ink, never inside a fill, so a state cannot be taken
 * for a button. The square is the one on a bed's plate on the map. Not pressable.
 */
export function Stamp({
  tone = 'quiet',
  icon: Icon,
  mark,
  detail,
  inColumn,
  children,
}: {
  tone?: StampTone;
  icon?: LucideIcon;
  /** A drawing of our own in place of an icon, such as the drop that empties. About 16 px. */
  mark?: ReactNode;
  /** Said after the word, in plain weight: "about 18 litres". */
  detail?: ReactNode;
  /** At the end of a list's rows: one width for all, so that the squares stand in a column. */
  inColumn?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-start gap-2 text-small text-ink',
        inColumn && 'w-31 shrink-0',
      )}
    >
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center border-(length:--stroke) border-rule',
          squares[tone],
        )}
      >
        {Icon ? <Icon aria-hidden className="size-4" /> : mark}
      </span>
      {/* The first line stands level with the square, however many follow it. */}
      <span className="py-[1.5px]">
        <span className="font-semibold whitespace-nowrap">{children}</span>
        {detail && <> {detail}</>}
      </span>
    </span>
  );
}
