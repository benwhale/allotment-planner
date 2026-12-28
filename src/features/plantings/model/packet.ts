/** Which packet in the seed box a crop is started from, and what that says about its variety. */
import { type Packet, startsFrom, usualPacket, varietyKey, varietyOn } from '@/domain/seeds';
import type { Crop, CropMethod } from '@/domain/types';
import type { VarietyChoice } from './known';
import { type Started, startsAs } from './propose';

/** What a choice comes to. */
export interface Taken {
  /** With the packet, if there is one to start from. */
  variety: VarietyChoice;
  packet: Packet | undefined;
}

/**
 * Whether what was started today came out of the box: seed did, and so did sets and tubers, but a
 * plant that could have been sown was more likely bought, or sown long ago.
 */
export const isFromBox = (crop: Crop, { as }: Started): boolean =>
  as === 'sown' || !crop.methods.some((method) => startsAs(method).includes('sown'));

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
    mayPick,
  }: {
    /** The way of growing, if somebody asked for one. */
    method: CropMethod | undefined;
    /** Whether the app can take one that nobody has chosen. */
    mayPick: boolean;
  },
): Taken {
  const isFor = (packet: Packet) => !method || startsFrom(packet, method);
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
