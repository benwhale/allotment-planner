/** Growing from the seed that there is: the packet that a crop would be started from. */
import { outlookFor } from '../grow-list';
import type { PlotRecords } from '../grow-list/beds';
import {
  cropFrom,
  isUsable,
  type Packet,
  packetsFor,
  startsFrom,
  usualPacket,
  varietyKey,
  varietyOn,
} from '../seeds';
import type { Crop, CropMethod, FrostDates, GrowItem, ISODate, SeedPacket } from '../types';
import type { Wanted } from './timing';

export interface Box {
  /** The seed box. */
  packets: readonly SeedPacket[];
  records: Pick<PlotRecords, 'crop' | 'variety'>;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
}

/** In the ways that go with what there is to start it from, and of the variety on the packet. */
export function wantedFrom(
  { packets, records, frost, today }: Box,
  item: GrowItem,
  crop: Crop,
): Wanted {
  const all = packetsFor({ packets, crops: records.crop, frost, today }, crop);
  const packet = packetFor(crop, item, all);
  const varietyId = item.varietyId ?? (packet && varietyOn(packet)?.varietyId);
  const variety = records.variety(crop.id, varietyId);
  const sown = packet && !item.methodId ? cropFrom(packet) : crop;
  // When it is too late to sow it, there may still be time for plants from a shop.
  const isInTime =
    outlookFor({ crop: sown, variety }, item, frost, today).seasonYear <= item.seasonYear;
  return { item, crop: isInTime ? sown : crop, variety, packet };
}

/** What it would be started from. What needs a test first, or is too old, is not a reason to grow it. */
function packetFor(crop: Crop, item: GrowItem, packets: readonly Packet[]): Packet | undefined {
  const good = packets.filter(isUsable);
  const own = good.find(({ packet }) => packet.id === item.seedPacketId);
  const named = varietyKey(crop, item);
  return own ?? usualPacket(good, named) ?? (named ? undefined : good[0]);
}

/** The packet for a way of growing it. Null when that takes something else, such as sets. */
export const packetTo = (
  { packet }: Pick<Wanted, 'packet'>,
  method: Pick<CropMethod, 'id'>,
): SeedPacket | null => (packet && startsFrom(packet, method) ? packet.packet : null);
