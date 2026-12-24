import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn';

/**
 * Something to know: "Frost tonight". An urgent one is a solid red block from edge to edge of the
 * screen, so keep it for what cannot wait until tomorrow. Any other is a section with an icon.
 */
export function Notice({
  icon: Icon,
  title,
  urgent,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  urgent?: boolean;
  /** What it means for the user and what to do, in whole sentences. */
  children: ReactNode;
  /** A block. In an urgent notice it is a white one: `variant="secondary"`. */
  action?: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex gap-3',
        urgent
          ? '-mx-4 bg-alert px-4 py-4 text-on-alert **:focus-visible:outline-on-alert'
          : 'border-t-(length:--stroke) border-rule pt-3',
      )}
    >
      <Icon aria-hidden className="mt-1 size-6 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <h2 className="text-heading">{title}</h2>
        <div>{children}</div>
        {action}
      </div>
    </section>
  );
}
