/** A draft that nobody has used yet, as it stands in the beds: whatever suggests a crop goes by it. */
import { yearOf } from '../dates';
import { plantedItems } from '../grow-list';
import { countsAs } from '../rotation';
import type { Bed } from '../types';
import { rowsOf } from './accept';
import type { DraftInput } from './board';
import { type BedDraft, drafting } from './draft';
import { maskFor } from './parts';
import type { Standing } from './sites';

/** What a draft has for each bed, by the id of the bed. */
export type Drafted = ReadonlyMap<Bed['id'], readonly Standing[]>;

/** What a draft has in a bed, as if it were planned already. */
const standingOf = ({ placements }: BedDraft): Standing[] =>
  placements.flatMap((one) => {
    const { crop, variety, from, until, place } = one;
    const mask = maskFor(place);
    return rowsOf(one).map((row): Standing => {
      const about = { plantingId: row.id, row, crop, variety, group: countsAs(crop) };
      const there = { from, until, mask, ...(row.region && { region: row.region }) };
      return { ...about, ...there, isDrafted: true };
    });
  });

export const draftedIn = (beds: readonly BedDraft[]): Drafted =>
  new Map(beds.map((one) => [one.bed.id, standingOf(one)]));

/**
 * The places that are kept on the grow list, for this season and any later one. They are in use as
 * long as the draft is there, so a bed is not free for something else without a word about it.
 */
export function storedDraft(input: Omit<DraftInput, 'season'>): Drafted {
  const { items, records, today } = input;
  const planted = plantedItems(records.plantings);
  const seasons = new Set(
    items.flatMap(({ id, place, seasonYear, leftOut }) => {
      const isDrafted = place?.seasonYear === seasonYear && !planted.has(id);
      return isDrafted && seasonYear >= yearOf(today) && leftOut !== seasonYear ? seasonYear : [];
    }),
  );
  const all = new Map<Bed['id'], Standing[]>();
  for (const season of seasons) {
    // With all of the list, because a crop on it can have a planting that is not for another one.
    const { beds } = drafting({ ...input, season });
    for (const [bedId, standing] of draftedIn(beds)) {
      all.set(bedId, [...(all.get(bedId) ?? []), ...standing]);
    }
  }
  return all;
}
