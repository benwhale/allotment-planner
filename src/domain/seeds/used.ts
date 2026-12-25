/** What has just been taken from a packet, for the question of how much is left in it. */
import { daysBetween } from '../dates';
import { methodOf } from '../schedule';
import type { ISODate, Planting } from '../types';
import { comesFrom, isOfUse, type Packet, type PacketBox, packetsIn } from './box';
import { isUsedUp, leastFor, stockFor, varietyKey } from './stock';

/** A planting before a change to the records and after it. Null where it was not there. */
export interface Changed {
  before: Pick<Planting, 'actual'> | null;
  after: Planting | null;
}

/** A packet that something has been started from. */
export interface Used {
  packet: Packet;
  plantings: readonly Planting[];
  /** How many there should be now, in a packet that was counted. Undefined for any other. */
  left?: number | undefined;
}

/** After longer than this, what is in the box by now says more than the sowing does. */
const RECENT_DAYS = 31;

/** The first day on which something was done for it. */
const startOf = (planting: Pick<Planting, 'actual'> | null): ISODate | undefined =>
  Object.values(planting?.actual ?? {}).sort()[0];

/** The packets that something was started from in one change, each of them once. */
export function usedIn(changes: readonly Changed[], box: PacketBox): Used[] {
  const started = changes.flatMap(({ before, after }) => {
    const day = startOf(after);
    const isNew = day !== undefined && startOf(before) === undefined;
    return after && isNew && daysBetween(day, box.today) <= RECENT_DAYS ? after : [];
  });
  if (started.length === 0) return [];
  const packets = packetsIn(box);
  const sources = started.map((planting) => sourceOf(planting, packets, box));
  return packets.flatMap((packet): Used[] => {
    const plantings = started.filter((_, i) => sources[i] === packet);
    if (plantings.length === 0) return [];
    const { count, unit } = packet.packet;
    const plants = plantings.reduce((sum, { plantCount = 0 }) => sum + plantCount, 0);
    // Nobody knows how much a seed weighs.
    const took = unit === 'g' ? 0 : leastFor(packet.stock, plants);
    const left = count === undefined ? undefined : Math.max(0, count - took);
    return [{ packet, plantings, left }];
  });
}

/**
 * The packet that something was started from: the one that it was planned with, or else the only one
 * that it can be from. With two of its variety in the box, nobody knows.
 */
function sourceOf(
  planting: Planting,
  packets: readonly Packet[],
  { crops }: PacketBox,
): Packet | undefined {
  const named = packets.find(({ packet }) => packet.id === planting.seedPacketId);
  if (named && !isUsedUp(named.packet)) return named;
  const crop = crops(planting.cropId);
  if (!crop) return undefined;
  const stock = stockFor(crop, methodOf(crop, planting.methodId));
  const wish = { crop, stock, variety: varietyKey(crop, planting) };
  const [only, ...others] = packets.filter((p) => isOfUse(p) && comesFrom(wish, p));
  return others.length === 0 ? only : undefined;
}
