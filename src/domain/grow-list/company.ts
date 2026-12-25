/** With whom a crop shares its ground in a bed unless somebody says otherwise, and who goes along. */
import { expectationOf, firstStage, isInBed, methodOf, statusOf } from '../schedule';
import {
  type Among,
  amongOf,
  bySoonest,
  companyFor,
  fitOf,
  goWellTogether,
  hostIdOf,
  isOverfull,
  isPossibleAmong,
  isStanding,
  isThereAmong,
  isThereWith,
  isWarning,
  type Joining,
  joined,
  matesOf,
  methodAmong,
  type Standing,
  type Stay,
  standing,
  upsetBy,
  whenAmong,
} from '../sharing';
import { clashes, type Fit, growTogether } from '../spacing';
import type { Bed, CropMethod } from '../types';
import { type Dates, isTooLate } from './index';

/** A crop that is new to a bed, as far as anybody has settled it. */
export interface Newcomer extends Joining {
  /** Absent = in the way that does best there. */
  method?: CropMethod | undefined;
  /** When somebody wants it. Absent = at the best time there. */
  dates?: Dates | undefined;
  /** When it was planned, which it keeps if that is a good time there. */
  planned?: Dates | undefined;
  /** When it would be there if the bed were empty. */
  usual: Stay;
}

type Ground = Pick<Bed, 'shape'>;

const stateOf = ({ planting, ctx }: Standing) =>
  statusOf(planting, ctx.today, ctx.crop, ctx.variety);

const isPlan = (one: Standing): boolean => stateOf(one) === 'planned';

const isIn = ({ planting, ctx }: Standing): boolean => isInBed(expectationOf(planting, ctx));

/** Cleared, failed, or never started in time. */
const isOver = (one: Standing): boolean =>
  !isStanding(one) || expectationOf(one.planting, one.ctx).lapsed;

const isThereFor = (one: Standing, stay: Stay): boolean =>
  one.ground !== null && !isOver(one) && isThereWith(one.ground, stay);

// ── With whom ────────────────────────────────────────────────────────────────

/** Those in a bed that a crop shares its ground with. */
export interface Sharers<T extends Standing = Standing> {
  /** It goes in among these. */
  among?: Among<T> | undefined;
  /** These are there already, and grow among it from then on. */
  around?: readonly T[] | undefined;
}

/** The same, with the crop as it would be there. */
export interface Shared<T extends Standing = Standing> extends Sharers<T> {
  there: Standing;
  /** The way of growing that goes with new dates, for a plan that would not do well at its own. */
  anew?: CropMethod | undefined;
}

/** What it takes to try out how a crop would do as the main crop of a bed. */
export interface AsMainCrop<T extends Standing = Standing> {
  bed: Ground;
  /** What is to grow among it already and goes along, and the bed that they come from. */
  followers?: readonly T[] | undefined;
  from?: Ground | undefined;
  /** Everything on the plot, for what shared the ground of the followers. */
  all: readonly T[];
  /** The crop there, if these are not in its way. Undefined when there is still no room for it. */
  mainWith: (around: readonly T[]) => Standing | undefined;
}

/**
 * With whom a crop that is new to a bed shares its ground, when the bed has none of its own for it
 * at that time. Beans go up the sweetcorn then, and do not wait for a year until it is out, and
 * sweetcorn goes in with the squash. Undefined when they are not known to do well together, or when
 * anything speaks against it, for the crop itself or for those that are there: that is for the user
 * to weigh up.
 */
export function sharedWith<T extends Standing>(
  newcomer: Newcomer,
  here: readonly T[],
  { bed, followers = [], from = bed, all, mainWith }: AsMainCrop<T>,
): Shared<T> | undefined {
  // What others are to grow among cannot go in among something itself.
  const guest = followers.length === 0 && goesAmong(newcomer, here, bed);
  if (guest) return guest;
  const around = guestsThere(newcomer, here);
  const there = around.length > 0 ? mainWith(around) : undefined;
  if (!there) return undefined;
  const settled = settle(there, [...followers, ...around], { to: bed, from, all });
  const isAnyLost = around.some((one) => !settled.some(({ guest }) => guest === one));
  const mix = [there, ...settled.map((one) => one.there)];
  const isFine = settled.every((one) => keepsAll(one) && doesWell(one.there, mix, { bed, here }));
  return isFine && !isAnyLost ? { around, there } : undefined;
}

/** The main crop in a bed that a new one is known to do well among, if it is there at that time. */
export const hostFor = <T extends Standing>(
  { growing, usual }: Pick<Newcomer, 'growing' | 'usual'>,
  here: readonly T[],
): T | undefined =>
  here.find(
    (one) =>
      !one.planting.hostId &&
      goWellTogether(one.ctx.crop.id, growing.crop.id) &&
      isThereFor(one, usual),
  );

function goesAmong<T extends Standing>(
  newcomer: Newcomer,
  here: readonly T[],
  bed: Ground,
): Shared<T> | undefined {
  const host = hostFor(newcomer, here);
  if (!host) return undefined;
  const among = amongOf(host, here);
  const put = (way: CropMethod, { plan, pinned }: ReturnType<typeof whenAmong>) => {
    const there = joined(among, newcomer, way.id, { plan, pinned, actual: {} });
    const isFine =
      there.ground !== null &&
      isThereAmong(there.ground, among) &&
      doesWell(there, among, { bed, here }) &&
      upsetBy(there, among, bed).length === 0;
    return isFine ? { among, there } : undefined;
  };
  const { method, dates, planned } = newcomer;
  const asPlanned = method && planned && put(method, planned);
  if (asPlanned) return asPlanned;
  // A plan can wait until the others can take it, in another way if it has to.
  const isWay = method && (!planned || isPossibleAmong(among, newcomer, method));
  const way = isWay ? method : methodAmong(among, newcomer);
  const there = put(way, dates ?? whenAmong(among, newcomer, way));
  return there && planned ? { ...there, anew: way } : there;
}

/**
 * What is in a bed at that time and is known to do well among a new crop: squash and beans, for
 * sweetcorn. Those that share their ground already are taken together or not at all.
 */
export function guestsThere<T extends Standing>(
  { growing, usual }: Pick<Newcomer, 'growing' | 'usual'>,
  here: readonly T[],
): T[] {
  const able = here.filter(
    (one) => goWellTogether(growing.crop.id, one.ctx.crop.id) && isThereFor(one, usual),
  );
  const isAble = (mate: T) => able.includes(mate) || isOver(mate);
  return able.filter((one) => matesOf(one, here).every(isAble));
}

/**
 * Whether there is room for it among those that it shares its ground with, nothing to look out for,
 * and nothing else in the bed that has that ground in its time.
 */
function doesWell(
  one: Standing,
  mix: readonly Standing[],
  { bed, here }: { bed: Ground; here: readonly Standing[] },
): boolean {
  if (companyFor(one, mix)?.reasons.some(isWarning)) return false;
  if (isOverfull(fitOf(one, bed, mix))) return false;
  const { planting, ground, ctx } = one;
  const others = here.flatMap(({ planting: { id, region }, ground }) => {
    const isGone = !ground || (ground.until !== null && ground.until <= ctx.today);
    return isGone || mix.some((mate) => mate.planting.id === id) ? [] : [{ id, region, ...ground }];
  });
  const { id, region } = planting;
  return !ground || clashes(bed, others, { id, region, ...ground }).length === 0;
}

/**
 * Whether it loses nothing by it: none of its plants, and not the time between it and its repeat
 * sowings either, which would be ready all at once.
 */
const keepsAll = (settled: Settled): boolean =>
  settled.cutFrom === undefined && !isOutOfTurn(settled);

/** Whether it is one of several sowings, and no longer has the time that it had among those. */
export const isOutOfTurn = ({ guest, there }: Pick<Settled, 'guest' | 'there'>): boolean =>
  guest.planting.successionGroupId !== undefined && there.planting.plan !== guest.planting.plan;

// ── What goes along with a main crop ─────────────────────────────────────────

/** One that grows among a main crop, as it comes to when that is planned or moved. */
export interface Settled<T extends Standing = Standing> {
  /** As it is stored. */
  guest: T;
  /** As it is from then on. */
  there: Standing;
  fit: Fit;
  /** The number of plants that it was to have, if it makes do with fewer. */
  cutFrom?: number | undefined;
  /** What it shares its ground with there, the main crop first. */
  among: Among;
}

/**
 * What is to grow among one of these and is not in the ground yet, so that it goes where they go:
 * plans, also those that were missed, and what waits for its place in pots.
 */
export const followersOf = <T extends Standing>(
  hosts: readonly Standing[],
  all: readonly T[],
): T[] =>
  all.filter(
    (one) =>
      isStanding(one) &&
      !isIn(one) &&
      hosts.some(
        ({ planting }) =>
          one.planting.hostId === planting.id && growTogether(one.planting, planting),
      ),
  );

interface Move<T extends Standing> {
  /** The bed that the main crop goes to, and the one that it and its followers come from. */
  to: Ground;
  from: Ground;
  /** Everything on the plot, or at least all that shares its ground with one of them. */
  all: readonly T[];
}

/**
 * What grows among a main crop once that is `main`: its followers, and what is in the bed that it
 * takes in. Each keeps its dates, unless they do not go with those of the main crop. What cannot be
 * there with it is not among them.
 */
export function settle<T extends Standing>(
  main: Standing,
  guests: readonly T[],
  move: Move<T>,
): Settled<T>[] {
  // What is in the ground among it does not go anywhere, and has its places in this bed.
  const staying = move.all.filter(
    (one) =>
      isStanding(one) &&
      isIn(one) &&
      !guests.includes(one) &&
      growTogether(one.planting, main.planting),
  );
  let mix: Among = [main, ...staying];
  const settled = [...guests].sort(bySoonest).flatMap((guest) => {
    const placed = isIn(guest) ? staysIn(guest, mix) : goesWith(guest, mix, move);
    if (!placed) return [];
    mix = [...mix, placed.there];
    return { guest, ...placed, fit: fitOf(placed.there, move.to, mix) };
  });
  return settled.map((one) => {
    const others = settled.flatMap(({ there }) => (there === one.there ? [] : there));
    return { ...one, among: [main, ...staying, ...others] };
  });
}

type Placed = Pick<Settled, 'there' | 'cutFrom'>;

/** The same, once it belongs to the main crop. Undefined if that is not on its ground. */
function takenInBy(among: Among, { planting, ctx }: Standing): Standing | undefined {
  const there = standing({ ...planting, hostId: hostIdOf(among) }, ctx);
  return growTogether(there.planting, among[0].planting) ? there : undefined;
}

/** What is in the ground stays as it is, if the main crop is there at the same time. */
function staysIn(guest: Standing, among: Among): Placed | undefined {
  const there = takenInBy(among, guest);
  return there && isWith(there, among) ? { there } : undefined;
}

/**
 * One of the others where the main crop goes. What has been started cannot be put off, so it stays
 * behind when the main crop would not be there. What was planned to grow among it goes along in any
 * case: it keeps the dates that it had when there are no better ones, and `among` says that the two
 * would not meet. If it had all the places that there were it has all of them there too, and
 * otherwise it keeps its number, so that nothing is lost on the way through a small bed. A plan that
 * the main crop finds there stays on its own ground, also later on, and makes do with the places
 * that are left.
 */
function goesWith<T extends Standing>(
  guest: T,
  among: Among,
  { to, from, all }: Move<T>,
): Placed | undefined {
  const { planting, ctx } = guest;
  const { id, createdAt, methodId, layout, support, plan, pinned = [], actual } = planting;
  const { crop, variety } = ctx;
  const { frost, today } = among[0].ctx;
  const isFollower = planting.hostId === hostIdOf(among);
  if (!isFollower && !takenInBy(among, guest)) return undefined;
  const before = matesOf(guest, all).map(asMeant);
  const { count, capacity } = fitOf(asMeant(guest), isFollower ? from : to, before);
  const joining: Joining = {
    id,
    createdAt,
    growing: { crop, variety },
    layout,
    support,
    ground: !isFollower || hasOwnGround(guest, among, all) ? planting : undefined,
    frost,
    today,
  };
  const put = (way: CropMethod, dates: Dates): Placed => {
    const some = (plantCount: number | undefined) =>
      joined(among, joining, way.id, { ...dates, actual, plantCount });
    const asMany = some(count);
    // What has been started is there, and a plan can still be for another number.
    if (!isPlan(guest) || (isFollower && count !== capacity)) return { there: asMany };
    const { capacity: most } = fitOf(asMany, to, among);
    if (!isFollower && count <= most) return { there: asMany };
    return { there: some(undefined), cutFrom: most < count ? count : undefined };
  };
  const method = methodOf(crop, methodId);
  const kept = put(method, { plan, pinned });
  const isInTime = isWith(kept.there, among);
  if (!isPlan(guest)) return isInTime ? kept : undefined;
  const isOut =
    isTooLate({ crop, variety, method }, { plan, pinned }, frost, today) ||
    !isInTime ||
    (isTooSoon(kept.there, among) && !isTooSoon(guest, all));
  if (!isOut) return kept;
  const way = isPossibleAmong(among, joining, method) ? method : methodAmong(among, joining);
  const { plan: next, pinned: tied = [] } = whenAmong(among, joining, way);
  const anew = put(way, { plan: next, pinned: tied });
  if (isWith(anew.there, among)) return anew;
  return isFollower || isInTime ? kept : undefined;
}

/**
 * Whether a follower was in the bed before the main crop, so that the ground of the two is not the
 * same. It stays where it is until the main crop goes to another bed.
 */
function hasOwnGround(
  { planting: { hostId, bedId, region } }: Standing,
  among: Among,
  all: readonly Standing[],
): boolean {
  const main = all.find(({ planting }) => planting.id === hostId)?.planting;
  const isHere = main !== undefined && bedId === among[0].planting.bedId;
  return isHere && JSON.stringify(region) !== JSON.stringify(main.region);
}

/** A plan that was missed, on the day that it was due, so that it counts for the room it was to have. */
function asMeant(one: Standing): Standing {
  const { planting, ctx, ground } = one;
  const due = planting.plan[firstStage(methodOf(ctx.crop, planting.methodId))]?.from;
  return isPlan(one) && !ground && due ? standing(planting, { ...ctx, today: due }) : one;
}

const isTooSoon = (guest: Standing, among: readonly Standing[]): boolean =>
  companyFor(guest, among)?.reasons.some(({ fact }) => fact === 'too-soon') ?? false;

const isWith = ({ ground }: Standing, among: Among): boolean =>
  !ground || isThereAmong(ground, among);
