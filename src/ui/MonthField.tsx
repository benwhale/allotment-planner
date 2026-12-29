import { useId } from 'react';
import { MONTH_NAMES } from '../domain/reasons/format';
import { cn } from './cn';

/**
 * One month out of the year, for what needs no exact day. The months that suit have a bar along
 * their foot, like the bars of the year chart. Radio buttons underneath, so arrow keys and screen
 * readers work.
 */
export function MonthField({
  label,
  value,
  usual = [],
  usualLabel = 'usual time',
  onChange,
}: {
  label: string;
  /** From 1 to 12, or nothing yet. */
  value: number | null;
  /** The months to mark. */
  usual?: readonly number[];
  /** What the mark says: read aloud with the month, and explained under the field. */
  usualLabel?: string;
  onChange: (month: number) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-small font-semibold">{label}</legend>
      <div className="grid grid-cols-6 gap-2">
        {MONTH_NAMES.map((month, i) => {
          const isChosen = value === i + 1;
          const isUsual = usual.includes(i + 1);
          return (
            <label
              key={month}
              className={cn(
                'relative flex min-h-12 cursor-pointer items-center justify-center rounded-control border-(length:--stroke) border-control-line text-small font-semibold',
                'has-focus-visible:outline-3 has-focus-visible:outline-water',
                isChosen
                  ? 'bg-ink text-ground'
                  : 'bg-surface text-ink hover:bg-wash active:bg-wash',
              )}
            >
              <input
                type="radio"
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                name={name}
                aria-label={isUsual ? `${month}, ${usualLabel}` : month}
                checked={isChosen}
                onChange={() => onChange(i + 1)}
              />
              {month.slice(0, 3)}
              {isUsual && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-x-2 bottom-1 h-1.5',
                    isChosen ? 'bg-ground' : 'bg-leaf',
                  )}
                />
              )}
            </label>
          );
        })}
      </div>
      {usual.length > 0 && (
        <p aria-hidden className="mt-1 text-small">
          A bar marks the {usualLabel}.
        </p>
      )}
    </fieldset>
  );
}
