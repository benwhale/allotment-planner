/** When a crop can join another on its ground, and what the two do for each other. */
import { addDays, daysBetween } from '../dates';
import {
  canWaitUntil,
  dayOfGrowth,
  expectationOf,
  groundPeriod,
  isInBed,
  isPerennial,
  statusOf,
} from '../schedule';
import { earlier } from '../schedule/anchors';
import { isPlantedDormant } from '../schedule/crop';
import { growTogether, spacingOf, type Way } from '../spacing';
import type { Crop, ISODate, Reason, SharingFact } from '../types';
import { cropOf, type Grower, growAtOnce, MAKES_WAY_DAYS } from './grower';
import { isTall, needsRoomFrom } from './needs';
import { goWellTogether } from './partners';
import { canCarry, wayToShare } from './way';

type SharingReason = Extract<Reason, { kind: 'sharing' }>;

/** What a crop that grows among another has to wait for and look out for, and what it gains. */
export interface Company {
  way: Way;
  /**
   * The first day to put it in: `ready`, or a week before the crop itself can wait no longer when
   * that is sooner. Null when it need not wait, or when its host comes too late to wait for.
   */
  from: ISODate | null;
  /** The day on which its host is far enough on for it. Null when that is all one, or it is there. */
  ready: ISODate | null;
  /** What to look out for comes first. */
  reasons: SharingReason[];
}

const WARNINGS: readonly SharingFact[] = ['too-soon', 'crowded', 'shaded', 'swamps'];

/** Whether a reason speaks against growing the two together, or at least against that day. */
export const isWarning = (reason: SharingReason): boolean => WARNINGS.includes(reason.fact);

/** RHS on the three sisters: beans and squash go in once the sweetcorn is about a foot tall. */
const FOOT_CM = 30;
/** How far on sweetcorn is by then, from 0 at sowing to 1 at harvest. */
const FOOT_TALL = 0.4;
/** Days that a host needs in its bed before seed can be scattered below it. */
const HEAD_START_DAYS = { inLeaf: 14, fromSeed: 35 };
/** Seedlings of a tall crop are easily lost below something that sprawls. */
const SPRAWL_AFTER_DAYS = { inLeaf: 0, fromSeed: 21 };
/** However late its host is, a crop has at least this long to go in. */
const LAST_CHANCE_DAYS = 7;

const waitsForHeight = (way: Way, host: Crop): boolean =>
  way === 'climbs' || (way === 'covers' && canCarry(host));

/** The first day on which a host can take a crop in this way. Null when it need not wait. */
export function companyFrom(way: Way, host: Grower): ISODate | null {
  const { planting, ctx } = host;
  if (isPerennial(ctx.crop) || way === 'between') return null;
  if (waitsForHeight(way, ctx.crop)) return dayOfGrowth(planting, FOOT_TALL, ctx);
  const from = groundPeriod(planting, ctx)?.from;
  if (!from) return null;
  const start = way === 'covers' ? SPRAWL_AFTER_DAYS : HEAD_START_DAYS;
  const isPlantedOut = expectationOf(planting, ctx).get('plantOut') !== undefined;
  const isInLeaf = isPlantedOut && !isPlantedDormant(planting.methodId);
  const days = isInLeaf ? start.inLeaf : start.fromSeed;
  return days > 0 ? addDays(from, days) : null;
}

/**
 * The one that a crop grows among: whichever it climbs, or else its host. Undefined for a crop that
 * stands by itself, for a host, and for a guest whose host failed, has gone, is not there at the
 * same time or stands elsewhere.
 */
export function hostOf<T extends Grower>(guest: Grower, all: readonly T[]): T | undefined {
  const { hostId, layout } = guest.planting;
  if (!hostId) return undefined;
  const around = all.filter(
    (other) =>
      growTogether(guest.planting, other.planting) && isStanding(other) && growAtOnce(guest, other),
  );
  const isClimbed = (g: Grower) => wayToShare(cropOf(g), cropOf(guest), layout) === 'climbs';
  return around.find(isClimbed) ?? around.find(({ planting }) => planting.id === hostId);
}

/** Still to come, or there and well. */
export const isStanding = ({ planting, ctx }: Grower): boolean =>
  !['failed', 'cleared'].includes(statusOf(planting, ctx.today, ctx.crop, ctx.variety));

/** What there is to say about a crop that goes in among another, which `hostOf` finds. */
export function companyOf(guest: Grower, host: Grower): Company {
  const [crop, hostCrop] = [cropOf(guest), cropOf(host)];
  const way = wayToShare(hostCrop, crop, guest.planting.layout);
  const isIn = isInBed(expectationOf(guest.planting, guest.ctx));
  const ready = isIn ? null : companyFrom(way, host);
  const from = ready && waitsUntil(ready, guest, host);
  const reasons: SharingReason[] = [];
  const say = (fact: SharingFact, date?: ISODate | null, cm?: number) =>
    reasons.push({
      kind: 'sharing',
      fact,
      cropId: hostCrop.id,
      ...(date && { date }),
      ...(cm !== undefined && { cm }),
    });

  const goesIn = groundPeriod(guest.planting, guest.ctx)?.from;
  const isTooSoon = Boolean(from && goesIn && goesIn < from);
  if (isTooSoon) {
    // The height tells when only where that is what the wait ends with.
    say('too-soon', from, from === ready && waitsForHeight(way, hostCrop) ? FOOT_CM : undefined);
  }
  const isBeforeItsTime = Boolean(ready && goesIn && goesIn < ready) && !isTooSoon;
  if (isBeforeItsTime || isTooStrong(way, crop, hostCrop)) say('swamps');
  if (way === 'climbs') say('climbs');
  else if (way === 'covers') say('covers');
  else if (way === 'under') say('undersown');
  if (way === 'covers' || way === 'between') sayWhoGivesWay(guest, host, way, say);
  // What to look out for first.
  return { way, from, ready, reasons: reasons.sort((a, b) => +isWarning(b) - +isWarning(a)) };
}

/** It waits for its host, but no longer than it can itself, and not for one that comes after that. */
function waitsUntil(ready: ISODate, guest: Grower, host: Grower): ISODate | null {
  const latest = canWaitUntil(guest.planting, guest.ctx);
  if (!latest) return ready;
  const from = earlier(ready, addDays(latest, -LAST_CHANCE_DAYS));
  const goesIn = groundPeriod(host.planting, host.ctx)?.from;
  return goesIn && from <= goesIn ? null : from;
}

/** Climbers this much taller than what they climb pull it over. */
const TOPPLES_CM = 40;
/** Clover and the like grow over whatever is lower than this. */
const SMOTHERS_BELOW_CM = 45;

function isTooStrong(way: Way, guest: Crop, host: Crop): boolean {
  if (way === 'climbs') return guest.height.cm - host.height.cm > TOPPLES_CM;
  return way === 'under' && host.height.cm < SMOTHERS_BELOW_CM;
}

type Say = (fact: SharingFact, date?: ISODate | null) => void;

/** For what stands between or below the plants of its host: who needs the light or the room, and when. */
function sayWhoGivesWay(guest: Grower, host: Grower, way: Way, say: Say): void {
  const [crop, hostCrop] = [cropOf(guest), cropOf(host)];
  const goesIn = groundPeriod(guest.planting, guest.ctx)?.from ?? guest.ctx.today;
  const until = needsRoomFrom(host, goesIn);
  // No day when it is like that from the start.
  const since = until > goesIn ? until : null;
  const picked = lastPicking(guest);
  const gone = groundPeriod(host.planting, host.ctx)?.until;
  if (way === 'between' && picked && daysBetween(until, picked.from) <= MAKES_WAY_DAYS) {
    say('in-time', earlier(picked.to, until));
  } else if (gone && daysBetween(until, gone) <= MAKES_WAY_DAYS) {
    return; // The host is out before it takes anything from the other.
  } else if (isTall(hostCrop) && crop.sun === 'part') say('cooler');
  else if (goWellTogether(hostCrop.id, crop.id, 'season')) return;
  else if (isTall(hostCrop)) say('shaded', since);
  else if (!hasRoomForBoth(guest, host)) say('crowded', since);
}

function lastPicking({ planting, ctx }: Grower) {
  const e = expectationOf(planting, ctx);
  return isPerennial(ctx.crop) ? undefined : (e.get('lastHarvest') ?? e.get('clear'))?.expected;
}

/** The leaves of two rows meet over what is between them when less than this share stays open. */
const STAYS_OPEN = 0.2;

/** The rows of the host are so wide apart that both have room to the end. */
function hasRoomForBoth(guest: Grower, host: Grower): boolean {
  const { betweenRowCm } = spacingOf(cropOf(host), host.planting);
  const open = betweenRowCm - cropOf(host).spreadCm;
  return open >= Math.max(betweenRowCm * STAYS_OPEN, cropOf(guest).spreadCm / 2);
}
