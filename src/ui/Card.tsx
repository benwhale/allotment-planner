import type { LucideIcon } from 'lucide-react';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

export function Card({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode;
  /** Sits opposite the title: a count, a badge or a small button. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-card border-(length:--stroke) border-line bg-surface p-4 shadow-card',
        className,
      )}
    >
      {(title || aside) && (
        <header className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-lead">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

/** A list of rows with hairlines between them. */
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="divide-y divide-line">
      {children}
    </ul>
  );
}

export interface ListRowProps {
  title: ReactNode;
  detail?: ReactNode;
  icon?: LucideIcon;
  /** Shown at the end of the row, outside its tap area. */
  aside?: ReactNode;
  onSelect?: () => void;
}

/** At least 56 px tall. The whole row is the target when it can be tapped. */
export function ListRow({ title, detail, icon: Icon, aside, onSelect }: ListRowProps) {
  const body = (
    <>
      {Icon && <Icon aria-hidden className="size-6 shrink-0 text-leaf" />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-small text-ink-muted">{detail}</span>}
      </span>
    </>
  );
  return (
    <li className="flex min-h-14 items-center gap-3">
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left"
        >
          {body}
          <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 py-2">{body}</div>
      )}
      {aside}
    </li>
  );
}
