import type { ReactNode } from 'react';
import { cn } from './cn';

const shares = {
  even: 'computer:grid-cols-2',
  /** The second is what the page is about, such as the months of a year. */
  second: 'computer:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]',
};
const column = 'contents computer:flex computer:min-w-0 computer:flex-col computer:gap-y-[inherit]';
/**
 * It scrolls by itself when it is higher than the window, clear of the foot of the page. The room
 * round it is for the focus.
 */
const staying =
  'computer:sticky computer:top-0 computer:-mx-4 computer:-mt-1.5 computer:pt-1.5 computer:*:shrink-0 computer:max-h-[calc(100dvh-var(--strip))] computer:overflow-y-auto computer:px-4 computer:pb-4';

/**
 * Two parts of a page side by side on a computer. On any other screen they are not there at all:
 * what is in them stands in the page as if it were written there, one after the other.
 * The page has to be a `<Screen wide>`.
 */
export function Split({
  first,
  second,
  share = 'even',
  stays,
}: {
  first: ReactNode;
  second: ReactNode;
  share?: keyof typeof shares;
  /** The part that stays in sight while the other one is read. */
  stays?: 'first' | 'second';
}) {
  return (
    <div
      className={cn(
        'contents computer:grid computer:items-start computer:gap-x-10 computer:gap-y-[inherit]',
        shares[share],
      )}
    >
      <div className={cn(column, stays === 'first' && staying)}>{first}</div>
      <div className={cn(column, stays === 'second' && staying)}>{second}</div>
    </div>
  );
}

/** Parts of a page that are all alike, in two columns on a computer. */
export const Pairs = ({ children }: { children: ReactNode }) => (
  <div className="contents computer:grid computer:grid-cols-2 computer:items-start computer:gap-x-10 computer:gap-y-[inherit]">
    {children}
  </div>
);
