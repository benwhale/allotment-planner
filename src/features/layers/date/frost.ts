/** What the frost bands of the strip say in words. */
import { monthOf } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import type { FrostBand } from '@/ui/MonthStrip';

/** What the bands say of a day in that year, or null when there is nothing to fear. */
export function frostWords(date: ISODate, bands: readonly FrostBand[]): string | null {
  const band = bands.find(({ window }) => window.from <= date && date <= window.to);
  if (!band) return null;
  if (band.risk === 'usual') return 'Frost is likely.';
  return monthOf(date) < 7 ? 'Frost may still come.' : 'Frost may come early.';
}
