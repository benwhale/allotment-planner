/** Crops that grow among each other, such as the three sisters: each is a planting of its own. */
import { addDays, yearOf } from '@/domain/dates';
import { localBedShape } from '@/domain/geometry';
import {
  type CropChoice,
  cropNoun,
  type GapPlan,
  isTransplanted,
  lastStartDate,
  nextPlan,
  planForGap,
  planFrom,
  seasonOf,
  suitedWays,
  usualMethod,
  withVariety,
} from '@/domain/schedule';
import {
  type Company,
  companyFrom,
  companyOf,
  fitMix,
  hostOf,
  isSprawling,
  isThereWith,
  isWarning,
  MAKES_WAY_DAYS,
  type Member,
  type Stay,
  wayToShare,
} from '@/domain/sharing';
import { type Fit, fitPlants, growTogether, type Layout, spacingOf } from '@/domain/spacing';
import type { Bed, CropMethod, FrostDates, ISODate, Planting } from '@/domain/types';
import { type Grown, grownIn } from './grown';

/** The day on which it goes into its bed. Empty when it is not known, or it was always there. */
export const startOf = ({ ground }: Pick<Grown, 'ground'>): string => ground?.from ?? '';

export const bySoonest = (a: Grown, b: Grown): number =>
  startOf(a).localeCompare(startOf(b)) || a.row.createdAt - b.row.createdAt;

/** The main crop first, and then the others in the order in which they go in. */
const hostFirst = (mix: readonly Grown[]): Grown[] => {
  const isNamed = ({ row: { id } }: Grown) => mix.some((g) => g.row.hostId === id);
  return [...mix].sort((a, b) => Number(isNamed(b)) - Number(isNamed(a)) || bySoonest(a, b));
};

/** Those that share the ground of a planting, the main crop first. */
export const matesOf = (grown: Grown, all: readonly Grown[]): Grown[] =>
  hostFirst(all.filter((g) => growTogether(g.row, grown.row)));

export const isPlan = ({ status }: Pick<Grown, 'status'>): boolean => status === 'planned';

/**
 * What stands for a planting that grows among another: its host, for as long as the two go together.
 * One that is still to come can go elsewhere once its host has been started.
 */
export function leaderOf<T extends Pick<Grown, 'row' | 'status'>>(grown: T, all: readonly T[]): T {
  const { hostId, bedId } = grown.row;
  if (!hostId) return grown;
  const host = all.find((g) => g.row.id === hostId && g.row.bedId === bedId);
  if (!host || host.status === 'failed' || host.status === 'cleared') return grown;
  return isPlan(host) === isPlan(grown) ? host : grown;
}

/** The plantings of a bed, each with those that share its ground, the main crop first. */
export function mixesIn(here: readonly Grown[]): Grown[][] {
  const mixes: Grown[][] = [];
  for (const g of here) {
    const mix = mixes.find((others) => others.some((other) => growTogether(other.row, g.row)));
    if (mix) mix.push(g);
    else mixes.push([g]);
  }
  return mixes.map(hostFirst);
}

/** As much of a planting as it takes to say what it hides. */
type Standing = Pick<Grown, 'crop'> & { row: Pick<Planting, 'layout'> };

/**
 * In the order in which they are drawn: what is tall hides what grows below it, and beans wind round
 * the sweetcorn without hiding it.
 */
export function lowFirst<T extends Standing>(mix: readonly T[]): T[] {
  const heightOf = ({ crop, row }: Standing) => {
    const carrier = mix.find((g) => wayToShare(g.crop, crop, row.layout) === 'climbs');
    return carrier ? carrier.crop.height.cm - 1 : crop.height.cm;
  };
  return [...mix].sort((a, b) => heightOf(a) - heightOf(b));
}

export function memberOf({ row, crop, variety, ground }: Grown, bed: Pick<Bed, 'shape'>): Member {
  return {
    planting: row,
    crop: withVariety(crop, variety),
    region: row.region ?? localBedShape(bed.shape),
    from: ground?.from ?? null,
    until: ground?.until ?? null,
    soonest: ground?.soonest ?? null,
  };
}

/** One that was never sown or planted keeps nobody off the ground. */
export const isPlaced = ({ ground }: Pick<Grown, 'ground'>): boolean => ground !== null;

/** How a planting is set out in its bed, round those that share its ground or once did. */
export function fitOf(grown: Grown, bed: Pick<Bed, 'shape'>, all: readonly Grown[]): Fit {
  const { id, layout, rowDirectionDeg, plantCount } = grown.row;
  const mates = all.filter((g) => g.row.id !== id && isPlaced(g) && growTogether(g.row, grown.row));
  const mine = memberOf(grown, bed);
  const fit = mates.length > 0 && fitMix([mine, ...mates.map((g) => memberOf(g, bed))]).get(id);
  if (fit) return fit;
  const options = { rowDirectionDeg, plantCount };
  return fitPlants(mine.region, spacingOf(mine.crop, grown.row), layout, options);
}

// ── One more among them ──────────────────────────────────────────────────────

/** What a crop goes in among: the main crop, and then what grows among that already. */
export type Among = readonly [host: Grown, ...mates: Grown[]];

/** Everything that a planting shares its ground with once it goes in among it. */
export function amongOf(host: Grown, all: readonly Grown[]): Among {
  const [first = host, ...others] = hostFirst([host, ...matesOf(host, all).filter(isPlaced)]);
  return [first, ...others];
}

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
  frost: FrostDates;
  today: ISODate;
}

/** What each of the others names as the one that it grows among. */
export const hostIdOf = ([{ row }]: Among): Planting['id'] => row.hostId ?? row.id;

/**
 * Whether something is in the ground together with the main crop. What goes in shortly before that
 * comes out does not go in among it, but takes its place.
 */
export const isThereAmong = (stay: Stay, [{ ground }]: Among): boolean =>
  !ground || (isThereWith(stay, ground) && !isLeaving(ground, stay.from));

const isLeaving = ({ until }: Stay, day: ISODate | null): boolean =>
  until !== null && day !== null && addDays(day, MAKES_WAY_DAYS) >= until;

type Dates = Pick<Planting, 'plan' | 'pinned' | 'actual' | 'plantCount'>;

/** The same as one of them, on their ground. */
export function joined(
  among: Among,
  { id, createdAt, growing: { crop, variety }, layout, frost, today }: Joining,
  methodId: Planting['methodId'],
  dates: Dates,
): Grown {
  const { plotId, bedId, region, seasonYear } = among[0].row;
  const row: Planting = {
    ...dates,
    id: id ?? `new-${crop.id}`,
    hostId: hostIdOf(among),
    cropId: crop.id,
    varietyId: variety?.id,
    methodId,
    layout,
    plotId,
    bedId,
    region,
    seasonYear,
    seed: 1,
    createdAt: createdAt ?? Math.max(...among.map((g) => g.row.createdAt)) + 1,
    updatedAt: 0,
    deletedAt: null,
    rev: 0,
  };
  return grownIn(row, { crop, variety, frost, today });
}

/** Whichever it climbs, or else the main crop, with the way in which it uses the ground there. */
function carrierFor(among: Among, joining: Joining) {
  const { crop } = joining.growing;
  const guest = joined(among, joining, crop.methods[0]?.id as Planting['methodId'], {
    plan: {},
    actual: {},
  });
  const carrier = hostOf(guest, among) ?? among[0];
  return { carrier, way: wayToShare(carrier.crop, crop, joining.layout) };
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

/** What there is to say about a crop among others, and what to call each of those that it names. */
export interface CompanyKept extends Company {
  host: Grown;
  nounOf: (cropId: string) => string | undefined;
}

/** What there is to say about a planting that grows among others. Undefined for all the rest. */
export function companyFor(grown: Grown, all: readonly Grown[]): CompanyKept | undefined {
  const host = hostOf(grown, all);
  if (!host) return undefined;
  const company = companyOf(grown, host);
  // What creeps over the ground closes in on the others there as well. Only climbers stay above it.
  const isLow = company.way === 'between' || company.way === 'under';
  const creepers = matesOf(grown, all).filter(
    (mate) =>
      isLow && mate !== host && isSprawling(mate.crop) && isPlaced(mate) && !hasFailed(mate),
  );
  const crowded = creepers.flatMap((creeper) =>
    companyOf(grown, creeper).reasons.filter(({ fact }) => fact === 'crowded'),
  );
  return {
    ...company,
    reasons: [...crowded, ...company.reasons],
    host,
    nounOf: (id) => {
      const named = [host, ...creepers].find((g) => g.crop.id === id);
      return named && cropNoun(named.crop);
    },
  };
}

const hasFailed = ({ status }: Pick<Grown, 'status'>) => status === 'failed';
