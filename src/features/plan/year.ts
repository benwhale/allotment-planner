/** How far the plan for a season has got, in the words of My year. */
import { seasonAfter } from '@/domain/rotation';
import { type Draft, FOR_GOOD } from '@/domain/suggest';
import { plural } from '@/ui/format';

/**
 * Nothing chosen, only crops that the draft leaves to their owner, crops without a place, a draft of
 * places, or plans in the beds.
 */
export type YearStage = 'empty' | 'aside' | 'listed' | 'drafted' | 'planned';

export interface YearSoFar {
  stage: YearStage;
  /** Crops that the stage is about: set aside, listed, drafted or planned. */
  count: number;
  /** Crops that are planned in the beds, also while others are only drafted. */
  planned: number;
  /** Crops on the list that have no place yet. */
  waiting: number;
  /** Beds in which nothing is planned for the season, though something may still be growing. */
  empty: number;
}

export function stageOf(
  {
    draft: { beds, unplaced, staying, leftOut, already },
  }: { draft: Pick<Draft, 'beds' | 'unplaced' | 'staying' | 'leftOut' | 'already'> },
  season: number,
): YearSoFar {
  const waiting = unplaced.length;
  const drafted = beds.reduce((sum, { placements }) => sum + placements.length, 0);
  // Neither rhubarb nor what is left of the season before is a plan for this one.
  const planned = new Set(
    beds.flatMap(({ standing }) =>
      standing
        .filter(({ from, until }) => seasonAfter(from) === season && until !== FOR_GOOD)
        .map(({ crop }) => crop.id),
    ),
  ).size;
  const empty = beds.filter(
    ({ placements, standing }) =>
      placements.length === 0 &&
      !standing.some(({ from, until }) => seasonAfter(from) === season || until === FOR_GOOD),
  ).length;
  const about = { planned, waiting, empty };
  const at = (stage: YearStage, count: number): YearSoFar => ({ stage, count, ...about });
  if (drafted > 0) return at('drafted', drafted);
  if (planned > 0) return at('planned', planned);
  if (waiting > 0) return at('listed', waiting);
  const aside = staying.length + leftOut.length + already.length;
  return aside > 0 ? at('aside', aside) : at('empty', 0);
}

/** The button for what comes next, once there are plans in the beds. */
export function nextWords({ waiting, empty }: Pick<YearSoFar, 'waiting' | 'empty'>): string {
  if (empty > 0) return empty === 1 ? 'Plan the empty bed' : 'Plan the empty beds';
  return waiting > 0 ? 'Draft places for the rest' : 'Change my plan';
}

export function yearWords(
  { stage, count, planned, waiting, empty }: YearSoFar,
  season: number,
): string {
  const crops = plural(count, 'crop');
  const inBeds = `${plural(planned, 'crop')} ${planned === 1 ? 'is' : 'are'} in your beds for ${season}`;
  const others = `${waiting} on your list ${waiting === 1 ? 'has' : 'have'} no bed yet.`;
  switch (stage) {
    case 'empty':
      return `Pick what you want to grow, and the app finds each crop a bed and a time.`;
    case 'aside':
      return `You have ${crops} on your list. ${count === 1 ? 'It is' : 'They are'} not in the draft. Open the draft to see why.`;
    case 'listed':
      return `You have ${crops} on your list. The app can find each one a bed and a time.`;
    case 'drafted':
      if (planned > 0) {
        return `${inBeds} already. Your draft has a place for ${count} more, which you can still use.${waiting > 0 ? ` ${others}` : ''}`;
      }
      return `Your draft has a place for ${count} of your ${plural(count + waiting, 'crop')}. Nothing is planned until you use it.`;
    case 'planned':
      return [
        `${inBeds}.`,
        ...(empty > 0
          ? [`${plural(empty, 'bed')} ${empty === 1 ? 'has' : 'have'} no plan yet.`]
          : []),
        ...(waiting > 0 ? [others] : []),
      ].join(' ');
  }
}
