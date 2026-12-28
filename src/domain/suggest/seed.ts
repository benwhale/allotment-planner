/** What the plan for a season is started from: the packets in the box, and what there is to get. */
import {
  comesFrom,
  isUsable,
  packetsIn,
  type ReplaceLine,
  replaceList,
  type SeedBox,
  type Wish,
  wishesIn,
} from '../seeds';
import type { Crop } from '../types';
import { rowsOf } from './accept';
import type { Draft } from './draft';

export interface SeedForSeason {
  /** Those with a packet in the box that will do, by name. */
  fromBox: Crop[];
  /** What is used up, too old, too little or not there, the first that is needed first. */
  toGet: ReplaceLine[];
}

/** By the rules of the seed box, for what is planned and not started, with all of the draft. */
export function seedFor(
  { beds }: Pick<Draft, 'beds'>,
  season: number,
  records: Omit<SeedBox, 'growItems'>,
): SeedForSeason {
  const rows = beds.flatMap(({ placements }) => placements.flatMap(rowsOf));
  const box: SeedBox = { ...records, growItems: [], plantings: [...records.plantings, ...rows] };
  const isFor = ({ planting }: Wish) => planting?.seasonYear === season;
  const toGet = replaceList(box).filter(({ wishes }) => wishes.some(isFor));
  const lacking = new Set(
    toGet.flatMap(({ wishes }) => wishes.map(({ planting }) => planting?.id)),
  );
  const packets = packetsIn(box).filter(isUsable);
  const crops = wishesIn(box)
    .filter((wish) => isFor(wish) && !lacking.has(wish.planting?.id))
    .filter((wish) => packets.some((packet) => comesFrom(wish, packet)))
    .map(({ crop }) => crop);
  return {
    fromBox: [...new Set(crops)].sort((a, b) => a.name.localeCompare(b.name)),
    toGet,
  };
}
