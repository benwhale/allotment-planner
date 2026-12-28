/** What a draft is started from: the packets in the box, and what there is still to get. */
import { type ReplaceLine, replaceList, type SeedBox } from '../seeds';
import { rowsOf } from './accept';
import type { Draft, Placement } from './draft';
import { packetTo } from './from-box';

export interface SeedForDraft {
  /** Those with a packet in the box that will do. */
  fromBox: Placement[];
  /** What is used up, too old, too little or not there, the first that is needed first. */
  toGet: ReplaceLine[];
}

/** By the rules of the seed box, as if all of the draft were in the plan. */
export function seedFor(
  { beds }: Pick<Draft, 'beds'>,
  box: Omit<SeedBox, 'growItems'>,
): SeedForDraft {
  const all = beds.flatMap(({ placements }) => placements);
  const rows = all.flatMap(rowsOf);
  const ids = new Set(rows.map(({ id }) => id));
  const lines = replaceList({ ...box, growItems: [], plantings: [...box.plantings, ...rows] });
  const toGet = lines.filter(({ wishes }) =>
    wishes.some(({ planting }) => planting && ids.has(planting.id)),
  );
  const waiting = new Set(
    toGet.flatMap(({ wishes }) => wishes.map(({ planting }) => planting?.growItemId)),
  );
  return {
    fromBox: all.filter((one) => packetTo(one, one.method) && !waiting.has(one.item.id)),
    toGet,
  };
}
