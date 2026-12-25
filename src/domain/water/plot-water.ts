/** Every bed on the plot at once, for the map and the Today screen. */
import { type BedInfluences, influencesOnBed, type Surroundings } from '../influences';
import type { Bed, ISODate, Plot, RainReading, WeatherDay } from '../types';
import { type WateringAdvice, wateringAdvice } from './advice';
import { type BedRecords, type BedWater, bedWaterOver, stateOn } from './bed-water';
import type { CropLookup } from './crop-demand';
import { buildTimeline } from './timeline';

export interface PlotWaterInput extends BedRecords {
  plot: Plot;
  beds: Bed[];
  /** From `plotInfluences`. Kept apart because it only changes with the layout, and costs more. */
  influences: ReadonlyMap<string, BedInfluences>;
  cropOf: CropLookup;
  weather: WeatherDay[];
  rainReadings?: RainReading[];
  today: ISODate;
  /** The hour at the plot, 0 to 23, to tell rain that has fallen today from rain to come. */
  hour?: number;
}

export interface AdvisedBedWater extends BedWater {
  advice: WateringAdvice;
}

export function plotInfluences(beds: Bed[], around: Surroundings): Map<string, BedInfluences> {
  return new Map(beds.map((bed) => [bed.id, influencesOnBed(bed, around)]));
}

/** By bed id. Null when there is no recent weather to work from. */
export function computePlotWater(input: PlotWaterInput): Map<string, AdvisedBedWater> | null {
  const { plot, beds, influences, ...records } = input;
  const timeline = buildTimeline({ ...input, timeZone: plot.location?.timezone });
  if (!timeline) return null;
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
