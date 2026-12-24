/** Which trees and hedges drink from a bed, for the dashed lines on the map and for its sheet. */
import { bedsDrawnOnBy, type RootZone, rootZones } from '@/domain/influences';
import type { MapLayout } from '@/map/types';

export interface Drinker {
  zone: RootZone;
  /** Of all the water that leaves the bed under a full crop, the part this takes in full leaf. */
  sharePct: number;
}

/** Everything that drinks from a bed, the thirstiest first. */
export function drinkersOf(bedId: string, layout: MapLayout): Drinker[] {
  const own = layout.beds.filter((bed) => bed.id === bedId);
  return rootZones(layout)
    .flatMap((zone) =>
      bedsDrawnOnBy(zone.id, own, layout).map(({ sharePct }) => ({ zone, sharePct })),
    )
    .sort((a, b) => b.sharePct - a.sharePct);
}
