import { useState } from 'react';
import { Stepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';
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
  onChange,
}: {
  label: string;
  unit: string;
  step: number;
  value: number;
  onChange: (value: number, isTyping: boolean) => void;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  const change = (next: number, isTyping: boolean) => {
    setTyped(isTyping ? next : null);
    onChange(next, isTyping);
  };
  return (
    <Stepper
      label={label}
      unit={unit}
      step={step}
      value={typed ?? value}
      onChange={(next) => change(next, true)}
      onCommit={(next) => change(next, false)}
    />
  );
}

/** A length in the unit that the owner measures in. */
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
      label={label}
      unit={unitLabel}
      step={step}
      value={toTyped(cm, unit)}
      onChange={(value, isTyping) => onChange(toCm(value), isTyping)}
    />
  );
}
