/**
 * A few plants that are there for the sake of a crop: French marigolds among the tomatoes, borage by
 * the strawberries. They need not be on the grow list, and nobody gets them without asking.
 */
import type { Helping } from '../../data/tables/sharing';
import { daysBetween, onYear, yearOf } from '../dates';
import { areaM2 } from '../geometry';
import { plantedItems } from '../grow-list';
import { setOut } from '../grow-list/plots';
import { frostUnderCover, seasonYearOf } from '../schedule';
import { fitOf, guestsFor, helpersFor, isStanding, isThereWith, standing } from '../sharing';
import { usualLayout } from '../spacing';
import type { Bed, Crop, GrowItem, ISODate, Planting, Variety } from '../types';
import type { NewPlanting } from './accept';
import { type Host, type Shared, shareWith } from './among';
import type { DraftInput } from './board';
import type { Draft, Placement } from './draft';
import { groundOf, type Place } from './parts';
import { FOR_GOOD, type Stay, timingOf, type Wanted } from './timing';

export interface HelperIdea {
  key: string;
  bed: Bed;
  crop: Crop;
  host: Crop;
  plants: number;
  /** What it does for the host, as a sentence. */
  why: string;
  /** Among a crop of the draft it goes on the grow list, with the place of that one. */
  place?: Place;
  /** Among one that is planted or planned it becomes a planting. */
  planting?: NewPlanting & { hostId: string };
}

/** The part of the year in which such a flower can do something for a crop. */
const summerOf = (season: number) => ({ from: `${season}-06-01`, until: `${season}-08-01` });

/** What could go in with the crops of a season, bed by bed. */
export function helperIdeas(
  input: DraftInput,
  { beds: drafted }: Pick<Draft, 'beds'>,
): HelperIdea[] {
  const { records, season } = input;
  const summer = summerOf(season);
  return records.beds.flatMap((bed) => {
    const placements = drafted.find((one) => one.bed.id === bed.id)?.placements ?? [];
    // Nobody has to note that last year's flowers are gone.
    const planted = plantedIn(bed, input).filter((one) => isThereWith(one, summer));
    const there = new Set([...placements, ...planted].map(({ crop }) => crop.id));
    // What has company already has no room for more, and what is company itself takes none.
    const isTaken = (one: Placement | Planted) =>
      'sowings' in one
        ? one.among !== null || placements.some(({ among }) => among?.itemId === one.item.id)
        : one.row.hostId !== undefined ||
          placements.some(({ among }) => among?.plantingId === one.row.id) ||
          planted.some(({ row }) => row.hostId === one.row.id);
    const ideas = [...placements, ...planted]
      .filter((one) => !isTaken(one) && isThereWith(one, summer))
      .flatMap((one) => ideasFor(one, bed, there, input));
    // The same help once for each bed.
    return ideas.filter((one, n) => ideas.findIndex(({ key }) => key === one.key) === n);
  });
}

/** A crop that is planted or planned, for as long as it is there. */
interface Planted extends Stay {
  row: Planting;
  crop: Crop;
  variety: Variety | undefined;
}

function plantedIn(bed: Bed, { records, frost: open, today }: DraftInput): Planted[] {
  const frost = frostUnderCover(open, bed.cover);
  return records.plantings.flatMap((row): Planted[] => {
    const crop = records.crop(row.cropId);
    if (row.bedId !== bed.id || !crop) return [];
    const variety = records.variety(row.cropId, row.varietyId);
    const one = standing(row, { crop, variety, frost, today });
    if (!one.ground || !isStanding(one)) return [];
    const { from, until } = one.ground;
    return [{ row, crop, variety, from: from ?? '', until: until ?? FOR_GOOD }];
  });
}

function ideasFor(
  host: Placement | Planted,
  bed: Bed,
  there: ReadonlySet<string>,
  input: DraftInput,
): HelperIdea[] {
  const { records, season, frost, today } = input;
  return guestsFor(host.crop.id).flatMap(({ cropId, helps, why }): HelperIdea[] => {
    const crop = records.crop(cropId);
    if (!helps || !why || !crop || there.has(cropId) || isWaiting(cropId, input)) return [];
    const plants = helpersFor({ helps }, plantsIn(host, bed, input));
    const ground = plants && groundOf(bed);
    if (!ground) return [];
    const item = { ...blank, plotId: bed.plotId, cropId, seasonYear: season, plants };
    const wanted: Wanted = { item, crop, variety: undefined };
    const shared = shareWith(
      hostFrom(host),
      wanted,
      timingOf(wanted, bed.cover, { frost, today }),
      {
        site: { bed, ground, areaM2: areaM2(bed.shape) },
        ...{ frost, today },
        household: records.plot.household,
      },
    );
    if (!shared || !isInTime(helps, shared.chance, host.from, season)) return [];
    const idea = { key: `${cropId} ${bed.id}`, bed, crop, host: host.crop, plants, why };
    if ('sowings' in host) {
      const { kept: _, ...place } = host.place;
      return [{ ...idea, place }];
    }
    const planting = plantingFrom(shared, crop, host);
    return planting ? [{ ...idea, planting }] : [];
  });
}

/** It is on the list without a place, or was left out, which is for its owner to change there. */
function isWaiting(cropId: string, { items, records, season }: DraftInput): boolean {
  const planted = plantedItems(records.plantings);
  return items.some(
    (item) =>
      item.cropId === cropId &&
      item.seasonYear === season &&
      !planted.has(item.id) &&
      (item.leftOut === season || item.place?.seasonYear !== season),
  );
}

/** Flowers that come after the harvest, or once the pest has settled in, are of no help. */
function isInTime(
  { withinDays, flowersBy }: Helping,
  { from, sowings }: Shared['chance'],
  hostFrom: ISODate,
  season: number,
): boolean {
  const flowers = sowings[0]?.plan.firstHarvest?.from ?? from;
  return (
    (withinDays === undefined || hostFrom === '' || daysBetween(hostFrom, from) <= withinDays) &&
    (flowersBy === undefined || flowers <= onYear(flowersBy, season))
  );
}

const blank: Pick<GrowItem, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'rev'> = {
  ...{ id: 'helper', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 },
};

/** A crop of the draft with the dates that it has there. */
const hostFrom = (host: Placement | Planted): Host =>
  'sowings' in host ? { ...host, chance: host, part: host.place } : host;

function plantsIn(host: Placement | Planted, bed: Bed, { frost, today }: DraftInput) {
  if ('sowings' in host) return host.sowings.reduce((sum, { fit }) => sum + fit.count, 0);
  const { row, crop, variety } = host;
  const ctx = { crop, variety, frost: frostUnderCover(frost, bed.cover), today };
  return row.plantCount ?? fitOf(standing(row, ctx), bed, []).count;
}

function plantingFrom(
  { chance: { method, sowings }, region, fit }: Shared,
  crop: Crop,
  { row }: Planted,
): HelperIdea['planting'] | undefined {
  const [sowing] = sowings;
  if (!sowing) return undefined;
  const { plan, pinned, actual } = sowing;
  return {
    plotId: row.plotId,
    bedId: row.bedId,
    cropId: crop.id,
    methodId: method.id,
    layout: usualLayout(crop),
    plan,
    pinned: pinned.length > 0 ? [...pinned] : undefined,
    actual: actual ?? {},
    region,
    seasonYear: seasonYearOf(plan) ?? yearOf(plan.plantOut?.from ?? plan.sowDirect?.from ?? ''),
    ...setOut(fit),
    hostId: row.id,
  };
}
