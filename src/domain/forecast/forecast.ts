/**
 * When a crop will first be picked and until when, going by the latest thing that is known of it.
 * What was seen later counts for more: once the silks of the sweetcorn show, it no longer matters
 * when it was sown. The user's plan stays as it is.
 */
import { addDays, daysBetween } from '../dates';
import {
  choiceOf,
  type Expectation,
  expectationOf,
  isPerennial,
  seasonAhead,
  statusOf,
  withVariety,
} from '../schedule';
import { harvestSeason, isLifted } from '../schedule/crop';
import { isInBed } from '../schedule/reflow';
import { firstFrostAfter } from '../schedule/resolve';
import type { DateWindow, HarvestForecast, ISODate, Observation, Planting, Reason } from '../types';
import { type Ending, endingOf, problemThatEnds, type Signs } from './ending';
import {
  type Estimate,
  earlier,
  later,
  midday,
  notAfter,
  notBefore,
  onDay,
  stretched,
} from './estimate';
import type { ForecastContext } from './pace';
import { firstSeen, lastMissed, latestWith, type Milestone, milestonesOf } from './sightings';
import { annual, lasting, type Subject } from './subject';

type Told = Omit<HarvestForecast, 'plantingId' | 'treeId'>;

/** Fewer days than this either way do not make a crop late or early. */
export const NOTABLE_DAYS = 7;
/** A window of so many days is firm, one of so many is rough, and a wider one is an early guess. */
const FIRM_DAYS = 10;
const ROUGH_DAYS = 21;
/** What nobody has checked makes a window wider by a quarter. */
const UNCHECKED_SHARE = 1.25;
/** 'Behind' and 'ahead' move the likely day by this share of the time that is left. */
const NUDGE_SHARE = 0.3;
/** The soonest, likeliest and last day after somebody has looked whether it is ready. */
const AFTER_ANSWER = { 'not-yet': [3, 7, 14], nearly: [2, 5, 10] } as const;
/** What somebody looked for or found is news for a week. After that it is worth asking again. */
const NEWS_DAYS = 7;

/**
 * What to expect of a planting, or null when there is nothing to wait for: it failed, it has been
 * cleared or was never started, or it is grown for the soil. `signs` are the ones about this
 * planting, with the problems of its bed since it went in.
 */
export function harvestForecast(
  planting: Planting,
  noted: Signs,
  ctx: ForecastContext,
): HarvestForecast | null {
  const signs = withSteps(planting, noted);
  const { crop, variety, today, frost } = ctx;
  const e = expectationOf(planting, ctx);
  const status = statusOf(planting, today, crop, variety);
  if (status === 'failed' || status === 'cleared' || e.lapsed || e.gone) return null;
  const plantingId = planting.id;
  if (isPerennial(crop)) {
    const season = nextSeason(e, signs, ctx);
    return season && { plantingId, ...seasonForecast(season, signs, ctx, status !== 'planned') };
  }

  const first = e.get('firstHarvest');
  if (!first) return null;
  const last = e.get('lastHarvest');
  const isSet = Boolean(last?.pinned || e.get('clear')?.pinned);
  const isBySeason = harvestSeason(choiceOf(planting, ctx)) !== null;
  const usual = last && (isSet || isBySeason) ? { last: last.expected, isSet } : null;
  const ground = (e.get('sowDirect') ?? e.get('plantOut'))?.expected.from ?? null;
  const end = (estimate: Estimate) => endingOf(estimate, usual, signs, { ...ctx, ground });
  const picked = planting.actual.firstHarvest;
  if (picked) return { plantingId, ...begun(picked, e.driftDays, end) };

  // A tender crop that is not ready by the first frost comes to nothing, so there is no 'after'.
  const isTender = withVariety(crop, variety).hardiness === 'tender';
  const frosty = isTender && frost && ground ? firstFrostAfter(ground, frost) : null;
  const blight = isLifted(crop) ? problemThatEnds('blight', crop, signs) : null;
  const limits = { frosty, blight, isInPots: !isInBed(e) };
  const subject = annual(planting, e, first.expected, ctx);
  return { plantingId, ...forecastOf(subject, signs, end, ctx, limits) };
}

/** Whoever ticks off the first or the last picking says as much as whoever writes down a harvest. */
function withSteps({ actual }: Planting, signs: Signs): Signs {
  const { firstHarvest, lastHarvest } = actual;
  const ticked = [
    ...(firstHarvest ? [{ date: firstHarvest }] : []),
    ...(lastHarvest ? [{ date: lastHarvest, final: true }] : []),
  ];
  return ticked.length > 0 ? { ...signs, harvests: [...signs.harvests, ...ticked] } : signs;
}

/** The season that is open or comes next. Once somebody has picked the last of one, it is the one after. */
function nextSeason(e: Expectation, { harvests }: Signs, ctx: ForecastContext): DateWindow | null {
  const season = seasonAhead(e, ctx);
  const isOver = season && harvests.some(({ date, final }) => final && date >= season.from);
  return isOver ? seasonAhead(e, { ...ctx, today: addDays(season.to, 1) }) : season;
}

/** The same for one season of what stays: a tree, or strawberries. `signs` can go back for years. */
export function seasonForecast(
  season: DateWindow,
  signs: Signs,
  ctx: ForecastContext,
  isGrowing = true,
): Told {
  const subject = lasting(season, ctx, isGrowing);
  const { since } = subject;
  const isRecent = ({ date }: { date: ISODate }) => since === null || date >= since;
  // A late picking, soon after the usual end, is still of the season before. A first one can be early.
  const isOfSeason = ({ date }: { date: ISODate }) =>
    since === null || daysBetween(since, date) >= daysBetween(date, season.from);
  const now: Signs = {
    observations: signs.observations.filter(isRecent),
    harvests: signs.harvests.filter(isOfSeason),
    problems: signs.problems.filter(isRecent),
  };
  const end = (estimate: Estimate) => {
    const usual = earlier(addDays(estimate.likely, ctx.crop.harvest.durationDays), season.to);
    const last = { from: usual, to: season.to };
    return endingOf(estimate, { last, isSet: false }, now, { ...ctx, ground: null });
  };
  const picked = now.harvests
    .map(({ date }) => date)
    .sort()
    .at(0);
  if (picked) return begun(picked, daysBetween(subject.planned.likely, picked), end);
  return forecastOf(subject, now, end, ctx, {});
}

/** It is being picked, so all that is left to say is until when. */
function begun(picked: ISODate, driftDays: number, end: (first: Estimate) => Ending): Told {
  const first = onDay(picked);
  return told(first, end(first), driftDays, 'on-track', [
    { kind: 'counted-since', event: 'firstHarvest', date: picked },
  ]);
}

interface Limits {
  /** When the first frost usually ends it. */
  frosty?: ISODate | null;
  /** When blight was seen on what is lifted: the tops come off at once, and it all comes up soon. */
  blight?: ISODate | null;
  isInPots?: boolean;
}

/** The skins set for about ten days after the tops are cut (research 10 §6.1). */
const LIFTED_AFTER_BLIGHT = [10, 14, 21] as const;

function forecastOf(
  subject: Subject,
  { observations }: Signs,
  end: (first: Estimate) => Ending,
  { today }: ForecastContext,
  { frosty, blight, isInPots }: Limits,
): Told {
  const { crop, start, planned, season, isGrowing } = subject;

  // Count from the latest thing that was seen of it, or else from its start.
  const all = milestonesOf(crop);
  const seen = all.map(({ key }) => firstSeen(observations, key));
  const at = seen.findLastIndex((date) => date !== null);
  const [milestone, seenOn] = [all[at], seen[at] ?? null];
  const anchor = seenOn ?? (isGrowing && start ? start.date : null);
  let estimate = subject.counted;
  const reasons = [...subject.reasons];
  if (milestone && seenOn) {
    estimate = subject.given(milestone, seenOn);
    const days = milestone.daysToFirstHarvest;
    reasons.splice(0, reasons.length, {
      kind: 'counted-since',
      event: milestone.key,
      date: seenOn,
      days,
    });
  }

  // What was looked for and is not there yet holds the harvest up.
  const ahead = all
    .slice(at + 1)
    .filter(({ daysToFirstHarvest: [, most] }) => most > 0)
    // It cannot settle in before it is planted out.
    .filter(({ key }) => key !== 'established' || !isInPots);
  for (const next of ahead) {
    const missed = lastMissed(observations, next.key);
    if (!missed || (anchor && missed < anchor)) continue;
    estimate = notBefore(estimate, subject.given(next, missed));
    reasons.push({ kind: 'observation', milestone: next.key, date: missed, notYet: true });
  }
  // What nobody has spoken of is a reason to ask, and not to put the likely day back.
  const waits = isGrowing ? waitingFor(ahead, estimate, subject, anchor, observations) : [];
  const waiting = waits.findLast(({ due }) => due.from <= today) ?? waits[0];
  const overdue = start ? waits.filter(({ due }) => due.to < today) : [];
  for (const { milestone, due } of overdue) {
    const { from } = subject.given(milestone, due.to);
    estimate = { ...estimate, from: later(estimate.from, earlier(from, estimate.likely)) };
  }

  const nudge = nudgeFrom(observations, subject, estimate, anchor);
  if (nudge) {
    estimate = nudged(estimate, nudge.way, nudge.reason.date);
    reasons.push(nudge.reason);
  }
  if (crop.quality === 'unreviewed') {
    estimate = stretched(estimate, UNCHECKED_SHARE);
    reasons.push({ kind: 'rough-figures' });
  }
  if (season && estimate.from <= season.to) {
    estimate = notAfter(notBefore(estimate, onDay(season.from)), season.to);
  }
  if (frosty) {
    // The schedule stops at the frost too, so the same day means that it is late already.
    if (estimate.likely >= frosty) {
      reasons.push({ kind: 'text', text: 'It may not be ready before the first frost' });
    }
    estimate = notAfter(estimate, frosty);
  }
  if (blight) {
    const [from, likely, to] = LIFTED_AFTER_BLIGHT.map((days) => addDays(blight, days)) as [
      ISODate,
      ISODate,
      ISODate,
    ];
    estimate = {
      from: earlier(estimate.from, from),
      likely: earlier(estimate.likely, likely),
      to: earlier(estimate.to, to),
    };
  }

  // The grower's own answer to 'is it ready?' goes before all of this.
  const answer = latestWith(observations, 'readiness', anchor ?? subject.since);
  let due = estimate.likely;
  if (answer) {
    estimate = answered(estimate, answer.readiness, answer.date);
    due = answer.readiness === 'not-yet' ? estimate.likely : estimate.to;
    if (answer.readiness === 'ready') due = addDays(due, NEWS_DAYS);
    reasons.push({ kind: 'readiness', answer: answer.readiness, date: answer.date });
  }
  const driftDays = subject.slippedDays + daysBetween(planned.likely, estimate.likely);
  // Somebody who has judged the crop itself since then need not say what became of a milestone.
  const isOpen = overdue.some(({ due }) => !answer || answer.date < due.to);
  const isToAsk = isGrowing && (isOpen || due < today);
  const next = waiting && estimate.likely >= today ? waiting : null;
  const first = isGrowing ? fromToday(estimate, today) : estimate;
  return {
    ...told(first, end(first), driftDays, isToAsk ? 'check' : null, reasons),
    ...(next && { nextMilestone: { key: next.milestone.key, window: next.due } }),
  };
}

/** Puts the parts together. Without a status of its own, the days that it has moved give one. */
function told(
  { from, likely, to }: Estimate,
  { last, by }: Ending,
  driftDays: number,
  status: HarvestForecast['status'] | null,
  reasons: readonly Reason[],
): Told {
  const width = daysBetween(from, to);
  const firm = width <= FIRM_DAYS ? 'high' : 'medium';
  const byDrift = driftDays >= NOTABLE_DAYS ? 'late' : 'early';
  return {
    firstHarvest: { from, to },
    likelyFirst: likely,
    lastHarvest: last,
    driftDays,
    status: status ?? (Math.abs(driftDays) < NOTABLE_DAYS ? 'on-track' : byDrift),
    confidence: width <= ROUGH_DAYS ? firm : 'low',
    basis: by ? [...reasons, by] : [...reasons],
  };
}

/** It has not been picked, so as long as its time is not over, it will be from today on. */
function fromToday({ from, likely, to }: Estimate, today: ISODate): Estimate {
  if (to < today) return { from, likely, to };
  const soonest = later(from, today);
  return { from: soonest, likely: likely < today ? midday({ from: soonest, to }) : likely, to };
}

interface Waiting {
  milestone: Milestone;
  due: DateWindow;
}

/** When each milestone that has not been seen is due. */
function waitingFor(
  ahead: readonly Milestone[],
  estimate: Estimate,
  subject: Subject,
  anchor: ISODate | null,
  observations: readonly Observation[],
): Waiting[] {
  return ahead.map((milestone): Waiting => {
    const due = subject.dueBefore(milestone, estimate, anchor);
    const missed = lastMissed(observations, milestone.key);
    if (!missed) return { milestone, due };
    const from = later(due.from, addDays(missed, 1));
    return { milestone, due: { from, to: later(due.to, addDays(missed, NEWS_DAYS)) } };
  });
}

function answered(
  estimate: Estimate,
  answer: NonNullable<Observation['readiness']>,
  date: ISODate,
): Estimate {
  if (answer === 'ready') return onDay(date);
  const [from, likely, to] = AFTER_ANSWER[answer];
  const then = { from: addDays(date, from), likely: addDays(date, likely), to: addDays(date, to) };
  return answer === 'nearly' ? then : notBefore(estimate, then);
}

/** How tall a crop is on its way to its first harvest, as a share of what it comes to. */
const heightAt = (progress: number) => progress * progress * (3 - 2 * progress);
/** Kinds and seasons differ, so only a height that is well out says anything. */
const SHORT_SHARE = 0.5;
const TALL_SHARE = 2;

interface Nudge {
  way: 'behind' | 'ahead';
  reason: Extract<Reason, { kind: 'vigour' | 'height' }>;
}

/** What the grower says about how it is growing, in words or by its height, whichever is the later. */
function nudgeFrom(
  observations: readonly Observation[],
  { crop, start }: Subject,
  { likely }: Estimate,
  anchor: ISODate | null,
): Nudge | null {
  const said = latestWith(observations, 'vigour', anchor);
  const height = crop.observeHeight ? latestWith(observations, 'heightCm', anchor) : null;
  if (said && (!height || said.date >= height.date)) {
    const { vigour, date } = said;
    return vigour === 'on-track' ? null : { way: vigour, reason: { kind: 'vigour', vigour, date } };
  }
  if (!height || !start) return null;
  const { heightCm: cm, date } = height;
  const progress = daysBetween(start.date, date) / daysBetween(start.date, likely);
  if (!(progress > 0.25 && progress < 1)) return null;
  const expectedCm = Math.round(crop.height.cm * heightAt(progress));
  const reason: Nudge['reason'] = { kind: 'height', cm, expectedCm, date };
  if (cm < expectedCm * SHORT_SHARE) return { way: 'behind', reason };
  return cm > expectedCm * TALL_SHARE ? { way: 'ahead', reason } : null;
}

/** Behind: no sooner than it was likely, and later by a share, but never later than was possible. */
function nudged({ from, likely, to }: Estimate, way: Nudge['way'], seen: ISODate): Estimate {
  const most = Math.max(0, daysBetween(seen, likely)) * NUDGE_SHARE;
  if (way === 'behind') {
    const days = Math.min(most, daysBetween(likely, to) / 2);
    return { from: likely, likely: addDays(likely, days), to };
  }
  const days = Math.min(most, daysBetween(from, likely) / 2);
  return { from, likely: addDays(likely, -days), to: likely };
}
