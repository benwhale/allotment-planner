import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../ui/cn';

const place = 'fixed inset-y-0 right-0 w-(--panel-width) border-l-(length:--stroke) border-rule';

/**
 * Keeps the right side of the map free on a computer, whatever stands there: Today, what a mode has
 * to offer, or a sheet over either. The map is as wide with all of them, so it never moves for one.
 */
export const StandingColumn = () => (
  <div aria-hidden data-standing-column className={`${place} bg-surface`} />
);

/**
 * What stands in that column while no sheet is open there. Render one at a time, and only where
 * `useIsComputer` says so.
 */
export function StandingPanel({
  title,
  subtitle,
  lead,
  aside,
  foot,
  isPage = false,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  /** Controls before and after the title. */
  lead?: ReactNode;
  aside?: ReactNode;
  /** It has an address of its own and covers what always stands there, as a sheet does. */
  isPage?: boolean;
  /** Always in sight below the rest. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  // At the end of the page: a mode's own is made in the middle of the map, which cuts things off.
  return createPortal(
    <aside
      data-standing-panel={isPage ? undefined : ''}
      data-panel-page={isPage ? '' : undefined}
      aria-label={title}
      className={`${place} z-20 flex flex-col bg-surface`}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3.5 pb-8 *:shrink-0">
        <header className="flex gap-2">
          {lead}
          <div className={cn('min-w-0 flex-1', lead !== undefined && 'pt-1.5')}>
            {/* It can have the focus for `useTitleFocus`. */}
            <h2 tabIndex={isPage ? -1 : undefined} className="text-title outline-none">
              {title}
            </h2>
            {subtitle && <p className="text-small text-ink-muted">{subtitle}</p>}
          </div>
          {aside}
        </header>
        {children}
      </div>
      {foot && <div className="border-t-(length:--stroke) border-rule px-5 py-3">{foot}</div>}
    </aside>,
    document.body,
  );
}
