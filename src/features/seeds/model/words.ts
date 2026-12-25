/** How the seed box says things: what the plan has for a packet, and what to buy. */
import { formatAbout, formatRange } from '@/domain/reasons';
import { cropNoun, titleOf } from '@/domain/schedule';
import {
  type Amount,
  type Planned,
  type ReplaceLine,
  type Sowable,
  stockName,
  type Wish,
} from '@/domain/seeds';
import type { Bed, Crop, SeedPacket } from '@/domain/types';

/** On a button. */
export const AMOUNTS: readonly { value: Amount; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'most', label: 'Most' },
  { value: 'some', label: 'Some' },
  { value: 'empty', label: 'Empty' },
];

/** Leek ‘Musselburgh’ */
export const packetTitle = (crop: Crop, { varietyName }: Pick<SeedPacket, 'varietyName'>): string =>
  titleOf(crop, varietyName || undefined);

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
