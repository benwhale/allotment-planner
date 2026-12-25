/** When a crop can join another on its ground, and what the two do for each other. */
import { addDays, daysBetween } from '../dates';
import {
  dayOfGrowth,
  expectationOf,
  groundPeriod,
  isPerennial,
  type ScheduleContext,
  type Scheduled,
  withVariety,
} from '../schedule';
import { earlier } from '../schedule/anchors';
import { growTogether, spacingOf, type Way } from '../spacing';
import type { Crop, ISODate, Planting, Reason, SharingFact } from '../types';
import { goWellTogether } from './partners';
import { wayToShare } from './way';

export interface Grower {
  planting: Scheduled & Pick<Planting, 'id' | 'bedId' | 'hostId' | 'region' | 'layout' | 'spacing'>;
  ctx: ScheduleContext;
}

type SharingReason = Extract<Reason, { kind: 'sharing' }>;

/** What a crop that grows among another has to wait for and look out for, and what it gains. */
export interface Company {
  way: Way;
  /** The first day on which its host can take it. Null when it need not wait. */
  from: ISODate | null;
  /** What to look out for comes first. */
  reasons: SharingReason[];
}

const WARNINGS: readonly SharingFact[] = ['too-soon', 'crowded', 'shaded', 'swamps'];

/** Whether a reason speaks against growing the two together, or at least against that day. */
export const isWarning = (reason: SharingReason): boolean => WARNINGS.includes(reason.fact);

/** RHS on the three sisters: sow the beans once the sweetcorn is about a foot tall. */
const CLIMBABLE_CM = 30;
/** How far on a tall crop is by then, from 0 at sowing to 1 at harvest. */
const CLIMBABLE = 0.4;
/** How far on it is when it starts to shade what stands below it. */
const SHADING = 0.6;
/** Crops from this height on take the light before they take the room. */
const SHADES_FROM_CM = 120;
/** Undersown seed must not catch up with its host, so that gets a start. Days in the ground. */
const START_DAYS = { planted: 14, sown: 35 };
/** Seedlings in the open are easily lost below something that sprawls. */
const SPRAWL_START_DAYS = { planted: 0, sown: 21 };

const cropOf = ({ ctx }: Grower): Crop => withVariety(ctx.crop, ctx.variety);

/** The first day on which a host can take a crop in this way. Null when it need not wait. */
export function companyFrom(way: Way, host: Grower): ISODate | null {
  const { planting, ctx } = host;
  if (isPerennial(ctx.crop) || way === 'between') return null;
  if (way === 'climbs') return dayOfGrowth(planting, CLIMBABLE, ctx);
  const from = groundPeriod(planting, ctx)?.from;
  if (!from) return null;
  const start = way === 'covers' ? SPRAWL_START_DAYS : START_DAYS;
  const isPlantedOut = expectationOf(planting, ctx).get('plantOut') !== undefined;
  const days = isPlantedOut ? start.planted : start.sown;
  return days > 0 ? addDays(from, days) : null;
}

/**
 * The one that a crop grows among: whichever it climbs, or else its host. Undefined for a crop that
 * stands by itself, for a host, and for a guest whose host failed, has gone or stands elsewhere.
 */
export function hostOf<T extends Grower>(guest: Grower, all: readonly T[]): T | undefined {
  const { hostId, layout } = guest.planting;
  if (!hostId) return undefined;
  const around = all.filter(
    ({ planting }) => !planting.failed && growTogether(guest.planting, planting),
  );
  const isClimbed = (g: Grower) => wayToShare(cropOf(g), cropOf(guest), layout) === 'climbs';
  return around.find(isClimbed) ?? around.find(({ planting }) => planting.id === hostId);
}

/** What there is to say about a crop that goes in among another, which `hostOf` finds. */
export function companyOf(guest: Grower, host: Grower): Company {
  const [crop, hostCrop] = [cropOf(guest), cropOf(host)];
  const way = wayToShare(hostCrop, crop, guest.planting.layout);
  const from = companyFrom(way, host);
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
  if (from && goesIn && goesIn < from) {
    say('too-soon', from, way === 'climbs' ? CLIMBABLE_CM : undefined);
  }
  if (isTooStrong(way, crop, hostCrop)) say('swamps');
  if (way === 'climbs') say('climbs');
  else if (way === 'covers') say('covers');
  else if (way === 'under') say('undersown');
  else sayWhoGivesWay(guest, host, say);
  // What to look out for first.
  return { way, from, reasons: reasons.sort((a, b) => +isWarning(b) - +isWarning(a)) };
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

/** For rows between those of the host: who needs the light or the room, and from when. */
function sayWhoGivesWay(guest: Grower, host: Grower, say: Say): void {
  const [crop, hostCrop] = [cropOf(guest), cropOf(host)];
  const isTall = hostCrop.height.cm >= SHADES_FROM_CM;
  const until = isTall ? dayOfGrowth(host.planting, SHADING, host.ctx) : roomUntil(host);
  if (until === null) return;
  const picked = expectationOf(guest.planting, guest.ctx);
  const first = picked.get('firstHarvest')?.expected;
  const last = (picked.get('lastHarvest') ?? picked.get('clear'))?.expected ?? first;
  if (first && last && first.to <= until) say('in-time', earlier(last.to, until));
  else if (isTall && crop.sun === 'part') say('cooler');
  else if (goWellTogether(hostCrop.id, crop.id)) return;
  else if (isTall) say('shaded', until);
  else if (!hasRoomForBoth(guest, host)) say('crowded', until);
}

/** The rows of the host are so wide apart that its leaves never meet over what is between them. */
function hasRoomForBoth(guest: Grower, host: Grower): boolean {
  const { betweenRowCm } = spacingOf(cropOf(host), host.planting);
  return betweenRowCm - cropOf(host).spreadCm >= cropOf(guest).spreadCm / 2;
}

/** The most that a crop in a cool spring takes longer than usual to fill its rows. */
const SLOWEST = 1.6;

/** The day on which the leaves of a low crop have nearly closed over its rows. */
function roomUntil({ planting, ctx }: Grower): ISODate | null {
  const from = groundPeriod(planting, ctx)?.from;
  const ready = expectationOf(planting, ctx).get('firstHarvest')?.expected.from;
  if (!from) return null;
  const [settling, growing, full] = ctx.crop.water.stageDays;
  const usual = settling + growing + full;
  const pace = ready ? daysBetween(from, ready) / usual : 1;
  const days = (settling + (growing * 2) / 3) * Math.min(SLOWEST, Math.max(1, pace));
  return addDays(from, Math.round(days));
}
