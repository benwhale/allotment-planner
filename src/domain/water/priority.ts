/**
 * Which crops to water first when there is not the water, or the time, for all of them. The RHS and
 * the crops' own files say what each one minds (`data/tables/dry-spells.ts`), and the dates of the
 * planting tell when that is.
 */
import {
  type AtStake,
  type CriticalTime,
  criticalTime,
  isHardy,
} from '../../data/tables/dry-spells';
import { addDays, inYearlyWindow, onYear, yearOf } from '../dates';
import { expectationOf, perennialSeasons } from '../schedule';
import type { Crop, ISODate, Planting } from '../types';

/**
 * `first`: a dry spell now costs the crop, or part of it. `next`: it grows less, and makes up for
 * it. `last`: it can do without for a good while, so it is not even asked about until it has.
 */
export type WaterRank = 'first' | 'next' | 'last';

const RANKS: readonly WaterRank[] = ['first', 'next', 'last'];

export interface WaterPriority {
  rank: WaterRank;
  /** What puts it first: it is new here, or what is at stake at the moment. */
  because: 'sown' | 'planted' | AtStake | null;
}

/** What is known about a planting's life to tell its place on any day. */
export interface DryLife {
  /** What it cannot do without water for, and whether this is a day for that. */
  critical: { stake: AtStake; isOn: (date: ISODate) => boolean } | null;
  isHardy: boolean;
}

export function dryLife(planting: Planting, crop: Crop | undefined, today: ISODate): DryLife {
  const time = crop && criticalTime(crop);
  return {
    critical: time ? { stake: time.stake, isOn: whenCritical(planting, crop, time, today) } : null,
    isHardy: crop !== undefined && isHardy(crop),
  };
}

function whenCritical(
  planting: Planting,
  crop: Crop,
  time: CriticalTime,
  today: ISODate,
): (date: ISODate) => boolean {
  if (!time.from) return () => true;
  const { milestones = [] } = crop;
  /** The most days that lie between a milestone and the first picking. */
  const daysAhead = (key: CriticalTime['from']) =>
    Math.max(0, ...(milestones.find((m) => m.key === key)?.daysToFirstHarvest ?? []));
  const lead = daysAhead(time.from) + (time.leadDays ?? 0);
  const variety = crop.varieties.find(({ id }) => id === planting.varietyId);

  if (crop.lifecycle === 'perennial') {
    // Every year anew, until it has been picked. The year makes no difference to a day in summer.
    const seasons = perennialSeasons(crop, variety).map(([from, to]) => {
      const start = addDays(onYear(from, 2001), -lead).slice(5);
      return [start, to] as const;
    });
    const { lastHarvest: over } = planting.actual;
    return (date) =>
      seasons.some((season) => inYearlyWindow(date, season)) &&
      !(over && over <= date && yearOf(over) === yearOf(date));
  }

  const first = expectationOf(planting, { crop, variety, today }).get('firstHarvest')?.expected;
  // One that was here before the app is taken to be full grown.
  if (!first) return () => true;
  const from = addDays(first.from, -lead);
  const until = time.until && addDays(first.from, -daysAhead(time.until));
  return (date) => date >= from && (!until || date < until);
}

/**
 * A crop's turn at the can, from 0. What can last for more than another day is one turn behind what
 * cannot: tomatoes in flower that are fine until the weekend can wait for the carrots that are dry.
 */
export const turnOf = ({ rank }: WaterPriority, lastsDays: number): number =>
  RANKS.indexOf(rank) + (lastsDays > 1 ? 1 : 0);

/** The turns that there are. */
export const TURNS: readonly number[] = [...RANKS.keys(), RANKS.length];

export function priorityOf(
  { critical, isHardy }: DryLife,
  date: ISODate,
  /** In its first fortnight, and since when it has been here. */
  { young, hasSettled }: { young: 'sown' | 'planted' | null; hasSettled: boolean },
): WaterPriority {
  if (young) return { rank: 'first', because: young };
  if (critical?.isOn(date)) return { rank: 'first', because: critical.stake };
  return { rank: isHardy && hasSettled ? 'last' : 'next', because: null };
}
