/** Questions that make a forecast firmer: one tap each, at the right moment, and never many. */
import { addDays, daysBetween, yearOf } from '../dates';
import { formatDuration, formatSpell } from '../reasons/format';
import { cropNoun, expectationOf, harvestWords, isPerennial, tasksForPlanting } from '../schedule';
import { isInBed } from '../schedule/reflow';
import type {
  Crop,
  HarvestForecast,
  ISODate,
  MilestoneKey,
  Observation,
  Reason,
  Task,
  TaskState,
} from '../types';
import { emergenceOf, hasNotComeUp, isUp } from './emergence';
import { widthOf } from './estimate';
import type { Foreseen, ForeseenTree, PlotForecasts } from './plot';
import { latestWith, milestonesOf } from './sightings';
import { isBegun } from './words';

/** At most so many a day over all of the plot, and one a week about each planting or tree. */
const MOST_A_DAY = 2;
const PAUSE_DAYS = 7;
/** What nobody answers in this time after it was due is not asked any more. */
const LINGER_DAYS = 14;
/** So long without a picking, and a crop that is picked over and over may be finished. */
const QUIET_DAYS = 10;
/** A question whose answer would change nothing by even this much is not worth a tap. */
const LEAST_GAIN_DAYS = 2;
/** These are for whoever keeps a diary of a tree. They say little about when to pick. */
const ONLY_IN_DIARY: readonly MilestoneKey[] = ['bud-burst', 'fruit-set', 'june-drop'];

interface Question {
  task: Task;
  /** By about how many days the answer could narrow the forecast. */
  gain: number;
}

/** Whether a decision is about a question from here. */
const isPrompt = ({ taskKey }: Pick<TaskState, 'taskKey'>) =>
  /:(observe|ready|finished):/.test(taskKey);

/**
 * What to ask today. An answer is stored as an Observation, also when it is 'not yet', and a skip as
 * a TaskState on the key of the question, snoozed for a while, with today as its `doneAt`.
 */
export function observationPrompts(
  { plantings, trees }: PlotForecasts,
  states: readonly TaskState[],
  today: ISODate,
): Task[] {
  const answers = [...plantings, ...trees].flatMap(({ signs }) => signs.observations);
  const skipped = states.filter(isPrompt);
  const silent = new Set(
    states.filter((s) => s.state !== 'snoozed' || (s.until ?? '') > today).map((s) => s.taskKey),
  );
  const asked = new Set([
    ...answers.filter((o) => o.date === today && isAnswer(o)).map((o) => o.id),
    ...skipped.filter(({ doneAt }) => doneAt === today).map(({ taskKey }) => taskKey),
  ]);
  const lastWeek = addDays(today, -PAUSE_DAYS);
  const isResting = (id: string, observations: readonly Observation[]) =>
    observations.some((o) => o.date > lastWeek && o.date <= today && isAnswer(o)) ||
    skipped.some((s) => s.taskKey.startsWith(`${id}:`) && (s.doneAt ?? '') > lastWeek);

  const questions = [
    ...plantings.flatMap((one) =>
      isResting(one.planting.id, one.signs.observations) ? [] : aboutPlanting(one, today),
    ),
    ...trees.flatMap((one) =>
      isResting(one.tree.id, one.signs.observations) ? [] : aboutTree(one, today),
    ),
  ];
  // The best one about each comes first, and the others wait for another week.
  const best = new Map<string, Question>();
  for (const question of questions) {
    const { key, plantingId, treeId } = question.task;
    if (silent.has(key)) continue;
    const id = plantingId ?? treeId ?? '';
    if (question.gain > (best.get(id)?.gain ?? 0)) best.set(id, question);
  }
  return [...best.values()]
    .sort((a, b) => b.gain - a.gain || a.task.key.localeCompare(b.task.key))
    .slice(0, Math.max(0, MOST_A_DAY - asked.size))
    .map(({ task }) => task);
}

const isAnswer = ({ milestone, readiness }: Observation) => Boolean(milestone ?? readiness);

function aboutPlanting(one: Foreseen, today: ISODate): Question[] {
  const { planting, ctx, signs, forecast } = one;
  const { crop } = ctx;
  if (!forecast) return [];
  const owner = {
    plantingId: planting.id,
    ...(planting.bedId && { bedId: planting.bedId }),
  };
  const base = { id: planting.id, owner, crop, today, forecast };
  if (planting.actual.firstHarvest && !isPerennial(crop)) return finished(one, today);
  const e = expectationOf(planting, ctx);
  if (!isInBed(e) && !planting.actual.sowIndoors) return [];
  const comesUp = emergenceOf(planting, ctx);
  // Once nobody has answered that for long enough, it is taken to be up, and what comes next counts.
  const isOpen = comesUp && today <= addDays(comesUp.doubtful, LINGER_DAYS);
  if (comesUp && hasNotComeUp(comesUp, signs.observations)) return [];
  if (isOpen && !isUp(signs.observations)) {
    const { window: due, days, doubtful, sown } = comesUp;
    if (due.from > today) return [];
    return [
      {
        gain: daysBetween(sown, doubtful),
        task: {
          key: `${planting.id}:observe:germinated`,
          kind: 'observe',
          title: `Any sign of the ${cropNoun(crop)} yet?`,
          window: { from: due.from, to: doubtful },
          ...owner,
          reasons: [{ kind: 'no-show', sown, days }],
          action: { observe: 'germinated' },
        },
      },
    ];
  }
  return [...milestone(base, one.ifSeen), ...readiness(base, signs.observations)];
}

function aboutTree({ tree, crop, signs, forecast, ifSeen }: ForeseenTree, today: ISODate) {
  const base = { id: tree.id, owner: { treeId: tree.id }, crop, today, forecast };
  return [...milestone(base, ifSeen), ...readiness(base, signs.observations)];
}

interface About {
  id: string;
  owner: Pick<Task, 'plantingId' | 'bedId' | 'treeId'>;
  crop: Crop;
  today: ISODate;
  forecast: HarvestForecast;
}

const sentenceStart = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const inside = (words: string) => words.charAt(0).toLowerCase() + words.slice(1);
/** What stays is asked the same every year. */
const yearly = (crop: Crop, { firstHarvest }: HarvestForecast) =>
  isPerennial(crop) ? `:${yearOf(firstHarvest.from)}` : '';

/** 'Broad beans: first flowers open yet?' */
function milestone(
  { id, owner, crop, today, forecast }: About,
  ifSeen: (key: MilestoneKey) => HarvestForecast | null,
): Question[] {
  const { nextMilestone: next, firstHarvest } = forecast;
  if (!next || next.window.from > today || addDays(next.window.to, LINGER_DAYS) < today) return [];
  const about = milestonesOf(crop).find(({ key }) => key === next.key);
  if (!about || (isPerennial(crop) && ONLY_IN_DIARY.includes(next.key))) return [];
  const after = ifSeen(next.key);
  const width = after ? widthOf(after.firstHarvest) : widthOf(firstHarvest);
  // Blossom moves the whole season of a tree along with it, and does not make it any shorter.
  const season = isPerennial(crop) ? widthOf(next.window) / 2 : 0;
  const gain = Math.max(widthOf(firstHarvest) - width, season);
  if (gain < LEAST_GAIN_DAYS && forecast.status !== 'check') return [];
  const reasons: Reason[] = [
    {
      kind: 'text',
      text: `The first harvest is usually ${formatDuration(about.daysToFirstHarvest)} after it`,
    },
  ];
  if (width < widthOf(firstHarvest)) {
    const text = `Saying so narrows the forecast to about ${formatSpell(Math.max(1, width))}`;
    reasons.push({ kind: 'text', text });
  }
  return [
    {
      gain: Math.max(gain, LEAST_GAIN_DAYS),
      task: {
        key: `${id}:observe:${next.key}${yearly(crop, forecast)}`,
        kind: 'observe',
        title: `${sentenceStart(cropNoun(crop))}: ${inside(about.label)} yet?`,
        window: { ...next.window },
        ...owner,
        reasons,
        action: { observe: next.key },
      },
    },
  ];
}

/** 'Garlic: ready to lift yet?' What stands and waits can be pulled whenever somebody wants some. */
function readiness(
  { id, owner, crop, today, forecast }: About,
  observations: readonly Observation[],
): Question[] {
  const { firstHarvest } = forecast;
  if (firstHarvest.from > today || isBegun(forecast) || crop.harvest.style === 'stand') return [];
  if (addDays(firstHarvest.to, LINGER_DAYS) < today) return [];
  const said = latestWith(observations, 'readiness', addDays(today, -60));
  if (said?.readiness === 'ready') return [];
  const { readyWhen } = crop.harvest;
  return [
    {
      gain: Math.max(LEAST_GAIN_DAYS, widthOf(firstHarvest)),
      task: {
        key: `${id}:ready:first${yearly(crop, forecast)}`,
        kind: 'observe',
        title: `${sentenceStart(cropNoun(crop))}: ready to ${inside(harvestWords(crop).verb)} yet?`,
        window: { ...firstHarvest },
        ...owner,
        reasons: readyWhen ? [{ kind: 'text', text: readyWhen }] : [],
        action: { readiness: true },
      },
    },
  ];
}

/** 'Courgettes: finished cropping?' unless there is a job already for the last of it. */
function finished({ planting, ctx, signs, forecast }: Foreseen, today: ISODate): Question[] {
  const { crop } = ctx;
  const { style } = crop.harvest;
  if (!forecast || (style !== 'pick-over' && style !== 'cut-and-come-again')) return [];
  if (planting.actual.lastHarvest || signs.harvests.some((h) => h.final)) return [];
  const { again } = expectationOf(planting, ctx);
  if (again && today < again.from) return [];
  // Whoever writes down no harvests may well be picking every day.
  const last = signs.harvests
    .map((h) => h.date)
    .sort()
    .at(-1);
  if (!last || daysBetween(last, today) < QUIET_DAYS) return [];
  const isAsked = tasksForPlanting(planting, ctx).some(
    ({ action, window: when }) =>
      when.from <= today &&
      action &&
      'stage' in action &&
      (action.stage === 'lastHarvest' || action.stage === 'clear'),
  );
  if (isAsked) return [];
  return [
    {
      gain: Math.max(LEAST_GAIN_DAYS, widthOf(forecast.lastHarvest)),
      task: {
        key: `${planting.id}:finished:${last}`,
        kind: 'observe',
        title: `${sentenceStart(cropNoun(crop))}: finished cropping?`,
        window: { from: addDays(last, QUIET_DAYS), to: forecast.lastHarvest.to },
        plantingId: planting.id,
        ...(planting.bedId && { bedId: planting.bedId }),
        reasons: [
          {
            kind: 'text',
            text: `No picking noted for ${formatSpell(daysBetween(last, today))}`,
          },
        ],
        action: { stage: 'lastHarvest' },
      },
    },
  ];
}
