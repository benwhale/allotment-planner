import type { Bed } from './types';

/**
 * What a bed has round it. Nobody has to say what the sides of a raised bed are made of: boards are
 * the usual thing. A bed at ground level has none.
 */
export const edgingOf = ({
  raised,
  edging = raised ? 'timber' : 'none',
}: Pick<Bed, 'raised' | 'edging'>): NonNullable<Bed['edging']> => edging;

/**
 * Whether a bed is gardened no-dig, with compost on top each year. Where nobody has said, a bed for
 * vegetables is, and one for crops that stay is not.
 */
export const isNoDig = ({ use, noDig = use === 'annual' }: Pick<Bed, 'use' | 'noDig'>): boolean =>
  noDig;
