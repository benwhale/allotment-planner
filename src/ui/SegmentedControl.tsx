import { type ReactNode, useEffect, useId, useRef } from 'react';
import { cn } from './cn';

/**
 * One choice out of a few, as a strip of joined blocks that share their outlines. The chosen one
 * is ink reversed to white. Radio buttons underneath, so arrow keys and screen readers work.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  showLabel,
}: {
  label: string;
  /** Undefined while nothing is chosen. */
  value: T | undefined;
  options: readonly {
    value: T;
    label: string;
    /** A small drawing over the word, where it says more: a drop that is half full. */
    mark?: ReactNode;
  }[];
  onChange: (value: T) => void;
  showLabel?: boolean;
}) {
  const name = useId();
  const track = useRef<HTMLDivElement>(null);
  const chosen = useRef<HTMLLabelElement>(null);

  // With more choices than fit, the row scrolls. The chosen one goes to the middle, which brings the
  // next ones on either side into reach. On a computer, where a mouse can't scroll sideways, they go
  // on in another row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another one is chosen
  useEffect(() => {
    if (!track.current || !chosen.current) return;
    const { offsetLeft: left, offsetWidth: width } = chosen.current;
    track.current.scrollLeft = left - (track.current.clientWidth - width) / 2;
  }, [value]);

  return (
    <fieldset className="min-w-0">
      <legend className={showLabel ? 'mb-1 text-small font-semibold' : 'sr-only'}>{label}</legend>
      {/* The padding is room for the focus ring, which the scroller would cut off. */}
      <div
        ref={track}
        className="relative -m-1 flex overflow-x-auto p-1 [scrollbar-width:none] computer:flex-wrap computer:gap-y-1.5"
      >
        {options.map((o) => (
          <label
            key={o.value}
            ref={o.value === value ? chosen : undefined}
            className={cn(
              'relative flex min-h-12 flex-1 cursor-pointer flex-col items-center justify-center border-(length:--stroke) border-control-line px-3 text-small font-semibold whitespace-nowrap',
              // As wide as a word, and with the padding never less than 48 px, for a single figure.
              'before:h-0 before:w-6',
              o.mark !== undefined && 'gap-1 py-2',
              'not-first:-ml-(--stroke) first:rounded-l-control last:rounded-r-control',
              'has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-water',
              o.value === value
                ? 'bg-ink text-ground'
                : 'bg-surface text-ink hover:bg-wash active:bg-wash',
            )}
          >
            <input
              type="radio"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.mark}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
