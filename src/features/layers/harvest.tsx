/** The layer "Harvest": when there is next something to pick in each bed. */
import { useMemo } from 'react';
import { useCatalogue, useLayout, useRows } from '@/db';
import { treesIn } from '@/domain/influences';
import { cropNoun, treeSeason } from '@/domain/schedule';
import { latestPicking } from '@/domain/tasks';
import type { Bed, ISODate, Tree } from '@/domain/types';
import { blankBed, type MapLayer, paintBed, type Scene, writePlate } from '@/map';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { useGrown, useShownDate } from './data';
import {
  type BedPicking,
  type Picking,
  pickingOf,
  pickingOn,
  pickingShort,
  pickingWords,
  type Ripeness,
} from './model/picking';

const looks: Record<Ripeness, { fill: string; name: string }> = {
  now: { fill: 'var(--pick-now)', name: 'Now' },
  soon: { fill: 'var(--pick-soon)', name: 'Within a month' },
  later: { fill: 'var(--pick-later)', name: 'Later' },
};

/** What the trees that stand in a bed will bear next, and when. */
function useTreePickings(trees: readonly Tree[] | undefined, date: ISODate) {
  const crops = useCatalogue()?.crop;
  const harvests = useRows('harvests');
  return useMemo(() => {
    if (!trees || !crops || !harvests) return undefined;
    const ended = latestPicking(harvests.filter((h) => h.final));
    return (bed: Bed): Picking[] =>
      treesIn(bed, trees).flatMap((tree) => {
        const crop = tree.cropId ? crops(tree.cropId) : undefined;
        const season = crop && treeSeason(tree, crop, date, { ended: ended.get(tree.id) ?? null });
        return season ? [{ noun: cropNoun(crop), season }] : [];
      });
  }, [trees, crops, harvests, date]);
}

type Plot = Pick<Scene['layout'], 'beds' | 'trees'>;

function usePickings(
  layout: Plot | null | undefined,
  date: ISODate,
): ReadonlyMap<string, BedPicking | null> | undefined {
  const grown = useGrown();
  const ofTrees = useTreePickings(layout?.trees, date);
  return useMemo(() => {
    if (!layout || !grown || !ofTrees) return undefined;
    return new Map(
      layout.beds.map((bed) => {
        const ofPlantings = grown
          .filter(({ planting }) => planting.bedId === bed.id)
          .flatMap((g) => pickingOf(g, date) ?? []);
        return [bed.id, pickingOn([...ofPlantings, ...ofTrees(bed)], date)];
      }),
    );
  }, [layout, grown, ofTrees, date]);
}

function useNodes({ layout, nodes, date }: Scene) {
  const pickings = usePickings(layout, date);
  return useMemo(() => {
    if (!pickings) return [];
    return layout.beds.flatMap((bed) => {
      const picking = pickings.get(bed.id);
      if (!picking) return blankBed({ nodes }, bed);
      return [
        paintBed(bed, looks[picking.when].fill),
        ...writePlate({ nodes }, bed, {
          text: pickingShort(picking, date),
          spoken: pickingWords(picking, date),
        }),
      ];
    });
  }, [pickings, layout, nodes, date]);
}

function Legend() {
  const pickings = usePickings(useLayout(), useShownDate());
  if (!pickings) return null;
  const present = new Set([...pickings.values()].map((picking) => picking?.when));
  if (present.size === 0 || (present.size === 1 && present.has(undefined))) {
    return <p className="text-small">Nothing that is planted or planned will be ready to pick.</p>;
  }
  return (
    <MapKey>
      {(Object.keys(looks) as Ripeness[])
        .filter((when) => present.has(when))
        .map((when) => (
          <MapKeyItem key={when} fill={looks[when].fill}>
            {looks[when].name}
          </MapKeyItem>
        ))}
      {present.has(undefined) && <MapKeyItem>Nothing to pick</MapKeyItem>}
    </MapKey>
  );
}

const useLines: MapLayer['useLines'] = (layout, date) => {
  const pickings = usePickings(layout, date);
  return useMemo(() => {
    if (!pickings) return undefined;
    const from = (id: string) => pickings.get(id)?.from ?? '9999';
    return layout.beds
      .toSorted((a, b) => from(a.id).localeCompare(from(b.id)))
      .map(({ id }) => ({ bedId: id, words: pickingWords(pickings.get(id) ?? null, date) }));
  }, [pickings, layout, date]);
};

export const harvest: MapLayer = {
  id: 'harvest',
  order: 60,
  label: 'Harvest',
  useNodes,
  Legend,
  useLines,
};
