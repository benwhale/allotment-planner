/** How the seed box says things: what is in a packet, how good it is, and what the plan has for it. */
import { yearOf } from '@/domain/dates';
import { describeReasons, formatAbout, formatRange, plural } from '@/domain/reasons';
import { cropNoun, titleOf } from '@/domain/schedule';
import {
  type Judgement,
  type PacketState,
  type Planned,
  type ReplaceLine,
  type Sowable,
  type Stock,
  stockIn,
  stockName,
  type Wish,
} from '@/domain/seeds';
import type { Bed, Crop, ISODate, Reason, SeedPacket } from '@/domain/types';
import type { Box } from '../data';

export type Amount = NonNullable<SeedPacket['amount']>;

/** On a button. */
export const AMOUNTS: readonly { value: Amount; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'most', label: 'Most' },
  { value: 'some', label: 'Some' },
  { value: 'empty', label: 'Empty' },
];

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

/** Leek ‘Musselburgh’ */
export const packetTitle = (crop: Crop, { varietyName }: Pick<SeedPacket, 'varietyName'>): string =>
  titleOf(crop, varietyName || undefined);

/** '2024, some left', 'Sets for 2027, 40 left' */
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

/** 'some left', '40 seeds left' */
function leftWords({ amount, count, unit, finishedOn }: SeedPacket): string | undefined {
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

/** Reasons as sentences, with what the packet holds by its own name. */
export const whyWords = (
  reasons: readonly Reason[],
  { crops, today }: Pick<Box, 'crops' | 'today'>,
): string =>
  describeReasons(reasons, {
    today,
    stock: (cropId, unit) => {
      const crop = crops(cropId);
      return crop && stockName(crop, unit === 'g' ? 'seeds' : unit);
    },
  });

type Beds = readonly Pick<Bed, 'id' | 'name'>[];

const bedOf = ({ planting }: Pick<Wish, 'planting'>, beds: Beds) =>
  planting && beds.find(({ id }) => id === planting.bedId)?.name;

/** 'Bed 4, mid Mar', 'No bed yet, mid Mar' */
export const wishWords = (wish: Wish, beds: Beds): string =>
  `${bedOf(wish, beds) ?? 'No bed yet'}, ${formatAbout(wish.start)}`;

/** Whether the plan already uses a packet: 'In your plan: Bed 4, mid Mar, and once more.' */
export function planWords({ inPlan, underWay }: Planned, beds: Beds): string {
  const isWaiting = inPlan.length > 0;
  const [first, ...others] = isWaiting ? inPlan : underWay;
  if (!first) return 'Not in your plan yet.';
  const place = bedOf(first, beds) ?? 'no bed yet';
  const when = isWaiting ? formatAbout(first.start) : doneWords(first);
  const more =
    { 0: '', 1: ', and once more' }[others.length] ?? `, and ${others.length} times more`;
  return `In your plan: ${place}, ${when}${more}.`;
}

/** 'sown 2 Mar', 'planted 14 Oct' */
const doneWords = ({ stock, start }: Wish): string =>
  `${stock === 'seeds' ? 'sown' : 'planted'} ${formatRange({ from: start, to: start })}`;

/** While nothing can be started: 'Nothing to sow from your box until mid Feb.' */
export const waitWords = ({ start }: Pick<Sowable, 'start'>): string =>
  `Nothing to sow from your box until ${formatAbout(start.window.from)}.`;

type Wanted = Pick<ReplaceLine, 'crop' | 'stock' | 'varietyName'>;

/** What to ask for in a shop: 'Leek seed ‘Musselburgh’', 'Seed potatoes, first early' */
export function wantedTitle({ crop, stock, varietyName }: Wanted): string {
  const name = stockName(crop, stock);
  if (varietyName) return `${name} ‘${varietyName}’`;
  const [, kind] = /[,(]\s*([^)]+)/.exec(crop.name) ?? [];
  return kind ? `${name}, ${kind}` : name;
}

/** The list as plain text for a seed order or a note, a line for each thing. */
export const listText = (lines: readonly ReplaceLine[]): string =>
  [...lines]
    .sort((a, b) => Number(isToTest(a)) - Number(isToTest(b)))
    .map((line) => {
      const title = wantedTitle(line);
      const need = line.need ? `, at least ${line.need}` : '';
      return `${title}${need}${isToTest(line) ? ', if a test fails' : ''}`;
    })
    .join('\n');

const list = new Intl.ListFormat('en-GB');
const NAMED = 4;

/** For Today: 'You may need new seed for leeks, parsnips and carrots.' */
export function orderWords(lines: readonly Pick<ReplaceLine, 'crop'>[]): string {
  const crops = [...new Set(lines.map(({ crop }) => cropNoun(crop)))];
  const more = crops.length - NAMED;
  const named = more > 1 ? [...crops.slice(0, NAMED), `${more} more crops`] : crops;
  return `You may need new seed for ${list.format(named)}.`;
}

/** A few of the old seed can be tried before new seed is bought. */
export const isToTest = ({ why, state }: Pick<ReplaceLine, 'why' | 'state'>): boolean =>
  why === 'old' && state === 'test-first';

/** How to find out whether old seed is still worth sowing. See docs/research/09 §3.1. */
export const HOW_TO_TEST =
  'Roll ten seeds in damp kitchen paper and keep them warm in a plastic bag. If only a few sprout, sow more thickly or buy fresh.';
