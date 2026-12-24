import { useSetting } from '@/db';
import { SavedStepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';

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
  onSave,
}: {
  label: string;
  cm: number;
  onSave: (cm: number) => void;
}) {
  const unit = useSetting('lengthUnit') ?? 'm';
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
