/** The last seasons of every bed that rotates, and which of them nothing is written down for. */
import { keptFor } from '@/domain/grow-list/beds';
import type { HistoryCrop } from '@/domain/rotation';
import type { Bed, ISODate, Tree } from '@/domain/types';
import type { BedRotation } from '@/services/rotation';
import { pastSeasons } from './remembered';

/** The longest that a family is better kept out of a bed is three years. */
const SEASONS_ASKED = 3;

export interface BedPast {
  bed: Bed;
  ctx: BedRotation['ctx'];
  /** The newest first. No crops means that nothing is written down. */
  seasons: { year: number; crops: HistoryCrop[] }[];
}

export interface Blank {
  bedId: string;
  year: number;
}

/** What is written down for a season. */
export const cropsIn = (rows: BedRotation['rows'], year: number): HistoryCrop[] =>
  rows.find((row) => row.year === year)?.groups.flatMap(({ crops }) => crops) ?? [];

export function pastOf({
  beds,
  trees,
  rotations,
  today,
}: {
  beds: readonly Bed[];
  trees: readonly Pick<Tree, 'x' | 'y'>[];
  rotations: ReadonlyMap<string, Pick<BedRotation, 'ctx' | 'rows'>>;
  today: ISODate;
}): BedPast[] {
  const years = pastSeasons(today).slice(0, SEASONS_ASKED);
  return beds.flatMap((bed) => {
    // Crops that stay, trees and seedlings take no part in a rotation, so there is nothing to ask.
    const kept = keptFor(bed, trees);
    const rotation = rotations.get(bed.id);
    if (!rotation || (kept !== 'any' && kept !== 'rest')) return [];
    const { ctx, rows } = rotation;
    return { bed, ctx, seasons: years.map((year) => ({ year, crops: cropsIn(rows, year) })) };
  });
}

/** Bed by bed, the newest season first. */
export const blanksOf = (past: readonly BedPast[]): Blank[] =>
  past.flatMap(({ bed, seasons }) =>
    seasons.filter(({ crops }) => crops.length === 0).map(({ year }) => ({ bedId: bed.id, year })),
  );

/**
 * The next one with nothing written down after this one. It does not start again at the first bed:
 * what was passed over there is what nobody remembers.
 */
export function blankAfter(past: readonly BedPast[], { bedId, year }: Blank): Blank | undefined {
  const order = past.findIndex(({ bed }) => bed.id === bedId);
  return blanksOf(past).find((blank) => {
    const at = past.findIndex(({ bed }) => bed.id === blank.bedId);
    return at > order || (at === order && blank.year < year);
  });
}
