import { builtInCatalogue } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import { type Packet, packetsIn, type SeedBox } from '@/domain/seeds';
import type { Crop, New, SeedPacket } from '@/domain/types';

export const DECEMBER = '2026-12-24';

let count = 0;
export const meta = () => ({
  id: `row-${++count}`,
  createdAt: count,
  updatedAt: count,
  deletedAt: null,
  rev: 1,
});

export function cropOf(id: string): Crop {
  const crop = builtInCatalogue.crop(id);
  if (!crop) throw new Error(`No crop "${id}"`);
  return crop;
}

export const aPacket = (cropId: string, over: Partial<New<SeedPacket>> = {}): SeedPacket => ({
  ...meta(),
  cropId,
  varietyName: '',
  ...over,
});

export const aBox = (over: Partial<SeedBox> = {}): SeedBox => ({
  packets: [],
  plantings: [],
  growItems: [],
  beds: [],
  taskStates: [],
  crops: builtInCatalogue.crop,
  frost: referenceFrost(2027),
  today: DECEMBER,
  ...over,
});

/** A packet with what the rules say about it. */
export function judged(packet: SeedPacket, over: Partial<SeedBox> = {}): Packet {
  const [found] = packetsIn(aBox({ ...over, packets: [packet] }));
  if (!found) throw new Error('No packet');
  return found;
}
