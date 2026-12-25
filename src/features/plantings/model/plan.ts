/** A crop that is only planned: with its repeat sowings, how it does there, and how it can leave. */
import { followersOf, isOutOfTurn } from '@/domain/grow-list/company';
import { isSameSeries } from '@/domain/grow-list/wanted';
import { methodOf, nextPlan, type Plan } from '@/domain/schedule';
import {
  companyFor,
  fitOf,
  isPlaced,
  isPossibleAmong,
  isThereAmong,
  matesOf,
  whenAmong,
} from '@/domain/sharing';
import type { Bed, GrowItem, Pin } from '@/domain/types';
import {
  type Advice,
  about,
  adviceFor,
  aloneAdvice,
  bySeriousness,
  companyAdvice,
  groundAdvice,
  placesAdvice,
  type Records,
  recordsWithout,
  upsetsOf,
} from './advice';
import { type Growing, type Grown, grownIn, phaseOf, placeIn, seriesOf } from './grown';
import { type Follower, goingWith } from './guests';
import { type Among, besides, isPlan } from './mix';
import type { Place, Proposal } from './propose';
import { knownFor, proposalFor, varietyIn } from './subject';
import { doubtWords, placesWords } from './words';

/** Its repeat sowings, itself included, that nobody has started on. They are planned together. */
export function plannedWith(planting: Grown, all: readonly Grown[]): Grown[] {
  return (seriesOf(planting, all)?.all ?? [planting]).filter(isPlan);
}

/** What a plan is to grow among, for as long as it stays in its bed. Undefined for a main crop. */
export function amongFor(
  plan: readonly Grown[],
  { id: bedId }: Pick<Bed, 'id'>,
  all: readonly Grown[],
): Among | undefined {
  const [first] = plan;
  if (!first?.row.hostId || first.row.bedId !== bedId) return undefined;
  const [host, ...mates] = matesOf(first, all).filter((g) => isPlaced(g) && phaseOf(g) !== 'past');
  return host && [host, ...mates];
}

/** When a crop that was never started can be next, and what goes along with it then. */
export interface NextTime {
  dates: { plan: Plan; pinned: Pin[] };
  followers: Follower[];
}

/** One that is to grow among another goes in when that can take it, if it is there next time. */
export function nextTime(
  grown: Grown,
  bed: Pick<Bed, 'id' | 'plotId' | 'shape'> | null,
  all: readonly Grown[],
): NextTime {
  const { row, crop, ctx } = grown;
  const { variety, frost, today } = ctx;
  const { id, createdAt, layout, support } = row;
  const method = methodOf(crop, row.methodId);
  const among = bed ? amongFor([grown], bed, all) : undefined;
  const joining = { id, createdAt, growing: { crop, variety }, layout, support, frost, today };
  const { plan, pinned = [] } =
    among && isPossibleAmong(among, joining, method)
      ? whenAmong(among, joining, method)
      : { plan: nextPlan({ crop, variety, method }, frost, today), pinned: [] };
  const there = grownIn({ ...row, plan, pinned }, ctx);
  return {
    dates: { plan, pinned },
    followers: bed ? goingWith(grown, there, bed, bed, all) : [],
  };
}

interface Known {
  all: readonly Grown[];
  growing: Growing;
  records: Records;
}

/**
 * What its form would say about a plan, with all of its sowings that are to come, as it is now. And
 * what to look out for with each crop that is to grow among it.
 */
export function adviceOn(
  plan: readonly Grown[],
  bed: Bed,
  { all, growing, records }: Known,
): Advice[] {
  const siteOf = (some: readonly Grown[]): Site => ({
    bed,
    place: placeIn(bed, besides(some, all), growing),
    records,
  });
  const guests = followersOf(plan, all).flatMap((guest) =>
    about(guest, guestAdvice(guest, amongFor([guest], bed, all), siteOf([guest]))),
  );
  const own = formAdvice(plan, amongFor(plan, bed, all), siteOf(plan));
  return bySeriousness([...own, ...guests]);
}

/** Where a crop is to grow, and what is on record about that. */
export interface Site {
  bed: Bed;
  place: Place;
  records: Records;
}

/** What to look out for with a crop that goes along with a plan, once it is where that goes. */
export const adviceAlong = ({ grown, among }: Follower, site: Site): Advice[] =>
  guestAdvice(grown, among, site);

/** What is on record without a plan and those that go with it, as none of them is in its own way. */
export const recordsBeside = (
  plan: readonly Grown[],
  followers: readonly Pick<Follower, 'isTakenIn' | 'before'>[],
  records: Records,
): Records =>
  recordsWithout(records, [
    ...plan,
    ...followers.flatMap(({ isTakenIn, before }) => (isTakenIn && !isPlan(before) ? [] : before)),
  ]);

/**
 * What speaks against sharing its ground, for a crop that has its own so far: the most serious thing
 * for itself, and for each of those that are there or go along.
 */
export function doubtsOn(offer: Proposal, followers: readonly Follower[], site: Site): string[] {
  const [own] = groundAdvice(offer, site.place).filter(({ level }) => level !== 'tip');
  const others = [
    ...upsetsOf(offer).map(({ one, advice: [first] }) => ({ one, title: first?.title })),
    ...followers.map((follower) => ({ one: follower.grown, title: doubtAlong(follower, site) })),
  ];
  const words = others.flatMap(({ one, title }) => (title ? doubtWords(one, title) : []));
  // Several sowings of one crop can all say the same.
  return [...(own ? [`${own.title}. ${own.detail}`] : []), ...new Set(words)];
}

function doubtAlong(follower: Follower, site: Site): string | undefined {
  const { grown: there, before: guest, fit, cutFrom } = follower;
  if (cutFrom) return placesWords(fit.count, cutFrom);
  if (isOutOfTurn({ guest, there })) return 'The sowings would come closer together';
  return adviceAlong(follower, site)[0]?.title;
}

/** For one that has been started, all that is left to settle is how it does among the others. */
function guestAdvice(guest: Grown, among: Among | undefined, site: Site): Advice[] {
  if (!isPlan(guest)) {
    if (!among) return [];
    const places = placesAdvice(fitOf(guest, site.bed, among), among);
    return [...places, ...companyAdvice(companyFor(guest, among))];
  }
  // One that is too late this season has no place, and its dates say so.
  if (!guest.ground) return [];
  if (among && !isThereAmong(guest.ground, among)) return [aloneAdvice(among[0])];
  return formAdvice([guest], among, site).filter(({ level }) => level !== 'tip');
}

function formAdvice(
  plan: readonly Grown[],
  among: Among | undefined,
  { bed, place, records }: Site,
): Advice[] {
  const [first] = plan;
  if (!first) return [];
  const { crop } = first;
  const subject = { crop, plan: { plantings: plan, bed }, sharers: { among } };
  const { own, variety } = knownFor(subject, bed, place);
  const proposal = proposalFor({ crop, variety: varietyIn(crop, variety.id) }, own, place);
  return adviceFor(proposal, bed, place, records);
}

export interface WayOut {
  /** The crop on the grow list that the plan is for, when no other planting is for it as well. */
  wanted: GrowItem | undefined;
  /**
   * It can go back on the grow list. Not once one of its sowings has been made, and not while
   * another planting is for the same crop on the list: what that is wanted for is settled then.
   */
  isOpen: boolean;
  /** One of its sowings has been made, so that only those to come can leave. */
  hasBegun: boolean;
}

/** A plan that leaves its bed together with what it was to grow among, and how. */
export interface Leaving extends Pick<WayOut, 'wanted' | 'isOpen'> {
  plantings: readonly Grown[];
}

/** What is only planned to grow among a plan, and has no reason to stay without it. */
export const leavingWith = (
  plan: readonly Grown[],
  all: readonly Grown[],
  items: readonly GrowItem[],
): Leaving[] =>
  followersOf(plan, all)
    .filter(isPlan)
    .map((guest) => {
      const { wanted, isOpen } = wayOutOf([guest], all, items);
      return { plantings: [guest], wanted, isOpen };
    });

/** How a plan, with all of its sowings that are to come, would leave its bed. */
export function wayOutOf(
  plan: readonly Grown[],
  all: readonly Grown[],
  items: readonly GrowItem[],
): WayOut {
  const [first] = plan;
  if (!first) return { wanted: undefined, isOpen: false, hasBegun: false };
  const item = items.find(({ id }) => id === first.row.growItemId);
  const others = all.filter((g) => !plan.includes(g));
  const isShared = item !== undefined && others.some(({ row }) => row.growItemId === item.id);
  const hasBegun = others.some(({ row }) => isSameSeries(row, first.row));
  return { wanted: isShared ? undefined : item, isOpen: !isShared && !hasBegun, hasBegun };
}
