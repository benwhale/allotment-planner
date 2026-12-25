import { useId } from 'react';
import { monthWords } from '@/domain/reasons';
import { Chip } from '@/ui/Chip';
import { MONTHS } from '../model/months';

/** The months of a year, each to tap on or off, as they are printed on the back of a packet. */
export function MonthsField({
  label,
  months,
  hint,
  error,
  onChange,
}: {
  label: string;
  /** From 1 to 12. */
  months: readonly number[];
  hint?: string | undefined;
  error?: string | undefined;
  onChange: (months: number[]) => void;
}) {
  const id = useId();
  const toggle = (month: number) =>
    onChange(
      months.includes(month)
        ? months.filter((m) => m !== month)
        : [...months, month].sort((a, b) => a - b),
    );
  return (
    <fieldset
      aria-describedby={error || hint ? id : undefined}
      className="flex min-w-0 flex-col gap-1"
    >
      <legend className="float-left flex w-full items-baseline justify-between gap-3 text-small">
        <span className="font-semibold">{label}</span>
        {months.length > 0 && <span className="text-right">{monthWords(months)}</span>}
      </legend>
      <div className="grid grid-cols-6 gap-2">
        {MONTHS.map((name, i) => (
          <Chip
            key={name}
            aria-label={name}
            selected={months.includes(i + 1)}
            className="w-full justify-center px-0"
            onClick={() => toggle(i + 1)}
          >
            {name.slice(0, 3)}
          </Chip>
        ))}
      </div>
      {error ? (
        <p id={id} role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={id} className="text-small">
            {hint}
          </p>
        )
      )}
    </fieldset>
  );
}
