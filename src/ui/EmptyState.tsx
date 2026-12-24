import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** An empty screen still does a job: one sentence on what will be here, and one block to start. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 py-8">
      <Icon aria-hidden className="size-8" />
      <h2 className="text-heading">{title}</h2>
      {children && <div className="max-w-sm">{children}</div>}
      {action}
    </div>
  );
}

/**
 * Holds the place of content that is still loading. Dashed, as everything not yet real is. It stays
 * out of sight at first, because for a short wait it would only flash.
 */
export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex animate-late flex-col gap-3 py-2">
      <span className="sr-only">{label}</span>
      <span className="h-14 border-(length:--stroke) border-dashed border-line" />
      <span className="h-14 border-(length:--stroke) border-dashed border-line" />
    </div>
  );
}
