/** Which beds a crop could go in at a time, the best of them first, and why. */
import { problemById } from '../../data/problems';
import { conditionRules, fullLedger, isOrganic, ledgerFor } from '../condition';
import { addDays, daysBetween, yearOf } from '../dates';
import { bedsDrawnOnBy, rootZones, type Surroundings, treesIn } from '../influences';
import { describeReason, describeReasons, formatAbout, listOf } from '../reasons';
import { bedHistory, countsAs, rotationCheck, soilDiseases } from '../rotation';
import {
  type CropChoice,
  cropNoun,
  frostUnderCover,
  groundPeriod,
  isPerennial,
  methodOf,
  seasonYearOf,
  statusOf,
  withHarvests,
  withYear,
} from '../schedule';
import { growTogether } from '../spacing';
import type {
  Amendment,
  Bed,
  Crop,
  FrostDates,
  GrowItem,
  Harvest,
  ISODate,
  Planting,
  ProblemLog,
  Tree,
  Variety,
} from '../types';
import { type Asked, outlookFor, seasonFor } from './index';
import {
  type Neighbour,
  type Period,
  planned,
  type Quantity,
  roomForEach,
  type Slot,
  type Space,
  spaceIn,
} from './slot';
import { daysApart, type Repeat, standIn, usualRepeat } from './stand';
import type { Now } from './words';

/** What is on record about the beds. */
export interface Records {
  beds: readonly Bed[];
  plantings: readonly Planting[];
  harvests: readonly Harvest[];
  amendments: readonly Amendment[];
  problemLogs: readonly ProblemLog[];
  crop: (id: string) => Crop | undefined;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

/** The same, with everything that stands around the beds. */
export type PlotRecords = Records & Surroundings;

/** What is wanted: a crop, with what the grow list or its plan knows about it. */
export type Wanted = Pick<CropChoice, 'crop' | 'variety'> &
  Asked &
  Omit<Quantity, 'times'> & {
    /** Sow the same again later. Absent = once. */
    repeat?: Repeat | undefined;
    /** The plantings that it is by now, if it is a plan already. They make way for themselves. */
    own?: readonly Planting['id'][] | undefined;
  };

/** What a crop on the grow list asks of a bed. */
export const wantedFor = (
  { start, methodId, seasonYear, succession }: Omit<GrowItem, 'id'>,
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
): Wanted => ({
  crop,
  variety,
  start,
  methodId,
  seasonYear,
  repeat: succession ? usualRepeat(crop) : undefined,
});

/**
 * What a planting that is only planned asks of a bed, with its repeat sowings, the first of them
 * first. It keeps its dates until it is too late for them.
 */
export function wantedBy(
  plan: readonly [Planting, ...Planting[]],
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
): Wanted {
  const [first] = plan;
  const { methodId, layout, plantCount, region, bedId } = first;
  const dates = plan.map(({ plan, pinned = [] }) => ({ plan, pinned }));
  const usual = usualRepeat(crop).everyDays;
  const everyDays = daysApart(dates, methodOf(crop, methodId)) ?? usual;
  return {
    crop,
    variety,
    methodId,
    seasonYear: seasonFor(crop, first),
    kept: dates,
    layout,
    plants: plantCount,
    // One that has all of its bed gets all that is free in another.
    fills: bedId !== null && region === undefined,
    repeat: plan.length > 1 ? { everyDays, times: plan.length } : undefined,
    own: plan.map(({ id }) => id),
  };
}

/** The same for one that goes to another bed, with the repeat sowings that nobody has made either. */
export function wantedToMove(
  planting: Planting,
  { plantings, crop: cropOf, variety: varietyOf }: Records,
  today: ISODate,
): Wanted | undefined {
  const { cropId, varietyId } = planting;
  const [crop, variety] = [cropOf(cropId), varietyOf(cropId, varietyId)];
  if (!crop) return undefined;
  const isToCome = (row: Planting) => statusOf(row, today, crop, variety) === 'planned';
  const [first = planting, ...later] = plantings
    .filter((row) => isSameSeries(row, planting) && isToCome(row))
    .sort((a, b) => (a.successionIndex ?? 0) - (b.successionIndex ?? 0));
  return wantedBy([first, ...later], { crop, variety });
}

type InSeries = Pick<Planting, 'id' | 'successionGroupId'>;

/** Whether two plantings are repeat sowings of the same crop, which move together, or are one. */
export const isSameSeries = (a: InSeries, b: InSeries): boolean =>
  a.id === b.id ||
  (a.successionGroupId !== undefined && a.successionGroupId === b.successionGroupId);

export interface Warning {
  id: string;
  level: 'avoid' | 'caution';
  title: string;
  detail: string;
}

/** How well a bed suits, so that the list can say it over the beds and not beside each. */
export type Suits = 'good' | 'possible' | 'poor';

/** How much of the bed is free then. `later` is a bed that the crop can wait for. */
type Room = 'free' | 'part' | 'later' | 'little' | 'full';

export interface BedChoice {
  bed: Bed;
  suits: Suits;
  /** It suits, and no other bed suits better. There can be several of them. */
  isBest: boolean;
  room: Room;
  /**
   * 'Free by then, after the garlic.' or 'Taken by the garlic until about mid Jul.' Nothing when
   * only trees stand in it, because a warning names those.
   */
  roomWords: string;
  /** What speaks for it: "Manured in Nov '26, which this hungry crop likes." */
  goodWords: string[];
  /** Most serious first. */
  warnings: Warning[];
}

/** The same records as the rotation rules read them. */
const rotationContext = (
  { beds, plantings, harvests, amendments, problemLogs, crop }: Records,
  { frost, today }: Now,
) => ({
  beds,
  plantings,
  harvests,
  amendments,
  problemLogs,
  crops: crop,
  problems: problemById,
  frost,
  today,
});

/** Every bed, the best for this crop at this time first. */
export function bedsFor(
  wanted: Wanted,
  all: PlotRecords,
  frost: FrostDates,
  today: ISODate,
): BedChoice[] {
  const own = all.plantings.filter(({ id }) => wanted.own?.includes(id));
  // What shares its ground is not in its way, and what is to grow among it goes along.
  const isOwn = (row: Planting) => own.some((p) => p.id === row.id || growTogether(p, row));
  const others = { ...all, plantings: all.plantings.filter((row) => !isOwn(row)) };
  const amendments = fullLedger(rotationContext(others, { frost, today }));
  const records = { ...others, amendments };
  const judgements = records.beds
    .map((bed) => bedFor({ bed, wanted, records, frost, today }))
    .sort((a, b) => against(a) - against(b) || byName(a.bed.name, b.bed.name));
  const [best] = judgements;
  return judgements.map((judgement) => ({
    ...judgement,
    isBest:
      judgement.suits === 'good' && best !== undefined && against(judgement) === against(best),
  }));
}

/** What is known of a bed before it is compared with the others. */
type Judgement = Omit<BedChoice, 'isBest'>;

const SUITS: readonly Suits[] = ['good', 'possible', 'poor'];
const ROOM_COSTS: Record<Room, number> = { free: 0, part: 1, later: 1.5, little: 2, full: 3 };

/** What speaks against a bed. What speaks for one decides between beds that are equally good. */
const against = ({ suits, room, warnings, goodWords }: Judgement): number =>
  SUITS.indexOf(suits) * 100 +
  ROOM_COSTS[room] +
  warnings.reduce((sum, { level }) => sum + (level === 'avoid' ? 4 : 2), 0) -
  goodWords.length / 10;

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;

interface Question {
  bed: Bed;
  wanted: Wanted;
  records: PlotRecords;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
}

/**
 * How well a bed suits a crop at the time that it would go in there. That is worked out in the same
 * way as for a crop that is put down in the bed, so that it does what its sign says.
 */
function bedFor({ bed, wanted, records, frost: openFrost, today }: Question): Judgement {
  const { crop, variety, start, kept, repeat, plants, fills, layout } = wanted;
  const quantity = { plants, times: repeat?.times, fills, layout };
  const frost = frostUnderCover(openFrost, bed.cover);
  const neighbours = neighboursIn({ bed, wanted, records, frost, today });
  const next = outlookFor(wanted, wanted, frost, today);
  const choice: CropChoice = { crop, variety, method: next.method };
  // On a day that somebody chose, it does not wait for the ground.
  const isDated = !kept && start !== undefined && !next.isPast;
  const { whole: slot, space } = standIn(
    choice,
    { bed, neighbours, frost, today },
    {
      dated: isDated ? planned(next.plan) : undefined,
      kept,
      repeat,
      from: next.start.from,
      season: next.seasonYear,
      spaceOf: (slot) => spaceIn(slot, choice, bed, quantity),
    },
  );
  const room = roomOf(slot, space);

  const { from, until: to, dated } = slot;
  const year = seasonYearOf(dated.plan) ?? yearOf(from);
  const context = rotationContext(records, { frost: openFrost, today });
  const history = bedHistory(bed.id, context, year);
  const check = rotationCheck(
    { crop, year, from, to, ...(variety && { variety }) },
    history,
    soilDiseases(bed.id, context),
  );
  const soil = conditionRules(bed, records.amendments, crop, from);
  const site = siteOf(bed, records);
  const warnings: Warning[] = [
    ...(check.level === 'ok'
      ? []
      : [
          {
            id: 'rotation',
            level: check.level,
            title: 'Too soon',
            detail: describeReasons(check.reasons, { year: check.season }),
          },
        ]),
    ...soil.flatMap(({ rule, level, title, reasons }) =>
      level === 'tip' ? [] : [{ id: rule, level, title, detail: describeReasons(reasons) }],
    ),
    ...siteWarnings(site, { crop, from, today }),
  ].sort((a, b) => Number(b.level === 'avoid') - Number(a.level === 'avoid'));
  return {
    bed,
    suits: suitsFrom(room, warnings),
    room,
    roomWords:
      site.trees > 0 && neighbours.length === 0
        ? ''
        : roomWords({ slot, space, wanted, neighbours, today }),
    goodWords: [
      ...feedWords(bed, crop, records.amendments, from),
      ...followWords(crop, history, from, records),
    ],
    warnings,
  };
}

/** With more of it free than this, all of it is. Areas are sampled, and nobody minds a corner. */
const MOST_FREE = 0.95;

function roomOf({ free, follows }: Slot, space: Space): Room {
  if (space === 'none') return 'full';
  if (space !== 'enough') return 'little';
  if (follows) return 'later';
  return free.freeFraction > MOST_FREE ? 'free' : 'part';
}

function suitsFrom(room: Room, warnings: readonly Warning[]): Suits {
  if (room === 'full' || warnings.some((w) => w.level === 'avoid')) return 'poor';
  return warnings.length > 0 || room === 'later' || room === 'little' ? 'possible' : 'good';
}

// ── What speaks for a bed ────────────────────────────────────────────────────

/** Manure or compost feeds a bed for about this long. */
const FED_DAYS = 365;

/** For a hungry crop: when the bed was fed, if that was not too long ago. */
function feedWords(
  bed: Bed,
  crop: Crop,
  amendments: readonly Amendment[],
  from: ISODate,
): string[] {
  if (crop.manure !== 'wants') return [];
  const fed = ledgerFor(bed.id, amendments, from).findLast(isOrganic);
  if (!fed || daysBetween(fed.date, from) >= FED_DAYS) return [];
  const reason = describeReason({ kind: 'amendment', amendment: fed.kind, date: fed.date });
  return [`${reason}, which this hungry crop likes.`];
}

/** For a crop that does well after what was in the bed last. */
function followWords(
  crop: Crop,
  history: ReturnType<typeof bedHistory>,
  from: ISODate,
  { crop: cropOf }: Records,
): string[] {
  const before = history
    .flatMap(({ crops }) => crops)
    .filter(({ to, failed }) => !failed && to && to <= from && to > addDays(from, -FED_DAYS));
  const nouns = before.flatMap(({ cropId, group }) => {
    const known = cropId ? cropOf(cropId) : undefined;
    const suits =
      known && [known.id, group, countsAs(known)].some((id) => crop.goodAfter.includes(id));
    return suits ? cropNoun(known) : [];
  });
  return nouns.length > 0 ? [`Good after ${theNouns(nouns)}.`] : [];
}

// ── What it is kept for ──────────────────────────────────────────────────────

/** Which crops a bed is for, by its settings: any of them, those that stay, or none. */
export type KeptFor = 'any' | 'staying' | 'trees' | 'seedlings' | 'rest';

/** A bed for crops that stay belongs to the trees that stand in it, if there are any. */
export function keptFor(
  bed: Pick<Bed, 'use' | 'shape'>,
  trees: readonly Pick<Tree, 'x' | 'y'>[],
): KeptFor {
  switch (bed.use) {
    case 'annual':
      return 'any';
    case 'perennial':
      return treesIn(bed, trees).length > 0 ? 'trees' : 'staying';
    case 'nursery':
      return 'seedlings';
    case 'fallow':
      return 'rest';
  }
}

const KEPT: Record<Exclude<KeptFor, 'any'>, string> = {
  staying: 'Kept for crops that stay',
  trees: 'Kept for its trees',
  seedlings: 'Kept for seedlings',
  rest: 'Resting this year',
};

/** What is settled about a bed, whichever crop is to go in and whenever. */
interface Site {
  kept: KeptFor;
  /** How many trees stand in it. */
  trees: number;
  /** The trees and hedges, wherever they stand, that take some of its water. The thirstiest first. */
  drinkers: string[];
  /** The share of its water that they take together in summer. */
  thirstPct: number;
}

function siteOf(bed: Pick<Bed, 'id' | 'shape' | 'use'>, around: Surroundings): Site {
  const drinkers = rootZones(around)
    .map(({ id, name }) => ({ name, pct: bedsDrawnOnBy(id, [bed], around)[0]?.sharePct ?? 0 }))
    .filter(({ pct }) => pct > 0)
    .sort((a, b) => b.pct - a.pct);
  // Each share is of what the crops and that one plant use, so they do not just add up.
  const uptake = drinkers.reduce((sum, { pct }) => sum + pct / (100 - pct), 0);
  return {
    kept: keptFor(bed, around.trees),
    trees: treesIn(bed, around.trees).length,
    drinkers: [...new Set(drinkers.map(({ name }) => name))],
    thirstPct: (100 * uptake) / (1 + uptake),
  };
}

/** Roots that take less than this of the water in a bed are no reason to look for another. */
const THIRSTY_PCT = 20;

/** A crop that is to go in on a day. */
interface Newcomer {
  crop: Crop;
  from: ISODate;
  today: ISODate;
}

/** What speaks against a bed, by its settings and by the trees and hedges in it and around it. */
export const warningsAt = (
  bed: Pick<Bed, 'id' | 'shape' | 'use'>,
  around: Surroundings,
  newcomer: Newcomer,
): Warning[] => siteWarnings(siteOf(bed, around), newcomer);

function siteWarnings(site: Site, { crop, from, today }: Newcomer): Warning[] {
  const { kept, trees, thirstPct } = site;
  const takesIt =
    kept === 'any' ||
    (kept === 'staying' && isPerennial(crop)) ||
    // Next year it is there for crops again.
    (kept === 'rest' && yearOf(from) > yearOf(today));
  const warnings: Warning[] = [];
  if (!takesIt) {
    const detail = [
      ...(kept === 'trees' ? [treeWords(site)] : []),
      'You can change what it is for in its settings.',
    ].join(' ');
    warnings.push({ id: 'kept', level: 'avoid', title: KEPT[kept], detail });
  }
  if (kept !== 'trees' && (trees > 0 || thirstPct >= THIRSTY_PCT)) {
    const standing = trees === 1 ? 'A tree stands in it' : 'Trees stand in it';
    const title = trees > 0 ? standing : 'Thirsty roots';
    warnings.push({ id: 'trees', level: 'caution', title, detail: treeWords(site) });
  }
  return warnings;
}

/** 'Apple tree and Plum tree take about 30% of its water in summer.' */
function treeWords({ trees, drinkers, thirstPct }: Site): string {
  // Too small yet to take any.
  if (drinkers.length === 0) return `Leave room for ${trees === 1 ? 'it' : 'them'} to grow.`;
  // To the nearest 5%, because it is an estimate.
  const about = Math.round(thirstPct / 5) * 5;
  const share = about > 0 ? `about ${about}%` : 'a little';
  const verb = drinkers.length > 1 ? 'take' : 'takes';
  return `${listOf(drinkers, 'and')} ${verb} ${share} of its water in summer.`;
}

// ── What is there ────────────────────────────────────────────────────────────

function neighboursIn({ bed, records, frost, today }: Question): Neighbour[] {
  const { plantings, harvests, crop: cropOf, variety: varietyOf } = records;
  return plantings.flatMap((row) => {
    const crop = cropOf(row.cropId);
    if (row.bedId !== bed.id || !crop) return [];
    const ctx = { crop, variety: varietyOf(row.cropId, row.varietyId), frost, today };
    const ground = groundPeriod(withHarvests(row, harvests), ctx);
    if (!ground || (ground.until !== null && ground.until <= today)) return [];
    return [{ id: row.id, region: row.region, noun: cropNoun(crop), ...ground }];
  });
}

/** Nobody knows since when the oldest crops have been there. */
const isThere = (n: Neighbour, { from, until }: Period) =>
  (n.until === null || n.until > from) && (until === null || n.from === null || n.from < until);

/** The last of some days, or null when one of them never comes. */
const latest = (days: readonly (ISODate | null)[]): ISODate | null =>
  days.includes(null) ? null : (days.toSorted().at(-1) ?? null);

const theNouns = (nouns: readonly string[]) =>
  listOf(
    [...new Set(nouns)].map((noun) => `the ${noun}`),
    'and',
  );
const nounsOf = (some: readonly Neighbour[]) => theNouns(some.map(({ noun }) => noun));

/** 'late Apr', or 'late Apr 2028' when that is a long time off. */
const aboutDay = (day: ISODate, today: ISODate) => withYear(formatAbout(day), day, today);

function roomWords({
  slot,
  space,
  wanted,
  neighbours,
  today,
}: {
  slot: Slot;
  space: Space;
  wanted: Wanted;
  neighbours: readonly Neighbour[];
  today: ISODate;
}): string {
  const { from, free, follows } = slot;
  const there = neighbours.filter((n) => isThere(n, slot));
  if (space === 'none') {
    const last = latest(there.map((n) => n.until));
    return `Taken by ${nounsOf(there)}${last ? ` until about ${aboutDay(last, today)}` : ''}.`;
  }
  const isAll = free.freeFraction > MOST_FREE;
  if (space === 'enough' && isAll && !follows) {
    const before = neighbours.filter((n) => n.until !== null && n.until <= from);
    if (before.length > 0) return `Free by then, after ${nounsOf(before)}.`;
    if (there.length > 0) return `Free, with room left by ${nounsOf(there)}.`;
    return neighbours.length > 0 ? `Free until ${nounsOf(neighbours)}.` : 'Nothing in it.';
  }
  const usual = {
    tight: 'Hardly room for one plant',
    little: 'Only a little of it is free',
    enough: isAll ? 'Free' : 'Part of it is free',
  }[space];
  const { plants, repeat, fills, layout } = wanted;
  const times = repeat?.times ?? 1;
  let room = usual;
  if (plants && space !== 'enough' && free.largest) {
    const each = roomForEach(free.largest, wanted, { times, fills, layout });
    room = `Room for ${each * times} of the ${plants * times}`;
  }
  if (follows) {
    const { by, isHurried, neighbours: leaving } = follows;
    const nouns = nounsOf(leaving);
    const then = isHurried ? `if ${nouns} can be out by then` : `after ${nouns}`;
    return `${room} from about ${aboutDay(by, today)}, ${then}.`;
  }
  return there.length > 0 ? `${room}, beside ${nounsOf(there)}.` : `${room}.`;
}
