/**
 * A few plants that are there for the sake of a crop: French marigolds among the tomatoes, borage by
 * the strawberries, and what gardeners put there by tradition. They need not be on the grow list, and
 * nobody gets them without asking.
 */
import { yearOf } from '../dates';
import { areaM2 } from '../geometry';
import { plantedItems } from '../grow-list';
import { setOut } from '../grow-list/plots';
import { frostUnderCover, seasonYearOf } from '../schedule';
import {
  fitOf,
  guestsFor,
  helpersFor,
  isByTradition,
  isStanding,
  isThereWith,
  standing,
} from '../sharing';
import { usualLayout } from '../spacing';
import type { Bed, Crop, GrowItem, Planting, Variety } from '../types';
import type { NewPlanting } from './accept';
import { type Host, isInTime, type Shared, shareWith } from './among';
import type { DraftInput, ItemId } from './board';
import type { Draft, Placement } from './draft';
import { groundOf, type Place } from './parts';
import { FOR_GOOD, isTogether, type Stay, timingOf, type Wanted } from './timing';

export interface HelperIdea {
  key: string;
  bed: Bed;
  crop: Crop;
  host: Crop;
  plants: number;
  /** What it does for the host, as a sentence. */
  why: string;
  /** Done by tradition, and not proven. */
  isTradition: boolean;
  /** For as long as it would be there. */
  stay: Stay;
  /** What is in the draft there by tradition, and has to go elsewhere for it. */
  instead: ItemId[];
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
  const all = records.beds.flatMap((bed) => {
    const placements = drafted.find((one) => one.bed.id === bed.id)?.placements ?? [];
    // Nobody has to note that last year's flowers are gone.
    const planted = plantedIn(bed, input).filter((one) => isThereWith(one, summer));
    const there = new Set([...placements, ...planted].map(({ crop }) => crop.id));
    const isCompany = (one: Placement | Planted) =>
      'sowings' in one ? one.among !== null : one.row.hostId !== undefined;
    const isPlantedAmong = (host: Placement | Planted) =>
      'row' in host && planted.some(({ row }) => row.hostId === host.row.id);
    const draftedAmong = (host: Placement | Planted) =>
      placements.filter(({ among }) =>
        'sowings' in host ? among?.itemId === host.item.id : among?.plantingId === host.row.id,
      );
    // What has company already has no room for more, and what is company itself takes none.
    const ideas = [...placements, ...planted]
      .filter((one) => !isCompany(one) && !isPlantedAmong(one) && isThereWith(one, summer))
      .flatMap((one) => {
        const guests = draftedAmong(one);
        const isClear = ({ stay }: HelperIdea) =>
          !placements.some(
            (other) =>
              other !== one &&
              !guests.includes(other) &&
              isOnSameGround(one, other) &&
              isTogether(other, stay),
          );
        // In a draft, what is there by tradition makes way for what is known to help.
        const isFree = guests.every(
          ({ crop, place }) =>
            'sowings' in one && !place.kept && isByTradition(one.crop.id, crop.id),
        );
        return ideasFor(one, bed, there, input)
          .filter((idea) => isClear(idea) && (idea.isTradition ? guests.length === 0 : isFree))
          .map((idea) => ({ ...idea, instead: guests.map(({ item }) => item.id) }));
      });
    // The same help once for each bed.
    return ideas.filter((one, n) => ideas.findIndex(({ key }) => key === one.key) === n);
  });
  // What is known to help comes first.
  return all.sort((a, b) => Number(a.isTradition) - Number(b.isTradition));
}

/** What is planted lies anywhere in its bed, and there the draft has the last word. */
const isOnSameGround = (host: Placement | Planted, { place }: Placement): boolean =>
  'sowings' in host && host.place.from < place.to && place.from < host.place.to;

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
  return guestsFor(host.crop.id).flatMap(({ cropId, helps, why, isTradition }): HelperIdea[] => {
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
    if (!shared || !isInTime(helps, shared.chance, host.from)) return [];
    const idea = {
      key: `${cropId} ${bed.id}`,
      bed,
      crop,
      host: host.crop,
      plants,
      why,
      isTradition: Boolean(isTradition),
      stay: { from: shared.chance.from, until: shared.chance.until },
      instead: [],
    };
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
