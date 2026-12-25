/** Crops that grow among each other in a bed, and when and how one more goes in among them. */
import { addDays, yearOf } from '../dates';
import { area, localBedShape } from '../geometry';
import {
  type CropChoice,
  cropNoun,
  type GapPlan,
  type GroundPeriod,
  groundPeriod,
  isTransplanted,
  lastStartDate,
  nextPlan,
  planForGap,
  planFrom,
  type ScheduleContext,
  seasonOf,
  statusOf,
  suitedWays,
  usualMethod,
} from '../schedule';
import {
  type Fit,
  fitPlants,
  growTogether,
  haveOneGround,
  type Layout,
  spacingOf,
} from '../spacing';
import type { Bed, CropMethod, FrostDates, ISODate, Planting, Variety } from '../types';
import { type Company, companyFrom, companyOf, hostOf, isStanding, isWarning } from './company';
import { cropOf, type Grower, isThereWith, MAKES_WAY_DAYS, type Stay } from './grower';
import { fitMix, type Member } from './mix';
import { isSprawling, wayToShare } from './way';

/** A planting in a bed, with its time in the ground. */
export interface Standing extends Grower {
  planting: Planting;
  ctx: ScheduleContext & { variety: Variety | undefined; frost: FrostDates };
  /** Null when it never took up room, because nobody started it in time. */
  ground: GroundPeriod | null;
}

type Unsaved = 'seed' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'rev';

/** A planting that nobody has stored yet. */
export const unsaved = (
  fields: Omit<Planting, Unsaved> & Partial<Pick<Planting, Unsaved>>,
): Planting => ({ seed: 1, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0, ...fields });

export const standing = (planting: Planting, ctx: Standing['ctx']): Standing => ({
  planting,
  ctx,
  ground: groundPeriod(planting, ctx),
});

/** What a crop goes in among: the main crop, and then what grows among that already. */
export type Among<T extends Standing = Standing> = readonly [host: T, ...mates: T[]];

/** The day on which it goes into its bed. Empty when it is not known, or it was always there. */
export const startOf = ({ ground }: Pick<Standing, 'ground'>): string => ground?.from ?? '';

export const bySoonest = (a: Standing, b: Standing): number =>
  startOf(a).localeCompare(startOf(b)) || a.planting.createdAt - b.planting.createdAt;

/** One that was never sown or planted keeps nobody off the ground. */
export const isPlaced = ({ ground }: Pick<Standing, 'ground'>): boolean => ground !== null;

/** The main crop first, and then the others in the order in which they go in. */
export const hostFirst = <T extends Standing>(mix: readonly T[]): T[] => {
  const isNamed = ({ planting: { id } }: T) => mix.some((g) => g.planting.hostId === id);
  return [...mix].sort((a, b) => Number(isNamed(b)) - Number(isNamed(a)) || bySoonest(a, b));
};

/** Those that share the ground of a planting, the main crop first. */
export const matesOf = <T extends Standing>(one: Standing, all: readonly T[]): T[] =>
  hostFirst(all.filter((g) => growTogether(g.planting, one.planting)));

/** Everything that a planting shares its ground with once it goes in among it. */
export function amongOf<T extends Standing>(host: T, all: readonly T[]): Among<T> {
  const [first = host, ...others] = hostFirst([host, ...matesOf(host, all).filter(isPlaced)]);
  return [first, ...others];
}

export const memberOf = (one: Standing, bed: Pick<Bed, 'shape'>): Member => ({
  planting: one.planting,
  crop: cropOf(one),
  region: one.planting.region ?? localBedShape(bed.shape),
  from: one.ground?.from ?? null,
  until: one.ground?.until ?? null,
  soonest: one.ground?.soonest ?? null,
});

/** How a planting is set out in its bed, round those that share its ground or once did. */
export function fitOf(one: Standing, bed: Pick<Bed, 'shape'>, all: readonly Standing[]): Fit {
  const { id, layout, rowDirectionDeg, plantCount } = one.planting;
  const mates = all.filter(
    (g) => g.planting.id !== id && isPlaced(g) && growTogether(g.planting, one.planting),
  );
  const mine = memberOf(one, bed);
  const fit = mates.length > 0 && fitMix([mine, ...mates.map((g) => memberOf(g, bed))]).get(id);
  if (fit) return fit;
  const options = { rowDirectionDeg, plantCount };
  return fitPlants(mine.region, spacingOf(mine.crop, one.planting), layout, options);
}

// ── One more among them ──────────────────────────────────────────────────────

/** What is known of a crop that is to go in among others. */
export interface Joining {
  /** Of one that is stored already. */
  id?: Planting['id'] | undefined;
  /**
   * When it was planned, which settles who has the first choice of places on the same day. What is
   * new comes after all the others.
   */
  createdAt?: number | undefined;
  growing: Pick<CropChoice, 'crop' | 'variety'>;
  layout: Layout;
  /** The one that was picked for it. */
  support?: Planting['support'];
  /** Its own, for what was there before the main crop, as far as `groundAmong` lets it keep that. */
  ground?: Pick<Planting, 'region'> | undefined;
  frost: FrostDates;
  today: ISODate;
}

/** What each of the others names as the one that it grows among. */
export const hostIdOf = ([{ planting }]: Among): Planting['id'] => planting.hostId ?? planting.id;

/**
 * Whether something is in the ground together with the main crop. What goes in shortly before that
 * comes out does not go in among it, but takes its place.
 */
export const isThereAmong = (stay: Stay, [{ ground }]: Among): boolean =>
  !ground || (isThereWith(stay, ground) && !isLeaving(ground, stay.from));

const isLeaving = ({ until }: Stay, day: ISODate | null): boolean =>
  until !== null && day !== null && addDays(day, MAKES_WAY_DAYS) >= until;

/**
 * The ground of a crop that goes in among others: its own if that is theirs too, at least for the
 * most part, and otherwise all of theirs. What climbs needs no more than what holds it up.
 */
export function groundAmong(
  [host]: Among,
  { growing: { crop }, layout, ground }: Pick<Joining, 'growing' | 'layout' | 'ground'>,
): Planting['region'] {
  const { region } = host.planting;
  if (!ground || !haveOneGround(ground, host.planting)) return region;
  const isClimber = wayToShare(cropOf(host), crop, layout) === 'climbs';
  return isClimber && isLarger(ground.region, region) ? region : ground.region;
}

/** A crop without a region has all of its bed. */
const isLarger = (a: Planting['region'], b: Planting['region']): boolean =>
  b !== undefined && (a === undefined || area(a) > area(b));

/** A crop on their ground, with these dates. */
export function joined(
  among: Among,
  joining: Joining,
  methodId: Planting['methodId'],
  dates: Pick<Planting, 'plan' | 'pinned' | 'actual' | 'plantCount'>,
): Standing {
  const { id, createdAt, growing, layout, support, frost, today } = joining;
  const { crop, variety } = growing;
  const { plotId, bedId, seasonYear } = among[0].planting;
  const planting = unsaved({
    ...dates,
    id: id ?? `new-${crop.id}`,
    hostId: hostIdOf(among),
    cropId: crop.id,
    varietyId: variety?.id,
    methodId,
    layout,
    support,
    plotId,
    bedId,
    region: groundAmong(among, joining),
    seasonYear,
    createdAt: createdAt ?? Math.max(...among.map((g) => g.planting.createdAt)) + 1,
  });
  return standing(planting, { crop, variety, frost, today });
}

/** Whichever it climbs, or else the main crop, with the way in which it uses the ground there. */
function carrierFor(among: Among, joining: Joining) {
  const { crop } = joining.growing;
  const guest = joined(among, joining, crop.methods[0]?.id as Planting['methodId'], {
    plan: {},
    actual: {},
  });
  const carrier = hostOf(guest, among) ?? among[0];
  return { carrier, way: wayToShare(carrier.ctx.crop, crop, joining.layout) };
}

/** The first day on which the others can take it, and not before the main crop is there itself. */
function openFrom(among: Among, joining: Joining): ISODate {
  const { carrier, way } = carrierFor(among, joining);
  return companyFrom(way, carrier) ?? among[0].ground?.from ?? joining.today;
}

/**
 * When it can go in, in one way of growing it: with the main crop, or once the others can take it.
 * Null when the main crop has gone by then, or is about to.
 */
function chanceFor(among: Among, joining: Joining, method: CropMethod): GapPlan | null {
  const { growing, frost, today } = joining;
  const gap = { from: openFrom(among, joining), to: null };
  const chance = planForGap({ ...growing, method }, frost, gap, today);
  const goesIn = (chance?.plan.plantOut ?? chance?.plan.sowDirect)?.from;
  const [{ ground }] = among;
  return goesIn && !(ground && isLeaving(ground, goesIn)) ? chance : null;
}

/** Ground that has to wait for longer than this is not what a way of growing is for. */
const SOON_DAYS = 28;

/**
 * How it is started there: as usual, if there is a chance for that. Beans are best sown at the foot
 * of what they climb, once that is up. And lettuces from pots are picked while there is room for
 * them, where those that are sown among cabbages would still stand when it closes.
 */
export function methodAmong(among: Among, joining: Joining): CropMethod {
  const { growing, frost, today } = joining;
  // Among a crop of another year, what is usual now says nothing.
  const newYear = `${yearOf(openFrom(among, joining))}-01-01`;
  const usual = usualMethod(growing, frost, newYear > today ? newYear : today);
  const ways = new Set([usual, ...suitedWays(growing), ...growing.crop.methods]);
  const chances = [...ways].flatMap((method) => {
    const chance = chanceFor(among, joining, method);
    if (!chance) return [];
    const { plan, pinned } = chance;
    const there = joined(among, joining, method.id, { plan, pinned, actual: {} });
    const isInTheWay = companyFor(there, among)?.reasons.some(isWarning) ?? false;
    return [{ method, isInTheWay, isSoon: chance.idleDays <= SOON_DAYS }];
  });
  const isClimber = carrierFor(among, joining).way === 'climbs';
  const best =
    (isClimber && chances.find((c) => !isTransplanted(c.method) && c.isSoon)) ||
    chances.find((c) => !c.isInTheWay) ||
    chances[0];
  return best?.method ?? usual;
}

/** Whether it can still be grown there in this way. */
export const isPossibleAmong = (among: Among, joining: Joining, method: CropMethod): boolean =>
  chanceFor(among, joining, method) !== null;

/**
 * When it goes in there. One that would be too late once the others can take it goes in as late as
 * it can, and the company that it keeps says what that does to them. When it is too late even for
 * that, this is its next season, and `isThereAmong` tells that the others have gone by then.
 */
export function whenAmong(
  among: Among,
  joining: Joining,
  method: CropMethod,
): Pick<Planting, 'plan' | 'pinned'> {
  const { growing, frost, today } = joining;
  const chance = chanceFor(among, joining, method);
  if (chance) return chance;
  const choice = { ...growing, method };
  const season = seasonOf(choice, frost, openFrom(among, joining));
  const last = lastStartDate(choice, frost, season);
  const plan =
    last < today
      ? nextPlan(choice, frost, today)
      : planFrom(choice, { from: addDays(last, -6), to: last }, frost);
  return { plan, pinned: [] };
}

// ── What they do for each other ──────────────────────────────────────────────

/** What there is to say about a crop among others, and what to call each of those that it names. */
export interface CompanyKept<T extends Standing = Standing> extends Company {
  host: T;
  nounOf: (cropId: string) => string | undefined;
}

/** What there is to say about a planting that grows among others. Undefined for all the rest. */
export function companyFor<T extends Standing>(
  one: Standing,
  all: readonly T[],
): CompanyKept<T> | undefined {
  const host = hostOf(one, all);
  if (!host) return undefined;
  const company = companyOf(one, host);
  // What creeps over the ground closes in on the others there as well. Only climbers stay above it.
  const isLow = company.way === 'between' || company.way === 'under';
  const creepers = matesOf(one, all).filter(
    (mate) =>
      isLow && mate !== host && isSprawling(mate.ctx.crop) && isPlaced(mate) && !hasFailed(mate),
  );
  const crowded = creepers.flatMap((creeper) =>
    companyOf(one, creeper).reasons.filter(({ fact }) => fact === 'crowded'),
  );
  return {
    ...company,
    reasons: [...crowded, ...company.reasons],
    host,
    nounOf: (id) => {
      const named = [host, ...creepers].find(({ ctx }) => ctx.crop.id === id);
      return named && cropNoun(named.ctx.crop);
    },
  };
}

const hasFailed = ({ planting, ctx }: Standing): boolean =>
  statusOf(planting, ctx.today, ctx.crop, ctx.variety) === 'failed';

/** One that was to grow there before, and what gets worse for it when another comes. */
export interface Upset<T extends Standing = Standing> {
  one: T;
  /** With what it has to look out for now, and had not before. */
  company: CompanyKept | undefined;
  /** How it is set out from then on, when there are not places for all of its plants any more. */
  short: Fit | undefined;
}

/**
 * Those that grow among a main crop and do less well once one more is there: a squash creeps over
 * the lettuces, or something that goes in sooner has the places that they were to have.
 */
export function upsetBy<T extends Standing>(
  newcomer: Standing,
  among: Among<T>,
  bed: Pick<Bed, 'shape'>,
): Upset<T>[] {
  const [, ...mates] = among;
  const all = [...among, newcomer];
  return mates.filter(isStanding).flatMap((one) => {
    const known = companyFor(one, among)?.reasons ?? [];
    const company = companyFor<Standing>(one, all);
    const reasons = (company?.reasons ?? []).filter(
      (reason) =>
        isWarning(reason) &&
        !known.some(({ fact, cropId }) => fact === reason.fact && cropId === reason.cropId),
    );
    const fit = fitOf(one, bed, all);
    const isShort = isOverfull(fit) && !isOverfull(fitOf(one, bed, among));
    if (reasons.length === 0 && !isShort) return [];
    return {
      one,
      company: company && { ...company, reasons },
      short: isShort ? fit : undefined,
    };
  });
}

/** It has more plants than there are places for. */
export const isOverfull = ({ count, capacity, tight }: Fit): boolean => tight || count > capacity;
