/** Taking what is planned back into the draft, as long as nobody has started it. */
import { statusOf } from '../schedule';
import type { Bed, GrowItem, Planting } from '../types';
import type { DraftInput } from './board';
import { groundOf, maskOf, type Place, partOf } from './parts';

/** A crop of the list with its plantings, and the place that they have now. */
export interface Reopened {
  item: GrowItem;
  plantings: Planting[];
  place: Place | undefined;
}

/**
 * The crops of the list that are planned for the season, and of which nothing is sown or planted. A
 * plan that somebody made in a bed has no crop on the list, and stays as it is.
 */
export function reopened({
  items,
  records,
  season,
  today,
}: Pick<DraftInput, 'items' | 'records' | 'season' | 'today'>): Reopened[] {
  const listed = new Set(items.map(({ id }) => id));
  // Something that nobody can take back grows among it.
  const isHost = ({ id }: Planting) =>
    records.plantings.some(
      ({ hostId, growItemId }) => hostId === id && !(growItemId && listed.has(growItemId)),
    );
  return items.flatMap((item): Reopened[] => {
    const crop = records.crop(item.cropId);
    if (!crop || item.seasonYear !== season) return [];
    const plantings = records.plantings.filter(({ growItemId }) => growItemId === item.id);
    const isPlan = (row: Planting) =>
      Object.keys(row.actual).length === 0 &&
      statusOf(row, today, crop, records.variety(crop.id, row.varietyId)) === 'planned';
    if (plantings.length === 0 || !plantings.every(isPlan) || plantings.some(isHost)) return [];
    return [{ item, plantings, place: placeOf(plantings, records.beds, season) }];
  });
}

/** All of its sowings together. Undefined when they are not side by side in one bed. */
function placeOf(
  plantings: readonly Planting[],
  beds: readonly Bed[],
  seasonYear: number,
): Place | undefined {
  const bed = beds.find(({ id }) => id === plantings[0]?.bedId);
  const ground = bed && groundOf(bed);
  if (!ground || plantings.some(({ bedId }) => bedId !== bed.id)) return undefined;
  const part = partOf(plantings.reduce((mask, { region }) => mask | maskOf(ground, region), 0));
  return part ? { seasonYear, bedId: bed.id, ...part } : undefined;
}
