/** How well a bed suits the crop in hand, as a sign on the bed. */
import type { BedChoice } from '@/domain/grow-list/beds';
import type { Sign } from '@/map';

/** From the best down. */
export const SIGNS: readonly Sign[] = ['best', 'good', 'possible', 'poor'];
export type { Sign };

type Judged = Pick<BedChoice, 'bed' | 'suits' | 'isBest'>;

/** With more beds than this that are equally good, none of them stands out. */
const MOST_STARS = 2;

/** The sign of each bed, by its id. */
export function signsFor(choices: readonly Judged[]): Record<string, Sign> {
  const isStar = choices.filter(({ isBest }) => isBest).length <= MOST_STARS;
  return Object.fromEntries(
    choices.map(({ bed, suits, isBest }) => [bed.id, isBest && isStar ? 'best' : suits]),
  );
}

/** What each means, in the key and to a screen reader. */
export const signWords: Record<Sign, string> = {
  best: 'Best',
  good: 'Good',
  possible: 'Could work',
  poor: 'Better not',
};

/** Soil that is painted says it once more. What is better left keeps the colour of soil. */
export const signFills: Partial<Record<Sign, string>> = {
  best: 'var(--leaf)',
  good: 'var(--leaf)',
  possible: 'var(--caution)',
};
