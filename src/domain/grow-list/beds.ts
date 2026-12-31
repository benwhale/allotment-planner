/** Which beds a crop could go in at a time, the best of them first, and why. */
import { problemById } from '../../data/problems';
import { conditionRules, fedOn, fullLedger, leavesItHungry } from '../condition';
import { addDays, yearOf } from '../dates';
import {
  bedsDrawnOnBy,
  lackOfSun,
  rootZones,
  type Surroundings,
  summerSunOn,
  treesIn,
} from '../influences';
import { describeReason, describeReasons, listOf } from '../reasons';
import { bedHistory, countsAs, rotationCheck, rotationTitle, soilDiseases } from '../rotation';
import {
  cropNoun,
  frostUnderCover,
  isLikeOutside,
  isPerennial,
  seasonYearOf,
  withHarvests,
} from '../schedule';
import { type Standing, standing } from '../sharing';
import { growTogether } from '../spacing';
import type {
  Amendment,
  Bed,
  Crop,
  FrostDates,
  Harvest,
  ISODate,
  Planting,
  ProblemLog,
  Tree,
  Variety,
} from '../types';
import { foundAlone, foundWith, neighbourFrom, type Room, sharedThere, theNouns } from './room';
import type { Place } from './slot';
import { aloneIn, isGoing, sharedIn, type Wanted } from './wanted';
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

export interface Warning {
  id: string;
  level: 'avoid' | 'caution';
  title: string;
  detail: string;
}

/** How well a bed suits, so that the list can say it over the beds and not beside each. */
export type Suits = 'good' | 'possible' | 'poor';

export interface BedChoice {
  bed: Bed;
  suits: Suits;
  /** It suits, and no other bed suits better. There can be several of them. */
  isBest: boolean;
  room: Room;
  /**
   * 'Free by then, after the garlic.', 'Taken by the garlic until about mid Jul.' or 'Among the
   * sweetcorn.' Nothing when only trees stand in it, because a warning names those.
   */
  roomWords: string;
  /** What speaks for it: "Manured in Nov '26, which this hungry crop likes." */
  goodWords: string[];
  /** Small things to know about it that are no warnings. */
  noteWords?: string;
  /** How much of its own family the bed had lately, from 0 to 1, so that a plan rotates. */
  repeat: number;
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
  records: PlotRecords,
  frost: FrostDates,
  today: ISODate,
  warmth?: Place['warmth'],
): BedChoice[] {
  const all = standingIn(records, frost, today);
  const own = all.filter(({ planting: { id } }) => wanted.own?.includes(id));
  // What shares its ground is not in its way, and what is to grow among it goes along.
  const isOwn = (row: Planting) =>
    isGoing(row, own) || own.some(({ planting }) => growTogether(planting, row));
  const others = { ...records, plantings: records.plantings.filter((row) => !isOwn(row)) };
  const amendments = fullLedger(rotationContext(others, { frost, today }));
  const plot = {
    wanted,
    records: { ...others, amendments },
    all,
    own,
    isOwn,
    frost,
    today,
    warmth,
  };
  const judgements = records.beds
    .map((bed) => bedFor(bed, plot))
    .sort((a, b) => against(a) - against(b) || byName(a.bed.name, b.bed.name));
  const [best] = judgements;
  return judgements.map((judgement) => ({
    ...judgement,
    isBest:
      judgement.suits === 'good' && best !== undefined && against(judgement) === against(best),
  }));
}

/** Everything on the plot, with the time that it is in the ground. */
function standingIn(records: Records, frost: FrostDates, today: ISODate): Standing[] {
  const { beds, plantings, harvests, crop: cropOf, variety: varietyOf } = records;
  return plantings.flatMap((row) => {
    const crop = cropOf(row.cropId);
    if (!crop) return [];
    const variety = varietyOf(row.cropId, row.varietyId);
    const bed = beds.find(({ id }) => id === row.bedId);
    const there = bed ? frostUnderCover(frost, bed.cover) : frost;
    return [standing(withHarvests(row, harvests), { crop, variety, frost: there, today })];
  });
}

/** What is known of a bed before it is compared with the others. */
type Judgement = Omit<BedChoice, 'isBest'>;

const SUITS: readonly Suits[] = ['good', 'possible', 'poor'];
const ROOM_COSTS: Record<Room, number> = {
  free: 0,
  shared: 0.5,
  part: 1,
  later: 1.5,
  little: 2,
  full: 3,
};

/** What speaks against a bed. What speaks for one decides between beds that are equally good. */
const against = ({ suits, room, repeat, warnings, goodWords }: Judgement): number =>
  SUITS.indexOf(suits) * 100 +
  ROOM_COSTS[room] +
  warnings.reduce((sum, { level }) => sum + (level === 'avoid' ? 4 : 2), 0) +
  2 * repeat -
  goodWords.length / 10;

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;

/** The plot as it is for what is wanted. */
interface Plot extends Now {
  wanted: Wanted;
  /** Without its own plantings and those that go with them. */
  records: PlotRecords;
  all: readonly Standing[];
  /** The plan that it is by now. */
  own: readonly Standing[];
  isOwn: (row: Planting) => boolean;
  warmth: Place['warmth'];
}

/**
 * How well a bed suits a crop at the time that it would go in there. That is worked out in the same
 * way as for a crop that is put down in the bed, so that it does what its sign says.
 */
function bedFor(bed: Bed, plot: Plot): Judgement {
  const { wanted, records, all, own, isOwn, today } = plot;
  const { crop, variety } = wanted;
  const frost = frostUnderCover(plot.frost, bed.cover);
  const here = all.filter(({ planting }) => planting.bedId === bed.id && !isOwn(planting));
  const neighbours = here.flatMap((one) => neighbourFrom(one, today));
  const warmth = isLikeOutside(bed.cover) ? plot.warmth : null;
  const place = { bed, neighbours, frost, today, warmth };
  const alone = aloneIn(wanted, place);
  const comesFrom = records.beds.find(({ id }) => id === own[0]?.planting.bedId);
  const shared =
    sharedThere(own[0], bed, all) ??
    sharedIn(wanted, alone, { place, bedId: bed.id, all, from: comesFrom });
  const found = shared ? foundWith(shared, bed, wanted) : foundAlone(alone, wanted, place);
  const { room, plan, from, until: to } = found;

  const year = seasonYearOf(plan) ?? yearOf(from);
  const context = rotationContext(records, plot);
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
            title: rotationTitle(check.reasons),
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
    roomWords: site.trees > 0 && neighbours.length === 0 ? '' : found.roomWords,
    goodWords: [
      ...found.goodWords,
      ...feedWords(bed, crop, records.amendments, from),
      ...followWords(
        crop,
        history,
        from,
        records,
        fedOn(bed.id, records.amendments, from) !== undefined,
      ),
    ],
    ...(check.note && { noteWords: describeReasons(check.note) }),
    repeat: check.repeat,
    warnings,
  };
}

function suitsFrom(room: Room, warnings: readonly Warning[]): Suits {
  if (room === 'full' || warnings.some((w) => w.level === 'avoid')) return 'poor';
  return warnings.length > 0 || room === 'later' || room === 'little' ? 'possible' : 'good';
}

// ── What speaks for a bed ────────────────────────────────────────────────────

/** Longer ago than this does nothing for the next crop. */
const BEFORE_DAYS = 365;

/** For a hungry crop: when the bed was fed, if that was not too long ago. */
function feedWords(
  bed: Bed,
  crop: Crop,
  amendments: readonly Amendment[],
  from: ISODate,
): string[] {
  if (crop.manure !== 'wants') return [];
  const fed = fedOn(bed.id, amendments, from);
  if (!fed) return [];
  const reason = describeReason({ kind: 'amendment', amendment: fed.kind, date: fed.date });
  return [`${reason}, which ${crop.family === 'fabaceae' ? 'it' : 'this hungry crop'} likes.`];
}

/** For a crop that does well after what was in the bed last. */
function followWords(
  crop: Crop,
  history: ReturnType<typeof bedHistory>,
  from: ISODate,
  { crop: cropOf }: Records,
  isFed: boolean,
): string[] {
  const before = history
    .flatMap(({ crops }) => crops)
    .filter(({ to, failed }) => !failed && to && to <= from && to > addDays(from, -BEFORE_DAYS));
  const nouns = before.flatMap(({ cropId, group }) => {
    const known = cropId ? cropOf(cropId) : undefined;
    const suits =
      known &&
      (isFed || !leavesItHungry(known, crop)) &&
      [known.id, group, countsAs(known)].some((id) => crop.goodAfter.includes(id));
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
export interface Site {
  kept: KeptFor;
  /** How many trees stand in it. */
  trees: number;
  /** The trees and hedges, wherever they stand, that take some of its water. The thirstiest first. */
  drinkers: string[];
  /** The share of its water that they take together in summer. */
  thirstPct: number;
  /** Hours of direct sun on a clear day in June. */
  sunHours: number;
}

export function siteOf(bed: Pick<Bed, 'id' | 'shape' | 'use'>, around: Surroundings): Site {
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
    sunHours: summerSunOn(bed, around),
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
  const { kept, trees, thirstPct, sunHours } = site;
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
  const lack = lackOfSun(crop.sun, sunHours);
  if (lack && takesIt) {
    const reason = { kind: 'sun', hours: sunHours, need: crop.sun } as const;
    warnings.push({ id: 'sun', level: 'caution', title: lack, detail: describeReasons([reason]) });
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
