import type { ReactNode } from 'react';

/**
 * What stands at the right of the map on a computer for as long as nothing else is open there. A
 * sheet is a panel of the same width at the same place, so it covers this one, and the map stays
 * still. Render it only where `useIsComputer` says so.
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
  return (
    <aside
      data-standing-panel
      aria-label={title}
      className="fixed inset-y-0 right-0 z-20 flex w-(--panel-width) flex-col border-l-(length:--stroke) border-rule bg-surface"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-3.5 pb-8 *:shrink-0">
        <header>
          <h2 className="text-title">{title}</h2>
          {subtitle && <p className="text-small text-ink-muted">{subtitle}</p>}
        </header>
        {children}
      </div>
      {foot && <div className="border-t-(length:--stroke) border-rule px-5 py-3">{foot}</div>}
    </aside>
  );
}
