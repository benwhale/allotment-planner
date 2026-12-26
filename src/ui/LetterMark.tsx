import { TriangleAlert } from 'lucide-react';
import { cn } from './cn';

/**
 * A letter in a square, such as that of a plant family in a table. A main one has a block of its
 * colour beside the letter, and a lesser one has the letter alone. One that needs a look ends in
 * the sign for it. It is for the eye alone, so the row it stands in says the same in words.
 */
export function LetterMark({
  letter,
  fill,
  flag,
}: {
  letter: string;
  /** A colour of the map, such as `var(--rot-legume)`. */
  fill?: string | undefined;
  /** Yellow is worth a look, and red is serious. */
  flag?: 'soon' | 'today' | undefined;
}) {
  return (
    <span
      aria-hidden
      className="inline-flex h-6 shrink-0 items-stretch border-(length:--stroke) border-rule bg-surface font-bold text-ink text-label"
    >
      {fill && (
        <span className="w-2 border-r-(length:--stroke) border-rule" style={{ background: fill }} />
      )}
      <span className="flex min-w-4 items-center justify-center px-0.5">{letter}</span>
      {flag && (
        <span
          className={cn(
            'flex items-center border-l-(length:--stroke) border-rule',
            flag === 'today' ? 'bg-alert text-on-alert' : 'bg-caution text-on-caution',
          )}
        >
          <TriangleAlert className="size-3" />
        </span>
      )}
    </span>
  );
}
