/** How a planting is doing in plain sentences, the same ones on every screen. */
import { addDays, daysBetween, yearOf } from '../dates';
import { capital, formatAbout, formatDay, formatMonth, formatRange } from '../reasons/format';
import { isOnlyAYear } from '../rotation';
import {
  type Expectation,
  harvestWords,
  isLeftOutOf,
  isPerennial,
  isRoughly,
  methodOf,
  type ScheduleContext,
  STAGES,
  seasonAhead,
  stageWords,
} from '../schedule';
import type {
  Crop,
  DateWindow,
  HarvestForecast,
  ISODate,
  Planting,
  PlantingStatus,
  StageKey,
} from '../types';
import { forecastInShort } from './words';

/** A planting joined with what is known about it. */
export interface Progressing {
  /** As stored. */
  row: Planting;
  /** The same with its harvest log folded in. */
  planting: Planting;
  crop: Crop;
  ctx: ScheduleContext;
  expectation: Expectation;
  status: PlantingStatus;
}

/** Without a year, a date is taken to be the nearest one. */
const needsYear = (date: ISODate, today: ISODate) =>
  daysBetween(today, date) > 330 || daysBetween(date, today) > 300;

/** 'Thu 14 May', or 'May 2023' when that is long ago or far ahead. */
export const dayWords = (date: ISODate, today: ISODate): string =>
  needsYear(date, today) ? `${formatMonth(date).split(' ')[0]} ${yearOf(date)}` : formatDay(date);

/** 'on Thu 14 May', or 'in May 2023' */
export const onWords = (date: ISODate, today: ISODate): string =>
  `${needsYear(date, today) ? 'in' : 'on'} ${dayWords(date, today)}`;

/** 'mid Apr', 'mid Apr 2029' */
export const aboutWords = (date: ISODate, today: ISODate): string =>
  `${formatAbout(date)}${needsYear(date, today) ? ` ${yearOf(date)}` : ''}`;

/** How far a day that stands for a part of a month can be from the right one. */
const ROUGH_DAYS = 5;

/** This close, people think in days. */
const NEAR_DAYS = 14;

/** For a job: 'Thu 14 May' when that is near, and otherwise 'about mid May'. */
const jobWords = (date: ISODate, today: ISODate): string =>
  Math.abs(daysBetween(today, date)) <= NEAR_DAYS ? formatDay(date) : roughly(date, today);

/** 'about mid May' */
export const roughly = (date: ISODate, today: ISODate) => `about ${aboutWords(date, today)}`;

/** The day on which something was done: 'Thu 14 May', or 'about mid May' when nobody knew it better. */
export const doneOnWords = (
  planting: Pick<Planting, 'actual' | 'about'>,
  stage: StageKey,
  today: ISODate,
): string => {
  const date = planting.actual[stage];
  if (!date) return '';
  return isRoughly(planting, stage) ? roughly(date, today) : dayWords(date, today);
};

const HARVESTING: readonly StageKey[] = ['firstHarvest', 'lastHarvest', 'clear'];

/**
 * '13 to 27 Feb' for a job, and 'late Jul to mid Sep' for what only the crop decides, unless the
 * user chose the days.
 */
export function windowWords(
  stage: StageKey,
  when: DateWindow,
  today: ISODate,
  { isChosen = false } = {},
): string {
  const words = formatRange(when, { about: HARVESTING.includes(stage) && !isChosen });
  return needsYear(when.from, today) ? `${words} ${yearOf(when.to)}` : words;
}

// ── How it is doing ──────────────────────────────────────────────────────────

export interface Progress {
  /** What has been done: 'Planted out Fri 25 Jun.' */
  done?: string;
  /** What comes next: 'Ready to lift from about mid Oct.' */
  next?: string;
}

/**
 * How a planting is doing, in two short sentences at most. With a forecast the harvest goes by that,
 * as on every other screen, and without one by the dates of the plan.
 */
export function progressOf(
  grown: Progressing,
  today: ISODate,
  forecast?: HarvestForecast,
): Progress {
  const { status, expectation, planting, crop, row } = grown;
  const { actual } = planting;
  const say = (stage: StageKey) => stageWords(stage, crop, methodOf(crop, row.methodId));

  const on = (stage: StageKey) => doneOnWords(planting, stage, today);

  if (status === 'failed') {
    if (isLeftOutOf(row)) return { done: 'You left it out. It was planned, and never went in.' };
    if (actual.clear) return { done: `It failed ${on('clear')}.` };
    const isRaised = Boolean(actual.sowIndoors) && !actual.plantOut;
    return { done: isRaised ? 'You gave it up before it went into its bed.' : 'It failed.' };
  }
  if (status === 'cleared') {
    if (isOnlyAYear(row)) return { done: `Grew here in ${row.seasonYear}.` };
    const gone = on('clear') || on('lastHarvest');
    return { done: gone ? `Cleared ${gone}.` : 'Cleared.' };
  }
  if (expectation.gone) {
    return {
      done: `Its season ended about ${aboutWords(expectation.gone, today)}, so it must be gone. If it still stands, log a harvest or move the day it is cleared.`,
    };
  }
  if (expectation.lapsed) return { done: 'It was not started in time for this season.' };

  if (status === 'planned') {
    const { next } = expectation;
    if (!next) return {};
    const { stage, due } = next;
    const job = say(stage).todo;
    const when = windowWords(stage, due, today);
    if (due.to < today) return { next: `${job} soon. It was planned for ${when}.` };
    return {
      next: due.from <= today ? `${job} now, until ${dayWords(due.to, today)}.` : `${job} ${when}.`,
    };
  }

  const start = expectation.get('plantOut') ?? expectation.get('sowDirect');
  const raised = (['hardenOff', 'prickOut', 'sowIndoors', 'sowDirect'] as const).find(
    (stage) => actual[stage],
  );
  if (start && raised && start.stage === 'plantOut' && start.state !== 'done') {
    const { from, to } = start.expected;
    return {
      done: `${say(raised).done} ${on(raised)}.`,
      next:
        from <= today
          ? `Ready to plant out, until ${jobWords(to, today)}.`
          : `Plant out from ${jobWords(from, today)}.`,
    };
  }

  const { again } = expectation;
  const end = expectation.get('lastHarvest')?.expected.to;
  if (again && end && end < today && today <= again.to && actual.firstHarvest) {
    const spring =
      today < again.from
        ? `What comes through the winter crops again from ${roughly(again.from, today)}.`
        : `Expect more until ${roughly(again.to, today)}.`;
    return {
      done: `${capital(harvestWords(crop).doing)} since ${on('firstHarvest')}.`,
      next: spring,
    };
  }

  const planned = isPerennial(crop) ? seasonProgress(grown, today) : harvestProgress(grown, today);
  const isOver = !isPerennial(crop) && actual.lastHarvest !== undefined;
  const harvest = forecast && !isOver ? { next: forecastInShort(forecast, crop, today) } : planned;
  if (harvest.done || start?.state !== 'done') return harvest;
  return { done: `${say(start.stage).done} ${on(start.stage)}.`, ...harvest };
}

/** The same in one piece: 'Planted out Fri 25 Jun. Ready to lift from about mid Oct.' */
export function statusWords(
  grown: Progressing,
  today: ISODate,
  forecast?: HarvestForecast,
): string {
  const { done, next } = progressOf(grown, today, forecast);
  return [done, next].filter(Boolean).join(' ') || 'Growing.';
}

/** For what is not to be picked, or not any more: 'Cut down from about mid Jun.' */
function clearingProgress({ crop, expectation, row }: Progressing, today: ISODate): Progress {
  const end = expectation.get('clear');
  if (!end) return {};
  const { todo } = stageWords('clear', crop, methodOf(crop, row.methodId));
  const { from } = end.expected;
  return { next: from <= today ? `${todo} now.` : `${todo} from ${jobWords(from, today)}.` };
}

function harvestProgress(grown: Progressing, today: ISODate): Progress {
  const { crop, expectation, planting } = grown;
  const { verb, doing, done: past } = harvestWords(crop);
  const job = verb.toLowerCase();
  const first = expectation.get('firstHarvest');
  const last = expectation.get('lastHarvest') ?? expectation.get('clear');
  // A green manure is only cut down.
  if (!first) return clearingProgress(grown, today);
  if (first.state !== 'done') {
    const { from } = first.expected;
    return from <= today
      ? { next: `Should be ready to ${job} by now.` }
      : { next: `Ready to ${job} from ${roughly(from, today)}.` };
  }
  if (last?.stage === 'lastHarvest' && last.state === 'done') {
    const [from, to] = [first, last].map((one) => doneOnWords(planting, one.stage, today));
    return {
      done: from === to ? `${capital(past)} ${to}.` : `${capital(past)} from ${from} to ${to}.`,
    };
  }
  const done = `${capital(doing)} since ${doneOnWords(planting, 'firstHarvest', today)}.`;
  if (!last || last.expected.to < today) return { done };
  const until = roughly(last.expected.to, today);
  const { style } = crop.harvest;
  if (style === 'once' || style === 'store') return { done, next: `${verb} the rest by ${until}.` };
  if (style === 'stand') return { done, next: `The rest keep in the ground until ${until}.` };
  return { done, next: `Expect more until ${until}.` };
}

/** Something that crops every year, once it is old enough, and until it is to be cleared. */
function seasonProgress(grown: Progressing, today: ISODate): Progress {
  const { crop, expectation, ctx } = grown;
  const season = seasonAhead(expectation, { ...ctx, today });
  return season ? { next: seasonWords(season, crop, today) } : clearingProgress(grown, today);
}

/** 'In season, until about mid Jul.' or 'Start pulling from about mid Apr.' */
export const seasonWords = ({ from, to }: DateWindow, crop: Crop, today: ISODate): string =>
  from <= today
    ? `In season, until ${roughly(to, today)}.`
    : `Start ${harvestWords(crop).doing} from ${roughly(from, today)}.`;

/** What is wrong with a date for something that was done, or nothing. */
export function dateProblem(
  { planting, crop, row }: Pick<Progressing, 'planting' | 'crop' | 'row'>,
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
    // One that is only about right can be off by a part of a month.
    const isRough = isRoughly(planting, other);
    const off = isRough ? ROUGH_DAYS : 0;
    const on = isRough ? doneOnWords(planting, other, today) : onWords(when, today);
    const words = `${stageWords(other, crop, method).done.toLowerCase()} ${on}`;
    if (i < at && date < addDays(when, -off)) return `That is before it was ${words}.`;
    if (i > at && date > addDays(when, off)) return `That is after it was ${words}.`;
  }
  return undefined;
}
