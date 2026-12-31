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
 * Whether a bed is gardened no-dig, with compost on top each year. Where nobody has said, any bed is
 * but one for crops that stay. One for vegetables still is in a year of rest.
 */
export const isNoDig = ({
  use,
  noDig = use !== 'perennial',
}: Pick<Bed, 'use' | 'noDig'>): boolean => noDig;
