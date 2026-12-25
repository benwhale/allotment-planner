/**
 * Works out what an arrangement of crops comes to, bed by bed. The crops of a bed are settled in the
 * order in which they would go in at their best time. Each goes in then if its part of the bed is
 * free, and otherwise once the others have made way.
 */
import { daysBetween } from '../dates';
import { countsAs, rotationCheck, rotationRules } from '../rotation';
import { canLiftAll } from '../schedule';
import type { Bed, Crop, ISODate, Reason, RotationGroup } from '../types';
import { type Con, isAvoided, rotationTerms, sumOf, type Term } from './fits';
import type { Knowledge } from './knowledge';
import { cut, maskFor, PARTS, type Part } from './parts';
import type { Site, Standing } from './sites';
import { type Chance, FOR_GOOD, isTogether, type Wanted } from './timing';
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
}

export interface BedPlan {
  points: number;
  /** In the order in which they were settled. */
  settled: Settled[];
}

export interface Arranger extends Pick<Knowledge, 'wanted' | 'sites' | 'usual'> {
  /** What some crops come to in a bed. Null when one of them has no room or should not be there. */
  settle(site: number, entries: readonly Entry[]): BedPlan | null;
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
  from: ISODate;
  until: ISODate;
  /** The day from which it can make way, which can be sooner than it would by itself. */
  soonest: ISODate;
  crop: Crop;
  group: RotationGroup;
  source: Standing | Settled;
}

const isSettled = (source: Standing | Settled): source is Settled => 'chance' in source;

/** A time at which a part of a bed is free for as long as a crop needs it. */
interface Option {
  chance: Chance;
  terms: Term[];
  after: Present | null;
  /** They have to be out sooner for it. */
  hurried: Present[];
}

export function createArranger(
  known: Knowledge,
  { held, chosen, leaning }: ArrangerOptions,
): Arranger {
  const { season, wanted, sites, timing, placeTerms, timeTerms, soilWaits, byStart } = known;

  /** The best time for a crop, with others in its part of the bed. */
  function optionIn({ crop, part }: Entry, site: number, others: Present[]): Option | null {
    const { best, between, isDated } = timing(crop, site);
    if (!best) return null;
    const waits = soilWaits(crop, site);
    const days = new Set([best.from, ...waits]);
    if (!isDated) for (const other of others) days.add(other.until).add(other.soonest);
    let found: (Option & { points: number }) | null = null;
    for (const day of days) {
      if (day < best.from || day === FOR_GOOD) continue;
      const leaving = others.filter((other) => other.from <= day && other.until > day);
      if (leaving.some((other) => other.soonest > day)) continue;
      const next = others.map((other) => other.from).filter((from) => from > day);
      const until = next.sort()[0] ?? FOR_GOOD;
      const isBest = isDated || (day === best.from && best.until <= until);
      const chance = isBest ? best : between(day, until);
      if (!chance) continue;
      if (others.some((other) => !leaving.includes(other) && isTogether(other, chance))) continue;
      const hurried = leaving.filter((other) => other.until > chance.from);
      const days = hurried.reduce((sum, { until }) => sum + daysBetween(chance.from, until), 0);
      const terms = [
        ...timeTerms(crop, site, part, chance),
        { points: (-WEIGHTS.hurriedWeek * days) / 7 },
      ];
      const points = sumOf(terms);
      if (found && found.points >= points) continue;
      const before = others.filter((other) => other.until <= day || leaving.includes(other));
      const isWaiting = chance.from > best.from && !waits.includes(day);
      found = { chance, terms, points, after: isWaiting ? lastOf(before) : null, hurried };
    }
    return found;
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
    const present = site.standing.map(
      (standing): Present => ({ ...standing, soonest: standing.until, source: standing }),
    );
    const settled: Settled[] = [];
    const isStaying = ({ source }: Present) => !isSettled(source) || held.has(source.crop);
    for (const entry of entries.toSorted(byStart)) {
      const { crop, part } = entry;
      const mask = maskFor(part);
      const inPart = present.filter((other) => other.mask & mask);
      const free = optionIn(entry, at, inPart);
      const hold = held.get(crop);
      const isPutOff = hold !== undefined && (!free || free.chance.from > hold);
      if (isPutOff && !inPart.every(isStaying)) return null;
      const option = free ?? (hold === undefined ? null : crowdedIn(entry, at, inPart));
      if (!option) return null;

      const { chance, after, hurried } = option;
      for (const other of hurried) {
        other.until = chance.from;
        if (isSettled(other.source)) other.source.outBy = chance.from;
      }
      const wish = wanted[crop] as Wanted;
      const beside = present.filter(
        (other) => !inPart.includes(other) && isTogether(other, chance),
      );
      const lean = leaning?.get(crop);
      const terms = [
        ...placeTerms(crop, at),
        ...option.terms,
        ...companyTerms(wish.crop, beside),
        ...orderTerms(wish, { season, chance, inPart, region: cut(site.ground, part) }),
        { points: lean?.bedId === site.bed.id ? lean.points : 0 },
      ];
      if (isAvoided(terms) && hold === undefined && chosen !== crop) return null;
      const done: Settled = { ...entry, chance, terms, after: after?.source ?? null, outBy: null };
      settled.push(done);
      const { from, until } = chance;
      present.push({
        mask,
        from,
        until,
        soonest: canLiftAll(wish.crop) ? chance.soonest : until,
        crop: wish.crop,
        group: countsAs(wish.crop),
        source: done,
      });
    }
    for (const { part, chance, terms } of settled) {
      const there = present.filter((other) => isTogether(other, chance));
      terms.push({ points: -WEIGHTS.loose * looseSides(part, there) });
    }
    return { settled, points: settled.reduce((sum, { terms }) => sum + sumOf(terms), 0) };
  }

  const plans = sites.map(() => new Map<string, BedPlan | null>());
  let effort = 0;
  return {
    wanted,
    sites,
    usual: known.usual,
    effort: () => effort,
    settle(site, entries) {
      const known = plans[site] as Map<string, BedPlan | null>;
      const key = entries.map(numberOf).sort(upwards).join();
      let found = known.get(key);
      if (found === undefined) {
        effort++;
        found = settle(site, entries);
        known.set(key, found);
      }
      return found;
    },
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
  const mixed = { points: -WEIGHTS.mixed * groups.size };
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

/** What was in its part of the bed before it: something good for it, or its own family. */
function orderTerms(
  { crop, variety }: Wanted,
  {
    season,
    chance,
    inPart,
    region,
  }: { season: number; chance: Chance; inPart: readonly Present[]; region: Bed['shape'] },
): Term[] {
  const terms: Term[] = [];
  const group = countsAs(crop);
  const good = inPart.find(
    (other) =>
      crop.goodAfter.some((id) => id === other.crop.id || id === other.group) &&
      other.until <= chance.from &&
      daysBetween(other.until, chance.from) < 365,
  );
  if (good) {
    terms.push({ points: WEIGHTS.goodAfter, pro: { kind: 'follows', cropId: good.crop.id } });
  }
  const kin = inPart.find((other) => other.group === group && !isTogether(other, chance));
  if (!kin || !rotationRules[group]) return terms;
  const [first, second] = kin.until <= chance.from ? [kin, chance] : [chance, kin];
  const past = { group, family: crop.family, from: first.from, to: first.until };
  const again = rotationCheck(
    {
      crop,
      year: season,
      from: second.from,
      to: second.until,
      region,
      ...(variety && { variety }),
    },
    [{ year: season, groups: [group], crops: [past] }],
  );
  return again.level === 'ok' ? terms : [...terms, ...rotationTerms(crop, again, null)];
}

/** How many sides of a part have neither the end of the bed nor another crop beside them. */
function looseSides({ from, to }: Part, others: readonly Present[]): number {
  const isEdge = (inside: number, outside: number) =>
    others.some(({ mask }) => Boolean(mask & (1 << inside)) && !(mask & (1 << outside)));
  return Number(from > 0 && !isEdge(from - 1, from)) + Number(to < PARTS && !isEdge(to, to - 1));
}
