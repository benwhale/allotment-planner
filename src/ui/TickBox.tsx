import { Check } from 'lucide-react';
import { cn } from './cn';

/** The square itself: 28 px and empty. Ticked, it is solid green with a white tick. */
export const tickSquare =
  'flex size-7 shrink-0 items-center justify-center rounded-tag border-(length:--stroke) border-control-line bg-surface text-on-leaf';

/** The tick, heavier than the stock one. Whoever shows the square decides when it is seen. */
export function Tick() {
  return <Check aria-hidden className="size-5" strokeWidth={3.5} />;
}

/**
 * Marks a job done: a tick box in a 48 px target. It leads its row and is empty until ticked.
 * A stamp never leads a row and is never empty, so the two squares are not confused.
 */
export function TickBox({
  label,
  checked,
  onChange,
  disabled,
}: {
  /** Read aloud: "Done: sow broad beans". */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    // Pulled out by the room round the square, so that the square lines up with the row's edge.
    <label className="relative -ml-2.5 flex size-12 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
      />
      <span
        className={cn(
          tickSquare,
          'peer-checked:border-leaf peer-checked:bg-leaf',
          'peer-disabled:border-dashed peer-disabled:border-control-line peer-disabled:bg-surface peer-disabled:text-ink',
          'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-water',
          '*:invisible peer-checked:*:visible',
        )}
      >
        <Tick />
      </span>
    </label>
  );
}
