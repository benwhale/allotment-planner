/** How far the plan for a season has got, in the words of My year. */
import { seasonAfter } from '@/domain/rotation';
import { type Draft, FOR_GOOD } from '@/domain/suggest';
import { plural } from '@/ui/format';

/** Nothing chosen, crops without a place, a draft of places, or plans in the beds. */
export type YearStage = 'empty' | 'listed' | 'drafted' | 'planned';

export interface YearSoFar {
  stage: YearStage;
  /** Crops that the stage is about: listed, drafted or planned. */
  count: number;
  /** Crops on the list that have no place yet. */
  waiting: number;
}

export function stageOf(
  { draft: { beds, unplaced } }: { draft: Pick<Draft, 'beds' | 'unplaced'> },
  season: number,
): YearSoFar {
  const waiting = unplaced.length;
  const drafted = beds.reduce((sum, { placements }) => sum + placements.length, 0);
  if (drafted > 0) return { stage: 'drafted', count: drafted, waiting };
  // Neither rhubarb nor what is left of the season before is a plan for this one.
  const planned = new Set(
    beds.flatMap(({ standing }) =>
      standing
        .filter(({ from, until }) => seasonAfter(from) === season && until !== FOR_GOOD)
        .map(({ crop }) => crop.id),
    ),
  ).size;
  if (planned > 0) return { stage: 'planned', count: planned, waiting };
  return waiting > 0
    ? { stage: 'listed', count: waiting, waiting }
    : { stage: 'empty', count: 0, waiting };
}

export function yearWords({ stage, count, waiting }: YearSoFar, season: number): string {
  const crops = plural(count, 'crop');
  switch (stage) {
    case 'empty':
      return `Pick what you want to grow, and the app finds each crop a bed and a time.`;
    case 'listed':
      return `You have ${crops} on your list. The app can find each one a bed and a time.`;
    case 'drafted':
      return `Your draft has a place for ${count} of your ${plural(count + waiting, 'crop')}. Nothing is planned until you use it.`;
    case 'planned':
      return `${crops} ${count === 1 ? 'is' : 'are'} in your beds for ${season}.${
        waiting > 0 ? ` ${waiting} on your list ${waiting === 1 ? 'has' : 'have'} no bed yet.` : ''
      }`;
  }
}
