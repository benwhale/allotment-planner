/**
 * What to do with an hour. What is lost by waiting comes first (research 09 §8.3): what cannot wait
 * is done whatever the time, and the rest as far as it fits.
 */
import { addDays } from '../dates';
import { formatDay, plural } from '../reasons';
import { capital } from '../reasons/format';
import { isAskingAfter, isAskingIf } from '../schedule';
import type { Crop, ISODate, Plot, Task } from '../types';
import type { Agenda, Job } from './agenda';
import { ANY_TIME_DAYS } from './custom';
import { type EffortRecords, jobMinutes, unitsInTime, wateringMinutes } from './effort';
import type { FrostWatch } from './frost-watch';
import { joined, type PlotNames } from './names';

/** Why a job is left for another time. */
export type WaitReason =
  /** It is done on a windowsill, and takes no time on the plot. */
  | { kind: 'indoors' }
  /** It is a question, which can be answered anywhere. */
  | { kind: 'question' }
  /** It stays good in the ground. */
  | { kind: 'keeps' }
  | { kind: 'any-time' }
  | { kind: 'until'; date: ISODate }
  /** It was not there yet when they said how long they have. */
  | { kind: 'new' }
  /** It should be done, but takes longer than what is left. */
  | { kind: 'no-room'; minutes: number };

export interface Waiting {
  job: Job;
  isHarvest: boolean;
  why: WaitReason;
}

export interface Visit {
  /** The keys of the tasks that there is time for. */
  keys: string[];
  /** The keys of those that there is not. Any other came up later. */
  passed: string[];
  /** How many cans, or minutes with the hose, there is time for. */
  waterUnits: number;
}

export interface VisitDay {
  agenda: Agenda;
  /** The frost to cover plants for, unless that has been done. */
  frost: Pick<FrostWatch, 'when' | 'plants'> | null;
  /** In cans or minutes, as in `RoundPlan`. */
  water: { units: number; urgentUnits: number };
}

const INDOORS: readonly Task['kind'][] = ['sow-indoors', 'prick-out', 'harden-off'];
const isIndoors = ({ tasks: [{ kind }] }: Job) => INDOORS.includes(kind);
/** Whether it takes time on the plot now. What waits for the weather does not. */
export const takesTime = (job: Job) => !isIndoors(job) && job.tasks[0].kind !== 'wait';
const isQuestion = ({ tasks: [task] }: Job) => isAskingAfter(task) || isAskingIf(task);
const styleOf = ({ tasks: [task] }: Job, names: PlotNames): Crop['harvest']['style'] | undefined =>
  names.crop(task)?.harvest.style;

/** Whoever comes once a week will not be back before this. */
const NEXT_VISIT_DAYS = 7;

/** Covering or bringing in the plants of one bed. */
const FROST_MINUTES = 5;

/** What covering for tonight's frost takes. A frost further off can be left for another visit. */
export function frostMinutes(frost: VisitDay['frost']): number {
  if (frost?.when !== 'tonight') return 0;
  return new Set(frost.plants.map(({ bedId }) => bedId)).size * FROST_MINUTES;
}

interface Candidate {
  job: Job;
  isHarvest: boolean;
}

/** All that can be done now, apart from the last chances. Not what has yet to begin. */
const candidates = ({ overdue, today, harvest }: Agenda): Candidate[] => [
  ...harvest.map((task) => ({
    job: { id: task.key, tasks: [task] as const, window: task.window },
    isHarvest: true,
  })),
  ...[...overdue, ...today].map((job) => ({ job, isHarvest: false })),
];

/** The lower, the more is lost by waiting. */
function rankOf({ job, isHarvest }: Candidate, today: ISODate, names: PlotNames): number {
  const [{ kind }] = job.tasks;
  if (isHarvest) {
    const style = styleOf(job, names);
    if (style === 'pick-over' || style === 'cut-and-come-again') return 0;
  }
  // With weeks to go, even a sowing can be left for another day.
  if (job.window.to >= addDays(today, NEXT_VISIT_DAYS)) return isHarvest ? 6 : 7;
  if (isHarvest) return 1;
  if (kind === 'protect') return 2;
  if (kind === 'sow-direct' || kind === 'plant-out') return 3;
  return kind === 'custom' ? 4 : 5;
}

/** Water that nothing dies without comes after what is due, and before what has weeks to go. */
const WATER_RANK = 5.5;

/** Whether there is so much to do that somebody could want to choose. */
export function hasChoice({ agenda, water }: Pick<VisitDay, 'agenda' | 'water'>): boolean {
  const jobs = candidates(agenda).filter(({ job }) => !isQuestion(job) && !isIndoors(job)).length;
  return jobs + agenda.closing.length + (water.units > 0 ? 1 : 0) > 1;
}

/** Picks what to do in so many minutes. */
export function planVisit(
  { agenda, frost, water }: VisitDay,
  minutes: number,
  today: ISODate,
  names: PlotNames,
  records: EffortRecords,
  defaults: Plot['defaults'],
): Visit {
  const closing = agenda.closing.filter(takesTime);
  let left = minutes - frostMinutes(frost) - wateringMinutes(water.urgentUnits, defaults);
  for (const job of closing) left -= jobMinutes(job, records);
  const keys = agenda.closing.flatMap(({ tasks }) => tasks.map(({ key }) => key));
  let waterUnits = water.urgentUnits;

  const waterTheRest = () => {
    const rest = water.units - water.urgentUnits;
    const more = Math.min(rest, unitsInTime(Math.max(0, left), defaults));
    if (more <= 0) return;
    waterUnits += more;
    left -= wateringMinutes(more, defaults);
  };
  let isWatered = false;
  // The sort keeps the order of the list for those that are alike.
  const queue = candidates(agenda)
    .filter(({ job }) => !isQuestion(job) && !isIndoors(job))
    .map((one) => ({ ...one, rank: rankOf(one, today, names) }))
    .sort((a, b) => a.rank - b.rank);
  for (const { job, rank } of queue) {
    if (rank > WATER_RANK && !isWatered) {
      waterTheRest();
      isWatered = true;
    }
    const takes = jobMinutes(job, records);
    // One that is too long makes room for a shorter one after it.
    if (takes > left) continue;
    left -= takes;
    keys.push(...job.tasks.map(({ key }) => key));
  }
  if (!isWatered) waterTheRest();
  const picked = new Set(keys);
  const passed = candidates(agenda)
    .flatMap(({ job }) => job.tasks.map(({ key }) => key))
    .filter((key) => !picked.has(key));
  return { keys, passed, waterUnits };
}

const isIn = (keys: ReadonlySet<string>) => (job: Job) =>
  job.tasks.some(({ key }) => keys.has(key));

/** The day with only what was picked. The last chances are always there. */
export function onlyPicked(agenda: Agenda, keys: ReadonlySet<string>): Agenda {
  const picked = isIn(keys);
  return {
    ...agenda,
    overdue: agenda.overdue.filter(picked),
    today: agenda.today.filter(picked),
    week: [],
    later: [],
    harvest: agenda.harvest.filter(({ key }) => keys.has(key)),
  };
}

/** What could be done now and is left for another time, and why each of them can be or has to be. */
export function leftForLater(
  agenda: Agenda,
  { keys, passed }: { keys: ReadonlySet<string>; passed: ReadonlySet<string> },
  today: ISODate,
  names: PlotNames,
  records: EffortRecords,
): Waiting[] {
  const picked = isIn(keys);
  const whyWait = ({ job, isHarvest }: Candidate): WaitReason => {
    const { to } = job.window;
    if (isQuestion(job)) return { kind: 'question' };
    if (isIndoors(job)) return { kind: 'indoors' };
    if (isHarvest && styleOf(job, names) === 'stand' && to >= addDays(today, NEXT_VISIT_DAYS))
      return { kind: 'keeps' };
    if (to >= addDays(today, ANY_TIME_DAYS)) return { kind: 'any-time' };
    if (to >= addDays(today, NEXT_VISIT_DAYS) && !isPickedOver(job, isHarvest, names))
      return { kind: 'until', date: to };
    if (!isIn(passed)(job)) return { kind: 'new' };
    return { kind: 'no-room', minutes: jobMinutes(job, records) };
  };
  return candidates(agenda)
    .filter(({ job }) => !picked(job))
    .map((one) => ({ ...one, why: whyWait(one) }));
}

/** Beans that are not picked stop cropping, so the end of their season is not when to pick them. */
function isPickedOver(job: Job, isHarvest: boolean, names: PlotNames): boolean {
  const style = styleOf(job, names);
  return isHarvest && (style === 'pick-over' || style === 'cut-and-come-again');
}

/** What is still to do of what was picked, as the day is now. */
export function visitLeft(
  /** With only what was picked. */
  { closing, overdue, today, harvest }: Agenda,
  frost: VisitDay['frost'],
  /** What the round to do comes to. */
  water: { beds: number; units: number; urgentUnits: number },
  records: EffortRecords,
  defaults: Plot['defaults'],
): VisitLeft {
  const jobs = [...closing, ...overdue, ...today].filter(takesTime);
  const crops = harvest.map((task) => ({ tasks: [task] as const }));
  const covering = frostMinutes(frost);
  return {
    isFrost: covering > 0,
    canWait: water.units > water.urgentUnits || overdue.length + today.length + harvest.length > 0,
    beds: water.beds,
    jobs: jobs.length,
    // Two plum trees are one crop.
    crops: new Set(harvest.map(({ title }) => title)).size,
    minutes: [...jobs, ...crops].reduce(
      (sum, job) => sum + jobMinutes(job, records),
      covering + wateringMinutes(water.units, defaults),
    ),
  };
}

/** 'about 50 minutes', 'about 1 hour 20 minutes'. To five minutes. */
export function aboutMinutes(minutes: number): string {
  const whole = Math.max(5, Math.round(minutes / 5) * 5);
  const [hours, rest] = [Math.floor(whole / 60), whole % 60];
  const parts = [hours > 0 && plural(hours, 'hour'), rest > 0 && plural(rest, 'minute')];
  return `about ${parts.filter(Boolean).join(' ')}`;
}

/** 'About 10 minutes.' */
export const takesWords = (job: Pick<Job, 'tasks'>, records: EffortRecords): string =>
  `${capital(aboutMinutes(jobMinutes(job, records)))}.`;

export function waitWords(why: WaitReason): string {
  switch (why.kind) {
    case 'indoors':
      return 'This is done indoors, so it takes none of your time here.';
    case 'question':
      return 'You can answer this at home.';
    case 'keeps':
      return 'It keeps well where it is.';
    case 'any-time':
      return 'Any day will do.';
    case 'until':
      return `There is time until ${formatDay(why.date)}.`;
    case 'new':
      return 'It came up after you chose the time. To fit it in, choose All and then your time again.';
    case 'no-room':
      return `It takes ${aboutMinutes(why.minutes)}, and there is no room for that.`;
  }
}

/** What is still to do of what was picked. */
export interface VisitLeft {
  isFrost: boolean;
  beds: number;
  jobs: number;
  crops: number;
  minutes: number;
  /** Some of it would be there tomorrow as well. */
  canWait: boolean;
}

/** What the visit comes to: 'Watering 3 beds and 4 jobs take about 55 minutes.' */
export function visitWords(
  { isFrost, beds, jobs, crops, minutes, canWait }: VisitLeft,
  /** What they said that they have. */
  time: number,
): string {
  const parts = [
    ...(isFrost ? ['covering for frost'] : []),
    ...(beds > 0 ? [`watering ${plural(beds, 'bed')}`] : []),
    ...(crops > 0 ? [`picking ${plural(crops, 'crop')}`] : []),
    ...(jobs > 0 ? [plural(jobs, 'job')] : []),
  ];
  if (parts.length === 0) return 'That was all. Choose again if you have longer.';
  const what = joined(parts);
  const takes = parts.length > 1 || jobs > 1 ? 'take' : 'takes';
  const sentence = `${capital(what)} ${takes} ${aboutMinutes(minutes)}.`;
  if (minutes <= time + 2) return sentence;
  return `${sentence} That is more than you have${canWait ? '' : ', but none of it should wait'}.`;
}
