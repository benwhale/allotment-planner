/** A crop that is only planned: with its repeat sowings, how it does there, and how it can leave. */
import { isSameSeries } from '@/domain/grow-list/beds';
import type { Bed, GrowItem } from '@/domain/types';
import { type Advice, adviceFor, bySeriousness, type Records } from './advice';
import { type Growing, type Grown, phaseOf, placeIn, seriesOf } from './grown';
import { followersOf } from './guests';
import { type Among, isPlaced, matesOf } from './mix';
import { knownFor, proposalFor, varietyIn } from './subject';
import { cropLabel } from './words';

/** Its repeat sowings, itself included, that nobody has started on. They are planned together. */
export function plannedWith(planting: Grown, all: readonly Grown[]): Grown[] {
  const sowings = seriesOf(planting, all)?.all ?? [planting];
  return sowings.filter(({ status }) => status === 'planned');
}

/** Everything but a plan and what is to grow among it, which goes where the plan goes. */
export function besides(plan: readonly Grown[], all: readonly Grown[]): Grown[] {
  const own = new Set(plan.map(({ row }) => row.id));
  return all.filter(({ row }) => !own.has(row.id) && !(row.hostId && own.has(row.hostId)));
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

interface Known {
  all: readonly Grown[];
  growing: Growing;
  records: Records;
}

/**
 * What its form would say about a plan, with all of its sowings that are to come, as it is now. And
 * what to look out for with each crop that is to grow among it.
 */
export function adviceOn(plan: readonly Grown[], bed: Bed, known: Known): Advice[] {
  const guests = followersOf(plan, known.all).flatMap((guest) =>
    formAdvice([guest], bed, known)
      .filter(({ level }) => level !== 'tip')
      .map(({ id, title, ...advice }) => ({
        ...advice,
        id: `${guest.row.id} ${id}`,
        title: `${cropLabel(guest.crop)}: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
      })),
  );
  return bySeriousness([...formAdvice(plan, bed, known), ...guests]);
}

function formAdvice(plan: readonly Grown[], bed: Bed, { all, growing, records }: Known): Advice[] {
  const [first] = plan;
  if (!first) return [];
  const { crop } = first;
  const place = placeIn(bed, besides(plan, all), growing);
  const subject = { crop, plan: { plantings: plan, bed }, among: amongFor(plan, bed, all) };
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
  followersOf(plan, all).map((guest) => {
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
