import { useEffect, useId, useRef } from 'react';
import { cn } from './cn';

/** One choice out of a few. Radio buttons underneath, so arrow keys and screen readers work. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  showLabel,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  showLabel?: boolean;
}) {
  const name = useId();
  const track = useRef<HTMLDivElement>(null);
  const chosen = useRef<HTMLLabelElement>(null);

  // With more choices than fit, the row scrolls. The chosen one must be in view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another one is chosen
  useEffect(() => {
    if (!track.current || !chosen.current) return;
    const { offsetLeft: left, offsetWidth: width } = chosen.current;
    const { scrollLeft, clientWidth } = track.current;
    if (left < scrollLeft || left + width > scrollLeft + clientWidth) {
      track.current.scrollLeft = left - (clientWidth - width) / 2;
    }
  }, [value]);

  return (
    <fieldset className="min-w-0">
      <legend className={showLabel ? 'mb-1 text-small font-semibold' : 'sr-only'}>{label}</legend>
      <div
        ref={track}
        className="relative flex gap-1 overflow-x-auto rounded-control border-(length:--stroke) border-control-line bg-parchment p-1 [scrollbar-width:none]"
      >
        {options.map((o) => (
          <label
            key={o.value}
            ref={o.value === value ? chosen : undefined}
            className={cn(
              'relative flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-tag px-2 text-small font-semibold whitespace-nowrap',
              'has-focus-visible:outline-3 has-focus-visible:outline-water',
              o.value === value ? 'bg-leaf text-on-leaf' : 'text-ink',
            )}
          >
            <input
              type="radio"
              className="absolute inset-0 cursor-pointer opacity-0"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
