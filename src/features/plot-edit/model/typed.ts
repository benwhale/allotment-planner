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

export const toCm = (value: number, unit: LengthUnit): number =>
  Math.round(value * typedUnits[unit].cm);

/** Nothing that somebody measures in centimetres is shorter than this. */
const SHORTEST_CM = 10;

/**
 * What a typed number means. In a field for metres, a tape's 120 can only be centimetres when
 * nothing there is longer than `longestCm`, and so it is 1.2. A 5 is still 5 m, on however small a
 * plot.
 */
export function meantBy(typed: number, unit: LengthUnit, longestCm: number): number {
  const isTooLong = Math.abs(toCm(typed, unit)) > longestCm;
  const isCentimetres = unit === 'm' && isTooLong && Math.abs(typed) >= SHORTEST_CM;
  return isCentimetres ? typed / typedUnits.m.cm : typed;
}
