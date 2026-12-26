/**
 * Which crops to water first when there is not the water, or the time, for all of them. The RHS and
 * the crops' own files say what each one minds (`data/tables/dry-spells.ts`), and the dates of the
 * planting tell when that is.
 */
import {
  type AtStake,
  criticalTime,
  hardiness,
  type PartOfSeason,
} from '../../data/tables/dry-spells';
import type { Crop, ISODate, Planting } from '../types';
import { type Standing, seasonPart } from './season';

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
  /** Whether it can do without for a good while on a day, once it has settled in. */
  isHardyOn: (date: ISODate) => boolean;
}

export function dryLife(
  planting: Planting,
  crop: Crop | undefined,
  today: ISODate,
  standing: Standing = {},
): DryLife {
  if (!crop) return { critical: null, isHardyOn: () => false };
  const during = (part: PartOfSeason) => seasonPart(part, planting, crop, today, standing);
  const time = criticalTime(crop);
  const isTime = time && during(time);
  const hardy = hardiness(crop);
  const asksMore = hardy?.except && during(hardy.except);
  return {
    critical: time && isTime ? { stake: time.stake, isOn: (day) => isTime(day) === 'yes' } : null,
    // As long as it may still have something to lose, it is not left to do without.
    isHardyOn: (day) => hardy !== undefined && (!asksMore || asksMore(day) === 'no'),
  };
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
  { critical, isHardyOn }: DryLife,
  date: ISODate,
  /** Whether it is new here, and whether it has settled in by now. */
  { young, hasSettled }: { young: 'sown' | 'planted' | null; hasSettled: boolean },
): WaterPriority {
  if (young) return { rank: 'first', because: young };
  if (critical?.isOn(date)) return { rank: 'first', because: critical.stake };
  return { rank: hasSettled && isHardyOn(date) ? 'last' : 'next', because: null };
}
