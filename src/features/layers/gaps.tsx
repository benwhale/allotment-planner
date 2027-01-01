/** The layer "Gaps": the ground that is free from the day shown, and for how long. */
import { useMemo } from 'react';
import { shiftThen } from '@/domain/beds';
import { regionToWorld } from '@/domain/geometry';
import { plural } from '@/domain/reasons/format';
import type { Bed, ISODate } from '@/domain/types';
import { type MapLayer, type Scene, type SceneNode, soilOf, writePlate } from '@/map';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { useDrawnDate, useDrawnLayout, useGrown } from './data';
import {
  freeGround,
  type Gap,
  gapOn,
  gapWords,
  isForCrops,
  neighboursIn,
  onGround,
  weeksFree,
} from './model/gaps';
import type { Grown } from './model/grown';

type Plot = Pick<Scene['layout'], 'beds' | 'trees'>;

/** What is known of a bed's ground. The map and the key above it ask for the same. */
const known = new WeakMap<Bed, { grown: readonly Grown[]; ask: (date: ISODate) => Gap | null }>();

function askOf(bed: Bed, grown: readonly Grown[]) {
  const last = known.get(bed);
  if (last?.grown === grown) return last.ask;
  const neighbours = neighboursIn(bed.id, grown, shiftThen(bed));
  const freeIn = freeGround(bed, neighbours);
  const isOnGround = onGround();
  const ask = (date: ISODate) => gapOn(bed, neighbours, date, freeIn, isOnGround);
  known.set(bed, { grown, ask });
  return ask;
}

/** By bed. A bed that is not for crops of a season is left out, and one that is full has null. */
function useGaps(
  layout: Plot | null | undefined,
  date: ISODate,
): ReadonlyMap<string, Gap | null> | undefined {
  const grown = useGrown();
  const inBeds = useMemo(() => {
    if (!layout || !grown) return undefined;
    return layout.beds
      .filter((bed) => isForCrops(bed, layout.trees))
      .map((bed) => ({ bed, ask: askOf(bed, grown) }));
  }, [layout, grown]);
  return useMemo(
    () => inBeds && new Map(inBeds.map(({ bed, ask }) => [bed.id, ask(date)])),
    [inBeds, date],
  );
}

function useNodes({ layout, nodes, date }: Scene) {
  const gaps = useGaps(layout, date);
  return useMemo(() => {
    if (!gaps) return [];
    return layout.beds.flatMap((bed): SceneNode[] => {
      const gap = gaps.get(bed.id);
      if (!gap) return writePlate({ nodes }, bed);
      // The whole of a round bed, and not the largest square in it.
      const isAll = gap.share > 0.99;
      const shape = isAll ? soilOf(bed) : regionToWorld(bed.shape, gap.ground);
      const weeks = weeksFree(gap, date);
      const short = weeks === null ? undefined : `${weeks} wks`;
      return [
        {
          // In place of the dashes of a bed that is free altogether.
          key: `bed:${bed.id}:empty`,
          band: 'plants',
          type: 'shape',
          shape,
          fill: 'var(--map-plate)',
          stroke: 'var(--map-key)',
          strokePx: 2,
          dashPx: [6, 5],
        },
        ...writePlate({ nodes }, bed, {
          ...(!isAll && { within: shape }),
          text: short ? `Free ${short}` : 'Free',
          ...(short && { short }),
          spoken: gapWords(gap, date),
        }),
      ];
    });
  }, [gaps, layout, nodes, date]);
}

function Legend() {
  const gaps = useGaps(useDrawnLayout(), useDrawnDate());
  if (!gaps) return null;
  const free = [...gaps.values()].filter((gap) => gap !== null).length;
  if (free === 0) {
    return <p className="text-small">No bed has room for a crop for the next three weeks.</p>;
  }
  return (
    <MapKey>
      <MapKeyItem>Free, and for how long</MapKeyItem>
      <li>{plural(free, 'bed')}</li>
    </MapKey>
  );
}

const useLines: MapLayer['useLines'] = (layout, date) => {
  const gaps = useGaps(layout, date);
  return useMemo(() => {
    if (!gaps) return undefined;
    const weeks = (gap: Gap | null) => (gap ? (weeksFree(gap, date) ?? 1000) : -1);
    return [...gaps]
      .sort(([, a], [, b]) => weeks(b) - weeks(a) || (b?.share ?? 0) - (a?.share ?? 0))
      .map(([bedId, gap]) => ({ bedId, words: gapWords(gap, date) }));
  }, [gaps, date]);
};

export const gaps: MapLayer = {
  id: 'gaps',
  order: 70,
  label: 'Gaps',
  // What takes the rest of the ground.
  crops: 'rows',
  useNodes,
  Legend,
  useLines,
};
