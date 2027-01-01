/** What the grow list and the plan say about a crop: when it goes in, how much, and what is next. */
import {
  capital,
  formatAbout,
  formatDay,
  formatEvery,
  formatRange,
  monthName,
  small,
} from '../reasons';
import {
  type CropChoice,
  expectationOf,
  harvestWords,
  isPerennial,
  isWholeMonth,
  methodOf,
  offSeason,
  offSeasonWords,
  type ScheduleContext,
  stageWords,
  statusOf,
  withYear,
} from '../schedule';
import { isForBeds } from '../spacing';
import type { Crop, FrostDates, GrowItem, ISODate, Planting, Variety } from '../types';
import { growersWords } from './growers';
import { type Outlook, outlookFor, shareWords } from './index';
import {
  type HowMuch,
  MOST,
  plantsEach,
  tooFewWords,
  USUAL_HOUSEHOLD,
  yieldWords,
} from './numbers';

type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/** What decides when something can be started. */
export interface Now {
  frost: FrostDates;
  today: ISODate;
}

/** What to know about a time that does not suit a crop. */
export interface Caution {
  title: string;
  detail: string;
}

/** What the list says about a crop on it. */
export interface Said {
  outlook: Outlook;
  caution: Caution | null;
}

export function saidOf(
  item: Pick<GrowItem, 'start' | 'methodId' | 'seasonYear'>,
  growing: Growing,
  { frost, today }: Now,
): Said {
  const { start, seasonYear } = item;
  const outlook = outlookFor(growing, item, frost, today);
  if (outlook.seasonYear > seasonYear) {
    const detail = 'These are the next good dates.';
    return { outlook, caution: { title: `Too late for ${seasonYear}`, detail } };
  }
  if (start && outlook.isPast) {
    const when = isWholeMonth(start) ? monthName(start.from) : formatDay(start.from);
    return {
      outlook,
      caution: { title: `${when} has gone by`, detail: 'This is the next chance.' },
    };
  }
  return { outlook, caution: seasonCaution(growing, item, outlook, { frost, today }) };
}

/**
 * A time that somebody asked for can be well outside the season for the crop, and a way of growing
 * can be one that is not for its variety. What the app chose itself is neither.
 */
export function seasonCaution(
  growing: Growing,
  asked: Pick<GrowItem, 'start' | 'methodId'>,
  { method, start }: Outlook,
  { frost, today }: Now,
): Caution | null {
  if (!asked.start && !asked.methodId) return null;
  const off = offSeason({ ...growing, method: asked.methodId && method }, start, frost);
  return off && offSeasonWords(off, growing.crop, today);
}

/** 'Sow indoors in March, and lift from about mid Nov.' */
export function whenWords(
  crop: Crop,
  { words, method, plan }: Pick<Outlook, 'words' | 'method' | 'plan'>,
  today: ISODate,
): string {
  const end = plan.firstHarvest ?? plan.clear;
  if (!end) return `${words}.`;
  const from = `about ${withYear(formatAbout(end.from), end.from, today)}`;
  // What comes back every year is not picked in its first.
  if (isPerennial(crop)) return `${words}. The first crop is in ${from}.`;
  const job = plan.firstHarvest ? harvestWords(crop).verb : stageWords('clear', crop, method).todo;
  return `${words}, and ${small(job)} from ${from}.`;
}

/** 'In the ground from about early Jun to late Nov.' */
export function groundWords(crop: Crop, { plan }: Pick<Planting, 'plan'>, today: ISODate): string {
  const start = plan.plantOut ?? plan.sowDirect;
  if (!start) return '';
  const from = withYear(formatAbout(start.from), start.from, today);
  const end = (plan.clear ?? plan.lastHarvest)?.to;
  if (isPerennial(crop) || !end) return `In the ground from about ${from}, for years.`;
  return `In the ground from about ${from} to ${withYear(formatAbout(end), end, today)}.`;
}

/**
 * '4 plants. Half of UK growers get about 0.2 to 1.3 kg from that much ground.', '12 plants, for
 * about 16 cobs.' where they did not weigh it, or 'About half a bed.' for a crop that nobody counts.
 * With repeat sowings 'About an eighth of a bed at a time, every 2 weeks.'
 */
export function amountWords(crop: Crop, asked: HowMuch, household: number | undefined): string {
  if (!isForBeds(crop)) return '';
  const every = asked.succession && crop.succession;
  const plants = plantsEach(crop, asked, household);
  if (plants !== null) {
    const count = plants === 1 ? '1 plant' : `${plants} plants`;
    // How often there is time to sow it again depends on the season, so there is no total for that.
    if (every) return `${count} at a time, ${formatEvery(every.intervalDays)}.`;
    const weighed = growersWords(crop, plants);
    if (weighed !== null) return [`${count}.`, weighed].filter(Boolean).join(' ');
    const all = yieldWords(crop, plants);
    return `${count}${all ? `, for about ${all}` : ''}.`;
  }
  const share = capital(shareWords(crop, asked));
  return every ? `${share} at a time, ${formatEvery(every.intervalDays)}.` : `${share}.`;
}

/** 'The usual for 2 people is 6.', beside a number that the owner set themselves. */
export function usualWords(crop: Crop, asked: HowMuch, household = USUAL_HOUSEHOLD): string {
  const { plants, succession } = asked;
  const usual = plantsEach(crop, { succession }, household);
  if (plants === undefined || usual === null || usual === plants) return '';
  return `The usual for ${household === 1 ? '1 person' : `${household} people`} is ${usual}.`;
}

/** Both, below a number that can be changed. A number alone would only say it twice. */
export function besideNumberWords(crop: Crop, asked: HowMuch, household?: number): string {
  const amount = amountWords(crop, asked, household);
  const words = /^\d+ plants?\.$/.test(amount) ? '' : amount;
  const few = tooFewWords(crop, plantsEach(crop, asked, household) ?? MOST);
  return [words, few, usualWords(crop, asked, household)].filter(Boolean).join(' ');
}

/** 'Planned: sow outdoors 1 to 7 May.' until something is done, and then 'Growing now.' */
export function placedWords(row: Planting, ctx: ScheduleContext): string {
  const { crop, today } = ctx;
  if (statusOf(row, today, crop, ctx.variety) !== 'planned') return 'Growing now.';
  const { next, lapsed } = expectationOf(row, ctx);
  if (lapsed || !next) return 'Planned, and never started.';
  const { todo } = stageWords(next.stage, crop, methodOf(crop, row.methodId));
  return `Planned: ${small(todo)} ${formatRange(next.due)}.`;
}

/** The variety that a crop on the list or in a bed has, whether the library knows it or not. */
export const varietyNameOf = (
  { varietyId, varietyName }: Pick<GrowItem, 'varietyId' | 'varietyName'>,
  variety: Variety | undefined,
): string | undefined => (varietyId ? (variety?.name ?? varietyName) : varietyName);
