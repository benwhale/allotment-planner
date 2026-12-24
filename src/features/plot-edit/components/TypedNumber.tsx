import { useState } from 'react';
import { Stepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';
import { endTyping } from '../edits';
import type { Plot } from '../model/shape';
import { fromTyped, toTyped, typedUnits } from '../model/typed';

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
  onChange: (value: number, isTyping: boolean) => void;
  stacked?: boolean;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  const change = (next: number, isTyping: boolean) => {
    setTyped(isTyping ? next : null);
    onChange(next, isTyping);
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
        onChange={(next) => change(next, true)}
        onCommit={(next) => change(next, false)}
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
  onChange,
}: {
  label: string;
  cm: number;
  plot: Plot;
  unit: LengthUnit;
  onChange: (cm: number, isTyping: boolean) => void;
}) {
  const { label: unitLabel, step } = typedUnits[unit];
  const toCm = (value: number) => fromTyped(value, unit, Math.max(plot.w, plot.h));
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
      onChange={(value, isTyping) => onChange(toCm(value), isTyping)}
    />
  );
}
