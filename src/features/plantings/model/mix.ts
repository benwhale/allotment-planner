/** Crops that grow among each other, such as the three sisters: each is a planting of its own. */
import type { Shared, Sharers as SharersAll } from '@/domain/grow-list/company';
import { setOut } from '@/domain/grow-list/plots';
import {
  type Among as AmongAll,
  hostFirst,
  hostIdOf,
  joined as joinedAs,
  type Standing,
  unsaved,
  wayToShare,
} from '@/domain/sharing';
import { growTogether } from '@/domain/spacing';
import type { Planting } from '@/domain/types';
import { type Grown, grownIn } from './grown';
import type { Place, Proposal } from './propose';

/** What a crop goes in among: the main crop, and then what grows among that already. */
export type Among = AmongAll<Grown>;

/** Those in a bed that a crop shares its ground with: it goes in among them, or takes them in. */
export type Sharers = SharersAll<Grown>;

/** The same as the app has it to begin with. A plan can need new dates to go in there. */
export type UsualSharers = Omit<Shared<Grown>, 'there'>;

/** The same, with everything that the screens say about it. */
export const grownAs = ({ planting, ctx }: Standing): Grown => grownIn(planting, ctx);

/** One sowing of a proposal as the planting that it will be, for others to go in among it. */
export function asPlanting(
  { crop, variety, wish, sowings }: Pick<Proposal, 'crop' | 'variety' | 'wish' | 'sowings'>,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  { id, plotId, bedId, nth = 0 }: Pick<Planting, 'id' | 'plotId' | 'bedId'> & { nth?: number },
): Grown | undefined {
  const sowing = sowings[nth];
  if (!sowing) return undefined;
  const { plan, pinned, actual, region, fit, seasonYear } = sowing;
  const row = unsaved({
    id,
    plotId,
    bedId,
    hostId: wish.among && hostIdOf(wish.among),
    cropId: crop.id,
    varietyId: variety?.id,
    methodId: wish.method.id,
    layout: wish.layout,
    support: wish.support,
    plan,
    pinned,
    actual,
    region,
    seasonYear,
    ...setOut(fit),
  });
  return grownIn(row, { crop, variety, frost, today });
}

/** A crop on their ground, with these dates. */
export const joined = (...going: Parameters<typeof joinedAs>): Grown => grownAs(joinedAs(...going));

export const isPlan = ({ status }: Pick<Grown, 'status'>): boolean => status === 'planned';

/** Everything but a plan and what is to grow among it, which goes where the plan goes. */
export function besides(plan: readonly Grown[], all: readonly Grown[]): Grown[] {
  const own = new Set(plan.map(({ row }) => row.id));
  return all.filter(({ row }) => !own.has(row.id) && !(row.hostId && own.has(row.hostId)));
}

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
type Drawn = Pick<Grown, 'crop'> & { row: Pick<Planting, 'layout'> };

/**
 * In the order in which they are drawn: what is tall hides what grows below it, and beans wind round
 * the sweetcorn without hiding it.
 */
export function lowFirst<T extends Drawn>(mix: readonly T[]): T[] {
  const heightOf = ({ crop, row }: Drawn) => {
    const carrier = mix.find((g) => wayToShare(g.crop, crop, row.layout) === 'climbs');
    return carrier ? carrier.crop.height.cm - 1 : crop.height.cm;
  };
  return [...mix].sort((a, b) => heightOf(a) - heightOf(b));
}
