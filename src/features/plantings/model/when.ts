/** How the user says when a crop starts: at the best time, in a month, on a day, or some time ago. */
import { monthOf } from '@/domain/dates';
import { firstStage, isWholeMonth, monthAhead } from '@/domain/schedule';
import type { CropMethod, ISODate } from '@/domain/types';
import type { Sharers } from './mix';
import {
  guessStarted,
  type Place,
  type Proposal,
  type Started,
  startsAs,
  type Wish,
} from './propose';

/** `kept` leaves the dates of a plan, or of a suggestion, as they are. */
export type When = 'kept' | 'best' | 'month' | 'day' | 'started';

/** What the user has set, or what was known before. All else stays as it is proposed. */
export type Own = Partial<Omit<Wish, 'method' | 'isMethodChosen'>> & {
  method?: CropMethod | undefined;
};

export function whenOf({ start, started, kept }: Pick<Wish, 'start' | 'started' | 'kept'>): When {
  if (started) return 'started';
  if (kept) return 'kept';
  if (start) return isWholeMonth(start) ? 'month' : 'day';
  return 'best';
}

/**
 * What changes when the user turns to another way of saying when. A day that did not belong where
 * it was given goes along: one that has gone by is the day it was started, and one that is still to
 * come is the day to start it.
 */
export function sayWhen(
  when: When,
  { crop, variety, wish, sowings }: Pick<Proposal, 'crop' | 'variety' | 'wish' | 'sowings'>,
  { frost, today }: Pick<Place, 'frost' | 'today'>,
  known: Own,
): Own {
  const { start, started, kept, method } = wish;
  const root = firstStage(method);
  const planned = started?.date ?? sowings[0]?.plan[root]?.from ?? today;
  const soonest = planned > today ? planned : today;
  // What was done in the past says nothing about how to do it next, nor the other way round, and
  // the way of a plan went with its dates.
  const isAnew = when === 'started' || started !== undefined || kept !== undefined;
  const none: Own = {
    start: undefined,
    started: undefined,
    kept: undefined,
    ...(isAnew && { method: undefined }),
  };
  if (when === 'kept') {
    return { ...none, kept: known.kept, start: known.start, method: known.method };
  }
  if (when === 'month') return { ...none, start: monthAhead(monthOf(soonest), today) };
  if (when === 'day') return { ...none, start: { from: soonest, to: soonest } };
  if (when === 'best') return none;
  const done: Started =
    start && start.to < today
      ? { as: root === 'plantOut' ? 'planted' : 'sown', date: start.from }
      : guessStarted({ crop, variety }, { frost, today });
  return { ...none, started: done, repeat: undefined };
}

/** It was started today, so what was planned about when and how says nothing any more. */
export const doneToday = (known: Own, started: Started): Own => ({
  ...known,
  start: undefined,
  kept: undefined,
  repeat: undefined,
  method: undefined,
  started,
});

/**
 * Shares its ground with others from now on, or with nobody any more. Among others there is another
 * amount of room at another time, so the number and the dates that a plan had do not go along. The
 * main crop keeps both. Nothing is sown again and again on ground that is shared.
 */
export function shareGround({ among, around }: Sharers, { repeat, near, ...own }: Own): Own {
  const { amount, kept, ...anew } = own;
  const isAmong = among !== undefined || own.among !== undefined;
  return { ...(isAmong ? anew : own), among, around };
}

/** Another way of growing it. What is sown where it is to grow was never planted out. */
export function growBy(method: CropMethod, { started }: Pick<Wish, 'started'>): Own {
  // The dates of a plan were for the way that it had.
  if (!started) return { method, kept: undefined };
  const ways = startsAs(method);
  const as = ways.includes(started.as) ? started.as : (ways[0] ?? started.as);
  return { method, started: { ...started, as } };
}

/** What is wrong with a date that the user gave, or nothing. */
export function whenProblem(
  { start, started }: Pick<Wish, 'start' | 'started'>,
  today: ISODate,
): string | undefined {
  if (start && start.to < today) {
    return 'That day has gone by. If it was done then, choose “Growing now”.';
  }
  return started && started.date > today ? 'That day is still to come.' : undefined;
}
