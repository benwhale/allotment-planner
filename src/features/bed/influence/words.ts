import type { RootZone } from '@/domain/influences';
import { formatLength, type LengthUnit } from '@/ui/format';

const list = new Intl.ListFormat('en-GB');

/** 'Drinks from Fruit bed, Bed 1 and 2 more beds.' Most affected first. */
export function drinksFrom(names: readonly string[]): string {
  // The line round its roots on the map can still cross a bed.
  if (names.length === 0) return 'Takes next to no water from your beds.';
  const shown = names.length > 3 ? names.slice(0, 2) : names;
  const more = names.length - shown.length;
  return `Drinks from ${list.format(more > 0 ? [...shown, `${more} more beds`] : shown)}.`;
}

/** 'about 15%', to the nearest 5 because it is an estimate, as the bed's own sheet says it. */
export function aboutShare(sharePct: number): string {
  const about = Math.round(sharePct / 5) * 5;
  return about > 0 ? `about ${about}%` : 'less than 5%';
}

/** 'The roots reach about 5 m from the trunk.' */
export function reachWords({ kind, shape, spreadCm }: RootZone, unit: LengthUnit): string {
  const canopyCm = shape.type === 'circle' ? shape.r : 0;
  const reachCm = Math.round((canopyCm + spreadCm) / 50) * 50;
  const from = kind === 'tree' ? 'the trunk' : 'the hedge on each side';
  return `The roots reach about ${formatLength(reachCm, unit)} from ${from}.`;
}
