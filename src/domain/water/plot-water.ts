/** Every bed on the plot at once, for the map and the Today screen. */
import { type BedInfluences, influencesOnBed, type Surroundings } from '../influences';
import type { Bed, ISODate, Plot } from '../types';
import { type WateringAdvice, wateringAdvice } from './advice';
import { type BedRecords, type BedWater, bedWaterOver, stateOn } from './bed-water';
import type { CropLookup } from './crop-demand';
import type { Timeline } from './timeline';

export interface PlotWaterInput extends BedRecords {
  plot: Pick<Plot, 'defaults'>;
  beds: Bed[];
  /** From `plotInfluences`. Kept apart because it only changes with the layout, and costs more. */
  influences: ReadonlyMap<string, BedInfluences>;
  cropOf: CropLookup;
}

export interface AdvisedBedWater extends BedWater {
  advice: WateringAdvice;
}

export function plotInfluences(beds: Bed[], around: Surroundings): Map<string, BedInfluences> {
  return new Map(beds.map((bed) => [bed.id, influencesOnBed(bed, around)]));
}

/** By bed id. The timeline is the one the water butts use. */
export function computePlotWater(
  timeline: Timeline,
  { plot, beds, influences, ...records }: PlotWaterInput,
): Map<string, AdvisedBedWater> {
  return new Map(
    beds.map((bed) => {
      const around = influences.get(bed.id);
      const water = bedWaterOver(timeline, {
        ...records,
        bed,
        method: plot.defaults.wateringMethod,
        ...(around ? { influences: around } : {}),
      });
      return [bed.id, { ...water, advice: wateringAdvice(water) }];
    }),
  );
}

/**
 * How soon a bed is to be watered, or null when nobody has to. For today these are the beds that
 * the Today screen lists under "Needs water": not one that can wait for rain, nor an empty one,
 * however dry it is. For another date it goes by how dry the plants will be, or were.
 */
export function thirstOn(water: AdvisedBedWater, date: ISODate): 'soon' | 'today' | null {
  const isAsked = date === water.date ? water.advice.action === 'water' : water.planted;
  const state = isAsked ? stateOn(water, date) : null;
  return state === 'soon' || state === 'today' ? state : null;
}

/** Whether a bed is dry, but nobody has to water it yet because rain may see to it. */
export const canWaitForRain = ({ advice: { action } }: Pick<AdvisedBedWater, 'advice'>): boolean =>
  action === 'hold-off' || action === 'maybe-rain';

/** Driest first: today, then soon, then by how long there is to go. */
export function byDryness<W extends BedWater>(beds: Iterable<W>): W[] {
  const rank = { today: 0, soon: 1, fine: 2, wet: 3 } as const;
  return [...beds].sort(
    (a, b) =>
      Number(b.planted) - Number(a.planted) ||
      rank[a.state] - rank[b.state] ||
      (a.daysUntilWater ?? 99) - (b.daysUntilWater ?? 99) ||
      b.dryness - a.dryness,
  );
}
