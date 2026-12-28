/** Which packet in the seed box a crop is started from, and what that says about its variety. */
import { firstStage } from '@/domain/schedule';
import {
  type Packet,
  startsFrom,
  usualPacket,
  varietyKey,
  varietyOn,
  waysFrom,
} from '@/domain/seeds';
import type { Crop, CropMethod } from '@/domain/types';
import type { VarietyChoice } from './known';
import type { Started } from './propose';

/** What a choice comes to. */
export interface Taken {
  /** With the packet, if there is one to start from. */
  variety: VarietyChoice;
  packet: Packet | undefined;
}

/**
 * Whether what was sown or planted can have come out of this packet: seed is sown, and sets, tubers
 * and cloves are planted. Plants that grew from seed did not come out of it that day.
 */
const beganFrom = ({ crop, stock }: Packet, { as }: Started): boolean =>
  waysFrom(crop, stock).some(
    (method) => (firstStage(method) === 'plantOut') === (as === 'planted'),
  );

/**
 * The packet that somebody chose, or else the one that goes without saying, as long as it is for
 * the way of growing that was asked for. While it is taken, it says which variety that is.
 */
export function takenFrom(
  { packetId, ...said }: VarietyChoice,
  crop: Crop,
  packets: readonly Packet[],
  {
    method,
    started,
    mayPick,
  }: {
    /** The way of growing, if somebody asked for one. */
    method: CropMethod | undefined;
    /** What was done today, if it is written down afterwards. */
    started?: Started | undefined;
    /** Whether the app can take one that nobody has chosen. */
    mayPick: boolean;
  },
): Taken {
  const isFor = (packet: Packet) =>
    (!method || startsFrom(packet, method)) && (!started || beganFrom(packet, started));
  const chosen = packets.find(({ packet }) => packet.id === packetId);
  const wanted = varietyKey(crop, { varietyId: said.id, varietyName: said.name });
  const packet =
    chosen ??
    (mayPick && packetId !== null ? usualPacket(packets.filter(isFor), wanted) : undefined);
  if (!packet || !isFor(packet)) return { variety: said, packet: undefined };
  const named = varietyOn(packet);
  const variety = named ? { id: named.varietyId, name: named.varietyName } : said;
  return { variety: { ...variety, packetId: packet.packet.id }, packet };
}
