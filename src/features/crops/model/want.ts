/** What the owner says about a crop on the grow list: when, how, which variety and how much. */
import { monthOf } from '@/domain/dates';
import { nextSeason, type Outlook, outlookFor, shareWords } from '@/domain/grow-list';
import { formatAbout, formatDay, monthName } from '@/domain/reasons';
import {
  type CropChoice,
  harvestWords,
  isPerennial,
  isWholeMonth,
  monthAhead,
  offSeason,
  offSeasonWords,
  stageWords,
  withYear,
} from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Crop, CropMethod, FrostDates, GrowItem, ISODate } from '@/domain/types';
import { capital, everyWords, small } from './words';

export type When = 'best' | 'month' | 'day';
export type Amount = NonNullable<GrowItem['amount']>;

/** The form. It always has a month and a day to offer, whether or not they are what counts. */
export interface Draft {
  when: When;
  /** From 1 to 12. */
  month: number;
  /** Empty while the field is. */
  day: ISODate | '';
  /** Empty for the way that suits the time. */
  methodId: CropMethod['id'] | '';
  /** The library's id, `TYPED` for a name that it does not know, or empty for any. */
  varietyId: string;
  amount: Amount;
  succession: boolean;
}

export const TYPED = '*';

/** What an item says that the form can change, and the season that follows from it. */
export type Item = Pick<
  GrowItem,
  'seasonYear' | 'start' | 'methodId' | 'varietyId' | 'varietyName' | 'amount' | 'succession'
>;
type Growing = Pick<CropChoice, 'crop' | 'variety'>;
export interface Now {
  frost: FrostDates;
  today: ISODate;
}

/** The form as it opens, with what the list knows. */
export function draftOf(item: Item, growing: Growing, { frost, today }: Now): Draft {
  const { start, methodId, varietyId, varietyName, amount, succession } = item;
  const { from } = outlookFor(growing, item, frost, today).start;
  return {
    when: !start ? 'best' : isWholeMonth(start) ? 'month' : 'day',
    month: monthOf(start?.from ?? from),
    day: start && start.from >= today ? start.from : from,
    methodId: methodId ?? '',
    varietyId: varietyId ?? (varietyName ? TYPED : ''),
    amount: amount ?? 'some',
    succession: succession ?? false,
  };
}

export interface Caution {
  title: string;
  detail: string;
}

export interface Answer {
  /** What to store. */
  fields: Item;
  outlook: Outlook;
  /** Why it cannot be saved like this. */
  problem: string | undefined;
  /** What to know about a time that does not suit the crop. */
  caution: Caution | null;
}

/** What the form comes to. */
export function answerTo(draft: Draft, item: Item, crop: Crop, { frost, today }: Now): Answer {
  const variety = crop.varieties.find((v) => v.id === draft.varietyId);
  const growing: Growing = { crop, variety };
  const start =
    draft.when === 'month'
      ? monthAhead(draft.month, today)
      : draft.when === 'day' && draft.day
        ? { from: draft.day, to: draft.day }
        : undefined;
  // Back at the best time, a crop that was put off to another season is for the next one again.
  const seasonYear = item.start ? nextSeason(growing, frost, today) : item.seasonYear;
  const methodId = draft.methodId || undefined;
  const outlook = outlookFor(growing, { start, methodId, seasonYear }, frost, today);
  const problem =
    draft.when === 'day'
      ? !draft.day
        ? 'Pick a day.'
        : draft.day < today
          ? 'That day has gone by.'
          : undefined
      : undefined;
  return {
    fields: {
      seasonYear: outlook.seasonYear,
      start,
      methodId,
      varietyId: variety?.id,
      varietyName: variety?.name ?? (draft.varietyId === TYPED ? item.varietyName : undefined),
      amount: draft.amount === 'some' ? undefined : draft.amount,
      succession: draft.succession || undefined,
    },
    outlook,
    problem,
    caution: start && !problem ? seasonCaution(growing, methodId, outlook, { frost, today }) : null,
  };
}

/**
 * What a variety changes for a crop that is on the list without one. With one that stands into
 * spring, leeks for August are a crop for the year after.
 */
export const namedAs = (item: Item, { crop, variety }: Growing, { frost, today }: Now) => ({
  varietyId: variety?.id,
  varietyName: variety?.name,
  seasonYear: outlookFor({ crop, variety }, item, frost, today).seasonYear,
});

/** A time that somebody asked for can be well outside the season for the crop. */
function seasonCaution(
  growing: Growing,
  methodId: CropMethod['id'] | undefined,
  { method, start }: Outlook,
  { frost, today }: Now,
): Caution | null {
  const off = offSeason({ ...growing, method: methodId && method }, start, frost);
  return off && offSeasonWords(off, growing.crop, today);
}

/** What the list says about a crop on it. */
export interface Said {
  outlook: Outlook;
  caution: Caution | null;
}

export function saidOf(item: Item, growing: Growing, { frost, today }: Now): Said {
  const { start, methodId, seasonYear } = item;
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
  const caution = start ? seasonCaution(growing, methodId, outlook, { frost, today }) : null;
  return { outlook, caution };
}

// ── In words ─────────────────────────────────────────────────────────────────

/** 'Sow indoors in March, and lift from about mid Nov.' */
export function whenWords(crop: Crop, { words, method, plan }: Outlook, today: ISODate): string {
  const end = plan.firstHarvest ?? plan.clear;
  if (!end) return `${words}.`;
  const from = `about ${withYear(formatAbout(end.from), end.from, today)}`;
  // What comes back every year is not picked in its first.
  if (isPerennial(crop)) return `${words}. The first crop is in ${from}.`;
  const job = plan.firstHarvest ? harvestWords(crop).verb : stageWords('clear', crop, method).todo;
  return `${words}, and ${small(job)} from ${from}.`;
}

/** 'In the ground from about early Jun to late Nov.' */
export function groundWords(crop: Crop, { plan }: Outlook, today: ISODate): string {
  const start = plan.plantOut ?? plan.sowDirect;
  if (!start) return '';
  const from = withYear(formatAbout(start.from), start.from, today);
  const end = (plan.clear ?? plan.lastHarvest)?.to;
  if (isPerennial(crop) || !end) return `In the ground from about ${from}, for years.`;
  return `In the ground from about ${from} to ${withYear(formatAbout(end), end, today)}.`;
}

/** 'About half a bed.' or 'About a quarter of a bed at a time, every 2 weeks.' */
export function amountWords(
  crop: Crop,
  { amount, succession }: Pick<GrowItem, 'amount' | 'succession'>,
): string {
  if (!isForBeds(crop)) return '';
  const share = capital(shareWords(crop, amount));
  const every = succession && crop.succession;
  return every ? `${share} at a time, ${everyWords(every.intervalDays)}.` : `${share}.`;
}

/** 'Leeks are on your grow list for 2027' */
export const listedWords = (label: string, isMany: boolean, seasonYear: number): string =>
  `${label} ${isMany ? 'are' : 'is'} on your grow list for ${seasonYear}`;
