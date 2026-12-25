/** Choosing the packet that a planting is started from. */
import { methodOf } from '../schedule';
import type { Crop, CropMethod, GrowItem, Planting, Reason } from '../types';
import { isOfUse, type Packet, type PacketBox, packetsIn } from './box';
import { isUsable } from './state';
import { leastFor, stockFor, stocksOf, varietyKey, waysFrom } from './stock';

const rank = (packet: Packet) => (isUsable(packet) ? 0 : packet.state === 'test-first' ? 1 : 2);

/**
 * The packets of a crop in the order in which to reach for them. What needs no second thought comes
 * first, and then what a test may save. Of one variety the oldest comes first, to use it up, and a
 * packet that names none comes last.
 */
export const inOrder = (packets: readonly Packet[]): Packet[] =>
  [...packets].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      Number(!a.variety) - Number(!b.variety) ||
      a.variety.localeCompare(b.variety) ||
      (a.packet.packedYear ?? 0) - (b.packet.packedYear ?? 0),
  );

/**
 * What there is of a crop to start from. The packet that something is from already (`own`) is there
 * as well, whatever is left in it.
 */
export function packetsFor(
  { packets, ...by }: PacketBox,
  crop: Pick<Crop, 'id'>,
  own?: string,
): Packet[] {
  const those = packetsIn({ ...by, packets: packets.filter(({ cropId }) => cropId === crop.id) });
  return inOrder(those.filter((packet) => packet.packet.id === own || isOfUse(packet)));
}

/** Whether a way of growing the crop starts from what is in the packet. */
export const startsFrom = ({ crop, stock }: Packet, { id }: Pick<CropMethod, 'id'>): boolean =>
  waysFrom(crop, stock).some((way) => way.id === id);

/**
 * The packet that goes without saying: a good one of the variety that is wanted, by its key, or of
 * the only variety that there is when none is.
 */
export function usualPacket(packets: readonly Packet[], variety: string): Packet | undefined {
  const good = packets.filter(isUsable);
  if (variety) return good.find((packet) => packet.variety === variety);
  const [first] = good;
  return good.every((packet) => packet.variety === first?.variety) ? first : undefined;
}

type Names = Partial<Pick<Planting & GrowItem, 'varietyId' | 'varietyName' | 'seedPacketId'>>;

/** The variety that a packet names. One that was typed by hand is looked up in the library. */
export function varietyOn({ crop, packet, variety }: Packet): Names | undefined {
  if (!variety) return undefined;
  const known = crop.varieties.find((v) => varietyKey(crop, { varietyId: v.id }) === variety);
  return { varietyId: known?.id, varietyName: known?.name ?? packet.varietyName };
}

/**
 * What becomes known about a planting once the user says that it was started from a packet. It
 * keeps the variety that it was planned with. Undefined when all of that was known before.
 */
export function startedFrom(from: Packet, planting: Names): Names | undefined {
  const isNamed = varietyKey(from.crop, planting) !== '';
  const variety = isNamed ? undefined : varietyOn(from);
  if (planting.seedPacketId === from.packet.id && !variety) return undefined;
  return { ...variety, seedPacketId: from.packet.id };
}

type InPlan = Partial<Pick<Planting & GrowItem, 'methodId' | 'seedPacketId'>>;

/** Whether there is a choice of what to start it from, as with onions from seed or from sets. */
export const comesInKinds = (crop: Crop): boolean => stocksOf(crop).length > 1;

/**
 * What a packet says about how the crop is started. With onion seed in hand it is not open any more
 * whether onions are grown from sets. A packet of leeks can only hold seed, so it says nothing.
 */
export const wayWith = (
  crop: Crop,
  { methodId, seedPacketId }: InPlan,
): Pick<GrowItem, 'methodId'> => (seedPacketId && comesInKinds(crop) ? { methodId } : {});

/**
 * The packet that something in the plan keeps when it is started in another way. Undefined when
 * that needs something else, such as sets in place of seed.
 */
export function packetAfter(
  crop: Crop,
  { methodId, seedPacketId }: InPlan,
  /** Undefined for whichever way suits the time. */
  next: CropMethod['id'] | undefined,
): string | undefined {
  const stockOf = (id: CropMethod['id']) => stockFor(crop, methodOf(crop, id));
  const held = methodId ? stockOf(methodId) : stocksOf(crop)[0];
  const isSame = next ? stockOf(next) === held : !comesInKinds(crop);
  return isSame ? seedPacketId : undefined;
}

/** What to know about a packet that was counted, and holds less than so many plants take. */
export function tooFewFor({ packet, stock }: Packet, plants: number): Reason[] | null {
  const { count: left, unit } = packet;
  const count = leastFor(stock, plants);
  if (left === undefined || unit === 'g' || left >= count) return null;
  return [
    { kind: 'seed-need', unit: stock, sowings: 1, count, inBox: true },
    { kind: 'seed-stock', unit: stock, left },
  ];
}
