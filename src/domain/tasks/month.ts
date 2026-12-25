/** The upkeep that no crop, tree or bed asks for by itself: a few general jobs for each month. */
import {
  type GeneralJob,
  generalJobs,
  type JobNeed,
  type JobSource,
  stepText,
} from '../../data/tables/general-jobs';
import { addDays, monthOf, onYear, yearOf } from '../dates';
import { areaM2 } from '../geometry';
import { capital, formatRange, monthName, plural } from '../reasons';
import { nextOccurrence } from '../schedule';
import { earlier, later } from '../schedule/anchors';
import type { DateWindow, ISODate, TaskState } from '../types';
import { NOTABLE_MM } from '../water';
import { latestDecisions } from './decisions';
import type { PlotOutlook } from './gather';
import { joined } from './names';
import { bareBeds, foundFor, type InSeason, type PlotContents } from './plot-contents';
import { dayAhead } from './words';

/** The most to do in a month, and to show at a time. There is more to do than anybody gets round to. */
const A_MONTH = 4;
/** What was done late in one month is not asked for again at the start of the next. */
const AGAIN_AFTER_DAYS = 14;
/** More things than this in a title are not named one by one. */
const NAMED = 3;

/** The `taskKey` under which the user turns all of them off. */
export const MONTH_KEY = 'month';
const keyOf = ({ id }: GeneralJob) => `${MONTH_KEY}:${id}`;

export interface MonthJob {
  /** The `taskKey` for what the user decides about it. */
  key: string;
  title: string;
  why: string;
  how: readonly string[];
  /** When it is worth doing. It is open now. */
  season: DateWindow;
  /** Worth doing in each month of its season, and not only once. */
  isMonthly: boolean;
  sources: readonly JobSource[];
}

export interface MonthJobs {
  /** The few to do this month. What runs out soonest comes first. */
  shown: MonthJob[];
  /** What could be done now as well. */
  more: MonthJob[];
  /** How many have been done this month. */
  done: number;
}

/** The general jobs that fit the plot and the time of the year, without what has been settled. */
export function monthJobs(
  records: PlotContents,
  outlook: PlotOutlook,
  jobs: readonly GeneralJob[] = generalJobs,
): MonthJobs {
  const { today } = outlook;
  const decided = latestDecisions(records.taskStates);
  const done = jobs.filter((job) => isDoneInMonthOf(today, decided.get(keyOf(job)))).length;
  // Before there is a bed, there is a plot to set up.
  if (records.beds.length === 0 || !areMonthJobsOn(records.taskStates)) {
    return { shown: [], more: [], done };
  }
  const open = jobs
    .map((job) => ({ job, season: nextOccurrence(job.season, today) }))
    .filter(
      ({ job, season }) =>
        season.from <= today && !isSettled(decided.get(keyOf(job)), job, season, today),
    )
    .flatMap(({ job, season }) => {
      const at: InSeason = { records, outlook, season };
      const found = job.needs ? foundFor(job.needs, at) : [];
      if (job.needs && found.length === 0) return [];
      const { sources, isMonthly = false } = job;
      const why = [job.why, job.fact && facts[job.fact](at)].filter(Boolean).join(' ');
      const how = stepsFor(job, (need) => foundFor(need, at).length > 0);
      const title = titleFor(job, found);
      return [{ key: keyOf(job), title, why, how, season, isMonthly, sources }];
    })
    .sort((a, b) => runsOut(a, today).localeCompare(runsOut(b, today)) || onceFirst(a, b));
  const room = Math.max(0, A_MONTH - done);
  return { shown: open.slice(0, room), more: open.slice(room), done };
}

/** 'Clean the {greenhouse}' becomes 'Clean the polytunnel and cold frames'. */
const titleFor = ({ title }: GeneralJob, found: readonly string[]): string =>
  title.replace(/\{(.+)\}/, (_, usual: string) =>
    found.length === 0 || found.length > NAMED ? usual : joined(found),
  );

/** Without the steps for what the plot does not have. */
const stepsFor = ({ how }: GeneralJob, has: (need: JobNeed) => boolean): string[] =>
  how.filter((step) => typeof step === 'string' || has(step.needs)).map(stepText);

const isDoneInMonthOf = (day: ISODate, decision: TaskState | undefined): boolean =>
  decision?.state === 'done' && decision.doneAt?.slice(0, 7) === day.slice(0, 7);

function isSettled(
  decision: TaskState | undefined,
  { isMonthly }: GeneralJob,
  season: DateWindow,
  today: ISODate,
): boolean {
  if (!decision) return false;
  const { state, until = '', doneAt = '' } = decision;
  if (state !== 'done') return state === 'dismissed' || until > today;
  if (!isMonthly) return doneAt >= season.from;
  return isDoneInMonthOf(today, decision) || doneAt > addDays(today, -AGAIN_AFTER_DAYS);
}

/** The first day of the month after. */
const nextMonth = (day: ISODate): ISODate => `${addDays(`${day.slice(0, 8)}01`, 31).slice(0, 8)}01`;

/** The last day for it. For one that is to be done every month, that is the end of this one. */
const runsOut = ({ season, isMonthly }: MonthJob, today: ISODate): ISODate =>
  isMonthly ? earlier(season.to, addDays(nextMonth(today), -1)) : season.to;

/** Of two that run out together, one that comes back next month can wait. */
const onceFirst = (a: MonthJob, b: MonthJob) => Number(a.isMonthly) - Number(b.isMonthly);

// ── What the plot adds to the reason ─────────────────────────────────────────

/** The least that a no-dig bed gets in a year, in cm. One of them is 10 litres on a square metre. */
const COMPOST_CM = 2.5;
/** Later than this, there is little left of a dry day. */
const LATE_HOUR = 15;
const FORECAST_DAYS = 7;
/** A day with more of a chance of rain than this does not look dry. */
const DRY_PCT = 30;

const facts: Record<NonNullable<GeneralJob['fact']>, (at: InSeason) => string> = {
  compost: (at) => {
    const beds = bareBeds(at);
    const area = beds.reduce((sum, bed) => sum + areaM2(bed.shape), 0);
    const litres = plural(roughly(area * COMPOST_CM * 10), 'litre');
    const take = beds.length === 1 ? 'takes' : 'take';
    return `At ${COMPOST_CM} cm, ${plural(beds.length, 'bed')} ${take} about ${litres}.`;
  },
  'dry-day': ({ outlook: { weather = [], today, hour = 0 } }) => {
    const from = hour < LATE_HOUR ? today : addDays(today, 1);
    const [day] = weather
      .filter(({ date, rainMm, rainProb = 0 }) => {
        const isAhead = date >= from && date < addDays(today, FORECAST_DAYS);
        return isAhead && rainMm < NOTABLE_MM && rainProb < DRY_PCT;
      })
      .map(({ date }) => date)
      .sort();
    if (!day) return '';
    return `${day === today ? 'Today' : capital(dayAhead(day, today))} looks dry.`;
  },
  'first-frost': ({ outlook: { frost } }) => {
    // The usual dates for the whole country say nothing about this plot.
    if (frost.source === 'default') return '';
    const day = formatRange({ from: frost.firstMedian, to: frost.firstMedian });
    return `The first frost usually comes about ${day}.`;
  },
};

/** To two figures, as an estimate deserves: 87, 340, 1,200. */
function roughly(amount: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, amount))) - 1);
  return Math.round(amount / step) * step;
}

// ── Putting one away ─────────────────────────────────────────────────────────

/** 'Any time from mid Nov to late Feb is fine.' */
export function monthJobWhen({ season, isMonthly }: MonthJob): string {
  const range = formatRange(season, { about: true });
  return isMonthly ? `At least once a month, from ${range}.` : `Any time from ${range} is fine.`;
}

export interface ShowAgain {
  /** In words that follow 'put off until': 'next month', 'November', 'next November' */
  when: string;
  /** The first day on which it can come back. */
  until: ISODate;
}

/** When a job can be shown again to somebody who leaves it out this time, the soonest first. */
export function showAgain({ season }: MonthJob, today: ISODate): [ShowAgain, ...ShowAgain[]] {
  const opens = onYear(season.from.slice(5), yearOf(season.from) + 1);
  const nextSeason = { when: monthAhead(opens, today), until: addDays(season.to, 1) };
  const until = later(nextMonth(today), addDays(today, AGAIN_AFTER_DAYS));
  return until <= season.to ? [{ when: 'next month', until }, nextSeason] : [nextSeason];
}

/** 'November', or 'next November' when it is November now. */
const monthAhead = (day: ISODate, today: ISODate): string =>
  `${monthOf(day) === monthOf(today) ? 'next ' : ''}${monthName(day)}`;

/** With a time from `showAgain`: 'in November', 'next month' */
export const inMonth = (when: string): string => (when.startsWith('next ') ? when : `in ${when}`);

export interface PutAway {
  key: string;
  title: string;
  /** 'Hidden for good', 'Comes back in November' */
  detail: string;
}

/** What the user has put off or hidden, so that it can be brought back. */
export function putAwayJobs(
  states: readonly TaskState[],
  today: ISODate,
  jobs: readonly GeneralJob[] = generalJobs,
): PutAway[] {
  const decided = latestDecisions(states);
  return jobs.flatMap((job) => {
    const { state, until = '' } = decided.get(keyOf(job)) ?? {};
    const row = { key: keyOf(job), title: titleFor(job, []) };
    if (state === 'dismissed') return { ...row, detail: 'Hidden for good' };
    if (state !== 'snoozed' || until <= today) return [];
    const back = later(until, nextOccurrence(job.season, until).from);
    return { ...row, detail: `Comes back ${inMonth(monthAhead(back, today))}` };
  });
}

/** Whether Today shows them at all. */
export const areMonthJobsOn = (states: readonly TaskState[]): boolean =>
  latestDecisions(states).get(MONTH_KEY)?.state !== 'dismissed';
