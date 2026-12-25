/** What holds a planting up, and how that has the plants stand. */
import { type Crop, type Planting, type Support, SupportSchema } from '../types';

/**
 * The support that goes up for a planting: the one that was picked for it, or else the usual one.
 * `crop` is the crop with what its variety changes, because a bush tomato stands by itself.
 * `climbsHost` is for one that another crop holds up, as sweetcorn does for beans. It has no other
 * then, and what was picked for it counts again once it stands by itself. `companyOf` in
 * domain/sharing says so with the way 'climbs', for as long as `hostOf` finds that other crop.
 */
export function supportOf(
  planting: { support?: Planting['support'] | undefined },
  { height, supports = [] }: Pick<Crop, 'height' | 'supports'>,
  climbsHost: boolean,
): Support {
  if (climbsHost) return 'none';
  if (planting.support) return planting.support;
  if (!height.needsSupport) return 'none';
  // Peas come in all heights, and the usual one of the crop is for the ones that it has most of.
  const isTooTall = height.cm > STICKS_UP_TO_CM;
  return supports.find((kind) => kind !== 'sticks' || !isTooTall) ?? supports[0] ?? 'canes';
}

/** Twiggy sticks hold up what is about waist high. Taller peas go up a net, as the RHS has them. */
const STICKS_UP_TO_CM = 120;

/** Whether there is anything to ask about it: most crops never need one. */
export const canHaveSupport = ({ height, supports = [] }: Pick<Crop, 'height' | 'supports'>) =>
  height.needsSupport || supports.length > 0;

/**
 * What there is to choose from: the usual one, the others that suit the crop, what any crop can
 * have, and then all the rest, because a gardener may have reasons that nobody here knows.
 */
export function supportsFor(crop: Pick<Crop, 'height' | 'supports'>): Support[] {
  const { supports = [] } = crop;
  const usual = supportOf({}, crop, false);
  return [...new Set<Support>([usual, ...supports, 'none', 'existing', ...SupportSchema.options])];
}

/** Supports that have the plants stand in another way than in rows at equal distances. */
export type Grouping =
  /** Two rows lean on each other, no further apart than this, with a path before the next two. */
  | { by: 'pairs'; apartCm: number; pathCm: number }
  /** They stand in rings: one at each cane, for as many as have the space that they need. */
  | { by: 'rings'; acrossCm: number; everyCm: number; least: number; pathCm: number };

/**
 * After the RHS on runner beans: the two rows of canes stand 45 to 60 cm apart, with 1.5 m to the
 * next two, and a wigwam has five canes or more, 15 to 30 cm apart. It does not say how far it is
 * from wigwam to wigwam, so that is enough to get round them and pick. An arch is as wide as the
 * crop has its rows.
 */
const GROUPINGS: Partial<Record<Support, Grouping>> = {
  'double-row': { by: 'pairs', apartCm: 60, pathCm: 150 },
  arch: { by: 'pairs', apartCm: Number.POSITIVE_INFINITY, pathCm: 150 },
  wigwam: { by: 'rings', acrossCm: 90, everyCm: 30, least: 5, pathCm: 60 },
};

export const groupingOf = (support: Support): Grouping | undefined => GROUPINGS[support];
