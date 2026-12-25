/** The seed box beside the plan: which packets there are, and what is still to be sown from them. */
import { addDays, yearOf } from '../dates';
import { outlookFor, plantedItems } from '../grow-list';
import {
  expectationOf,
  frostUnderCover,
  methodOf,
  nextPlan,
  nextStart,
  type Start,
  seasonYearOf,
  suitedWays,
} from '../schedule';
import type {
  Bed,
  Crop,
  FrostDates,
  GrowItem,
  ISODate,
  Planting,
  SeedPacket,
  TaskState,
} from '../types';
import { type Judgement, type Kept, packetState } from './state';
import { stockFor, stockIn, varietyKey, varietyOf, waysFrom } from './stock';

/** Everything that the rules for the seed box look at. */
export interface SeedBox {
  packets: readonly SeedPacket[];
  plantings: readonly Planting[];
  /** Crops that are wanted and have no bed yet. */
  growItems: readonly GrowItem[];
  beds: readonly Pick<Bed, 'id' | 'cover'>[];
  taskStates: readonly TaskState[];
  crops: (cropId: string) => Crop | undefined;
  frost: FrostDates;
  today: ISODate;
}

/** Whether the user has settled a line or a card, by the key that it goes by. */
export const isDismissed = ({ taskStates }: Pick<SeedBox, 'taskStates'>, key: string): boolean =>
  taskStates.some(({ taskKey, state }) => taskKey === key && state === 'dismissed');

/** A packet with what is known about it. */
export interface Packet extends Kept, Judgement {
  packet: SeedPacket;
  /** The same for every packet of one variety, or empty when it names none. */
  variety: string;
}

/** Every packet, by crop and then by variety. One of a crop that no longer exists is left out. */
export function packetsIn({ packets, crops, frost, today }: SeedBox): Packet[] {
  return packets
    .flatMap((packet): Packet[] => {
      const crop = crops(packet.cropId);
      if (!crop) return [];
      const { varietyId } = packet;
      const kept: Kept = { crop, varietyId, stock: stockIn(packet, crop) };
      const judgement = packetState(packet, crop, frost, today);
      return [{ packet, ...kept, ...judgement, variety: varietyKey(crop, packet) }];
    })
    .sort(byNameAndAge);
}

const byNameAndAge = (a: Packet, b: Packet) =>
  a.crop.name.localeCompare(b.crop.name) ||
  a.variety.localeCompare(b.variety) ||
  (b.packet.packedYear ?? 0) - (a.packet.packedYear ?? 0);

/**
 * When what is kept can next be started, and in which way. What can be done now comes before a
 * better way that has to wait, because the question is what to do with the packet in your hand.
 */
export function startOf(kept: Kept, frost: FrostDates, today: ISODate): Start {
  const variety = varietyOf(kept.crop, kept);
  const crop = { ...kept.crop, methods: [...waysFrom(kept.crop, kept.stock)] };
  const open = suitedWays({ crop, variety })
    .map((method) => nextStart({ crop, variety, method }, frost, today))
    .filter(({ isOpen }) => isOpen);
  return (
    open.find(({ bestUntil }) => bestUntil >= today) ??
    open[0] ??
    nextStart({ crop, variety }, frost, today)
  );
}

/**
 * The season that the next sowing belongs to, by the year of its harvest. It stays the same from
 * the end of one sowing season to the end of the next, also when that runs over new year.
 */
export function seasonOfNext(kept: Kept, frost: FrostDates, today: ISODate): number {
  const start = startOf(kept, frost, today);
  const variety = varietyOf(kept.crop, kept);
  const plan = nextPlan({ crop: kept.crop, variety, method: start.method }, frost, today);
  return seasonYearOf(plan) ?? yearOf(start.window.from);
}

/** What the plan has still to start, in a bed or on the grow list, and what it is started from. */
export interface Wish extends Kept {
  /** Where it goes, and how many. One on the grow list has neither yet. */
  planting?: Planting;
  item?: GrowItem;
  /** The packet it was planned with, while that is in the box. */
  packetId?: string | undefined;
  /** The same however the variety was written, or empty when none is named. */
  variety: string;
  varietyName: string;
  /** The first day of when it is to be sown or planted. */
  start: ISODate;
}

/** Seed is bought for the year ahead. */
const AHEAD_DAYS = 365;

/** What waits to be started in the next twelve months, the first of it first. */
export function wishesIn(box: SeedBox): Wish[] {
  const last = addDays(box.today, AHEAD_DAYS);
  return [...plantingsIn(box).filter(({ isStarted }) => !isStarted), ...listWaits(box)]
    .filter(({ start }) => start <= last)
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** What the plan has from a packet for the season that it would be started for now. */
export interface Planned {
  /** What waits to be started, the first of it first. */
  inPlan: readonly Wish[];
  /** What has been sown or planted and is still growing, the latest of it first. */
  underWay: readonly Wish[];
}

/** Looks a packet up in the plan. */
export function plannedIn(box: SeedBox): (from: Packet) => Planned {
  const waiting = wishesIn(box);
  const started = plantingsIn(box)
    .filter(({ isStarted }) => isStarted)
    .sort((a, b) => b.start.localeCompare(a.start));
  return (from) => {
    const season = seasonOfNext(from, box.frost, box.today);
    return {
      inPlan: waiting.filter((wish) => comesFrom(wish, from)),
      underWay: started.filter(
        (wish) => wish.planting.seasonYear === season && comesFrom(wish, from),
      ),
    };
  };
}

type Placed = Wish & { planting: Planting; isStarted: boolean };

/** The plantings that are not over, and whether anything has been done for them yet. */
function plantingsIn(box: SeedBox): Placed[] {
  const { plantings, beds, crops, frost, today } = box;
  return plantings.flatMap((planting): Placed[] => {
    const crop = crops(planting.cropId);
    if (!crop) return [];
    const variety = varietyOf(crop, planting);
    const cover = beds.find(({ id }) => id === planting.bedId)?.cover ?? 'open';
    const ctx = { crop, variety, frost: frostUnderCover(frost, cover), today };
    const { stages, next, established } = expectationOf(planting, ctx);
    const [first] = stages;
    if (!first || !next || established) return [];
    const stock = stockFor(crop, methodOf(crop, planting.methodId));
    const start = first.expected.from;
    return [{ planting, ...wanted(planting, crop, box), stock, start, isStarted: next !== first }];
  });
}

/** The crops on the grow list that have not become a planting. */
function listWaits(box: SeedBox): Wish[] {
  const { plantings, growItems, crops, frost, today } = box;
  const planted = plantedItems(plantings);
  return growItems.flatMap((item): Wish[] => {
    const crop = crops(item.cropId);
    if (!crop || planted.has(item.id)) return [];
    const variety = varietyOf(crop, item);
    const { method, start, seasonYear } = outlookFor({ crop, variety }, item, frost, today);
    // It is too late for the season that it was wanted in, so nothing waits for it any more.
    if (seasonYear > item.seasonYear) return [];
    return [{ item, ...wanted(item, crop, box), stock: stockFor(crop, method), start: start.from }];
  });
}

/** What a planting and a crop on the list both say about what they are to be started from. */
const wanted = (
  row: Pick<Planting | GrowItem, 'varietyId' | 'varietyName' | 'seedPacketId'>,
  crop: Crop,
  { packets }: SeedBox,
) => ({
  packetId: packets.find(({ id }) => id === row.seedPacketId)?.id,
  crop,
  varietyId: row.varietyId,
  variety: varietyKey(crop, row),
  varietyName: varietyOf(crop, row)?.name ?? row.varietyName ?? '',
});

/**
 * Whether something in the plan could be started from a packet: the one it was planned with, or else
 * any of the same variety. Where either of them names no variety, every packet of the crop will do.
 */
export function comesFrom(wish: Wish, from: Packet): boolean {
  if (wish.packetId) return wish.packetId === from.packet.id;
  return (
    wish.crop.id === from.crop.id &&
    wish.stock === from.stock &&
    (!wish.variety || !from.variety || wish.variety === from.variety)
  );
}
