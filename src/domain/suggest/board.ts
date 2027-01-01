/** The grow list on the beds, as the draft has it now: what every question about it starts from. */
import { isSameVariety, plantedItems } from '../grow-list';
import type { PlotRecords } from '../grow-list/beds';
import { type Current, currentPlan } from '../grow-list/season';
import { expectationOf, frostUnderCover, isPerennial, methodOf } from '../schedule';
import { isForBeds } from '../spacing';
import type { Bed, FrostDates, GrowItem, ISODate, SeedPacket } from '../types';
import type { Warmth } from '../weather/warmth';
import {
  type Arrangement,
  type Arranger,
  type ArrangerOptions,
  createArranger,
  type Settled,
} from './arrange';
import { wantedFrom } from './from-box';
import { type Knowledge, knowledgeOf } from './knowledge';
import type { Part, Place } from './parts';
import { type Site, sitesFor } from './sites';
import { type Amount, type Scale, sizeIn, usualBedM2 } from './sizes';
import { FOR_GOOD, type Wanted } from './timing';
import { WEIGHTS } from './weights';

/** Everything that a draft is made from. */
export interface DraftInput {
  /** The seed box, which settles the variety and the way of a crop where the list does not. */
  packets?: readonly SeedPacket[];
  /** The grow list. Crops for another season, and those that have a planting by now, do not count. */
  items: readonly GrowItem[];
  records: PlotRecords;
  season: number;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
  /** What is usual on the plot, for the gaps between repeat sowings. */
  warmth?: Warmth | null | undefined;
}

export type ItemId = GrowItem['id'];

/** A place for each crop that was to get one. Null for one that there is no place for. */
export type Places = ReadonlyMap<ItemId, Place | null>;

/** The grow list with the places of a proposal. Crops that it says nothing about stay as they are. */
export const withPlaces = (items: readonly GrowItem[], places: Places): GrowItem[] =>
  items.map((item) => {
    const place = places.get(item.id);
    if (place === undefined) return item;
    const { place: _, ...others } = item;
    return place ? { ...others, place } : others;
  });

/** Crops and beds go by their number, in the order of `wanted` and `sites`. */
export interface Board extends Pick<DraftInput, 'season' | 'frost' | 'today'> {
  /** The crops that are to have a place. */
  wanted: readonly Wanted[];
  sites: readonly Site[];
  known: Knowledge;
  scale: Scale;
  /** The places on the grow list, as far as they still hold. */
  stored: ReadonlyMap<number, { site: number; part: Part; isLocked: boolean }>;
  /** The same, bed by bed. */
  now: Arrangement;
  /** What the beds come to with that, and when each crop is there. */
  plans: readonly { points: number; settled: readonly Settled[] }[];
  /** Works out arrangements in which every crop that has a place stays there, but for these. */
  arrangerFor(isFree: (crop: number) => boolean, options?: Omit<ArrangerOptions, 'held'>): Arranger;
  /** How many twelfths of a bed a crop gets there. Null where it cannot go. */
  sizeOf(crop: number, site: number, amount?: Amount): number | null;
  canGoIn(crop: number, site: number): boolean;
  /** What a place for it is worth. */
  worthOf(crop: number): number;
}

/** They are grown under glass or in a tunnel, and nowhere else. */
const UNDER_COVER: ReadonlySet<string> = new Set(['tomato-greenhouse', 'greenhouse-cucumber']);
const COVERS: readonly Bed['cover'][] = ['greenhouse', 'polytunnel'];

export const needsCover = ({ crop }: Pick<Wanted, 'crop'>): boolean => UNDER_COVER.has(crop.id);

/** What does not depend on where the crops are, or on which of them matter most. */
export interface Groundwork extends Omit<DraftInput, 'items'> {
  wanted: readonly Wanted[];
  sites: readonly Site[];
  known: Knowledge;
  /** Filled in as sizes are asked for. */
  sizes: Map<string, number | null>;
}

/** That of the last draft serves again if only the places have changed, because it is slow to make. */
export function groundworkOf(
  wanted: readonly Wanted[],
  { records, season, frost, today, warmth, packets }: DraftInput,
  last?: Groundwork,
): Groundwork {
  const isSamePlot =
    last?.records === records &&
    last.packets === packets &&
    last.season === season &&
    last.frost === frost &&
    last.warmth === warmth &&
    last.today === today;
  if (isSamePlot && groundworkKey(last.wanted) === groundworkKey(wanted)) return last;
  const around = { records, season, frost, today, warmth, ...(packets && { packets }) };
  const { household } = records.plot;
  const sites = isSamePlot ? last.sites : sitesFor(around);
  return {
    ...around,
    wanted,
    sites,
    known: knowledgeOf(wanted, sites, { season, frost, today, household, warmth }),
    sizes: new Map(),
  };
}

/** All of the grow list but what the groundwork leaves out. The crops themselves are in the records. */
const groundworkKey = (wanted: readonly Wanted[]): string =>
  JSON.stringify(
    wanted.map(({ item }) => {
      const { place: _place, mustHave: _mustHave, updatedAt: _at, rev: _rev, ...rest } = item;
      return Object.entries(rest).sort(([a], [b]) => a.localeCompare(b));
    }),
  );

export function boardOf(
  wanted: readonly Wanted[],
  input: DraftInput,
  { sites, known, sizes } = groundworkOf(wanted, input),
): Board {
  const { season, frost, today } = input;
  const scale = { bedM2: usualBedM2(sites), household: input.records.plot.household };
  const wishOf = (crop: number) => wanted[crop] as Wanted;
  const siteAt = (site: number) => sites[site] as Site;
  const canGoIn = (crop: number, site: number) =>
    !needsCover(wishOf(crop)) || COVERS.includes(siteAt(site).bed.cover);

  const sizeOf = (crop: number, site: number, amount?: Amount): number | null => {
    const key = `${crop} ${site} ${amount}`;
    let size = sizes.get(key);
    if (size === undefined) {
      size = canGoIn(crop, site) ? sizeIn(wishOf(crop), siteAt(site), scale, amount) : null;
      sizes.set(key, size);
    }
    return size;
  };

  const stored = new Map<number, { site: number; part: Part; isLocked: boolean }>();
  for (const [crop, { item }] of wanted.entries()) {
    if (item.place?.seasonYear !== season) continue;
    const { bedId, from, to, kept: isLocked = false } = item.place;
    const site = sites.findIndex(({ bed }) => bed.id === bedId);
    // The bed is gone or has another use or cover by now, or it is too late to start.
    if (site < 0 || !canGoIn(crop, site) || !known.timing(crop, site).best) continue;
    stored.set(crop, { site, part: { from, to }, isLocked });
  }
  const now = sites.map((_, at) =>
    [...stored].flatMap(([crop, { site, part }]) => (site === at ? { crop, part } : [])),
  );
  // They stay where the draft has them, whatever speaks against it by now.
  const anyDay = new Map([...stored.keys()].map((crop) => [crop, FOR_GOOD]));
  const reader = createArranger(known, { held: anyDay });
  const plans = now.map((entries, at) => reader.settle(at, entries) ?? { points: 0, settled: [] });
  const goesIn = plans.flatMap(({ settled }) =>
    settled.map(({ crop, chance }) => [crop, chance.from] as const),
  );
  return {
    season,
    frost,
    today,
    wanted,
    sites,
    known,
    scale,
    stored,
    now,
    plans,
    arrangerFor: (isFree, options = {}) => {
      const held = new Map(goesIn.filter(([crop]) => !isFree(crop)));
      return createArranger(known, { ...options, held });
    },
    sizeOf,
    canGoIn,
    worthOf: (crop) => (wishOf(crop).item.mustHave ? WEIGHTS.mustHave : WEIGHTS.placed),
  };
}

/** A part of a bed, as the grow list has it. */
export const placeIn = (
  { season, sites }: Pick<Board, 'season' | 'sites'>,
  site: number,
  { from, to }: Part,
): Place => ({ seasonYear: season, bedId: (sites[site] as Site).bed.id, from, to });

/** The places that some of the crops have in an arrangement. */
export function placesIn(board: Board, beds: Arrangement, crops: readonly number[]): Places {
  const idOf = (crop: number) => (board.wanted[crop] as Wanted).item.id;
  const places = new Map<ItemId, Place | null>(crops.map((crop) => [idOf(crop), null]));
  for (const [site, entries] of beds.entries()) {
    for (const { crop, part } of entries) {
      if (!places.has(idOf(crop))) continue;
      const place = placeIn(board, site, part);
      // One that its owner locked can be asked for by name, and is still locked then.
      const isLocked = board.stored.get(crop)?.isLocked;
      places.set(idOf(crop), isLocked ? { ...place, kept: true } : place);
    }
  }
  return places;
}

/** A crop on the list that has a bed for the season by another planting. */
export interface Already extends Wanted {
  bed: Bed;
}

/**
 * The bed that has a crop of the list for the season already, such as broad beans from autumn. One
 * that asks for something else than what is there, or is a must-have, is wanted all the same: another
 * variety, a time or a way of its own, or to be sown again and again.
 */
export function alreadyIn({
  items,
  records,
  season,
  frost,
  today,
}: DraftInput): (item: GrowItem) => Bed | undefined {
  const { placed } = currentPlan({ ...records, items }, records.crop, today);
  const bedOf = (id: string | null) => records.beds.find((bed) => bed.id === id);
  const listed = new Set(items.flatMap((item) => (item.seasonYear === season ? item.id : [])));
  const there = new Map<string, Current[]>();
  for (const one of placed) {
    const { row, crop } = one;
    const bed = bedOf(row.bedId);
    // What stays for years needs a bed from its owner in any case.
    if (!bed || one.season !== season || isPerennial(crop)) continue;
    // One that is on the list by itself was asked for beside the others.
    if (row.growItemId && listed.has(row.growItemId)) continue;
    const variety = records.variety(crop.id, row.varietyId);
    const choice = { crop, variety, method: methodOf(crop, row.methodId) };
    const around = { ...choice, frost: frostUnderCover(frost, bed.cover), today };
    // Nobody sowed it in time, so nothing will come of that plan.
    if (expectationOf(row, around).lapsed) continue;
    there.set(one.crop.id, [...(there.get(one.crop.id) ?? []), one]);
  }
  return (item) => {
    if (item.mustHave || item.succession || item.start) return undefined;
    const isNamed = item.varietyId !== undefined || item.varietyName !== undefined;
    const same = there
      .get(item.cropId)
      ?.find(
        ({ row }) =>
          (!item.methodId || item.methodId === row.methodId) &&
          (!isNamed || isSameVariety(item, row)),
      );
    return same && bedOf(same.row.bedId);
  };
}

/** The crops of the season's grow list that have no planting yet, by what the draft does with them. */
export function sortOut(input: DraftInput) {
  const { items, records, season, frost, today, packets = [] } = input;
  const planted = plantedItems(records.plantings);
  const all = items.flatMap((item): Wanted[] => {
    const crop = records.crop(item.cropId);
    if (!crop || item.seasonYear !== season || planted.has(item.id) || !isForBeds(crop)) return [];
    return [wantedFrom({ packets, records, frost, today }, item, crop)];
  });
  const leftOut = all.filter(({ item }) => item.leftOut === season);
  const bedOf = alreadyIn(input);
  const already = all.flatMap((wish): Already[] => {
    const bed = wish.item.leftOut === season ? undefined : bedOf(wish.item);
    return bed ? [{ ...wish, bed }] : [];
  });
  const isThere = new Set(already.map(({ item }) => item));
  const others = all.filter(({ item }) => item.leftOut !== season && !isThere.has(item));
  return {
    leftOut,
    already,
    /** They stay for years, so only their owner can choose a bed for them. */
    staying: others.filter(({ crop }) => isPerennial(crop)),
    wanted: others.filter(({ crop }) => !isPerennial(crop)),
  };
}
