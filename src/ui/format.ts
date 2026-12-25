/**
 * Lengths, sizes and counts in plain UK English (docs/02-design.md §5.4). Dates and reasons are
 * worded by `domain/reasons`.
 */
import { areaM2, isSideways, unrotatedBounds } from '../domain/geometry';
import type { Settings, Shape } from '../domain/types';

export { formatAgo, plural } from '../domain/reasons';

export type LengthUnit = Settings['lengthUnit'];

const number = (value: number, digits: number) =>
  value.toLocaleString('en-GB', { maximumFractionDigits: digits });

/** 340 → "3.4 m", "340 cm" or "11 ft 2 in". */
export function formatLength(cm: number, unit: LengthUnit = 'm'): string {
  if (unit === 'cm') return `${number(Math.round(cm), 0)} cm`;
  if (unit === 'm') return `${number(cm / 100, 2)} m`;
  const inches = Math.round(cm / 2.54);
  const [feet, rest] = [Math.trunc(inches / 12), Math.abs(inches % 12)];
  if (feet === 0) return `${inches} in`;
  return rest === 0 ? `${feet} ft` : `${feet} ft ${rest} in`;
}

/**
 * The size of a shape: "1.2 × 3 m", or "1.8 m across" for a circle. With `turn`, which is how far the
 * map is turned, it is across and then down as they are seen there. Without, it is as it was drawn.
 */
export function formatSize(shape: Shape, unit: LengthUnit = 'm', turn?: number): string {
  if (shape.type === 'circle') return `${formatLength(shape.r * 2, unit)} across`;
  const box = unrotatedBounds(shape);
  const isTurned = turn !== undefined && isSideways(shape, turn);
  const [w, h] = isTurned ? [box.h, box.w] : [box.w, box.h];
  if (unit === 'm') return `${number(w / 100, 2)} × ${number(h / 100, 2)} m`;
  if (unit === 'cm') return `${number(w, 0)} × ${number(h, 0)} cm`;
  return `${formatLength(w, unit)} × ${formatLength(h, unit)}`;
}

export function formatArea(shape: Shape): string {
  return `${number(areaM2(shape), 1)} m²`;
}
