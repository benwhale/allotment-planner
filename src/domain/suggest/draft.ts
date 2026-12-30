/**
 * "Draft my plan": a place in the plot and a time for every crop on the grow list, with reasons. A
 * draft is only a proposal. Its places are kept on the grow list, and its dates follow from them.
 */
import { addDays, daysBetween } from '../dates';
import type { Dated } from '../grow-list/slot';
import { editWindow, frostUnderCover, groundPeriod } from '../schedule';
import { isByTradition, isKnownToHelp } from '../sharing';
import { usualLayout } from '../spacing';
import type { Bed, Crop, CropMethod, DateWindow, ISODate } from '../types';
import type { Settled } from './arrange';
import {
  type Already,
  type Board,
  boardOf,
  type DraftInput,
  type Groundwork,
  groundworkOf,
  type ItemId,
  type Places,
  placesIn,
  sortOut,
} from './board';
import { type Judgement, judged } from './judge';
import { type Move, movesFor } from './moves';
import { PARTS, type Place } from './parts';
import { type PassedOver, passedOver } from './passed';
import { search } from './search';
import type { Site, Standing } from './sites';
import { askedShare, type Plot, plantsAsked, plotsFor, sizeIn } from './sizes';
import type { Chance, Stay, Wanted } from './timing';
import { type Unplaced, unplacedOf } from './unplaced';
import { WEIGHTS } from './weights';

/** One of the repeat sowings of a crop, or the only one, on its own ground. */
export type Sowing = Dated & Plot;

/** A crop of the draft in its bed. */
export interface Placement extends Wanted, Judgement {
  bed: Bed;
  place: Place;
  method: CropMethod;
  /** Side by side in its part of the bed, the first of them first. */
  sowings: Sowing[];
  /** The plants of all its sowings, if there is room for them. Null for what goes by the ground. */
  asked: number | null;
  /** In the bed from one day to another, with all of its sowings. */
  from: ISODate;
  until: ISODate;
  /** From the first picking to the last. */
  harvest: DateWindow | null;
  /** It goes in once this one is out. */
  after: Crop | null;
  /** It grows among this one: a crop of the draft, or one that has a planting already. */
  among: { crop: Crop; itemId?: ItemId; plantingId?: string } | null;
  /** The day by which it has to be out for the next crop, when that is sooner than usual. */
  outBy: ISODate | null;
}

export interface BedDraft {
  bed: Bed;
  /** In the order in which they go in. */
  placements: Placement[];
  /** What is in the bed already, or is planned there. */
  standing: readonly Standing[];
  /** Nobody has noted what grew there before. */
  isUnrecorded: boolean;
}

/** The ground that the crops ask for, and what there is for them, in beds that last all season. */
export interface Need {
  asked: number;
  room: number;
}

export interface Draft extends Need {
  /** Every bed that is free for any crop, in the order of the beds. */
  beds: BedDraft[];
  unplaced: Unplaced[];
  /** These stay for years, so only their owner can choose a bed for them. */
  staying: Wanted[];
  leftOut: Wanted[];
  /** These have a bed for the season by another planting. */
  already: Already[];
}

export interface ProposeOptions {
  /** Only these get a place, or a new one. Absent = all that nobody has locked. */
  only?: ReadonlySet<ItemId>;
  /** They go in this bed or nowhere, for one that its owner keeps there. Absent = in any. */
  within?: Bed['id'];
  /** Other beds than now, wherever they do about as well. */
  isAnother?: boolean;
  /** Quick crops that nobody has locked make way if a main crop finds no place otherwise. */
  overFillers?: boolean;
}

export interface PlantsIn {
  plants: number;
  /** The same as `plants` for a crop that goes by the ground. */
  asked: number;
}

export interface Drafting {
  /** There are beds and crops, and none of the crops has a place yet. */
  isBlank: boolean;
  /** The beds of the draft, without what has no place in them. */
  readonly beds: BedDraft[];
  /** With the places that are on the grow list now. It is worked out when it is first asked for. */
  readonly draft: Draft;
  /** That of the draft, without working out the rest of it. */
  readonly need: Need;
  /**
   * How many plants the amount that is asked for comes to in a bed of the usual size, with all the
   * sowings that the season has time for, and how many that should be. Null for what is scattered,
   * and where not even a few fit in.
   */
  plantsOf(itemId: ItemId): PlantsIn | null;
  propose(options?: ProposeOptions): Places;
  /** Every other bed that a crop can go in, the best first. */
  movesFor(itemId: ItemId): Move[];
  /** A bed that is clearly better for a crop by itself, but that other crops have. */
  passedOver(itemId: ItemId): PassedOver | null;
  groundwork: Groundwork;
}

/** The groundwork of the draft before makes this one quicker. The answer is the same without it. */
export function drafting(input: DraftInput, last?: Groundwork): Drafting {
  const { wanted, staying, leftOut, already } = sortOut(input);
  const groundwork = groundworkOf(wanted, input, last);
  const board = boardOf(wanted, input, groundwork);
  const { sites, plans, stored } = board;
  let draft: Draft | undefined;
  let inBeds: BedDraft[] | undefined;
  const bedsNow = () => {
    inBeds ??= sites.map((site, at) => bedDraftOf(board, site, plans[at]?.settled ?? []));
    return inBeds;
  };
  const passed = new Map<ItemId, PassedOver | null>();
  return {
    groundwork,
    isBlank: sites.length > 0 && wanted.length > 0 && stored.size === 0,
    get beds() {
      return bedsNow();
    },
    get draft() {
      draft ??= {
        beds: bedsNow(),
        unplaced: wanted.flatMap((_, crop) => (stored.has(crop) ? [] : unplacedOf(board, crop))),
        staying,
        leftOut,
        already,
        ...needOf(board),
      };
      return draft;
    },
    get need() {
      return needOf(board);
    },
    plantsOf(itemId) {
      const crop = wanted.findIndex(({ item }) => item.id === itemId);
      return crop < 0 ? null : plantsIn(board, crop);
    },
    propose: (options) => propose(board, options),
    movesFor(itemId) {
      const crop = wanted.findIndex(({ item }) => item.id === itemId);
      return crop < 0 ? [] : movesFor(board, crop);
    },
    passedOver(itemId) {
      let found = passed.get(itemId);
      if (found === undefined) {
        const crop = wanted.findIndex(({ item }) => item.id === itemId);
        found = crop < 0 ? null : passedOver(board, crop);
        passed.set(itemId, found);
      }
      return found;
    },
  };
}

function propose(board: Board, asked: ProposeOptions = {}): Places {
  const { overFillers, within } = asked;
  const only =
    asked.only && new Set([...asked.only, ...(within ? [] : outdoneBy(asked.only, board))]);
  const options = only ? { ...asked, only } : asked;
  const places = proposed(board, options);
  if (!only || !overFillers) return places;
  const { wanted, known, stored } = board;
  const idOf = (crop: number) => (wanted[crop] as Wanted).item.id;
  const all = wanted.map((_, crop) => crop);
  const lacks = (found: Places) =>
    all.filter((crop) => only.has(idOf(crop)) && !known.isFiller(crop) && !found.get(idOf(crop)));
  if (lacks(places).length === 0) return places;
  const fillers = all.filter(
    (crop) => known.isFiller(crop) && stored.get(crop)?.isLocked === false,
  );
  const wider = new Set([...only, ...fillers.map(idOf)]);
  const others = proposed(board, { ...(within && { within }), only: wider });
  return lacks(others).length < lacks(places).length ? others : places;
}

/** What has its place among a crop by tradition only, now that something known to help that one is new. */
function outdoneBy(ids: ReadonlySet<ItemId>, { wanted, plans, stored }: Board): ItemId[] {
  const fresh = wanted.filter(({ item }) => ids.has(item.id));
  return plans.flatMap(({ settled }) =>
    settled.flatMap(({ crop, among }) => {
      if (!among || stored.get(crop)?.isLocked) return [];
      const { host } = among;
      const main = 'chance' in host ? (wanted[host.crop] as Wanted).crop : host.crop;
      const guest = wanted[crop] as Wanted;
      const isOutdone =
        isByTradition(main.id, guest.crop.id) &&
        fresh.some((one) => isKnownToHelp(main.id, one.crop.id));
      return isOutdone ? guest.item.id : [];
    }),
  );
}

function proposed(board: Board, { only, within, isAnother = false }: ProposeOptions): Places {
  const { wanted, sites, stored, arrangerFor, worthOf } = board;
  const sizeOf: Board['sizeOf'] = (crop, site, amount) =>
    within && sites[site]?.bed.id !== within ? null : board.sizeOf(crop, site, amount);
  const isFree = (crop: number) =>
    only ? only.has((wanted[crop] as Wanted).item.id) : stored.get(crop)?.isLocked !== true;
  const free = wanted.map((_, crop) => crop).filter(isFree);
  const points = isAnother ? -WEIGHTS.seenBefore : only ? WEIGHTS.stay : 0;
  const leaning = new Map(
    [...stored].map(([crop, { site }]) => [crop, { bedId: (sites[site] as Site).bed.id, points }]),
  );
  const arranger = arrangerFor(isFree, { leaning });
  const kept = new Map(
    [...stored].flatMap(([crop, { site, part }]) => (isFree(crop) ? [] : [[crop, { site, part }]])),
  );
  // What fills the gaps comes after all the others, so that it never costs one of them its place.
  const isFiller = (crop: number) => board.known.isFiller(crop);
  const main = free.filter((crop) => !isFiller(crop));
  const first = search(arranger, { sizeOf, worthOf, kept, free: main });
  const there = first.flatMap((entries, site) =>
    entries.map(({ crop, part }) => [crop, { site, part }] as const),
  );
  const fillers = free.filter(isFiller);
  const found = search(arranger, { sizeOf, worthOf, kept: new Map(there), free: fillers });
  return placesIn(board, found, free);
}

// ── What it says ─────────────────────────────────────────────────────────────

function bedDraftOf(board: Board, site: Site, settled: readonly Settled[]): BedDraft {
  return {
    bed: site.bed,
    placements: settled
      .map((one) => placementOf(board, site, one))
      .sort((a, b) => a.from.localeCompare(b.from) || a.place.from - b.place.from),
    standing: site.standing,
    isUnrecorded: site.since === null,
  };
}

function placementOf(
  board: Board,
  site: Site,
  { crop, part, chance, terms, after, outBy, among }: Settled,
): Placement {
  const { wanted } = board;
  const wish = wanted[crop] as Wanted;
  const { method, from, until } = chance;
  const sowings = outBy ? endedBy(outBy, board, wish, site, chance) : chance.sowings;
  const each = plantsAsked(wish, board.scale.household);
  const plots: Plot[] = among
    ? [{ region: among.region, fit: among.fit }]
    : plotsFor(wish, site, part, sowings.length, each);
  return {
    ...wish,
    ...judged(terms),
    bed: site.bed,
    place: { ...wish.item.place, seasonYear: board.season, bedId: site.bed.id, ...part },
    method,
    sowings: sowings.map((dated, i) => ({ ...dated, ...(plots[i] as Plot) })),
    asked: among ? among.asked : each === null ? null : each * sowings.length,
    from,
    until: outBy ?? until,
    harvest: harvestOf(sowings, outBy ?? until),
    after: after && ('chance' in after ? (wanted[after.crop] as Wanted).crop : after.crop),
    among: among && hostOf(among.host, wanted),
    outBy,
  };
}

function hostOf(
  host: NonNullable<Settled['among']>['host'],
  wanted: Board['wanted'],
): Placement['among'] {
  if (!('chance' in host)) return { crop: host.crop, plantingId: host.plantingId };
  const { crop, item } = wanted[host.crop] as Wanted;
  return { crop, itemId: item.id };
}

/** The dates of a crop that has to be out by a day, for those of its sowings that were to stay longer. */
function endedBy(
  day: ISODate,
  { frost: open, today }: Board,
  { crop, variety }: Wanted,
  { bed }: Site,
  { method, sowings }: Chance,
): Dated[] {
  const ctx = { crop, variety, frost: frostUnderCover(open, bed.cover), today };
  // The bed is cleared within a week of the last harvest, so that has to be sooner as well.
  const last = { from: addDays(day, -14), to: addDays(day, -7) };
  return sowings.map((dated) => {
    const planting = { ...dated, methodId: method.id };
    const until = groundPeriod(planting, ctx)?.until;
    if (until && until <= day) return dated;
    return { ...dated, ...editWindow(planting, 'lastHarvest', last, ctx) };
  });
}

/** From the first picking to the last, or until it is out. */
function harvestOf(sowings: readonly Dated[], until: ISODate): DateWindow | null {
  const pickings = sowings.flatMap(({ plan: { firstHarvest, lastHarvest = firstHarvest } }) =>
    firstHarvest && lastHarvest ? { from: firstHarvest.from, to: lastHarvest.to } : [],
  );
  const from = pickings.map((picking) => picking.from).sort()[0];
  const last = pickings
    .map((picking) => picking.to)
    .sort()
    .at(-1);
  return from && last ? { from, to: until < last ? until : last } : null;
}

// ── How full the plot is ─────────────────────────────────────────────────────

/** The part of the year in which most of a plot is in use. */
const seasonOf = (year: number): Stay => ({ from: `${year}-04-01`, until: `${year}-10-01` });
const SEASON_DAYS = 183;

/** How much of the season something is in the ground, from 0 to 1. */
function shareOfSeason({ from, until }: Stay, year: number): number {
  const season = seasonOf(year);
  const start = from > season.from ? from : season.from;
  const end = until < season.until ? until : season.until;
  return Math.max(0, daysBetween(start, end)) / SEASON_DAYS;
}

const needOf = (board: Board): Need => ({ asked: askedIn(board), room: roomIn(board) });

function askedIn({ wanted, known, season, scale }: Board): number {
  return wanted.reduce((sum, wish, crop) => {
    const { best } = known.usual(crop);
    return best ? sum + askedShare(wish, scale) * shareOfSeason(best, season) : sum;
  }, 0);
}

function roomIn({ sites, scale: { bedM2 }, season }: Board): number {
  return sites.reduce((sum, { areaM2, standing }) => {
    const taken = Array.from({ length: PARTS }, (_, n) => {
      const there = standing.filter(({ mask }) => mask & (1 << n));
      return Math.min(
        1,
        there.reduce((share, stay) => share + shareOfSeason(stay, season), 0),
      );
    });
    return sum + (areaM2 / bedM2) * (1 - taken.reduce((a, b) => a + b, 0) / PARTS);
  }, 0);
}

/** With all of its sowings, in the bed that is nearest to the usual size. */
function plantsIn({ wanted, sites, known, scale }: Board, crop: number): PlantsIn | null {
  const wish = wanted[crop] as Wanted;
  const off = ({ areaM2 }: Site) => Math.abs(areaM2 - scale.bedM2);
  const [site] = sites.toSorted((a, b) => off(a) - off(b));
  if (!site || usualLayout(wish.crop) === 'broadcast') return null;
  const size = sizeIn(wish, site, scale);
  if (size === null) return null;
  const sowings = known.usual(crop).best?.sowings.length ?? 1;
  const each = plantsAsked(wish, scale.household);
  const plots = plotsFor(wish, site, { from: 0, to: size }, sowings, each);
  const plants = plots.reduce((sum, { fit }) => sum + fit.count, 0);
  return { plants, asked: each === null ? plants : each * sowings };
}
