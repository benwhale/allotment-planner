/** What a crop finds in a bed at its time: ground of its own or others that it grows with, in words. */
import { formatAbout, listOf } from '../reasons';
import { cropNoun, type Plan, withYear } from '../schedule';
import { amongOf, companyFor, fitOf, gainWords, hostOf, type Standing } from '../sharing';
import type { Bed, ISODate } from '../types';
import type { Shared } from './company';
import {
  type Neighbour,
  type Period,
  type Place,
  roomForEach,
  type Slot,
  type Space,
} from './slot';
import type { StandingIn, Wanted } from './wanted';

/**
 * How much of the bed is free then. `later` is a bed that the crop can wait for. In one that is
 * `shared` it has no ground of its own, and grows with crops that it does well with.
 */
export type Room = 'free' | 'shared' | 'part' | 'later' | 'little' | 'full';

/** A crop in a bed, with its dates and its time there. */
export interface Found extends Period {
  plan: Plan;
  room: Room;
  /** 'Free by then, after the garlic.' */
  roomWords: string;
  /** What speaks for growing it with the others. */
  goodWords: string[];
}

/** A crop that is there already, or still to come. Nothing once it has gone, or if it never came. */
export function neighbourFrom({ planting, ctx, ground }: Standing, today: ISODate): Neighbour[] {
  if (!ground || (ground.until !== null && ground.until <= today)) return [];
  const { id, region } = planting;
  return [{ id, region, noun: cropNoun(ctx.crop), ...ground }];
}

// ── By itself ────────────────────────────────────────────────────────────────

export function foundAlone(
  { whole, space }: StandingIn,
  wanted: Wanted,
  { neighbours, today }: Pick<Place, 'neighbours' | 'today'>,
): Found {
  const { dated, from, until } = whole;
  const room = roomOf(whole, space);
  const words = roomWords({ slot: whole, space, wanted, neighbours, today });
  return { plan: dated.plan, from, until, room, roomWords: words, goodWords: [] };
}

/** With more of it free than this, all of it is. Areas are sampled, and nobody minds a corner. */
const MOST_FREE = 0.95;

function roomOf({ free, follows }: Slot, space: Space): Room {
  if (space === 'none') return 'full';
  if (space !== 'enough') return 'little';
  if (follows) return 'later';
  return free.freeFraction > MOST_FREE ? 'free' : 'part';
}

/** Nobody knows since when the oldest crops have been there. */
const isThere = (n: Neighbour, { from, until }: Period) =>
  (n.until === null || n.until > from) && (until === null || n.from === null || n.from < until);

/** The last of some days, or null when one of them never comes. */
const latest = (days: readonly (ISODate | null)[]): ISODate | null =>
  days.includes(null) ? null : (days.toSorted().at(-1) ?? null);

/** 'the garlic and the peas' */
export const theNouns = (nouns: readonly string[]): string =>
  listOf(
    [...new Set(nouns)].map((noun) => `the ${noun}`),
    'and',
  );
const nounsOf = (some: readonly Neighbour[]) => theNouns(some.map(({ noun }) => noun));

/** 'late Apr', or 'late Apr 2028' when that is a long time off. */
const aboutDay = (day: ISODate, today: ISODate) => withYear(formatAbout(day), day, today);

function roomWords({
  slot,
  space,
  wanted,
  neighbours,
  today,
}: {
  slot: Slot;
  space: Space;
  wanted: Wanted;
  neighbours: readonly Neighbour[];
  today: ISODate;
}): string {
  const { from, free, follows } = slot;
  const there = neighbours.filter((n) => isThere(n, slot));
  if (space === 'none') {
    const last = latest(there.map((n) => n.until));
    return `Taken by ${nounsOf(there)}${last ? ` until about ${aboutDay(last, today)}` : ''}.`;
  }
  const isAll = free.freeFraction > MOST_FREE;
  if (space === 'enough' && isAll && !follows) {
    const before = neighbours.filter((n) => n.until !== null && n.until <= from);
    if (before.length > 0) return `Free by then, after ${nounsOf(before)}.`;
    if (there.length > 0) return `Free, with room left by ${nounsOf(there)}.`;
    return neighbours.length > 0 ? `Free until ${nounsOf(neighbours)}.` : 'Nothing in it.';
  }
  const usual = {
    tight: 'Hardly room for one plant',
    little: 'Only a little of it is free',
    enough: isAll ? 'Free' : 'Part of it is free',
  }[space];
  const { plants, repeat, fills, layout } = wanted;
  const times = repeat?.times ?? 1;
  let room = usual;
  if (plants && space !== 'enough' && free.largest) {
    const each = roomForEach(free.largest, wanted, { times, fills, layout });
    room = `Room for ${each * times} of the ${plants * times}`;
  }
  if (follows) {
    const { by, isHurried, neighbours: leaving } = follows;
    const nouns = nounsOf(leaving);
    const then = isHurried ? `if ${nouns} can be out by then` : `after ${nouns}`;
    return `${room} from about ${aboutDay(by, today)}, ${then}.`;
  }
  return there.length > 0 ? `${room}, beside ${nounsOf(there)}.` : `${room}.`;
}

// ── With others ──────────────────────────────────────────────────────────────

/** A plan that is among others in its own bed already. */
export function sharedThere(
  own: Standing | undefined,
  { id }: Pick<Bed, 'id'>,
  all: readonly Standing[],
): Shared | undefined {
  const host = own?.planting.bedId === id ? hostOf(own, all) : undefined;
  return own && host && { among: amongOf(host, without(all, own)), there: own };
}

const without = (all: readonly Standing[], one: Standing) =>
  all.filter(({ planting }) => planting.id !== one.planting.id);

/** With whom it shares its ground, and what that does for it. */
export function foundWith(
  { among, around = [], there }: Shared,
  bed: Pick<Bed, 'shape'>,
  { crop, plants = 0, own = [] }: Wanted,
): Found {
  const { planting, ctx, ground } = there;
  const time = { from: ground?.from ?? ctx.today, until: ground?.until ?? null };
  const found = { ...time, plan: planting.plan, room: 'shared' } as const;
  if (!among) {
    const others = theNouns(around.map((one) => cropNoun(one.ctx.crop)));
    const words = `With ${others}, on the same ground.`;
    return { ...found, roomWords: words, goodWords: ['They do well together.'] };
  }
  const [main] = among;
  const host = `the ${cropNoun(main.ctx.crop)}`;
  const gains = gainWords(crop, main.ctx.crop, companyFor(there, among));
  const goodWords = gains ? [gains] : [];
  // Among others there are only as many places as they leave. In its own bed it has its own.
  const { capacity } = fitOf(there, bed, among);
  return own.includes(planting.id) || capacity >= plants
    ? { ...found, roomWords: `Among ${host}.`, goodWords }
    : {
        ...found,
        room: 'little',
        roomWords: `Room for ${capacity} of the ${plants}, among ${host}.`,
        goodWords,
      };
}
