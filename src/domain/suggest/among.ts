/**
 * Crops that share their ground: radishes round the courgettes, lettuces below the tomatoes. Only
 * pairs that are known to do well together, and only where neither is worse off for it.
 */
import { FILLERS } from '../../data/tables/fillers';
import { planned } from '../grow-list/slot';
import { usualRepeat } from '../grow-list/stand';
import { frostUnderCover, methodOf } from '../schedule';
import {
  companyFor,
  fitOf,
  goWellTogether,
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
import { isShort, plantsAsked } from './sizes';
import type { Chance, Timing, Wanted } from './timing';

/** The main crop of some ground: one that is there already, or one of the draft. */
export type Host = Standing | (Wanted & { chance: Chance; part: Part });

/** A crop among another one. */
export interface Shared {
  chance: Chance;
  /** What the two do for each other. */
  reason: Reason | undefined;
  region: Planting['region'];
  fit: Fit;
}

/** It takes what the main crops leave. One that its owner calls a must-have is a main crop. */
export const isFiller = ({ item, crop }: Pick<Wanted, 'item' | 'crop'>): boolean =>
  !item.mustHave && FILLERS.has(crop.id);

export const canShare = (host: { crop: { id: string } }, guest: Pick<Wanted, 'crop'>): boolean =>
  goWellTogether(host.crop.id, guest.crop.id);

export interface Ground {
  site: Pick<Site, 'bed'>;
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
  { site: { bed }, frost: open, today, household }: Ground,
): Shared | null {
  const { item, crop, variety } = guest;
  // Repeat sowings have a time and a place each.
  if (!canShare(host, guest) || (item.succession && usualRepeat(crop).times > 1)) return null;
  const frost = frostUnderCover(open, bed.cover);
  const main = plantedAs(host, { bed, frost, today, household });
  if (!main) return null;
  const among = [main] as const;
  const layout = usualLayout(crop);
  const joining: Joining = { growing: { crop, variety }, layout, frost, today };
  const asked = plantsAsked(guest, household);

  const tryOn = (chance: Chance | null): Shared | null => {
    const [dated] = chance?.sowings ?? [];
    if (!chance || !dated) return null;
    const { plan, pinned } = dated;
    const dates = { plan, pinned: [...pinned], actual: {} };
    const alone = joined(among, joining, chance.method.id, { ...dates, plantCount: undefined });
    const { ground } = alone;
    // It never goes in first, because planting the main crop would disturb it.
    if (!ground?.from || !main.ground?.from || ground.from < main.ground.from) return null;
    if (!isThereAmong(ground, among)) return null;
    const company = companyFor(alone, among);
    if (!company || company.reasons.some(isWarning)) return null;
    const room = fitOf(alone, bed, [...among, alone]);
    if (room.tight || isShort(room.capacity, asked)) return null;
    const plantCount = asked === null ? undefined : Math.min(asked, room.capacity);
    const there = joined(among, joining, chance.method.id, { ...dates, plantCount });
    return {
      chance,
      reason: company.reasons[0],
      region: there.planting.region,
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
