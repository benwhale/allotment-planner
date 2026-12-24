/** Lengths as they are typed and stepped, in the unit that the owner measures in. */
import type { LengthUnit } from '@/ui/format';

export interface TypedUnit {
  /** After the name of a field. */
  label: string;
  cm: number;
  /** What one press adds. */
  step: number;
}

export const typedUnits: Record<LengthUnit, TypedUnit> = {
  m: { label: 'm', cm: 100, step: 0.1 },
  cm: { label: 'cm', cm: 1, step: 10 },
  ft: { label: 'ft', cm: 30.48, step: 0.5 },
};

export const toTyped = (cm: number, unit: LengthUnit): number =>
  Math.round((cm / typedUnits[unit].cm) * 100) / 100;

/**
 * What a typed number means in centimetres. Nothing on a plot is longer than the plot, so a tape's
 * 120 in a field for metres can only be centimetres.
 */
export function fromTyped(value: number, unit: LengthUnit, longestCm: number): number {
  const cm = Math.round(value * typedUnits[unit].cm);
  const isCentimetres = unit === 'm' && Math.abs(cm) > longestCm;
  return isCentimetres ? Math.round(value) : cm;
}
