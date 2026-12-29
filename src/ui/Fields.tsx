import { NumberField } from '@base-ui/react/number-field';
import { Switch as BaseSwitch } from '@base-ui/react/switch';
import { ChevronDown, Minus, Plus, Search, X } from 'lucide-react';
import { type ComponentProps, type ReactNode, useId, useRef, useState } from 'react';
import { cn } from './cn';
import { Tick, tickSquare } from './TickBox';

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
        <p id={`${id}-note`} className="text-small text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-note`} role="alert" className="text-small font-semibold text-alert">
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

/** Room for a few sentences. */
export function LongTextField({
  label,
  hint,
  error,
  rows = 4,
  className,
  ...props
}: FieldProps & Omit<ComponentProps<'textarea'>, 'id'>) {
  const id = useId();
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        rows={rows}
        className={cn(box, 'py-2', error && 'border-alert', className)}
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
          className="pointer-events-none absolute top-1/2 right-3 size-6 -translate-y-1/2"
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
      <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-6" />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(box, 'px-12 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute top-0 right-0 flex size-12 items-center justify-center rounded-control"
        >
          <X aria-hidden className="size-6" />
        </button>
      )}
    </div>
  );
}

/** How a number came into its field: typed, by a step more or less, or back after it was emptied. */
export type NumberEntry = 'typed' | 'stepped' | 'back';

/**
 * A number with large minus and plus buttons. It can be typed as well. For one that is in the user's
 * records, use `SavedStepper`.
 */
export function Stepper({
  label,
  value,
  onChange,
  onCommit,
  min,
  max,
  step = 1,
  unit,
  stacked,
}: {
  label: string;
  value: number;
  /**
   * At every step on the way, and for every figure that is typed. `entry` tells one from the other,
   * for a number that can mean something else when it is typed.
   */
  onChange: (value: number, entry: NumberEntry) => void;
  /** When typing ends or a button is let go, for a number that is saved. */
  onCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** The label above, and the cells as wide as the column, so that two stand side by side. */
  stacked?: boolean;
}) {
  const id = useId();
  /** The number from before the typing began, to go back to when the field is left empty. */
  const earlier = useRef<number | null>(null);
  /** How the last change came that has not counted yet. */
  const entry = useRef<NumberEntry>('back');
  /** What the press that is going on began with, and how many steps it has made. */
  const press = useRef({ value, entry: entry.current, steps: 0 });
  const isScroll = useRef(false);
  // Three joined cells: less, the number, more. The cells at the ends press like any block. At the
  // end of the range a cell is dashed off from the number, as a block that cannot be pressed is.
  const button =
    'flex size-12 shrink-0 items-center justify-center border-control-line text-ink enabled:active:bg-ink enabled:active:text-ground disabled:border-dashed disabled:text-ink-muted';
  return (
    <NumberField.Root
      id={id}
      value={value}
      min={min}
      max={max}
      step={step}
      locale="en-GB"
      onValueChange={(next, { reason }) => {
        earlier.current ??= value;
        press.current.steps++;
        const isTyped = reason === 'input-change' || reason === 'input-paste';
        if (next === null) entry.current = 'back';
        // Leaving the field may tidy up the number, whichever way it came there.
        else if (reason !== 'input-blur') entry.current = isTyped ? 'typed' : 'stepped';
        // "1.2" is rubbed out by way of "1", which must not be what an empty field stands for.
        onChange(next ?? earlier.current, entry.current);
      }}
      onValueCommitted={(next) => {
        const began = press.current;
        // It made its one step before anybody could know that the finger was there to scroll. Whoever
        // held it for longer meant it.
        if (isScroll.current && began.steps === 1) {
          onChange(began.value, began.entry);
          onCommit?.(began.value);
        } else if (next !== null) onCommit?.(next);
        else if (earlier.current !== null) onChange(earlier.current, 'back');
        earlier.current = null;
        entry.current = 'back';
      }}
      className={
        stacked
          ? 'flex min-w-0 flex-col gap-1'
          : 'flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1'
      }
    >
      {/* Side by side for as long as the label has room for a few words, and then one over the other. */}
      <label
        htmlFor={id}
        className={cn('font-semibold', stacked ? 'text-small' : 'flex-[1_1_8rem]')}
      >
        {label}
        {unit && <span className="font-normal text-ink-muted"> ({unit})</span>}
      </label>
      <NumberField.Group
        onPointerDownCapture={() => {
          press.current = { value, entry: entry.current, steps: 0 };
        }}
        // A finger that scrolls the page from a button never comes up for it. Without this the press
        // would last until the next finger does, anywhere, and count then.
        onPointerCancel={({ target, pointerId, pointerType }) => {
          const end = { bubbles: true, pointerId, pointerType };
          isScroll.current = true;
          target.dispatchEvent(new PointerEvent('pointerup', end));
          isScroll.current = false;
        }}
        className="flex items-center rounded-control border-(length:--stroke) border-control-line bg-surface"
      >
        <NumberField.Decrement
          className={cn(button, 'rounded-l-tag border-r-(length:--stroke)')}
          aria-label={`Less: ${label}`}
        >
          <Minus aria-hidden className="size-6" />
        </NumberField.Decrement>
        <NumberField.Input
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          enterKeyHint="done"
          className={cn(
            'h-12 bg-transparent text-center text-body font-semibold',
            stacked ? 'min-w-0 flex-1' : 'w-14',
          )}
        />
        <NumberField.Increment
          className={cn(button, 'rounded-r-tag border-l-(length:--stroke)')}
          aria-label={`More: ${label}`}
        >
          <Plus aria-hidden className="size-6" />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

/**
 * An on or off setting, as a tick box that leads its row. The whole row is the target. It is still
 * a switch to a screen reader.
 */
export function SwitchRow({
  label,
  detail,
  aside,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail?: ReactNode;
  /** At the end of the row: a stamp. It is part of the target, so it must not be a control. */
  aside?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const notes = [detail && `${id}-note`, aside && `${id}-aside`].filter(Boolean);
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is the control
    <label className="flex min-h-14 items-center gap-3 py-2">
      <BaseSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-labelledby={id}
        aria-describedby={notes.join(' ') || undefined}
        className={cn(
          tickSquare,
          'data-checked:border-leaf data-checked:bg-leaf',
          'data-disabled:border-dashed data-disabled:border-control-line data-disabled:bg-surface data-disabled:text-ink',
        )}
      >
        <BaseSwitch.Thumb className="data-unchecked:invisible">
          <Tick />
        </BaseSwitch.Thumb>
      </BaseSwitch.Root>
      <span className="min-w-0 flex-1">
        <span id={id} className={cn('block font-semibold', disabled && 'text-ink-muted')}>
          {label}
        </span>
        {detail && (
          <span id={`${id}-note`} className="block text-small text-ink-muted">
            {detail}
          </span>
        )}
      </span>
      {aside && <span id={`${id}-aside`}>{aside}</span>}
    </label>
  );
}

/**
 * A stepper for a number in the user's records, saved each time a button is let go or the typing
 * ends. A step shows at once, while those before it are still being saved. Otherwise the number is
 * the one in the records, so it follows an undo.
 */
export function SavedStepper({
  value,
  decimals = 0,
  onSave,
  ...props
}: Omit<ComponentProps<typeof Stepper>, 'onChange' | 'onCommit'> & {
  /** How exact it is saved. */
  decimals?: number;
  onSave: (value: number) => void;
}) {
  const saved = rounded(value, decimals);
  const [held, setHeld] = useState<number | null>(null);
  const [saving, setSaving] = useState<readonly number[]>([]);
  const latest = saving.at(-1) ?? saved;

  const [known, setKnown] = useState(saved);
  if (saved !== known) {
    setKnown(saved);
    // One of its own has arrived, and those after it are still to come. Anything else is news.
    const arrived = saving.lastIndexOf(saved);
    setSaving(arrived < 0 ? [] : saving.slice(arrived + 1));
    if (arrived < 0) setHeld(null);
  }

  return (
    <Stepper
      {...props}
      value={held ?? latest}
      onChange={setHeld}
      onCommit={(next) => {
        const exact = rounded(next, decimals);
        setHeld(null);
        if (exact !== latest) setSaving([...saving, exact]);
        // Typing the same number can be news too: so far it may have been the app's own estimate.
        onSave(exact);
      }}
    />
  );
}

const rounded = (value: number, decimals: number) => Number(value.toFixed(decimals));
