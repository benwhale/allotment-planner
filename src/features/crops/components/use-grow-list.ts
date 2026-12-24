import { useMemo } from 'react';
import { saved } from '@/app/shell';
import { usePlot } from '@/db';
import { nextSeason } from '@/domain/grow-list';
import { seasonAfter } from '@/domain/rotation';
import { cropNoun, titleOf } from '@/domain/schedule';
import type { Crop, GrowItem, Variety } from '@/domain/types';
import { type Library, usePlanLookup } from '../data';
import type { InPlan } from '../model/in-plan';
import { listedWords } from '../model/want';
import { capital, isMany } from '../model/words';
import { changeItem, listCrop, unlistCrops } from '../writes';

export interface GrowList {
  /** What the plan has of a crop, for the season in which it can next be started and after. */
  inPlan: (crop: Crop) => InPlan;
  /** Puts a crop on the list, in one step that can be undone. */
  add: (crop: Crop, variety?: Variety) => Promise<boolean>;
  takeOff: (crop: Crop, items: readonly GrowItem[]) => Promise<boolean>;
}

/** The grow list as the crop screens see it. Undefined while it is being read, null without a plot. */
export function useGrowList({ catalogue, frost, today }: Library): GrowList | null | undefined {
  const plot = usePlot();
  const lookup = usePlanLookup(catalogue, today);
  return useMemo(() => {
    if (!plot) return plot;
    if (!lookup) return undefined;
    const { id: plotId } = plot;
    const seasons = new Map<string, number>();
    const inPlan = (crop: Crop) => {
      const next = seasons.get(crop.id) ?? nextSeason({ crop, variety: undefined }, frost, today);
      seasons.set(crop.id, next);
      return lookup(crop.id, Math.min(next, seasonAfter(today)));
    };
    return {
      inPlan,
      add(crop, variety) {
        const seasonYear = nextSeason({ crop, variety }, frost, today);
        const names = { varietyId: variety?.id, varietyName: variety?.name };
        const title = variety
          ? listedWords(titleOf(crop, variety.name), false, seasonYear)
          : listedWords(capital(cropNoun(crop)), isMany(crop), seasonYear);
        // Whoever listed a crop and then finds a variety means that crop.
        const undecided = variety && inPlan(crop).items.find(({ varietyName }) => !varietyName);
        if (undecided) return saved(title, changeItem(undecided, names, title));
        return saved(title, listCrop({ plotId, cropId: crop.id, seasonYear, ...names }, title));
      },
      takeOff(crop, items) {
        const title = `${capital(cropNoun(crop))} off your grow list`;
        return saved(title, unlistCrops(items, title));
      },
    };
  }, [plot, lookup, frost, today]);
}
