/** Taking what is planned back into the draft, as long as nobody has started it. */

import { isSameVariety } from '../grow-list';
import type { PlotRecords } from '../grow-list/beds';
import { statusOf } from '../schedule';
import type { Bed, Crop, FrostDates, GrowItem, ISODate, Planting } from '../types';
import { groundOf, maskOf, type Place, partOf } from './parts';
import { plantsAsked, plotsFor } from './sizes';
import { timingOf } from './timing';

/** A crop of the list with its plantings, and the place that they have now. */
export interface Reopened {
  item: GrowItem;
  plantings: Planting[];
  place: Place | undefined;
  /** What was changed about the plan since, which the list has to know now. */
  asked: Partial<Pick<GrowItem, 'varietyId' | 'varietyName' | 'seedPacketId' | 'plants'>>;
}

export interface Reopening {
  plans: Reopened[];
  /**
   * Crops that are not started either, but stay in the plan: it is too late to start them again,
   * somebody has written a note about them, or something that stays grows among them.
   */
  stays: Crop[];
}

/**
 * The crops of the list that are planned for the season, and of which nothing is sown or planted. A
 * plan that somebody made in a bed has no crop on the list, and stays as it is.
 */
export function reopened({
  items,
  records,
  season,
  frost,
  today,
}: {
  items: readonly GrowItem[];
  records: PlotRecords;
  season: number;
  frost: FrostDates;
  today: ISODate;
}): Reopening {
  const { beds, plantings: all, plot } = records;
  const waiting = items.flatMap((item): (Reopened & { crop: Crop; isKept: boolean })[] => {
    const crop = records.crop(item.cropId);
    if (!crop || item.seasonYear !== season) return [];
    const plantings = all.filter(({ growItemId }) => growItemId === item.id);
    const isPlan = (row: Planting) =>
      Object.keys(row.actual).length === 0 &&
      statusOf(row, today, crop, records.variety(crop.id, row.varietyId)) === 'planned';
    const [first] = plantings;
    if (!first || !plantings.every(isPlan)) return [];
    const place = placeOf(plantings, beds, season);
    const bed = beds.find(({ id }) => id === first.bedId);
    const asked = changesIn(plantings, { item, crop, household: plot.household, bed, place });
    const variety = records.variety(crop.id, asked.varietyId ?? item.varietyId);
    const cover = bed?.cover ?? 'open';
    const { place: _place, ...wish } = { ...item, ...asked };
    const { best } = timingOf({ item: wish, crop, variety }, cover, { frost, today });
    const isKept = best === null || plantings.some(({ notes }) => notes?.trim());
    return [{ item, plantings, place, asked, crop, isKept }];
  });
  // What grows among a crop needs it there, so that one stays as well, and so on.
  let plans = waiting.filter(({ isKept }) => !isKept);
  for (;;) {
    const ids = new Set(plans.flatMap(({ plantings }) => plantings.map(({ id }) => id)));
    const hosts = new Set(all.flatMap(({ id, hostId }) => (hostId && !ids.has(id) ? hostId : [])));
    const left = plans.filter(({ plantings }) => !plantings.some(({ id }) => hosts.has(id)));
    if (left.length === plans.length) break;
    plans = left;
  }
  return {
    plans: plans.map(({ item, plantings, place, asked }) => ({ item, plantings, place, asked })),
    stays: waiting.filter((one) => !plans.includes(one)).map(({ crop }) => crop),
  };
}

/** The variety, the packet and the number of plants that the plan has by now. */
function changesIn(
  plantings: readonly Planting[],
  {
    item,
    crop,
    household,
    bed,
    place,
  }: {
    item: GrowItem;
    crop: Crop;
    household: number | undefined;
    bed: Bed | undefined;
    place: Place | undefined;
  },
): Reopened['asked'] {
  const [first] = plantings;
  if (!first) return {};
  const { varietyId, varietyName, seedPacketId, plantCount } = first;
  const isNamed =
    (varietyName ?? varietyId) !== undefined && plantings.every((p) => isSameVariety(p, first));
  const isFromOne = plantings.every((p) => p.seedPacketId === seedPacketId);
  const wanted = plantsAsked({ item, crop }, household);
  const ground = bed && groundOf(bed);
  const plots =
    bed && ground && place
      ? plotsFor({ crop, variety: undefined }, { bed, ground }, place, plantings.length)
      : [];
  const most = Math.min(...plots.map(({ fit }) => fit.capacity));
  // As many as the bed had room for says nothing about how many were wanted.
  const isCounted =
    plantCount !== undefined &&
    wanted !== null &&
    plantCount !== wanted &&
    (plantCount > wanted || plantCount < most) &&
    plantings.every((p) => p.plantCount === plantCount);
  return {
    ...(isNamed && { varietyId, varietyName }),
    ...(seedPacketId && isFromOne && { seedPacketId }),
    ...(isCounted && { plants: plantCount }),
  };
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
