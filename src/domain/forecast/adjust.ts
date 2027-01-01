/**
 * Suggested changes to the plan when a crop runs late or early, or does not come up. Nothing here
 * changes anything: each is a proposal with its reasons, for the user to accept or to turn down.
 */
import { addDays, daysBetween } from '../dates';
import { formatDay } from '../reasons/format';
import {
  choiceOf,
  cropNoun,
  firstStage,
  isDate,
  lastStartDate,
  midpoint,
  seasonOf,
} from '../schedule';
import { frostOr } from '../schedule/resolve';
import type { ISODate, PlanAdjustment, Reason, TaskState } from '../types';
import { emergenceOf, hasNotComeUp } from './emergence';
import { later, widthOf } from './estimate';
import {
  dueInBed,
  followersOf,
  isOnSameGround,
  plannedInBed,
  type Release,
  releaseOf,
} from './follow';
import { NOTABLE_DAYS } from './forecast';
import {
  bringForward,
  clearSoon,
  growInstead,
  hold,
  interplant,
  isGreenManure,
  isQuick,
  isToCome,
  type Late,
  moveBed,
  type Option,
  type Plot,
  shift,
  sowAgain,
  whatFits,
} from './options';
import type { Foreseen } from './plot';

export type { AdjustRecords, Plot } from './options';

/** Further ahead than this, there is time to wait and see. */
const LOOK_AHEAD_DAYS = 56;
/** A proposal and this many other ways out: more would be a list to study. */
const MOST_OTHERS = 3;
/** So long on its own, and the ground could carry something quick. */
const CATCH_CROP_DAYS = 42;
/** Ground that came free longer ago than this has been seen by the user, who has other ideas. */
const NEWS_DAYS = 21;

/** One thing that needs a decision. */
interface Matter {
  /** The planting that it is about. */
  about: string;
  /** What it concerns, so that each gets a key of its own: the follow-on, or 'again'. */
  what: string;
  /** Days late (+) or early. A decision holds until this has changed by another week. */
  slipDays: number;
  reasons: Reason[];
  /** The best first. */
  options: Option[];
}

export function planAdjustments(plot: Plot, states: readonly TaskState[]): PlanAdjustment[] {
  const matters = [
    ...plot.all.flatMap((one) => notUp(one, plot) ?? []),
    ...lateGround(plot),
    ...earlyGround(plot),
    ...unevenSowings(plot),
  ];
  return matters.flatMap((matter) => {
    const { about, what, slipDays, options, reasons } = matter;
    const prefix = `${about}:adjust:${what}:`;
    const [best, ...others] = options;
    if (!best || isDecided(states, prefix, slipDays)) return [];
    const key = `${prefix}${slipDays}`;
    const whole = (option: Option) => ({
      ...option,
      about,
      reasons: [...reasons, ...option.reasons],
    });
    return [
      { key, ...whole(best) },
      ...others.slice(0, MOST_OTHERS).map((option, i) => ({
        key: `${key}:${option.kind}-${i + 1}`,
        alternativeTo: key,
        ...whole(option),
      })),
    ];
  });
}

/** Turned down or taken up when it was about as late as it is now. */
function isDecided(states: readonly TaskState[], prefix: string, slipDays: number): boolean {
  return states.some(({ taskKey, state }) => {
    if (state === 'snoozed' || !taskKey.startsWith(prefix)) return false;
    const before = Number.parseInt(taskKey.slice(prefix.length), 10);
    return Math.abs(slipDays - before) < NOTABLE_DAYS;
  });
}

const present = <T>(items: readonly (T | null)[]): T[] => items.filter((item) => item !== null);

/** Why the ground is not there when it should be. */
function driftReasons({ planting, forecast }: Foreseen, slipDays: number): Reason[] {
  const known = (forecast?.basis ?? []).filter(({ kind }) =>
    ['weather-pace', 'own-record', 'observation', 'ends-with'].includes(kind),
  );
  return [{ kind: 'drift', days: slipDays, plantingId: planting.id }, ...known];
}

// ── Too late ─────────────────────────────────────────────────────────────────

function lateGround(plot: Plot): Matter[] {
  const { all, today } = plot;
  // Something waits for the last of the crops that are in its way, and for no other.
  const worst = new Map<Foreseen, Late & { release: Release }>();
  for (const first of all) {
    const release = releaseOf(first);
    if (!release || release.isOver || release.slipDays < NOTABLE_DAYS) continue;
    const followers = followersOf(first, all, release.planned);
    for (const [i, { next, from }] of followers.entries()) {
      // An overlap that was planned stays as long as it was.
      const delay = Math.min(release.slipDays, daysBetween(from, release.now));
      if (delay < NOTABLE_DAYS || from > addDays(today, LOOK_AHEAD_DAYS)) continue;
      const free = later(addDays(from, delay), today);
      const before = worst.get(next);
      if (before && before.free >= free) continue;
      const until = followers.slice(i + 1).find((f) => f.from > addDays(from, 28))?.from ?? null;
      worst.set(next, { first, next, due: from, free, until, release });
    }
  }
  return [...worst.values()].map((late): Matter => {
    const { first, next, due, release } = late;
    const cropId = next.ctx.crop.id;
    return {
      about: first.planting.id,
      what: next.planting.id,
      slipDays: release.slipDays,
      reasons: [
        ...driftReasons(first, release.slipDays),
        { kind: 'follow-on', cropId, date: plannedInBed(next) ?? due },
      ],
      options: waysOut(late, plot),
    };
  });
}

/** In the order in which a grower would think of them. The first that will do is the proposal. */
function waysOut(late: Late, plot: Plot): Option[] {
  const { first, next, free } = late;
  const id = next.planting.id;
  const isGoing = Object.keys(next.planting.actual).length > 0;
  const ground = {
    of: next.planting,
    from: free,
    gone: [first.planting.id, id],
    ...(!isGoing && { dropped: id }),
  };
  const fitting = whatFits(ground, plot).filter(({ crop }) => crop.cropId !== next.ctx.crop.id);
  const other = (isGreen: boolean, count: number) =>
    fitting
      .filter((one) => isGreenManure(one) === isGreen)
      .slice(0, count)
      .map((one) => growInstead(one, next.planting, plot, { drops: [id] }));
  const keeping = present([
    hold(late),
    shift(late),
    interplant(late),
    clearSoon(late),
    moveBed(late, plot),
  ]);
  return [...keeping, ...other(false, Math.max(1, 3 - keeping.length)), ...other(true, 1)];
}

// ── Too soon ─────────────────────────────────────────────────────────────────

function earlyGround(plot: Plot): Matter[] {
  const { all, today } = plot;
  return all.flatMap((first): Matter[] => {
    const release = releaseOf(first);
    if (!release || release.slipDays > -NOTABLE_DAYS) return [];
    const { now, slipDays, planned, isOver } = release;
    const isNews = isOver
      ? now > addDays(today, -NEWS_DAYS)
      : now <= addDays(today, LOOK_AHEAD_DAYS);
    const from = later(now, today);
    if (!isNews || first.planting.bedId === null || isTaken(first, plot, from)) return [];
    const [follower] = followersOf(first, all, from);
    const due = follower?.from ?? null;
    if (due && daysBetween(from, due) < NOTABLE_DAYS) return [];
    const isSpell = !due || daysBetween(from, due) >= CATCH_CROP_DAYS;
    const quick = isSpell
      ? whatFits({ of: first.planting, from, gone: [first.planting.id] }, plot)
          .filter((one) => !due || isQuick(one))
          .slice(0, 2)
          .map((fits) => growInstead(fits, first.planting, plot, { isBefore: due !== null }))
      : [];
    const options = present([
      follower && due ? bringForward(follower.next, due, now) : null,
      ...quick,
    ]);
    const free: Reason = { kind: 'free-ground', from, ...(due && { to: due }) };
    return [
      {
        about: first.planting.id,
        what: follower?.next.planting.id ?? 'ground',
        slipDays,
        reasons: [...(isOver ? [] : driftReasons(first, daysBetween(planned, now))), free],
        options,
      },
    ];
  });
}

/** Something else is on that ground already. */
function isTaken(first: Foreseen, { all }: Plot, from: ISODate): boolean {
  return all.some((other) => {
    if (other === first || !isOnSameGround(first, other) || dueInBed(other)) return false;
    const release = releaseOf(other);
    return !other.planting.failed && (!release || release.now > from);
  });
}

// ── Seed that has not come up ────────────────────────────────────────────────

function notUp(one: Foreseen, plot: Plot): Matter | null {
  const missing = missingSeed(one);
  if (!missing) return null;
  const { planting } = one;
  const { sown, days } = missing;
  const ground = { of: planting, from: plot.today, gone: [planting.id] };
  const instead = whatFits(ground, plot).filter(({ crop }) => crop.cropId !== planting.cropId);
  return {
    about: planting.id,
    what: 'again',
    slipDays: 0,
    reasons: [{ kind: 'no-show', sown, days }],
    options: present([
      sowAgain(one, sown, plot),
      ...instead
        .slice(0, 2)
        .map((fits) => growInstead(fits, planting, plot, { drops: [planting.id] })),
    ]),
  };
}

/** Somebody looked, and what was sown in the bed is not coming up any more. */
function missingSeed({ planting, ctx, signs }: Foreseen) {
  const comesUp = planting.failed ? null : emergenceOf(planting, ctx);
  return comesUp && hasNotComeUp(comesUp, signs.observations) ? comesUp : null;
}

// ── Sowings that were to follow each other ───────────────────────────────────

/**
 * A crop that runs late gets in the way of the next sowing of the same: both would be ready at once,
 * and then there is none. The next ones move along, all by as much, so that they stay as far apart.
 */
function unevenSowings({ all, today }: Plot): Matter[] {
  const groups = new Map<string, Foreseen[]>();
  for (const one of all) {
    const id = one.planting.successionGroupId;
    if (id) groups.set(id, [...(groups.get(id) ?? []), one]);
  }
  return [...groups.values()].flatMap((group): Matter[] => {
    const sorted = group.sort(
      (a, b) => (a.planting.successionIndex ?? 0) - (b.planting.successionIndex ?? 0),
    );
    const at = sorted.findLastIndex((one) => one.forecast && !isToCome(one));
    const [before, next] = [sorted[at], sorted[at + 1]];
    const known = before?.forecast;
    if (!before || !known || known.status === 'check' || !next?.forecast) return [];
    if (missingSeed(before)) return [];
    // Those that are spaced by warmth were meant to be picked so far apart, and not sown.
    const [one, other] = [before, next].map(({ planting }) => planting.plan.firstHarvest);
    const isByWarmth = [before, next].some(
      ({ planting: { pinned = [] } }) => !pinned.every(isDate),
    );
    const planned =
      isByWarmth && one && other
        ? daysBetween(midpoint(one), midpoint(other))
        : daysBetween(startOf(before, 'plan'), startOf(next, 'plan'));
    const now = daysBetween(known.likelyFirst, next.forecast.likelyFirst);
    // Later sowings catch up a little, because it is warmer. Only what the drift adds counts.
    const drift =
      Math.sign(known.driftDays) * Math.min(Math.abs(known.driftDays), Math.abs(planned - now));
    if (Math.abs(drift) < NOTABLE_DAYS || Math.sign(planned - now) !== Math.sign(drift)) return [];
    const isDelay = drift > 0;
    const waiting = sorted.slice(at + 1).flatMap((one) => {
      const choice = choiceOf(one.planting, one.ctx);
      const stage = firstStage(choice.method);
      const when = one.planting.plan[stage];
      if (!when || !isToCome(one)) return [];
      const frost = frostOr(one.ctx.frost, today);
      const last = lastStartDate(choice, frost, seasonOf(choice, frost, when.from));
      return [{ id: one.planting.id, stage, when, last }];
    });
    const [soonest] = waiting;
    if (!soonest) return [];
    // Nothing can be sown before today, and all of them move by as much as the first one does.
    const shift = Math.max(drift, daysBetween(soonest.when.from, today));
    if (Math.abs(shift) < NOTABLE_DAYS || Math.sign(shift) !== Math.sign(drift)) return [];
    const isInTime = ({ when, last }: (typeof waiting)[number]) =>
      addDays(when.from, shift) <= last;
    const moves = waiting.filter(isInTime).map(({ id: plantingId, stage, when }) => {
      const from = addDays(when.from, shift);
      return { plantingId, stage, from, to: addDays(from, widthOf(when)) };
    });
    const tooLate = waiting.filter((one) => !isInTime(one)).map(({ id }) => id);
    const [first] = moves;
    if (!first || first.from > addDays(today, LOOK_AHEAD_DAYS)) return [];
    const noun = cropNoun(next.ctx.crop);
    return [
      {
        about: before.planting.id,
        what: 'sowings',
        slipDays: Math.round(drift),
        reasons: driftReasons(before, known.driftDays),
        options: [
          {
            kind: isDelay ? 'delay-sowing' : 'bring-forward',
            title: `Sow the next ${noun} about ${formatDay(first.from)}`,
            bedId: next.planting.bedId ?? before.planting.bedId ?? '',
            changes: moves,
            ...(tooLate.length > 0 && { drops: tooLate }),
            reasons: [
              { kind: 'text', text: 'That keeps the pickings as far apart as you planned' },
              ...(tooLate.length > 0
                ? [
                    {
                      kind: 'text' as const,
                      text: 'What would then be too late to sow is left out',
                    },
                  ]
                : []),
            ],
          },
        ],
      },
    ];
  });
}

function startOf({ planting, ctx }: Foreseen, _: 'plan'): ISODate {
  const stage = firstStage(choiceOf(planting, ctx).method);
  return planting.plan[stage]?.from ?? planting.actual[stage] ?? ctx.today;
}
