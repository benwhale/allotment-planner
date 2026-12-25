/** What grows among a main crop: what could, and what goes along when that is planned anew. */
import { isTooLate } from '@/domain/grow-list';
import { firstStage, methodOf, seasonYearOf } from '@/domain/schedule';
import { goWellTogether, guestsFor, isThereWith, isWarning, type Partner } from '@/domain/sharing';
import { type Fit, growTogether } from '@/domain/spacing';
import type { Bed, Crop, CropMethod, GrowItem, Planting } from '@/domain/types';
import { type Grown, grownIn, phaseOf } from './grown';
import {
  type Among,
  amongOf,
  bySoonest,
  companyFor,
  fitOf,
  hostIdOf,
  isPlan,
  isPossibleAmong,
  isThereAmong,
  joined,
  methodAmong,
  startOf,
  whenAmong,
} from './mix';
import { type Place, type Proposal, propose } from './propose';
import { knownFor, proposalFor, type Subject, varietyIn } from './subject';

type Dates = Pick<Place, 'frost' | 'today'>;

/** What is stored of how a planting is set out. What is scattered has no number and no rows. */
export const setOut = ({
  pattern,
  count,
  rowDirectionDeg,
}: Fit): Pick<Planting, 'plantCount' | 'rowDirectionDeg'> =>
  pattern === 'scatter'
    ? { plantCount: undefined, rowDirectionDeg: undefined }
    : { plantCount: count, rowDirectionDeg };

/** One sowing of a proposal as the planting that it will be, for others to go in among it. */
export function asPlanting(
  { crop, variety, wish, sowings }: Pick<Proposal, 'crop' | 'variety' | 'wish' | 'sowings'>,
  { frost, today }: Dates,
  { id, plotId, bedId, nth = 0 }: Pick<Planting, 'id' | 'plotId' | 'bedId'> & { nth?: number },
): Grown | undefined {
  const sowing = sowings[nth];
  if (!sowing) return undefined;
  const { plan, pinned, actual, region, fit, seasonYear } = sowing;
  const row: Planting = {
    id,
    plotId,
    bedId,
    hostId: wish.among && hostIdOf(wish.among),
    cropId: crop.id,
    varietyId: variety?.id,
    methodId: wish.method.id,
    layout: wish.layout,
    plan,
    pinned,
    actual,
    region,
    seasonYear,
    ...setOut(fit),
    seed: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 0,
  };
  return grownIn(row, { crop, variety, frost, today });
}

// ── What could grow there ────────────────────────────────────────────────────

export interface GuestOption {
  partner: Partner;
  crop: Crop;
  /** The main crop has gone by the time that it could be there, so it cannot be picked. */
  isTooLate: boolean;
  isPicked: boolean;
  /** The crop on the grow list that this would be, with the variety and the packet that it names. */
  item: GrowItem | undefined;
  proposal: Proposal;
}

/**
 * The crops that are known to do well among one, but for those that are there. The ones that are
 * picked are set out in the order in which they go in, which is that of their planting once they
 * are saved, and what is not picked round all of them.
 */
export function guestOptions(
  among: Among,
  picked: readonly Crop['id'][],
  place: Place,
  { cropOf, itemFor }: Lookup,
): GuestOption[] {
  const optionFor = (crop: Crop, all: Among): Pick<GuestOption, 'item' | 'proposal'> => {
    const usual = proposalFor({ crop, variety: undefined }, { among: all }, place);
    const item = itemFor?.(usual);
    const variety = varietyIn(crop, item?.varietyId);
    if (!variety) return { item, proposal: usual };
    return { item, proposal: proposalFor({ crop, variety }, { among: all }, place) };
  };
  const partners = guestsFor(among[0].crop.id).flatMap((partner) => {
    const crop = cropOf(partner.cropId);
    const isThere = among.some((g) => g.crop.id === partner.cropId && phaseOf(g) !== 'past');
    return crop && !isThere ? [{ partner, crop }] : [];
  });
  const dayOf = (crop: Crop) => {
    const { guest } = optionFor(crop, among).proposal;
    return guest ? startOf(guest) : '';
  };
  const chosen = partners
    .filter(({ crop }) => picked.includes(crop.id))
    .map(({ crop }) => ({ crop, day: dayOf(crop) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const known = new Map<Crop['id'], ReturnType<typeof optionFor>>();
  let all = among;
  for (const { crop } of chosen) {
    const found = optionFor(crop, all);
    known.set(crop.id, found);
    if (found.proposal.guest) all = [...all, found.proposal.guest];
  }
  return partners.map(({ partner, crop }) => {
    const found = known.get(crop.id);
    const { item, proposal } = found ?? optionFor(crop, all);
    const { guest } = proposal;
    const option = { partner, crop, isTooLate: !guest, isPicked: false, item, proposal };
    if (!found || !guest) return option;
    // Those that go in after it have a say in how it does there as well.
    return {
      ...option,
      isPicked: true,
      proposal: { ...proposal, company: companyFor(guest, all) },
    };
  });
}

/** Where the crops are looked up, and the one on the grow list that a proposal is for. */
interface Lookup {
  cropOf: (id: string) => Crop | undefined;
  itemFor?: ((proposal: Proposal) => GrowItem | undefined) | undefined;
}

/** What is picked, in the order in which it goes in and is to be saved. */
export const pickedOf = (options: readonly GuestOption[]): GuestOption[] =>
  options.filter(({ isPicked }) => isPicked).sort((a, b) => plannedOn(a) - plannedOn(b));

const plannedOn = ({ proposal }: GuestOption): number => proposal.guest?.row.createdAt ?? 0;

/** The same, to be drawn with what they grow among. */
export const companionsOf = (picked: readonly GuestOption[]): Companion[] =>
  picked.flatMap(({ proposal: { guest, sowings } }) => {
    const [sowing] = sowings;
    return guest && sowing ? [{ grown: guest, fit: sowing.fit }] : [];
  });

/**
 * The planting in a bed that a crop could go in among: one that it is known to do well with, or
 * else one that it would have to share the ground with.
 */
export function hostIn(
  proposal: Pick<Proposal, 'crop' | 'variety' | 'wish' | 'shares'>,
  others: readonly Grown[],
  { id: bedId }: Pick<Bed, 'id'>,
  place: Place,
): Grown | undefined {
  const { crop, wish, shares } = proposal;
  const able = others.filter(
    (g) => g.row.bedId === bedId && !g.row.hostId && phaseOf(g) !== 'past',
  );
  const known = able.filter((g) => goWellTogether(g.crop.id, crop.id));
  if (known.length > 0) {
    // In a full bed it was put off until the others are out. It is about when it would like to go in.
    const [usual] = propose(proposal, wish, { ...place, neighbours: [] }).sowings;
    const host = known.find(({ ground }) => ground && usual && isThereWith(ground, usual));
    if (host) return host;
  }
  return able.find((g) => shares.some(({ id }) => id === g.row.id));
}

/**
 * What a crop that is new to a bed goes in among unless the user says otherwise: one that it is
 * known to do well with, in a bed that has no ground of its own for it at that time. Beans go up
 * the sweetcorn then, and do not wait for a year until it is out. Anything that speaks against it is
 * for the user to weigh up.
 */
export function usualCompany(
  subject: Subject,
  all: readonly Grown[],
  bed: Pick<Bed, 'id'>,
  place: Place,
): Among | undefined {
  const { crop, varietyId, method, plan } = subject;
  const { plantings = [] } = plan ?? {};
  // A plan stays as it is in its own bed, and takes what is to grow among it along to another.
  if (plan?.bed?.id === bed.id || plantings.length > 1) return undefined;
  if (followersOf(plantings, all).length > 0) return undefined;
  const others = all.filter((g) => !plantings.includes(g));
  const proposalWith = (among?: Among): Proposal => {
    const { own, variety } = knownFor({ ...subject, among }, bed, place);
    const growing = { crop, variety: varietyIn(crop, variety.id ?? varietyId) };
    return proposalFor(growing, { ...own, method: own.method ?? method }, place);
  };
  const alone = proposalWith();
  if (alone.space === 'enough' && !alone.follows) return undefined;
  const host = hostIn(alone, others, bed, place);
  if (!host || !goWellTogether(host.crop.id, crop.id)) return undefined;
  const among = amongOf(host, others);
  const { wish, sowings, company } = proposalWith(among);
  const isGood = !sowings[0]?.fit.tight && !company?.reasons.some(isWarning);
  return isGood ? wish.among : undefined;
}

// ── What goes along ──────────────────────────────────────────────────────────

/**
 * What is to grow among a plan and is not in the ground yet, so that it goes where the plan goes:
 * other plans, and what waits for its place in pots.
 */
export const followersOf = (plan: readonly Grown[], all: readonly Grown[]): Grown[] =>
  all.filter(
    (g) =>
      (isPlan(g) || phaseOf(g) === 'next') &&
      plan.some((host) => g.row.hostId === host.row.id && growTogether(g.row, host.row)),
  );

/** One that grows among a proposal, and how it is set out there. */
export interface Companion {
  grown: Grown;
  fit: Fit;
}

/** One that goes along with a plan, and what is stored of it then. */
export interface Follower extends Companion {
  /** What it shares its ground with there. */
  among: Among;
  fields: Pick<
    Planting,
    | 'plotId'
    | 'bedId'
    | 'region'
    | 'methodId'
    | 'plan'
    | 'pinned'
    | 'plantCount'
    | 'rowDirectionDeg'
    | 'seasonYear'
  >;
}

type Ground = Pick<Bed, 'id' | 'plotId' | 'shape'>;

/** What grows among a plan that is changed or moved, on its new ground. */
export function following(
  plan: readonly Grown[],
  proposal: Proposal,
  to: Ground,
  from: Pick<Bed, 'shape'> | undefined,
  all: readonly Grown[],
  place: Dates,
): Follower[] {
  return plan.flatMap((host, nth) => {
    const where = { id: host.row.id, plotId: to.plotId, bedId: to.id, nth };
    const there = asPlanting(proposal, place, where);
    return there ? goingWith(host, there, to, from ?? to, all) : [];
  });
}

/**
 * What grows among one planting, once that is `there`. It keeps its dates, unless they do not go
 * with those of the main crop any more, and has as many plants as there is room for if it had that
 * before.
 */
export function goingWith(
  host: Grown,
  there: Grown,
  to: Ground,
  from: Pick<Bed, 'shape'>,
  all: readonly Grown[],
): Follower[] {
  let mix: Among = [there];
  const along = followersOf([host], all)
    .sort(bySoonest)
    .flatMap((guest) => {
      const grown = goingAlong(guest, mix, from, all);
      if (!grown) return [];
      mix = [...mix, grown];
      return { guest, grown, fit: fitOf(grown, to, mix) };
    });
  return along.map(({ guest, grown, fit }): Follower => {
    const others = along.filter((other) => other.grown !== grown);
    const { plotId, bedId, region, methodId, plan, pinned = [] } = grown.row;
    return {
      grown,
      fit,
      among: [there, ...others.map((other) => other.grown)],
      fields: {
        plotId,
        bedId,
        region,
        methodId,
        plan,
        pinned: pinned.length > 0 ? pinned : undefined,
        seasonYear: seasonYearOf(plan) ?? guest.row.seasonYear,
        ...setOut(fit),
      },
    };
  });
}

/**
 * One of them where the main crop goes. What waits in pots cannot be put off, so it stays behind
 * when the main crop would not be there. A plan keeps the dates that it had when there are no better
 * ones, and `among` says that the two would not meet.
 */
function goingAlong(
  guest: Grown,
  among: Among,
  from: Pick<Bed, 'shape'>,
  all: readonly Grown[],
): Grown | undefined {
  const { crop, variety, row } = guest;
  const { id, createdAt, methodId, layout, plan, pinned = [], actual } = row;
  const { frost, today } = among[0].ctx;
  const { count, capacity } = fitOf(asMeant(guest), from, all.map(asMeant));
  const isAll = isPlan(guest) && count >= capacity;
  const joining = { id, createdAt, growing: { crop, variety }, layout, frost, today };
  const put = (way: CropMethod, dates: Pick<Planting, 'plan' | 'pinned'>) =>
    joined(among, joining, way.id, {
      ...dates,
      actual,
      plantCount: isAll ? undefined : count,
    });
  const method = methodOf(crop, methodId);
  const kept = put(method, { plan, pinned });
  if (!isPlan(guest)) return isWith(kept, among) ? kept : undefined;
  const isOut =
    isTooLate({ crop, variety, method }, { plan, pinned }, frost, today) ||
    !isWith(kept, among) ||
    (isTooSoon(kept, among) && !isTooSoon(guest, all));
  if (!isOut) return kept;
  const way = isPossibleAmong(among, joining, method) ? method : methodAmong(among, joining);
  const anew = put(way, whenAmong(among, joining, way));
  return isWith(anew, among) ? anew : kept;
}

/** A plan that was missed, on the day that it was due, so that it counts for the room it was to have. */
function asMeant(g: Grown): Grown {
  const due = g.row.plan[firstStage(methodOf(g.crop, g.row.methodId))]?.from;
  return isPlan(g) && !g.ground && due ? grownIn(g.row, { ...g.ctx, today: due }) : g;
}

const isTooSoon = (guest: Grown, among: readonly Grown[]): boolean =>
  companyFor(guest, among)?.reasons.some(({ fact }) => fact === 'too-soon') ?? false;

const isWith = ({ ground }: Grown, among: Among): boolean => !ground || isThereAmong(ground, among);
