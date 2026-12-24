/** What to buy: what is used up, too old or too little for the plan, and what the plan lacks. */
import type { New, Reason, SeedPacket } from '../types';
import {
  comesFrom,
  isDismissed,
  type Packet,
  packetsIn,
  type SeedBox,
  seasonOfNext,
  type Wish,
  wishesIn,
} from './box';
import { datesOfNew, isUsable, type Kept, type PacketState } from './state';
import { isUsedUp, varietyOf } from './stock';

/** One line of the list. There is one for each variety, however many old packets of it there are. */
export interface ReplaceLine extends Kept {
  /** The same however the variety was written, or empty when none is named. */
  variety: string;
  varietyName: string;
  /** `low` is too little for what the plan sows from it, and `missing` is no packet at all. */
  why: 'used-up' | 'old' | 'low' | 'missing';
  /** The packet that the line is about: the best of them. */
  packet?: SeedPacket;
  state?: PacketState;
  reasons: Reason[];
  /** What the plan waits to start from it, the first of it first. */
  wishes: readonly Wish[];
  /** What those take at least, when that can be worked out. */
  need?: number;
  /** The season it is for, by the year of its harvest. */
  seasonYear: number;
}

/** What a line is about, the same as long as it is on the list. */
export const lineKey = ({
  crop,
  stock,
  variety,
}: Pick<ReplaceLine, 'crop' | 'stock' | 'variety'>): string =>
  [crop.id, stock, variety].filter(Boolean).join(':');

type Season = Pick<ReplaceLine, 'crop' | 'variety' | 'seasonYear'>;

/** The `taskKey` of "Not growing it", which takes the line away for the season. */
export const notGrowingKey = ({ crop, variety, seasonYear }: Season): string =>
  ['seed', crop.id, variety, seasonYear].filter(Boolean).join(':');

/** The `taskKey` of "Still fine" for a packet that has little left. For old seed it is a test. */
export const enoughKey = (packetId: string, seasonYear: number): string =>
  `seed:${packetId}:${seasonYear}`;

/** The packets of one variety, the best of them first. */
type Batch = [Packet, ...Packet[]];

export function replaceList(box: SeedBox): ReplaceLine[] {
  const { frost, today } = box;
  const batches = batchesOf(packetsIn(box));
  const waiting = new Map<Batch, Wish[]>(batches.map((batch) => [batch, []]));
  const missing: Wish[] = [];
  for (const wish of wishesIn(box)) {
    const batch = bestFor(wish, batches);
    if (batch) waiting.get(batch)?.push(wish);
    // Plants are bought when they are to go in, so there is no need for them to be in the box.
    else if (wish.stock !== 'plants') missing.push(wish);
  }

  const lineOf = (
    kept: Kept & Pick<ReplaceLine, 'variety'>,
    line: Pick<ReplaceLine, 'why' | 'packet' | 'state' | 'reasons' | 'wishes'>,
  ): ReplaceLine[] => {
    const { crop, varietyId, stock, variety } = kept;
    const seasonYear = seasonOfNext(kept, frost, today);
    if (isDismissed(box, notGrowingKey({ crop, variety, seasonYear }))) return [];
    if (line.why === 'low' && line.packet) {
      if (isDismissed(box, enoughKey(line.packet.id, seasonYear))) return [];
    }
    const named = line.packet ?? line.wishes.find((wish) => wish.variety);
    const need = needOf(line.wishes);
    return [
      {
        ...{ crop, varietyId, stock, variety, seasonYear },
        varietyName: varietyOf(crop, kept)?.name ?? named?.varietyName ?? '',
        ...line,
        ...(need !== undefined && { need }),
      },
    ];
  };

  return [
    ...batches.flatMap((batch) => {
      const problem = problemWith(batch, waiting.get(batch) ?? []);
      return problem ? lineOf(batch[0], problem) : [];
    }),
    ...byVariety(missing).flatMap((wishes) => {
      const inTime = [...wishes].sort((a, b) => a.start.localeCompare(b.start));
      const reasons = [needReason(inTime, false)];
      return lineOf(wishes[0], { why: 'missing', reasons, wishes: inTime });
    }),
  ].sort(plannedFirst);
}

/** What the plan waits for comes first, by when it is wanted. The rest goes by name. */
export function plannedFirst(a: ReplaceLine, b: ReplaceLine): number {
  const [first, second] = [a.wishes[0]?.start ?? '9', b.wishes[0]?.start ?? '9'];
  return (
    first.localeCompare(second) ||
    a.crop.name.localeCompare(b.crop.name) ||
    a.variety.localeCompare(b.variety)
  );
}

const amounts: readonly (SeedPacket['amount'] | undefined)[] = ['some', 'most', 'full', undefined];

/** Those that can be used first, then those that a test may save, and the used-up ones last. */
function batchesOf(packets: readonly Packet[]): Batch[] {
  const batches = new Map<string, Batch>();
  for (const packet of packets) {
    const key = `${packet.crop.id} ${packet.stock} ${packet.variety}`;
    const batch = batches.get(key);
    if (batch) batch.push(packet);
    else batches.set(key, [packet]);
  }
  const rank = (p: Packet) =>
    isUsedUp(p.packet) ? 3 : isUsable(p) ? 0 : p.state === 'test-first' ? 1 : 2;
  const fullness = ({ packet }: Packet) => amounts.indexOf(packet.amount);
  for (const batch of batches.values()) {
    batch.sort((a, b) => rank(a) - rank(b) || fullness(b) - fullness(a));
  }
  return [...batches.values()];
}

/** Which packets something is started from: usable ones if there are any, then its own variety. */
function bestFor(wish: Wish, batches: readonly Batch[]): Batch | undefined {
  const fitting = batches.filter((batch) => batch.some((packet) => comesFrom(wish, packet)));
  const rank = ([best]: Batch) =>
    (isUsable(best) ? 0 : 2) + (best.variety === wish.variety ? 0 : 1);
  return fitting.sort((a, b) => rank(a) - rank(b))[0];
}

type Problem = Pick<ReplaceLine, 'why' | 'packet' | 'state' | 'reasons' | 'wishes'>;

function problemWith(batch: Batch, wishes: Wish[]): Problem | null {
  const [best] = batch;
  const about = { packet: best.packet, state: best.state, wishes };
  if (isUsable(best)) {
    const reasons = shortage(batch.filter(isUsable), wishes);
    return reasons && { ...about, why: 'low', reasons };
  }
  return {
    ...about,
    why: isUsedUp(best.packet) ? 'used-up' : 'old',
    reasons: [...best.reasons, ...(wishes.length > 0 ? [needReason(wishes, true)] : [])],
  };
}

/** Whether the plan sows more than these packets hold, and what says so. */
function shortage(packets: readonly Packet[], wishes: readonly Wish[]): Reason[] | null {
  const [first] = packets;
  if (!first || wishes.length === 0) return null;
  const { stock } = first;
  const counts = packets.flatMap(({ packet: { count, unit } }) =>
    count === undefined || unit === 'g' ? [] : count,
  );
  if (counts.length === packets.length) {
    const left = counts.reduce((sum, count) => sum + count, 0);
    if (left < leastOf(wishes)) {
      return [needReason(wishes, true), { kind: 'seed-stock', unit: stock, left }];
    }
    if (needOf(wishes) !== undefined) return null;
  }
  // Some is enough for one more sowing.
  const isLow = packets.every(({ packet }) => packet.amount === 'some');
  if (!isLow || wishes.length <= packets.length) return null;
  const sowings: Reason = { kind: 'seed-need', unit: stock, sowings: wishes.length, inBox: true };
  return [sowings, { kind: 'seed-stock', unit: stock, left: 'some' }];
}

/** Not every seed comes up, and not every seedling is kept. */
const SPARE_SEED = 1.25;

/** How many seeds, sets, tubers or cloves it takes for as much of the plan as is counted. */
function leastOf(wishes: readonly Wish[]): number {
  const plants = wishes.reduce((sum, { planting }) => sum + (planting?.plantCount ?? 0), 0);
  return wishes[0]?.stock === 'seeds' ? Math.ceil(plants * SPARE_SEED) : plants;
}

/** The same when all of it is counted. A part would be taken for the whole. */
const needOf = (wishes: readonly Wish[]): number | undefined =>
  wishes.length > 0 && wishes.every(({ planting }) => planting?.plantCount)
    ? leastOf(wishes)
    : undefined;

function needReason(wishes: readonly Wish[], inBox: boolean): Reason {
  const count = needOf(wishes);
  return {
    kind: 'seed-need',
    unit: wishes[0]?.stock ?? 'seeds',
    sowings: wishes.length,
    ...(count !== undefined && { count }),
    inBox,
  };
}

/**
 * What has no packet, by variety. The first of each names it: those that name none go with those of
 * the crop that do.
 */
function byVariety(missing: readonly Wish[]): [Wish, ...Wish[]][] {
  const lines: [Wish, ...Wish[]][] = [];
  const named = [...missing].sort((a, b) => Number(!a.variety) - Number(!b.variety));
  for (const wish of named) {
    const line = lines.find(
      ([first]) =>
        first.crop.id === wish.crop.id &&
        first.stock === wish.stock &&
        (!wish.variety || first.variety === wish.variety),
    );
    if (line) line.push(wish);
    else lines.push([wish]);
  }
  return lines;
}

/** The packet that "Bought it" puts in the box. */
export function boughtFor(
  line: ReplaceLine,
  { frost, today }: Pick<SeedBox, 'frost' | 'today'>,
): New<SeedPacket> {
  return {
    cropId: line.crop.id,
    ...(line.varietyId && { varietyId: line.varietyId }),
    varietyName: line.varietyName,
    unit: line.stock,
    amount: 'full',
    ...datesOfNew(line, frost, today),
  };
}
