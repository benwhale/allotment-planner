/** What the owner says about a crop on the grow list: when, how, which variety and how much. */
import { monthOf } from '@/domain/dates';
import { nextSeason, type Outlook, outlookFor } from '@/domain/grow-list';
import type { HowMuch } from '@/domain/grow-list/numbers';
import { type Caution, type Now, seasonCaution } from '@/domain/grow-list/words';
import {
  type CropChoice,
  isWholeMonth,
  monthAhead,
  usualMonths,
  varietyHint,
} from '@/domain/schedule';
import { packetAfter } from '@/domain/seeds';
import type { Crop, CropMethod, DateWindow, GrowItem, ISODate } from '@/domain/types';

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
  /** The owner's own number of plants. */
  plants: number | undefined;
  succession: boolean;
}

export const TYPED = '*';

/** What an item says that the form can change, and the season that follows from it. */
export type Item = Pick<
  GrowItem,
  | 'seasonYear'
  | 'start'
  | 'methodId'
  | 'varietyId'
  | 'varietyName'
  | 'seedPacketId'
  | 'amount'
  | 'plants'
  | 'succession'
>;
type Growing = Pick<CropChoice, 'crop' | 'variety'>;

/** The form as it opens, with what the list knows. */
export function draftOf(item: Item, growing: Growing, { frost, today }: Now): Draft {
  const { start, methodId, varietyId, varietyName, amount, plants, succession } = item;
  const { from } = outlookFor(growing, item, frost, today).start;
  return {
    when: !start ? 'best' : isWholeMonth(start) ? 'month' : 'day',
    month: monthOf(start?.from ?? from),
    day: start && start.from >= today ? start.from : from,
    methodId: methodId ?? '',
    varietyId: varietyId ?? (varietyName ? TYPED : ''),
    amount: amount ?? 'some',
    plants,
    succession: succession ?? false,
  };
}

/** Lots that start this many months apart are an early and a late one. */
const MONTHS_APART = 2;

/**
 * What to begin with for a further lot of a crop, given when the others start: the next month that
 * is usual for it and well away from theirs. A crop with one season only has the best time again,
 * which is how it gets a second bed.
 */
export function anotherLot(crop: Crop, others: readonly DateWindow[], { frost, today }: Now): Item {
  const taken = others.map(({ from }) => monthOf(from));
  const isApart = (month: number) =>
    taken.every((other) => {
      const between = Math.abs(month - other);
      return Math.min(between, 12 - between) >= MONTHS_APART;
    });
  const [next] = usualMonths({ crop }, frost, today)
    .filter(isApart)
    .map((month) => monthAhead(month, today))
    .sort((a, b) => a.from.localeCompare(b.from));
  const growing = { crop, variety: undefined };
  const seasonYear = nextSeason(growing, frost, today);
  if (!next) return { seasonYear };
  const { seasonYear: itsOwn } = outlookFor(growing, { start: next, seasonYear }, frost, today);
  return { seasonYear: itsOwn, start: next };
}

/** How much of it, as the list stores that. */
export const askedIn = ({ amount, plants, succession }: Draft): HowMuch => ({
  amount: amount === 'some' ? undefined : amount,
  plants,
  succession: succession || undefined,
});

export interface Answer {
  /** What to store. */
  fields: Item;
  outlook: Outlook;
  /** Why it cannot be saved like this. */
  problem: string | undefined;
  /** What to know about a time that does not suit the crop, or a way that is not for its variety. */
  caution: Caution | null;
  /** When the variety is best started, or which ones to look for while none is chosen. */
  hint: string | null;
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
  const isUnknown = draft.varietyId === TYPED;
  const isSameVariety = draft.varietyId === (item.varietyId ?? (item.varietyName ? TYPED : ''));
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
      varietyName: variety?.name ?? (isUnknown ? item.varietyName : undefined),
      // A packet is of one variety, and for what starts from it.
      seedPacketId: isSameVariety ? packetAfter(crop, item, methodId) : undefined,
      ...askedIn(draft),
    },
    outlook,
    problem,
    caution: problem
      ? null
      : seasonCaution(growing, { start, methodId }, outlook, { frost, today }),
    hint: isUnknown ? null : varietyHint({ ...growing, method: outlook.method }, frost, today),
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

/** 'Leeks are on your grow list for 2027' */
export const listedWords = (label: string, isMany: boolean, seasonYear: number): string =>
  `${label} ${isMany ? 'are' : 'is'} on your grow list for ${seasonYear}`;
