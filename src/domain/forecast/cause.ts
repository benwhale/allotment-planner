/** Why a crop is late or early, as far as what is known of the plot can tell. */
import { addDays, daysBetween, monthOf } from '../dates';
import type { BedInfluences } from '../influences';
import { choiceOf, expectationOf, isTransplanted, plantingAgeDays } from '../schedule';
import { goesByWarmth } from '../schedule/pace';
import { maxHoldDays } from '../schedule/resolve';
import type { HarvestForecast, ISODate, Planting, Reason } from '../types';
import type { BedWater } from '../water';
import type { Signs } from './ending';
import { later } from './estimate';
import type { ForecastContext } from './pace';

export interface Around {
  /** The bed's water over the last weeks. */
  water?: Pick<BedWater, 'series'> | undefined;
  influences?: Pick<BedInfluences, 'shadeByMonth'> | undefined;
}

/** A difference in temperature that a crop can be seen to feel. */
const FELT_C = 1;
/** Shorter than this, a cold or a dry spell does not set a crop back by a week. */
const LEAST_SPELL_DAYS = 7;
const LEAST_DRY_DAYS = 3;
/** The weather from longer ago than this has been made up for. */
const LOOK_BACK_DAYS = 42;
/** Light that a crop would notice the loss of. */
const LEAST_SHADE = 0.25;
/** For so long after being moved, a plant makes roots before it makes anything else. */
const SETTLING_DAYS = 14;

/**
 * The likeliest reasons first. Empty for a crop that is on time, and when nothing that is known of
 * would explain it.
 */
export function lateCause(
  planting: Planting,
  { driftDays, status }: Pick<HarvestForecast, 'driftDays' | 'status'>,
  { problems }: Pick<Signs, 'problems'>,
  ctx: ForecastContext,
  { water, influences }: Around = {},
): Reason[] {
  const isLate = driftDays > 0;
  if (status === 'on-track' || driftDays === 0) return [];
  const { today } = ctx;
  const e = expectationOf(planting, ctx);
  const ground = (e.get('sowDirect') ?? e.get('plantOut'))?.expected.from ?? null;
  const since = later(ground ?? addDays(today, -LOOK_BACK_DAYS), addDays(today, -LOOK_BACK_DAYS));
  const choice = choiceOf(planting, ctx);
  const reasons: Reason[] = [];

  const against = goesByWarmth(choice.method, ctx) && ctx.warmth?.against(since, today);
  const felt = against && (isLate ? -against.diffC : against.diffC);
  if (against && felt && felt >= FELT_C && against.days >= LEAST_SPELL_DAYS) {
    reasons.push({ kind: 'temperature', ...against });
  }
  if (!isLate) return reasons;

  const dry = drySpell(water?.series ?? [], since, today);
  if (dry) reasons.push(dry);
  const share = influences?.shadeByMonth[monthOf(today) - 1] ?? 0;
  if (share >= LEAST_SHADE) reasons.push({ kind: 'shade', sharePct: Math.round(share * 100) });
  const moved = isTransplanted(choice.method) ? movedLately(planting, ctx) : null;
  if (moved) reasons.push(moved);
  if (choice.method.pace === 'daylength') reasons.push({ kind: 'day-length' });
  const problem = problems
    .filter((p) => !p.resolvedAt && p.date >= since)
    .sort((a, b) => b.severity - a.severity || b.date.localeCompare(a.date))
    .at(0);
  if (problem) reasons.push({ kind: 'problem', title: problem.title, date: problem.date });
  if (reasons.length === 0 && e.driftDays > 0) {
    reasons.push({ kind: 'drift', days: e.driftDays, plantingId: planting.id });
  }
  return reasons;
}

/** Days on which the bed was short of water, not counting those that nobody can know yet. */
function drySpell(series: BedWater['series'], since: ISODate, today: ISODate): Reason | null {
  const dry = series
    .filter(({ date, state }) => date >= since && date <= today && state === 'today')
    .map(({ date }) => date)
    .sort();
  const [first] = dry;
  return first && dry.length >= LEAST_DRY_DAYS
    ? { kind: 'dry-bed', days: dry.length, since: first }
    : null;
}

/** Whether they stood in their pots for too long, or were moved only just now. */
function movedLately(planting: Planting, ctx: ForecastContext): Reason | null {
  const { sowIndoors, sowDirect, plantOut } = planting.actual;
  if (!plantOut) return null;
  const { method } = choiceOf(planting, ctx);
  const sown = sowIndoors ?? sowDirect;
  if (sown) {
    const waited = daysBetween(sown, plantOut) - plantingAgeDays(method);
    const heldDays = waited - maxHoldDays(method);
    if (heldDays > 0) return { kind: 'transplant', date: plantOut, heldDays };
  }
  const isNew = daysBetween(plantOut, ctx.today) <= SETTLING_DAYS;
  return isNew ? { kind: 'transplant', date: plantOut } : null;
}
