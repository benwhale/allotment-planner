/** A packet in words: what is in it, how much is left and how good it still is. */

import { yearOf } from '../dates';
import { describeReasons, plural } from '../reasons';
import type { Crop, ISODate, Reason, SeedPacket } from '../types';
import type { Packet, SeedBox } from './box';
import type { ReplaceLine } from './replace';
import type { Judgement, PacketState } from './state';
import { type Amount, type Stock, stockIn, stockName, varietyOf } from './stock';

const LEFT: Record<Amount, string> = {
  full: 'full',
  most: 'most of it left',
  some: 'some left',
  empty: 'used up',
};

const STOCKS: Record<Stock, string> = {
  seeds: 'Seed',
  sets: 'Sets',
  tubers: 'Tubers',
  cloves: 'Cloves',
  plants: 'Plants',
};

/** 'Seed', 'Sets' */
export const stockWord = (stock: Stock): string => STOCKS[stock];

/** What a number says of a packet: 'seeds', 'sets', 'grams' */
export const countWord = (stock: Stock, { unit }: Pick<SeedPacket, 'unit'> = {}): string =>
  unit === 'g' && stock === 'seeds' ? 'grams' : stock;

/** What sets a packet apart from others of its crop: 'Musselburgh', 'No variety named' */
export const nameOn = ({ crop, variety, packet }: Packet): string =>
  variety ? (varietyOf(crop, packet)?.name ?? packet.varietyName) : 'No variety named';

/** '2024, some left', 'Sets for 2027, 40 sets left' */
export function packetWords(packet: SeedPacket, crop: Crop): string {
  const stock = stockIn(packet, crop);
  const year = packet.packedYear;
  const what =
    stock === 'seeds'
      ? (year?.toString() ?? 'No year on it')
      : `${stockWord(stock)}${year ? ` for ${year}` : ', no year on them'}`;
  const left = leftWords(packet);
  return left ? `${what}, ${left}` : what;
}

type Left = Pick<SeedPacket, 'amount' | 'count' | 'unit' | 'finishedOn'>;

/** 'some left', '40 seeds left' */
export function leftWords({ amount, count, unit, finishedOn }: Left): string | undefined {
  if (amount === 'empty' || count === 0 || finishedOn) return LEFT.empty;
  if (count !== undefined && unit) {
    return `${unit === 'g' ? `${count} g` : plural(count, unit.slice(0, -1))} left`;
  }
  return amount && LEFT[amount];
}

/** A state in a word or two. In December the next sowing is not this year's any more. */
export function stateWords(
  { state, nextUse }: Pick<Judgement, 'state' | 'nextUse'>,
  today: ISODate,
) {
  const year = yearOf(nextUse);
  const words: Record<PacketState, string> = {
    good: 'Good',
    'use-this-year': year > yearOf(today) ? `Use in ${year}` : 'Use this year',
    'test-first': 'Test first',
    replace: 'Replace',
  };
  return words[state];
}

/** Why a packet is as good as it is, as sentences, with what it holds by its own name. */
export const whyWords = (
  reasons: readonly Reason[],
  { crops, today }: Pick<SeedBox, 'crops' | 'today'>,
): string =>
  describeReasons(reasons, {
    today,
    stock: (cropId, unit) => {
      const crop = crops(cropId);
      return crop && stockName(crop, unit === 'g' ? 'seeds' : unit);
    },
  });

type Wanted = Pick<ReplaceLine, 'crop' | 'stock' | 'varietyName'>;

/** What to ask for in a shop: 'Leek seed ‘Musselburgh’', 'Seed potatoes, first early' */
export function wantedTitle({ crop, stock, varietyName }: Wanted): string {
  const name = stockName(crop, stock);
  if (varietyName) return `${name} ‘${varietyName}’`;
  const [, kind] = /[,(]\s*([^)]+)/.exec(crop.name) ?? [];
  return kind ? `${name}, ${kind}` : name;
}
