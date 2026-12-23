import { NumberField } from '@base-ui/react/number-field';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { ChevronDown, Minus, Plus, Search, X } from 'lucide-react';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from './cn';

const box =
  'min-h-12 w-full rounded-control border-(length:--stroke) border-control-line bg-surface px-3 text-body text-ink placeholder:text-ink-muted';

function Labelled({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-small font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-note`} className="text-label text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} role="alert" className="text-label font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
}

/** A line of text, or a date with `type="date"` (the phone's own picker). */
export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: FieldProps & Omit<ComponentProps<'input'>, 'id'>) {
  const id = useId();
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        className={cn(box, error && 'border-alert', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        {...props}
      />
    </Labelled>
  );
}

export function SelectField<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <Labelled id={id} label={label} hint={hint}>
      <div className="relative">
        <select
          id={id}
          className={cn(box, 'appearance-none pr-12')}
          value={value}
          aria-describedby={hint ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value as T)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-ink-muted"
        />
      </div>
    </Labelled>
  );
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-3.5 left-3 size-5 text-ink-muted"
      />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(box, 'px-11 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute top-0 right-0 flex size-12 items-center justify-center text-ink-muted"
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}

/** A number with large minus and plus buttons. It can be typed as well. */
export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const id = useId();
  const button =
    'flex size-12 shrink-0 items-center justify-center text-leaf disabled:text-ink-muted disabled:opacity-50';
  return (
    <NumberField.Root
      id={id}
      value={value}
      min={min}
      max={max}
      step={step}
      locale="en-GB"
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      className="flex min-h-12 items-center justify-between gap-3"
    >
      <label htmlFor={id} className="font-semibold">
        {label}
        {unit && <span className="font-normal text-ink-muted"> ({unit})</span>}
      </label>
      <NumberField.Group className="flex items-center rounded-control border-(length:--stroke) border-control-line bg-surface">
        <NumberField.Decrement className={button} aria-label={`Less: ${label}`}>
          <Minus aria-hidden className="size-5" />
        </NumberField.Decrement>
        <NumberField.Input className="h-12 w-14 bg-transparent text-center text-body font-semibold" />
        <NumberField.Increment className={button} aria-label={`More: ${label}`}>
          <Plus aria-hidden className="size-5" />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

/** An on or off setting. The whole row is the target. */
export function SwitchRow({
  label,
  detail,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
    <label className="flex min-h-14 items-center justify-between gap-4 py-2">
      <span>
        <span id={id} className="block font-semibold">
          {label}
        </span>
        {detail && (
          <span id={`${id}-note`} className="block text-small text-ink-muted">
            {detail}
          </span>
        )}
      </span>
      <BaseSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-labelledby={id}
        aria-describedby={detail ? `${id}-note` : undefined}
        className="flex h-8 w-14 shrink-0 items-center rounded-full border-2 border-control-line bg-surface p-0.5 transition-colors duration-150 data-checked:border-leaf data-checked:bg-leaf data-disabled:opacity-50"
      >
        <BaseSwitch.Thumb className="size-6 rounded-full bg-control-line transition-[translate,background-color] duration-150 data-checked:translate-x-6 data-checked:bg-on-leaf" />
      </BaseSwitch.Root>
    </label>
  );
}
