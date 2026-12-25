import { useState } from 'react';
import { Stepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';
import { endTyping } from '../edits';
import type { Plot } from '../model/shape';
import { fromTyped, toCm, toTyped, typedUnits } from '../model/typed';

/** How a number came into its field. */
interface Entry {
  /** It is not typed to its end yet. */
  isTyping: boolean;
  /** By typing, and not a step at a time. */
  isTyped: boolean;
}

/**
 * A stepper whose number stays as it is typed until typing ends, even while what comes of it is
 * something else: a bed is never 0 cm wide, but 0.5 starts with a nought.
 */
export function TypedNumber({
  label,
  unit,
  step,
  value,
  min,
  onChange,
  stacked,
}: {
  label: string;
  unit: string;
  step: number;
  value: number;
  min?: number;
  onChange: (value: number, entry: Entry) => void;
  stacked?: boolean;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  const change = (next: number, entry: Entry) => {
    setTyped(entry.isTyping ? next : null);
    onChange(next, entry);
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
        setTyped(null);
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
        onChange={(next, isTyped) => change(next, { isTyping: true, isTyped })}
        onCommit={(next, isTyped) => change(next, { isTyping: false, isTyped })}
      />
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
  onChange: (cm: number, isTyping: boolean) => void;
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
      onChange={(value, { isTyping, isTyped }) =>
        onChange(isTyped ? fromTyped(value, unit, longestCm) : toCm(value, unit), isTyping)
      }
    />
  );
}
