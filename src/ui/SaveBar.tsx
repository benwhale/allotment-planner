import type { ReactNode } from 'react';

/**
 * Keeps the button that finishes a form in sight at the foot of the sheet. A sticky block stops at
 * the padding of what it scrolls in, so it reaches down over that, to the edge of the screen.
 */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[calc(-2rem-env(safe-area-inset-bottom))] z-10 -mr-[calc(1rem+var(--safe-right))] -mb-[calc(2rem+env(safe-area-inset-bottom))] -ml-4 border-t-(length:--stroke) border-rule bg-surface pt-3 pr-[calc(1rem+var(--safe-right))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] pl-4">
      {children}
    </div>
  );
}
