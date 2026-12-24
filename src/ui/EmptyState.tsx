import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** An empty screen still does a job: say what will be here and offer the next step. */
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
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-leaf-soft text-leaf">
        <Icon aria-hidden className="size-8" />
      </span>
      <h2 className="text-heading">{title}</h2>
      {children && <div className="max-w-sm text-ink-muted">{children}</div>}
      {action}
    </div>
  );
}

/** Holds the place of content that is still loading. */
export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col gap-3 py-2">
      <span className="sr-only">{label}</span>
      <span className="h-20 animate-pulse rounded-card bg-line opacity-60" />
      <span className="h-20 animate-pulse rounded-card bg-line opacity-40" />
    </div>
  );
}
