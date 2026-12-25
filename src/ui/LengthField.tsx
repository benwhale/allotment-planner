import { SavedStepper } from './Fields';
import type { LengthUnit } from './format';

const scales: Record<LengthUnit, { cm: number; step: number; decimals: number }> = {
  m: { cm: 100, step: 0.5, decimals: 2 },
  cm: { cm: 1, step: 50, decimals: 0 },
  // As exact as the whole centimetres that it is stored in.
  ft: { cm: 30.48, step: 1, decimals: 1 },
};

const MOST_CM = 2000;

/** A size of several metres, in the unit the user has chosen. */
export function LengthField({
  label,
  cm,
  unit,
  onSave,
}: {
  label: string;
  cm: number;
  unit: LengthUnit;
  onSave: (cm: number) => void;
}) {
  const scale = scales[unit];
  return (
    <SavedStepper
      label={label}
      unit={unit}
      value={cm / scale.cm}
      decimals={scale.decimals}
      min={scale.step}
      max={Math.floor(MOST_CM / scale.cm)}
      step={scale.step}
      onSave={(next) => onSave(Math.round(next * scale.cm))}
    />
  );
}
