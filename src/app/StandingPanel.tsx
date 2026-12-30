import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const standingPlace =
  'fixed inset-y-0 right-0 w-(--panel-width) border-l-(length:--stroke) border-rule';

/**
 * Keeps the right side of the map free on a computer, whatever stands there: Today, what a mode has
 * to offer, or a sheet over either. The map is as wide with all of them, so it never moves for one.
 */
export const StandingColumn = () => (
  <div aria-hidden data-standing-column className={`${standingPlace} bg-surface`} />
);

/**
 * What stands in that column while no sheet is open there. Render one at a time, and only where
 * `useIsComputer` says so.
 */
export function StandingPanel({
  title,
  subtitle,
  foot,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  /** Always in sight below the rest. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  // At the end of the page: a mode's own is made in the middle of the map, which cuts things off.
  return createPortal(
    <aside
      data-standing-panel
      aria-label={title}
      className={`${standingPlace} z-20 flex flex-col bg-surface`}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3.5 pb-8 *:shrink-0">
        <header>
          <h2 className="text-title">{title}</h2>
          {subtitle && <p className="text-small text-ink-muted">{subtitle}</p>}
        </header>
        {children}
      </div>
      {foot && <div className="border-t-(length:--stroke) border-rule px-5 py-3">{foot}</div>}
    </aside>,
    document.body,
  );
}
