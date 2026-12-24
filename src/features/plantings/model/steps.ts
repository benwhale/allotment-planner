/** The steps of a planting, from sowing to clearing, as a list to tick off. */
import { addDays, daysBetween } from '@/domain/dates';
import {
  expectationOf,
  harvestWords,
  isMovable,
  isPerennial,
  type MovableStage,
  methodOf,
  STAGES,
  type StageExpectation,
  type StageState,
  seasonAhead,
  stageWords,
} from '@/domain/schedule';
import type { DateWindow, ISODate, Planting, StageKey } from '@/domain/types';
import { type Grown, phaseOf, type Series } from './grown';
import { startedStage } from './propose';
import { aboutWords, dayWords, windowWords } from './words';

export interface Step {
  stage: StageKey;
  state: StageState;
  /** 'Plant out', or 'Planted out' once it is done, whether or not anybody noted that. */
  label: string;
  /** '22 May to 12 Jun', or the day that it was done, or 'Not noted'. */
  when: string;
  window: DateWindow;
  /** False for something that can be done on any day, and that has no date yet. */
  isPlanned: boolean;
  /** Its date is not the user's to choose. */
  isFixed?: true | undefined;
  /** Letting go of a date that the user chose, before and after. Absent when there is none. */
  reset?: { todo: string; said: string } | undefined;
}

export function stepsOf(grown: Grown, today: ISODate): Step[] {
  const { crop, row, expectation } = grown;
  const isYearly = isPerennial(crop);
  const method = methodOf(crop, row.methodId);
  const root = expectation.established ? undefined : expectation.stages[0]?.stage;
  const stages = isYearly ? yearlyStages(grown, today) : expectation.stages;
  const steps = stages.map(({ stage, state, due, expected, pinned }): Step => {
    const words = stageWords(stage, crop, method);
    if (state === 'done') {
      const when = dayWords(expected.from, today);
      return { stage, state, label: words.done, when, window: expected, isPlanned: true };
    }
    const shown = windowWords(stage, state === 'next' ? due : expected, today, {
      isChosen: pinned && stage === 'clear',
    });
    // Its season comes round whatever the plan says, once the plants are old enough.
    const isRound = isYearly && stage === 'firstHarvest' && !isSame(due, expectation.get(stage));
    const isSkipped = state === 'skipped';
    return {
      stage,
      state,
      label: isSkipped ? words.done : words.todo,
      when: isSkipped ? 'Not noted' : shown,
      window: due,
      isPlanned: true,
      isFixed: isRound || undefined,
      // The first step has nothing to follow, so it has no other date to go back to.
      reset: pinned && stage !== root ? resetWords(stage, isYearly) : undefined,
    };
  });
  if (!expectation.get('clear') && phaseOf(grown) === 'now') {
    steps.push({
      stage: 'clear',
      state: 'later',
      label: stageWords('clear', crop, method).todo,
      when: 'Not planned',
      window: { from: today, to: today },
      isPlanned: false,
    });
  }
  return steps;
}

const isSame = (due: DateWindow, other: StageExpectation | undefined): boolean =>
  due.from === other?.due.from;

/**
 * The stages of something that crops every year. It is picked in its season, however long ago the
 * first one was, and it stays until the user says otherwise.
 */
function yearlyStages(grown: Grown, today: ISODate): StageExpectation[] {
  const { crop, row, expectation, ctx } = grown;
  const isKnown = ({ state }: StageExpectation) => state === 'done' || state === 'skipped';
  const first = expectation.get('firstHarvest');
  const stages = expectation.stages.filter(
    (s) => isKnown(s) || (s.stage !== 'firstHarvest' && s.stage !== 'lastHarvest'),
  );
  if (expectation.established) {
    // It was there before the app was used. Whoever knows since when can still say so.
    const stage = startedStage(methodOf(crop, row.methodId), 'planted');
    const when = { from: today, to: today };
    stages.unshift({ stage, state: 'skipped', due: when, expected: when, pinned: false });
  }
  if (phaseOf(grown) === 'past') return stages;

  const season = first && isKnown(first) ? null : seasonAhead(expectation, { ...ctx, today });
  if (season) {
    const pinned = first?.pinned ?? false;
    stages.push({ stage: 'firstHarvest', state: 'later', due: season, expected: season, pinned });
  }
  stages.sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
  const next = stages.find((s) => !isKnown(s));
  return stages.map((s) => (isKnown(s) ? s : { ...s, state: s === next ? 'next' : 'later' }));
}

const resetWords = (stage: StageKey, isYearly: boolean): Step['reset'] =>
  stage === 'clear' && isYearly
    ? { todo: 'Take the date away', said: 'It stays for now' }
    : { todo: 'Use the suggested date', said: 'Back to the suggested date' };

/** The step to tick next, once it is worth offering: within about two weeks of falling due. */
const SOON_DAYS = 14;

export function stepDue(grown: Grown, today: ISODate): Step | undefined {
  const due = stepsOf(grown, today).filter(
    ({ state, window, isPlanned }) =>
      (state === 'next' || state === 'later') &&
      isPlanned &&
      daysBetween(today, window.from) <= SOON_DAYS,
  );
  // Nobody has to say that the picking began in order to dig up what crops every year.
  const clearing = isPerennial(grown.crop) && due.find((s) => s.stage === 'clear');
  if (clearing) return clearing;
  const next = due.find((s) => s.state === 'next');
  return next?.stage === 'lastHarvest' ? undefined : next;
}

/** Whether a stage can be given another date, and is not just worked out from the others. */
export const canMove = (step: Step): step is Step & { stage: MovableStage } =>
  isMovable(step.stage) && !step.isFixed && step.state !== 'done' && step.state !== 'skipped';

export const shifted = ({ from, to }: DateWindow, days: number): DateWindow => ({
  from: addDays(from, days),
  to: addDays(to, days),
});

/** The sowings that a step can be moved for at once: this one, and those after it that wait too. */
export function movedAlong(series: Series, stage: StageKey): Grown[] {
  const waits = ({ expectation }: Grown) =>
    ['next', 'later'].includes(expectation.get(stage)?.state ?? '');
  return series.all.slice(series.nth - 1).filter(waits);
}

/**
 * What a change of dates does to the harvest: 'Ready to lift from about mid Nov.' Nothing for a
 * change that comes after the first picking, or for a crop that is picked every year anyway.
 */
export function effectWords(
  { planting, crop, ctx }: Grown,
  change: Partial<Pick<Planting, 'plan' | 'pinned' | 'actual'>>,
  today: ISODate,
): string | undefined {
  if (isPerennial(crop)) return undefined;
  const first = expectationOf({ ...planting, ...change }, ctx).get('firstHarvest');
  if (!first || first.state === 'done' || first.expected.from <= today) return undefined;
  const { verb } = harvestWords(crop);
  return `Ready to ${verb.toLowerCase()} from about ${aboutWords(first.expected.from, today)}.`;
}

/** What is wrong with a new date for a step that is still to come, or nothing. */
export const planProblem = (step: Step, from: ISODate, today: ISODate): string | undefined =>
  from < today && from !== step.window.from
    ? 'That day has gone by. If you did it then, tap “It’s done”.'
    : undefined;

/** What is wrong with a date for something that was done, or nothing. */
export function dateProblem(
  { planting, crop, row }: Grown,
  stage: StageKey,
  date: ISODate,
  today: ISODate,
): string | undefined {
  if (date > today) return 'That day is still to come.';
  const method = methodOf(crop, row.methodId);
  const at = STAGES.indexOf(stage);
  for (const [i, other] of STAGES.entries()) {
    const when = planting.actual[other];
    if (!when || other === stage) continue;
    const words = `${stageWords(other, crop, method).done.toLowerCase()} on ${dayWords(when, today)}`;
    if (i < at && date < when) return `That is before it was ${words}.`;
    if (i > at && date > when) return `That is after it was ${words}.`;
  }
  return undefined;
}
