/** What the parts of this feature read. Undefined while loading. */
import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { useCatalogue, useLayout, useRows } from '@/db';
import { cropOf, type Foreseen, type ForeseenTree } from '@/domain/forecast';
import { toldApart } from '@/domain/geometry';
import type { ReasonNames } from '@/domain/reasons';
import { capital } from '@/domain/reasons/format';
import { cropNoun } from '@/domain/schedule';
import { useForecasts } from '@/services/forecast';
import type { Owner } from './writes';

/** A planting or a tree, with its forecast. */
export type Watched = Foreseen | ForeseenTree;

export const idOf = (one: Watched): string => ('tree' in one ? one.tree.id : one.planting.id);

export const ownerOf = (one: Watched): Owner =>
  'tree' in one ? { treeId: one.tree.id } : { plantingId: one.planting.id };

/** 'Broad beans', or what the user calls the tree. */
export const titleOf = (one: Watched): string =>
  'tree' in one ? one.tree.name : capital(cropNoun(cropOf(one)));

/** Null when it has gone, or when there is nothing to forecast of it. */
export function useWatched(id: string): Watched | null | undefined {
  const all = useForecasts();
  return useMemo(
    () => all && ([...all.plantings, ...all.trees].find((one) => idOf(one) === id) ?? null),
    [all, id],
  );
}

/** What a reason points at, as the user calls it. */
export function useReasonNames(): ReasonNames {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const plantings = useRows('plantings');
  return useMemo(() => {
    const noun = (cropId: string | undefined) => {
      const crop = cropId ? catalogue?.crop(cropId) : undefined;
      return crop && cropNoun(crop);
    };
    const trees = layout ? toldApart(layout.trees, layout.plot.northBearingDeg) : [];
    return {
      today,
      crop: (id) => catalogue?.crop(id)?.name,
      crops: noun,
      planting: (id) => {
        const name = noun(plantings?.find((p) => p.id === id)?.cropId);
        return name && capital(name);
      },
      tree: (id) => trees.find((t) => t.id === id)?.name,
      area: (id) => layout?.areas.find((a) => a.id === id)?.name,
    };
  }, [today, catalogue, layout, plantings]);
}
