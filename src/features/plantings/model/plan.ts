/** A crop that is only planned: with its repeat sowings, how it does there, and how it can leave. */
import { isSameSeries } from '@/domain/grow-list/beds';
import type { Bed, GrowItem } from '@/domain/types';
import { type Advice, adviceFor, type Records } from './advice';
import { type Growing, type Grown, placeIn, seriesOf } from './grown';
import { knownFor, proposalFor, varietyIn } from './subject';

/** Its repeat sowings, itself included, that nobody has started on. They are planned together. */
export function plannedWith(planting: Grown, all: readonly Grown[]): Grown[] {
  const sowings = seriesOf(planting, all)?.all ?? [planting];
  return sowings.filter(({ status }) => status === 'planned');
}

/** What its form would say about a plan, with all of its sowings that are to come, as it is now. */
export function adviceOn(
  plan: readonly Grown[],
  bed: Bed,
  { all, growing, records }: { all: readonly Grown[]; growing: Growing; records: Records },
): Advice[] {
  const [first] = plan;
  if (!first) return [];
  const { crop } = first;
  const others = all.filter((g) => !plan.includes(g));
  const place = placeIn(bed, others, growing);
  const { own, variety } = knownFor({ crop, plan: { plantings: plan, bed } }, bed, place);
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
