import { useMemo } from 'react';
import { saved } from '@/app/shell';
import { usePlot } from '@/db';
import { nextSeason } from '@/domain/grow-list';
import { capital } from '@/domain/reasons';
import { seasonAfter } from '@/domain/rotation';
import { cropNoun, titleOf } from '@/domain/schedule';
import type { Crop, GrowItem, Variety } from '@/domain/types';
import { type Library, usePlanLookup } from '../data';
import type { InPlan } from '../model/in-plan';
import { type Item, listedWords, namedAs } from '../model/want';
import { isMany } from '../model/words';
import { changeItem, listCrop, unlistCrops } from '../writes';

export interface GrowList {
  /** What the plan has of a crop, for the season in which it can next be started and after. */
  inPlan: (crop: Crop) => InPlan;
  /** The one on the list that is meant when somebody plants a crop, or a variety of it. */
  meant: (crop: Crop, variety?: Variety) => GrowItem | undefined;
  /** Puts a crop on the list, in one step that can be undone. */
  add: (crop: Crop, variety?: Variety) => Promise<boolean>;
  /** Changes when, how and how much of it is wanted. */
  change: (crop: Crop, item: GrowItem, fields: Item) => Promise<boolean>;
  /** Puts a further lot of it on the list, beside those that are there or in a bed. */
  addAnother: (crop: Crop, fields: Item) => Promise<boolean>;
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
    const seasonOf = (crop: Crop) => {
      const next = seasons.get(crop.id) ?? nextSeason({ crop, variety: undefined }, frost, today);
      seasons.set(crop.id, next);
      return Math.min(next, seasonAfter(today));
    };
    const inPlan = (crop: Crop) => lookup(crop.id, seasonOf(crop));
    // Whoever listed a crop and then finds a variety means that crop.
    const undecided = (crop: Crop) =>
      inPlan(crop).items.find(({ varietyId, varietyName }) => !varietyId && !varietyName);
    // At the best time, a lot in a bed would do for it. Whoever asks for more wants both.
    const asMore = (crop: Crop, { start }: Item) =>
      !start && inPlan(crop).placed.length > 0 ? { mustHave: true } : {};
    return {
      inPlan,
      meant(crop, variety) {
        const { items } = inPlan(crop);
        const same = items.find(({ varietyId }) => variety && varietyId === variety.id);
        return same ?? undecided(crop) ?? (variety ? undefined : items[0]);
      },
      add(crop, variety) {
        const growing = { crop, variety };
        const known = variety && undecided(crop);
        const fields = namedAs(
          known ?? { seasonYear: nextSeason(growing, frost, today) },
          growing,
          { frost, today },
        );
        const title = variety
          ? listedWords(titleOf(crop, variety.name), false, fields.seasonYear)
          : listedWords(capital(cropNoun(crop)), isMany(crop), fields.seasonYear);
        if (known) return saved(title, changeItem(known, fields, title));
        return saved(title, listCrop({ plotId, cropId: crop.id, ...fields }, title));
      },
      change(crop, item, fields) {
        const title = `${capital(cropNoun(crop))} changed on your grow list`;
        const lostItsTime = item.start && !fields.start;
        const more = lostItsTime ? asMore(crop, fields) : {};
        return saved(title, changeItem(item, { ...fields, ...more }, title));
      },
      addAnother(crop, fields) {
        const title = listedWords(`Another lot of ${cropNoun(crop)}`, false, fields.seasonYear);
        const row = { plotId, cropId: crop.id, ...fields, ...asMore(crop, fields) };
        return saved(title, listCrop(row, title));
      },
      takeOff(crop, items) {
        const what =
          items.length > 1
            ? `${items.length === 2 ? 'Both' : `All ${items.length}`} lots of ${cropNoun(crop)}`
            : capital(cropNoun(crop));
        const title = `${what} off your grow list`;
        return saved(title, unlistCrops(items, title));
      },
    };
  }, [plot, lookup, frost, today]);
}
