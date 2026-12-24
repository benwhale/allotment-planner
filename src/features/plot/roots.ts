/** Which beds the trees and hedges drink from, for the dashed lines on the map and the sheets. */
import { bedsDrawnOnBy, type RootZone, rootZones, type Surroundings } from '@/domain/influences';
import type { Bed } from '@/domain/types';
import type { MapTarget } from '@/map/types';

export interface Drinker {
  zone: RootZone;
  bed: Bed;
  /** Of all the water that leaves the bed under a full crop, the part this takes in full leaf. */
  sharePct: number;
}

/** Everything that drinks from what is chosen, or the beds that it drinks from. Thirstiest first. */
export function drinkersAt(
  target: Pick<MapTarget, 'kind' | 'id'>,
  beds: readonly Bed[],
  around: Surroundings,
): Drinker[] {
  const isBed = target.kind === 'bed';
  const near = beds.filter((bed) => !isBed || bed.id === target.id);
  return rootZones(around)
    .filter((zone) => isBed || zone.id === target.id)
    .flatMap((zone) =>
      bedsDrawnOnBy(zone.id, near, around).flatMap(({ bedId, sharePct }) => {
        const bed = near.find((b) => b.id === bedId);
        return bed ? [{ zone, bed, sharePct }] : [];
      }),
    )
    .sort((a, b) => b.sharePct - a.sharePct);
}
