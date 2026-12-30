/**
 * Crops that share their ground: radishes round the courgettes, lettuces below the tomatoes. Only
 * pairs that are known to do well together, and only where neither is worse off for it.
 */
import { FILLERS } from '../../data/tables/fillers';
import type { Helping } from '../../data/tables/sharing';
import { addDays, daysBetween, onYear, yearOf } from '../dates';
import { planned } from '../grow-list/slot';
import { usualRepeat } from '../grow-list/stand';
import { editWindow, frostUnderCover, methodOf } from '../schedule';
import {
  companyFor,
  fitOf,
  goWellTogether,
  guestsFor,
  helpersFor,
  isThereAmong,
  isWarning,
  type Joining,
  joined,
  methodAmong,
  type Standing as Planted,
  standing,
  unsaved,
  whenAmong,
} from '../sharing';
import { type Fit, usualLayout } from '../spacing';
import type { CropMethod, FrostDates, ISODate, Planting, Reason } from '../types';
import { type Part, regionOf } from './parts';
import type { Site, Standing } from './sites';
import { isShort, plantsAsked, plotsFor, sizeIn } from './sizes';
import type { Chance, Timing, Wanted } from './timing';

/** The main crop of some ground: one that is there already, or one of the draft. */
export type Host =
  | Pick<Standing, 'row' | 'crop' | 'variety'>
  | (Wanted & { chance: Pick<Chance, 'method' | 'sowings'>; part: Part });

/** A crop among another one. */
export interface Shared {
  chance: Chance;
  /** What the two do for each other. */
  reason: Reason | undefined;
  region: Planting['region'];
  fit: Fit;
  /** The plants that there should be. Null for what goes by the ground. */
  asked: number | null;
}

/** Time to pull a row of radishes, or to cut a few leaves twice. With less, it is not worth sowing. */
const LEAST_PICKING_DAYS = 7;

/** It takes what the main crops leave. One that its owner calls a must-have is a main crop. */
export const isFiller = ({ item, crop }: Pick<Wanted, 'item' | 'crop'>): boolean =>
  !item.mustHave && FILLERS.has(crop.id);

export const canShare = (host: { crop: { id: string } }, guest: Pick<Wanted, 'crop'>): boolean =>
  goWellTogether(host.crop.id, guest.crop.id);

/** Flowers that come after the harvest, or once the pest has settled in, are of no help. */
export function isInTime(
  { withinDays, flowersBy }: Helping,
  { from, sowings }: Pick<Chance, 'from' | 'sowings'>,
  /** Empty for a host that was always there. */
  hostFrom: ISODate,
): boolean {
  const flowers = sowings[0]?.plan.firstHarvest?.from ?? from;
  return (
    (withinDays === undefined || hostFrom === '' || daysBetween(hostFrom, from) <= withinDays) &&
    (flowersBy === undefined || flowers <= onYear(flowersBy, yearOf(from)))
  );
}

export interface Ground {
  site: Pick<Site, 'bed' | 'ground' | 'areaM2'>;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
  household: number | undefined;
}

/** How a crop would grow among another. Null when it had better not. */
export function shareWith(
  host: Host,
  guest: Wanted,
  timing: Timing,
  { site, frost: open, today, household }: Ground,
): Shared | null {
  const { item, crop, variety } = guest;
  const { bed } = site;
  // Repeat sowings have a time and a place each.
  if (!canShare(host, guest) || (item.succession && usualRepeat(crop).times > 1)) return null;
  const frost = frostUnderCover(open, bed.cover);
  const main = plantedAs(host, { bed, frost, today, household });
  if (!main) return null;
  const among = [main] as const;
  const layout = usualLayout(crop);
  const joining: Joining = { growing: { crop, variety }, layout, frost, today };
  const asked =
    helping(guest, main, bed) ?? plantsAsked(guest, household) ?? onItsOwn(guest, site, household);

  // As many flowers as that are grown for themselves, and would crowd the main crop.
  const partner = guestsFor(host.crop.id).find(({ cropId }) => cropId === crop.id);
  const most = partner?.isTradition && crop.category === 'flower' ? partner.helps?.most : undefined;
  if (most !== undefined && (asked ?? Number.POSITIVE_INFINITY) > most) return null;

  const tryOn = (chance: Chance | null, isLast = false): Shared | null => {
    const [dated] = chance?.sowings ?? [];
    if (!chance || !dated) return null;
    const { plan, pinned } = dated;
    const dates = { plan, pinned: [...pinned], actual: {} };
    const alone = joined(among, joining, chance.method.id, { ...dates, plantCount: undefined });
    const { ground } = alone;
    // It never goes in first, because planting the main crop would disturb it.
    if (!ground?.from || !main.ground || ground.from < (main.ground.from ?? '')) return null;
    if (!isThereAmong(ground, among)) return null;
    const company = companyFor(alone, among);
    if (!company || company.reasons.some(isWarning)) return null;
    const end = company.reasons.find(({ fact }) => fact === 'in-time')?.date;
    const picked = plan.lastHarvest ?? plan.clear;
    if (end && picked && picked.to > end) {
      // It is only in time if it is out by then, so that is how it is planned.
      const planting = { ...dated, methodId: chance.method.id };
      const last = { from: addDays(end, -7), to: end };
      const sooner = editWindow(planting, 'lastHarvest', last, { crop, variety, frost, today });
      const first = plan.firstHarvest?.from;
      if (isLast || !first || daysBetween(first, end) < LEAST_PICKING_DAYS) return null;
      return tryOn(timing.onDates(chance.method, { ...dated, ...sooner }, true), true);
    }
    const room = fitOf(alone, bed, [...among, alone]);
    if (room.tight || isShort(room.capacity, asked)) return null;
    const plantCount = asked === null ? undefined : Math.min(asked, room.capacity);
    const there = joined(among, joining, chance.method.id, { ...dates, plantCount });
    return {
      chance,
      reason: company.reasons[0],
      region: there.planting.region,
      asked,
      fit: plantCount === undefined ? room : fitOf(there, bed, [...among, there]),
    };
  };
  const atBest = tryOn(timing.best);
  if (atBest || timing.isDated) return atBest;
  const ways: CropMethod[] = item.methodId
    ? [methodOf(crop, item.methodId)]
    : [methodAmong(among, joining)];
  for (const method of ways) {
    const { plan, pinned = [] } = whenAmong(among, joining, method);
    const found = tryOn(timing.onDates(method, planned(plan, pinned)));
    if (found) return found;
  }
  return null;
}

/** A few, for flowers that are there to help and of which nobody has said how many. */
function helping({ item, crop }: Wanted, main: Planted, bed: Site['bed']): number | undefined {
  const partner = guestsFor(main.ctx.crop.id).find(({ cropId }) => cropId === crop.id);
  // Basil that is on the list is there for the kitchen, and not only for the tomatoes.
  if (
    !partner?.helps ||
    crop.category !== 'flower' ||
    item.plants !== undefined ||
    item.amount !== undefined
  )
    return undefined;
  return helpersFor(partner, main.planting.plantCount ?? fitOf(main, bed, []).count);
}

/** As many as it would have on ground of its own, for a crop that goes by the ground. */
function onItsOwn(guest: Wanted, site: Ground['site'], household: number | undefined) {
  const size = sizeIn(guest, site, { bedM2: site.areaM2, household });
  const [plot] = size === null ? [] : plotsFor(guest, site, { from: 0, to: size }, 1);
  return plot ? plot.fit.count || null : null;
}

function plantedAs(
  host: Host,
  { bed, frost, today, household }: Omit<Ground, 'site'> & { bed: Site['bed'] },
): Planted | null {
  const { crop, variety } = host;
  const ctx = { crop, variety, frost, today };
  if (!('chance' in host)) return standing(host.row, ctx);
  const { chance, part } = host;
  const [only, ...others] = chance.sowings;
  if (!only || others.length > 0) return null;
  const planting = unsaved({
    id: 'host',
    plotId: bed.plotId,
    bedId: bed.id,
    cropId: crop.id,
    varietyId: variety?.id,
    methodId: chance.method.id,
    layout: usualLayout(crop),
    region: regionOf(bed, part),
    plan: only.plan,
    pinned: [...only.pinned],
    actual: only.actual ?? {},
    seasonYear: host.item.seasonYear,
    plantCount: plantsAsked(host, household) ?? undefined,
  });
  return standing(planting, ctx);
}
