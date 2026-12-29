import type { LucideIcon } from 'lucide-react';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';
import { type Swipe, Swipeable } from './Swipeable';

/**
 * A group on a screen. It starts under an ink rule with its heading, and has no box, no fill and
 * no shadow: ruled, not boxed.
 */
export function Card({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode;
  /** Sits opposite the title: a count, a stamp or a small button. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('border-t-(length:--stroke) border-rule pt-3', className)}>
      {(title || aside) && (
        <header className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="flex-[1_1_8rem] text-heading">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

/**
 * A list of rows with a line between them. `isLong` is for one with dozens of rows on a
 * `<Screen wide>`: they stand in two columns on a computer, and are read across.
 */
export function List({
  children,
  label,
  isLong = false,
}: {
  children: ReactNode;
  label?: string;
  isLong?: boolean;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        'divide-y divide-line',
        isLong && // Neither of the last two has a line under it.
          'computer:grid computer:grid-cols-2 computer:gap-x-10 computer:[&>:nth-last-child(2):nth-child(odd)]:border-b-0',
      )}
    >
      {children}
    </ul>
  );
}

export interface ListRowProps {
  title: ReactNode;
  detail?: ReactNode;
  icon?: LucideIcon;
  /** Leads the row in place of an icon, and is part of its target: a crop's tile. */
  picture?: ReactNode;
  /** Leads the row and stays outside its target: the tick box of a job. */
  lead?: ReactNode;
  /**
   * At the end of the row: a figure or a stamp. In a row that can be pressed it takes the place of
   * the arrow and is part of the target, so it must not be a control.
   */
  aside?: ReactNode;
  /**
   * A control of its own at the end of the row, outside the row's target: the plus that puts a crop
   * on a list. It takes the place of the arrow.
   */
  action?: ReactNode;
  onSelect?: () => void;
  /** Shortcuts for a thumb. Whatever they do needs a button as well. */
  swipe?: Swipe;
}

/** At least 56 px tall. The whole row is the target when it can be tapped. */
export function ListRow({
  title,
  detail,
  icon: Icon,
  picture,
  lead,
  aside,
  action,
  onSelect,
  swipe,
}: ListRowProps) {
  const body = (
    <>
      {Icon && <Icon aria-hidden className="size-6 shrink-0" />}
      {picture && <span className="shrink-0">{picture}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-small text-ink-muted">{detail}</span>}
      </span>
    </>
  );
  const row = (
    <>
      {lead}
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left hover:bg-wash active:bg-wash"
        >
          {body}
          {/* `false` is what `isDry && <Stamp … />` leaves behind. */}
          {aside != null && aside !== false
            ? aside
            : !action && <ChevronRight aria-hidden className="size-5 shrink-0" />}
        </button>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-3 py-2">{body}</div>
          {aside}
        </>
      )}
      {action}
    </>
  );
  if (swipe) {
    return (
      <li>
        <Swipeable {...swipe}>{row}</Swipeable>
      </li>
    );
  }
  return <li className="flex min-h-14 items-center gap-3">{row}</li>;
}
