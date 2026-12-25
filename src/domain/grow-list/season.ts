/** The grow list of a season: what has no bed yet, and what is in one. */
import { seasonAfter } from '../rotation';
import { expectationOf, isPerennial, statusOf } from '../schedule';
import type { Bed, Crop, GrowItem, ISODate, Planting, Variety } from '../types';
import { plantedItems, seasonFor } from './index';
import { type Now, type Said, saidOf } from './words';

export interface PlanRows {
  items: readonly GrowItem[];
  plantings: readonly Planting[];
  beds: readonly Pick<Bed, 'id' | 'name'>[];
}

type CropLookup = (id: string) => Crop | undefined;

/** A planting of a crop, with the name of its bed if it has one. */
export interface Placed {
  row: Planting;
  bedName: string | null;
}

/** One that is not over, with the growing season that it is for, or the first of them. */
export interface Current extends Placed {
  crop: Crop;
  season: number;
}

/** The crops on the list that have no planting yet, and the plantings that are not over. */
export function currentPlan(
  { items, plantings, beds }: PlanRows,
  cropOf: CropLookup,
  today: ISODate,
): { items: GrowItem[]; placed: Current[] } {
  const planted = plantedItems(plantings);
  const names = new Map(beds.map(({ id, name }) => [id, name]));
  return {
    items: items.filter(({ id }) => !planted.has(id)),
    placed: plantings.flatMap((row) => {
      const crop = cropOf(row.cropId);
      if (!crop || ['cleared', 'failed'].includes(statusOf(row, today, crop))) return [];
      const bedName = names.get(row.bedId ?? '') ?? null;
      return { row, bedName, crop, season: seasonFor(crop, row) };
    }),
  };
}

export interface Wish extends Said {
  item: GrowItem;
  crop: Crop;
  variety: Variety | undefined;
}

/** What was planted, with its repeat sowings in the same bed. */
export interface Planted extends Current {
  variety: Variety | undefined;
  sowings: number;
}

export interface SeasonList {
  wishes: Wish[];
  /** Planted, and then the bed went from under them. */
  homeless: Planted[];
  inBeds: Planted[];
}

export interface Lookup extends Now {
  crop: CropLookup;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

/** The seasons that have something in them, and always the one to plan for now. */
export function seasonsOf(rows: PlanRows, { crop, today }: Lookup): number[] {
  const { items, placed } = currentPlan(rows, crop, today);
  const passing = placed.filter((p) => !isPerennial(p.crop)).map(({ season }) => season);
  const all = [seasonAfter(today), ...items.map(({ seasonYear }) => seasonYear), ...passing];
  return [...new Set(all)].sort((a, b) => a - b);
}

/** Everything that is for one season. What comes back every year is for each season that it stands. */
export function seasonList(rows: PlanRows, season: number, lookup: Lookup): SeasonList {
  const { items, placed } = currentPlan(rows, lookup.crop, lookup.today);
  const wishes = items.flatMap((item) => {
    const crop = lookup.crop(item.cropId);
    if (!crop || item.seasonYear !== season) return [];
    const variety = lookup.variety(crop.id, item.varietyId);
    return { item, crop, variety, ...saidOf(item, { crop, variety }, lookup) };
  });
  const planted = placed
    .filter((p) => p.season === season || (isPerennial(p.crop) && p.season < season))
    .map((p) => ({ ...p, variety: lookup.variety(p.crop.id, p.row.varietyId) }));
  const sorted = bySeries(planted).sort((a, b) =>
    startOf(a, lookup).localeCompare(startOf(b, lookup)),
  );
  return {
    wishes: wishes.sort((a, b) => a.outlook.start.from.localeCompare(b.outlook.start.from)),
    homeless: sorted.filter(({ bedName }) => bedName === null),
    inBeds: sorted.filter(({ bedName }) => bedName !== null),
  };
}

/** What is still to be started is in the order of its dates, before what is growing already. */
function startOf({ row, crop, variety }: Planted, { frost, today }: Now): string {
  if (statusOf(row, today, crop, variety) !== 'planned') return `9999 ${crop.name}`;
  return expectationOf(row, { crop, variety, frost, today }).next?.due.from ?? '';
}

/** Repeat sowings in one bed stand together, for the one that is started next. */
function bySeries(all: readonly Omit<Planted, 'sowings'>[]): Planted[] {
  const series = new Map<string, Planted>();
  const inOrder = all.toSorted(
    (a, b) => (a.row.successionIndex ?? 0) - (b.row.successionIndex ?? 0),
  );
  for (const planted of inOrder) {
    const { row } = planted;
    const key = row.successionGroupId ? `${row.successionGroupId} ${row.bedId}` : row.id;
    const first = series.get(key);
    series.set(key, { ...(first ?? planted), sowings: (first?.sowings ?? 0) + 1 });
  }
  return [...series.values()];
}
