/**
 * Lengths, sizes and counts in plain UK English (docs/02-design.md §5.4). Dates and reasons are
 * worded by `domain/reasons`.
 */
import { areaM2, unrotatedBounds } from '../domain/geometry';
import type { Settings, Shape } from '../domain/types';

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

/** The size of a shape before it was turned: "1.2 × 3 m", or "1.8 m across" for a circle. */
export function formatSize(shape: Shape, unit: LengthUnit = 'm'): string {
  if (shape.type === 'circle') return `${formatLength(shape.r * 2, unit)} across`;
  const { w, h } = unrotatedBounds(shape);
  if (unit === 'm') return `${number(w / 100, 2)} × ${number(h / 100, 2)} m`;
  if (unit === 'cm') return `${number(w, 0)} × ${number(h, 0)} cm`;
  return `${formatLength(w, unit)} × ${formatLength(h, unit)}`;
}

export function formatArea(shape: Shape): string {
  return `${number(areaM2(shape), 1)} m²`;
}

/** "3 days", "1 day". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${number(count, 0)} ${count === 1 ? one : many}`;
}

/** How long ago a moment was: "just now", "5 hours ago", "3 days ago". */
export function formatAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'hour')} ago`;
  return `${plural(Math.floor(hours / 24), 'day')} ago`;
}
