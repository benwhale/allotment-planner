/**
 * Works out what an arrangement of crops comes to, bed by bed. The crops of a bed are settled in the
 * order in which they would go in at their best time. Each goes in then if its part of the bed is
 * free, and otherwise once the others have made way.
 */
import { fedOn, leavesItHungry, restDaysOf } from '../condition';
import { addDays, daysBetween } from '../dates';
import { area, localBedShape } from '../geometry';
import {
  type BedHistory,
  countsAs,
  daysBefore,
  groundSpan,
  type HistoryCrop,
  rotationCheck,
  rotationRules,
  seasonShare,
  worstLevel,
} from '../rotation';
import { canLiftAll } from '../schedule';
import {
  areGoodNeighbours,
  guestsFor,
  hasKnownHelp,
  isKnownToHelp,
  isNeighbourByTradition,
  neighbourWords,
} from '../sharing';
import type { Bed, Crop, ISODate, Reason, Rect, RotationGroup, Shape } from '../types';
import { canShare, isInTime, type Shared } from './among';
import { type Con, isAvoided, rotationTerms, sumOf, type Term } from './fits';
import type { Knowledge } from './knowledge';
import { cut, INSIDE, isWhole, maskFor, PARTS, type Part, partOf } from './parts';
import type { Site, Standing } from './sites';
import { type Chance, FOR_GOOD, isTogether, type Stay, type Wanted } from './timing';
import { WEIGHTS } from './weights';

/** A crop of the list, by its number, in a part of a bed. */
export interface Entry {
  crop: number;
  part: Part;
}

/** The crops of every bed, in the order of the beds. */
export type Arrangement = readonly (readonly Entry[])[];

/** One that is settled: when it is there, and what speaks for it and against it. */
export interface Settled extends Entry {
  chance: Chance;
  terms: Term[];
  /** It waits for this one to make way. */
  after: Standing | Settled | null;
  /** The day by which it has to be out for another, when that is sooner than it would have been. */
  outBy: ISODate | null;
  /** It grows among this one, on the same ground. */
  among: (Shared & { host: Standing | Settled }) | null;
}

export interface BedPlan {
  points: number;
  /** In the order in which they were settled. */
  settled: Settled[];
}

export interface Arranger extends Pick<Knowledge, 'wanted' | 'sites' | 'usual'> {
  /** What some crops come to in a bed. Null when one of them has no room or should not be there. */
  settle(site: number, entries: readonly Entry[]): BedPlan | null;
  /** The same with one crop more. */
  settleWith(site: number, entries: readonly Entry[], entry: Entry): BedPlan | null;
  /** The parts of a bed that have a crop in them now that this one can grow among. */
  sharedParts(site: number, entries: readonly Entry[], crop: number): Part[];
  /** How many arrangements of a bed were worked out so far: the measure of the effort. */
  effort(): number;
}

export interface ArrangerOptions {
  /**
   * These are where the owner wants them, whether there is room or not. No other crop makes them go
   * in later than on this day, which is when they go in now.
   */
  held: ReadonlyMap<number, ISODate>;
  /** This one can go where it had better not, because its owner is choosing a bed for it. */
  chosen?: number;
  /** Crops that had better be in a bed, or had better not, for the sake of what is there now. */
  leaning?: ReadonlyMap<number, { bedId: Bed['id']; points: number }>;
}

/** Something in the bed, for as long as it is there. */
interface Present {
  mask: number;
  region?: Shape;
  from: ISODate;
  /** The day from which something else can go in. */
  until: ISODate;
  /** How long the ground rests before that day once it is out. */
  restDays: number;
  /** The day from which it can make way, which can be sooner than it would by itself. */
  soonest: ISODate;
  crop: Crop;
  group: RotationGroup;
  source: Standing | Settled;
}

/** A green manure has to rot down first. */
const restAfter = ({ category }: Crop) =>
  category === 'green-manure' ? restDaysOf({ kind: 'green-manure-dug-in' }) : 0;
const later = (day: ISODate, days: number) =>
  day === FOR_GOOD || days === 0 ? day : addDays(day, days);
/** The day on which it is out. */
const outOn = ({ until, restDays }: Present) => later(until, -restDays);

/** Without the rest of its ground after it. */
const whileThere = (one: Present): Stay => ({ from: one.from, until: outOn(one) });

const isSettled = (source: Standing | Settled): source is Settled => 'chance' in source;

/** A time at which a part of a bed is free for as long as a crop needs it. */
interface Option {
  chance: Chance;
  terms: Term[];
  after: Present | null;
  /** They have to be out sooner for it. */
  hurried: Present[];
  /** The one that it grows among. */
  sharing?: { host: Present; shared: Shared };
}

export function createArranger(
  known: Knowledge,
  { held, chosen, leaning }: ArrangerOptions,
): Arranger {
  const { season, wanted, sites, timing, placeTerms, timeTerms, soilWaits, byStart, isFiller } =
    known;

  /** The best time for a crop, with others in its part of the bed. */
  function optionIn({ crop, part }: Entry, site: number, others: Present[]): Option | null {
    const { best, between, isDated } = timing(crop, site);
    if (!best) return null;
    const waits = soilWaits(crop, site);
    const restDays = restAfter((wanted[crop] as Wanted).crop);
    const days = new Set([best.from, ...waits.map((wait) => wait.day)]);
    const isLast = isFiller(crop);
    if (!isDated) {
      for (const other of others) {
        days.add(other.until);
        // Nothing is lifted sooner for what only fills the gaps.
        if (!isLast) days.add(other.soonest);
      }
    }
    let found: (Option & { points: number }) | null = null;
    for (const day of days) {
      if (day < best.from || day === FOR_GOOD) continue;
      const leaving = others.filter((other) => other.from <= day && other.until > day);
      if (leaving.some((other) => isLast || other.soonest > day)) continue;
      const next = others.map((other) => other.from).filter((from) => from > day);
      const until = later(next.sort()[0] ?? FOR_GOOD, -restDays);
      const isBest = isDated || (day === best.from && best.until <= until);
      const chance = isBest ? best : between(day, until);
      if (!chance) continue;
      const stay = { from: chance.from, until: later(chance.until, restDays) };
      if (others.some((other) => !leaving.includes(other) && isTogether(other, stay))) continue;
      const hurried = leaving.filter((other) => other.until > chance.from);
      const days = hurried.reduce((sum, { until }) => sum + daysBetween(chance.from, until), 0);
      const wait = chance.from > best.from && waits.find((one) => one.day === day);
      const terms: Term[] = [
        ...timeTerms(crop, site, part, chance),
        { points: (-WEIGHTS.hurriedWeek * days) / 7 },
      ];
      if (wait) {
        const text = `It goes in later than is best, to leave time ${wait.why}`;
        terms.push({ points: 0, note: { kind: 'text', text } });
      }
      const points = sumOf(terms);
      if (found && found.points >= points) continue;
      const before = others.filter((other) => other.until <= day || leaving.includes(other));
      const isWaiting = chance.from > best.from && !wait;
      found = { chance, terms, points, after: isWaiting ? lastOf(before) : null, hurried };
    }
    return found;
  }

  /** At the same time as another crop, on the ground of that one. */
  function sharedIn({ crop, part }: Entry, site: number, others: Present[]): Option | null {
    const mask = maskFor(part) & INSIDE;
    let found: (Option & { points: number }) | null = null;
    for (const host of others) {
      const { source } = host;
      if ((host.mask & INSIDE) !== mask || !canShare(host, wanted[crop] as Wanted)) continue;
      const shared = isSettled(source) && source.among ? null : known.among(crop, site, source);
      if (!shared) continue;
      const { chance } = shared;
      const partner = guestsFor(host.crop.id).find(({ cropId }) => cropId === cropAt(crop).id);
      // Tradition makes way for what is known to help, and leaves room for it by what is planted.
      // One that has its place there stays until something takes it.
      if (partner?.isTradition && !held.has(crop) && isOutdone(host)) continue;
      const isLate = partner?.helps && !isInTime(partner.helps, chance, host.from);
      const why = isLate ? undefined : partner?.why?.replace(/\.$/, '');
      const reason: Reason | undefined =
        shared.reason ?? (why ? { kind: 'text', text: why } : undefined);
      const helps = partner?.isTradition ? WEIGHTS.tradition : WEIGHTS.helps;
      const worth = isLate ? 0 : partner?.helps ? helps : WEIGHTS.among;
      const stay = { from: chance.from, until: later(chance.until, restAfter(cropAt(crop))) };
      if (others.some((other) => other !== host && isTogether(other, stay))) continue;
      const terms: Term[] = [
        ...timeTerms(crop, site, part, chance),
        { points: worth, ...(reason && { pro: reason }) },
      ];
      const points = sumOf(terms);
      if (found && found.points >= points) continue;
      found = { chance, terms, points, after: null, hurried: [], sharing: { host, shared } };
    }
    return found;
  }
  const isOutdone = ({ crop, source }: Present): boolean =>
    isSettled(source)
      ? wanted.some((one) => isKnownToHelp(crop.id, one.crop.id))
      : hasKnownHelp(crop.id);
  const cropAt = (crop: number): Crop => (wanted[crop] as Wanted).crop;

  /** The main crops come first, then what grows among them, and then what fills the gaps. */
  function inTurn(entries: readonly Entry[]): Entry[] {
    const turnOf = ({ crop, part }: Entry) => {
      if (isFiller(crop)) return 2;
      const isGuest = entries.some(
        (other) =>
          other.crop !== crop &&
          other.part.from === part.from &&
          other.part.to === part.to &&
          canShare({ crop: cropAt(other.crop) }, wanted[crop] as Wanted),
      );
      return isGuest ? 1 : 0;
    };
    return entries.toSorted((a, b) => turnOf(a) - turnOf(b) || byStart(a, b));
  }

  /** At its best time, although something else has the ground then. */
  function crowdedIn({ crop, part }: Entry, site: number, others: Present[]): Option | null {
    const { best } = timing(crop, site);
    if (!best) return null;
    const last = lastOf(others.filter((other) => isTogether(other, best)));
    const terms = timeTerms(crop, site, part, best);
    if (!last) return { chance: best, terms, after: null, hurried: [] };
    const until = last.until === FOR_GOOD ? null : last.until;
    const reasons: Reason[] = [{ kind: 'taken', cropId: last.crop.id, until }];
    const con: Con = { level: 'caution', title: until ? 'No room yet' : 'No room', reasons };
    const crowded = { points: -WEIGHTS.crowded, con };
    return { chance: best, terms: [...terms, crowded], after: null, hurried: [] };
  }

  function settle(at: number, entries: readonly Entry[]): BedPlan | null {
    const site = sites[at] as Site;
    const present = site.standing.map((standing): Present => {
      const restDays = restAfter(standing.crop);
      const until = later(standing.until, restDays);
      return { ...standing, until, soonest: until, restDays, source: standing };
    });
    const settled: Settled[] = [];
    const isStaying = ({ source }: Present) => !isSettled(source) || held.has(source.crop);
    for (const entry of inTurn(entries)) {
      const { crop, part } = entry;
      const mask = maskFor(part);
      const inPart = present.filter((other) => other.mask & mask);
      const alone = optionIn(entry, at, inPart);
      const shared = sharedIn(entry, at, inPart);
      const isBetter = !alone || (shared && sumOf(shared.terms) > sumOf(alone.terms));
      const free = isBetter ? shared : alone;
      const hold = held.get(crop);
      const isPutOff = hold !== undefined && (!free || free.chance.from > hold);
      if (isPutOff && !inPart.every(isStaying)) return null;
      const option = free ?? (hold === undefined ? null : crowdedIn(entry, at, inPart));
      if (!option) return null;

      const { chance, after, hurried, sharing } = option;
      for (const other of hurried) {
        other.until = chance.from;
        if (isSettled(other.source)) other.source.outBy = outOn(other);
      }
      const wish = wanted[crop] as Wanted;
      const beside = present.filter(
        (other) => !inPart.includes(other) && isTogether(whileThere(other), chance),
      );
      const region = isWhole(part) ? undefined : cut(site.ground, part);
      const lean = leaning?.get(crop);
      const terms = [
        ...placeTerms(crop, at),
        ...option.terms,
        ...companyTerms(wish.crop, beside),
        ...orderTerms(wish, { season, site, option, present, inPart, region }),
        { points: lean?.bedId === site.bed.id ? lean.points : 0 },
      ];
      if (isAvoided(terms) && hold === undefined && chosen !== crop) return null;
      const done: Settled = {
        ...entry,
        chance,
        terms,
        after: after?.source ?? null,
        outBy: null,
        among: sharing ? { ...sharing.shared, host: sharing.host.source } : null,
      };
      settled.push(done);
      const { from, until, soonest } = chance;
      const restDays = restAfter(wish.crop);
      present.push({
        mask,
        ...(region && { region }),
        from,
        until: later(until, restDays),
        soonest: later(canLiftAll(wish.crop) ? soonest : until, restDays),
        restDays,
        crop: wish.crop,
        group: countsAs(wish.crop),
        source: done,
      });
    }
    for (const { part, chance, terms } of settled) {
      const there = present.filter((other) => isTogether(whileThere(other), chance));
      terms.push({ points: -WEIGHTS.loose * looseSides(part, there) });
    }
    return { settled, points: settled.reduce((sum, { terms }) => sum + sumOf(terms), 0) };
  }

  const plans = sites.map(() => new Map<string, BedPlan | null>());
  let effort = 0;
  function planOf(site: number, entries: readonly Entry[]): BedPlan | null {
    const known = plans[site] as Map<string, BedPlan | null>;
    const key = entries.map(numberOf).sort(upwards).join();
    let found = known.get(key);
    if (found === undefined) {
      effort++;
      found = settle(site, entries);
      known.set(key, found);
    }
    return found;
  }

  // Most beds are the same from one try to the next, down to the very list of their crops. So nine
  // questions in ten have been asked before, and a list and a number are quicker than a key.
  const asked = sites.map(() => new WeakMap<readonly Entry[], Map<number, BedPlan | null>>());
  function answer(site: number, entries: readonly Entry[], entry?: Entry): BedPlan | null {
    const bySite = asked[site] as WeakMap<readonly Entry[], Map<number, BedPlan | null>>;
    let answers = bySite.get(entries);
    if (!answers) {
      answers = new Map();
      bySite.set(entries, answers);
    }
    const number = entry ? numberOf(entry) : -1;
    let found = answers.get(number);
    if (found === undefined) {
      found = planOf(site, entry ? [...entries, entry] : entries);
      answers.set(number, found);
    }
    return found;
  }
  return {
    wanted,
    sites,
    usual: known.usual,
    effort: () => effort,
    sharedParts(site, entries, crop) {
      const guest = wanted[crop] as Wanted;
      const standing = sites[site]?.standing ?? [];
      return [
        ...entries.flatMap(({ crop: other, part }) =>
          other !== crop && canShare({ crop: cropAt(other) }, guest) ? part : [],
        ),
        ...standing.flatMap((one) => (canShare(one, guest) ? (partOf(one.mask) ?? []) : [])),
      ];
    },
    settle: (site, entries) => answer(site, entries),
    settleWith: answer,
  };
}

/** No other crop or part has the same. */
const numberOf = ({ crop, part }: Entry): number => (crop * 16 + part.from) * 16 + part.to;
const upwards = (a: number, b: number): number => a - b;

/** The one that is there the longest. */
const lastOf = (some: readonly Present[]): Present | null =>
  some.reduce<Present | null>((last, one) => (last && last.until >= one.until ? last : one), null);

/**
 * Potato plants are where blight starts each year, and it goes on from there to tomatoes
 * (https://www.rhs.org.uk/disease/tomato-blight). So the two do better in different beds, although
 * they are one family.
 */
const BLIGHT = 'late-blight';
const catchesBlight = ({ problems }: Crop) =>
  problems.some(({ problemId }) => problemId === BLIGHT);
const isPotato = ({ glyph }: Crop) => glyph === 'potato';

/** What stands beside it in the bed at the same time, as far as it has a place in the rotation. */
function companyTerms(crop: Crop, beside: readonly Present[]): Term[] {
  const group = countsAs(crop);
  if (!rotationRules[group]) return [];
  const groups = new Set(
    beside.flatMap((other) => (rotationRules[other.group] ? other.group : [])),
  );
  const isKin = groups.delete(group);
  const friends = beside.filter((other) => areGoodNeighbours(crop.id, other.crop.id));
  const why = friends.map((other) => neighbourWords(crop.id, other.crop.id)).find(Boolean);
  const isKnown = friends.some((other) => !isNeighbourByTradition(crop.id, other.crop.id));
  const byTradition = friends.length > 0 ? WEIGHTS.neighbourTradition : 0;
  const gain = isKnown ? WEIGHTS.neighbours : byTradition;
  const mixed: Term = {
    points: gain - WEIGHTS.mixed * groups.size,
    ...(why && { pro: { kind: 'text', text: why } }),
  };
  const spreader = beside.find(
    (other) =>
      catchesBlight(crop) && catchesBlight(other.crop) && isPotato(crop) !== isPotato(other.crop),
  );
  if (spreader) {
    const note: Reason = { kind: 'spreads', problemId: BLIGHT, cropId: spreader.crop.id };
    return [mixed, { points: -WEIGHTS.spreads, note }];
  }
  if (!isKin) return [mixed];
  return [mixed, { points: WEIGHTS.family, pro: { kind: 'family-together', group } }];
}

/**
 * What was in its part of the bed before it that does it good, and its own family before or after it
 * anywhere in the bed. Soil moves between two parts, so that counts too, if for less.
 */
function orderTerms(
  { crop, variety }: Wanted,
  {
    season,
    site: { bed, history, ledger },
    option,
    present,
    inPart,
    region,
  }: {
    season: number;
    site: Site;
    option: Option;
    present: readonly Present[];
    inPart: readonly Present[];
    region: Rect | undefined;
  },
): Term[] {
  const terms: Term[] = [];
  const { chance } = option;
  const group = countsAs(crop);
  const isFed = fedOn(bed.id, ledger, chance.from) !== undefined;
  const good = inPart.find(
    (other) =>
      crop.goodAfter.some((id) => id === other.crop.id || id === other.group) &&
      other.until <= chance.from &&
      daysBetween(other.until, chance.from) < 365 &&
      (isFed || !leavesItHungry(other.crop, crop)),
  );
  if (good) {
    terms.push({
      points: WEIGHTS.goodAfter[crop.feed],
      pro: { kind: 'follows', cropId: good.crop.id },
    });
  }
  if (!rotationRules[group]) return terms;
  const checks = present.flatMap((other) => {
    if (other.group !== group || isTogether(other, chance)) return [];
    const { source } = other;
    // What stands there already may have been counted with the record of the bed.
    const known = isSettled(source) ? undefined : onRecord(source.plantingId, history);
    if (known && comesBefore(known, season, chance.from)) return [];
    const isBefore = other.until <= chance.from;
    const ground = other.region && {
      region: other.region,
      share: area(other.region) / area(localBedShape(bed.shape)),
    };
    const isAsPlanned = isSettled(source) && source.outBy === null;
    const kin = {
      from: other.from,
      to: isAsPlanned ? lastDayOf(source.chance) : outOn(other),
      ...ground,
    };
    const own = { from: chance.from, to: lastDayOf(chance), ...(region && { region }) };
    const [first, second] = isBefore ? [kin, own] : [own, kin];
    // It is over by the time that the other goes in.
    if (first.to > second.from) first.to = second.from;
    const filled = (isBefore && known?.crop.filled) || seasonShare(first.from, first.to);
    return rotationCheck(
      {
        crop,
        year: season,
        from: second.from,
        to: second.to,
        ...(second.region && { region: second.region }),
        ...(variety && { variety }),
      },
      [
        {
          year: season,
          groups: [group],
          crops: [{ group, family: crop.family, ...first, filled }],
        },
      ],
    );
  });
  const worst = worstLevel(checks.map(({ level }) => level));
  const again = checks.find(({ level }) => level === worst);
  if (worst === 'ok') {
    const repeat = Math.max(0, ...checks.map((check) => check.repeat));
    return repeat > 0 ? [...terms, { points: -WEIGHTS.repeat * repeat }] : terms;
  }
  // There is no need to say it twice.
  const isSaid = option.terms.some(({ con }) =>
    con?.reasons.some(({ kind }) => kind === 'rotation'),
  );
  if (!again || isSaid) return terms;
  return [...terms, ...rotationTerms(crop, again, null)];
}

interface OnRecord {
  year: number;
  crop: HistoryCrop;
}

/** The latest season that a planting has on the record of its bed. */
function onRecord(plantingId: string, history: BedHistory): OnRecord | undefined {
  for (const { year, crops } of history) {
    const crop = crops.find((h) => h.plantingId === plantingId);
    if (crop) return { year, crop };
  }
  return undefined;
}

const comesBefore = ({ year, crop }: OnRecord, season: number, goesIn: ISODate): boolean =>
  year < season || (year === season && daysBefore(crop, season, goesIn) !== null);

/** The last day on which it may still be there. The rotation goes by that, and not by a likely one. */
const lastDayOf = ({ sowings, until }: Chance): ISODate =>
  sowings.reduce((last, dated) => {
    const { to } = groundSpan(dated);
    return to && to > last ? to : last;
  }, until);

/** How many sides of a part have neither the end of the bed nor another crop beside them. */
function looseSides({ from, to }: Part, others: readonly Present[]): number {
  const isEdge = (inside: number, outside: number) =>
    others.some(({ mask }) => Boolean(mask & (1 << inside)) && !(mask & (1 << outside)));
  return Number(from > 0 && !isEdge(from - 1, from)) + Number(to < PARTS && !isEdge(to, to - 1));
}
