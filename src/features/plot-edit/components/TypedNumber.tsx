import { type ReactNode, useRef, useState } from 'react';
import { type NumberEntry, Stepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';
import { endTyping } from '../edits';
import type { Plot } from '../model/shape';
import { meantBy, toCm, toTyped, typedUnits } from '../model/typed';

/**
 * A stepper whose number stays as it is typed until typing ends, even while what comes of it is
 * something else: a bed is never 0 cm wide, but 0.5 starts with a nought, and 282 is 2.82 m.
 */
export function TypedNumber({
  label,
  unit,
  step,
  value,
  min,
  read = (typed) => typed,
  onChange,
  stacked,
}: {
  label: string;
  unit: string;
  step: number;
  value: number;
  min?: number;
  /** What a typed number means, where that can be something else than it says. */
  read?: (typed: number) => number;
  /**
   * `isTyping` while the number is not typed to its end, or a button is still held. Only then it
   * matters which of the two it is.
   */
  onChange: (value: number, isTyping: boolean, entry?: NumberEntry) => void;
  stacked?: boolean;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  /** What the last change came to, until it counts. The field only knows what it said itself. */
  const latest = useRef<number | null>(null);
  const change = (says: number, entry: NumberEntry) => {
    // A step goes on from what was typed. From 282 it leads to 282.1, and that means 2.92.
    const ahead = entry === 'stepped' && typed !== null ? typed - read(typed) : 0;
    latest.current = entry === 'typed' ? read(says) : Math.max(says - ahead, min ?? -Infinity);
    setTyped(entry === 'typed' ? says : null);
    onChange(latest.current, true, entry);
  };
  const end = () => {
    latest.current = null;
    setTyped(null);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears of the field losing the focus
    <div
      onBlurCapture={(e) => {
        // Another app has come in front, and the field still has the focus of the page. Whoever is
        // off to look up a number comes back to type the rest of it.
        if (document.activeElement === e.target) e.stopPropagation();
      }}
      onBlur={() => {
        // An emptied field takes its number back without a commit, but typing has ended there too.
        end();
        endTyping();
      }}
    >
      <Stepper
        label={label}
        unit={unit}
        step={step}
        min={min}
        stacked={stacked}
        value={typed ?? value}
        onChange={change}
        onCommit={(says) => {
          const next = latest.current ?? says;
          end();
          onChange(next, false);
        }}
      />
    </div>
  );
}

/** Numbers in two columns, or in one where the figures would have no room between their buttons. */
export function NumberGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[19.5rem]:grid-cols-2">{children}</div>
    </div>
  );
}

/** A length in the unit that the owner measures in, in one of two columns. */
export function LengthField({
  label,
  cm,
  plot,
  unit,
  longestCm = Math.max(plot.w, plot.h),
  onChange,
}: {
  label: string;
  cm: number;
  plot: Plot;
  unit: LengthUnit;
  /** A typed number of metres that comes to more than this was meant in centimetres. */
  longestCm?: number;
  onChange: (cm: number, isTyping: boolean, entry?: NumberEntry) => void;
}) {
  const { label: unitLabel, step } = typedUnits[unit];
  return (
    <TypedNumber
      stacked
      label={label}
      unit={unitLabel}
      step={step}
      value={toTyped(cm, unit)}
      // Below nought an iPhone brings up letters, because its number keys have no minus. Only what
      // stands off the plot has such a place.
      min={Math.min(0, toTyped(cm, unit))}
      read={(typed) => meantBy(typed, unit, longestCm)}
      onChange={(next, ...how) => onChange(toCm(next, unit), ...how)}
    />
  );
}
