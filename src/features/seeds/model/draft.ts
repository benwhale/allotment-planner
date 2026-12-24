/** The form of a packet: what it starts with, what follows from a change, and what is saved. */

import { yearOf } from '@/domain/dates';
import {
  datesOfNew,
  type Kept,
  type SeedBox,
  type Stock,
  stockIn,
  stocksOf,
  varietyKey,
} from '@/domain/seeds';
import type { Crop, ISODate, New, SeedPacket } from '@/domain/types';
import type { Amount } from './words';

type Clock = Pick<SeedBox, 'frost' | 'today'>;

export interface Draft {
  varietyName: string;
  stock: Stock;
  /** Null when there is none on the packet. */
  year: number | null;
  sowBy: ISODate | '';
  amount: Amount;
  supplier: string;
  /** As it is typed. Empty when nobody has counted. */
  count: string;
  notes: string;
}

/** The variety in the library that a name stands for, however it is written. */
export function varietyNamed(crop: Crop, varietyName: string) {
  const key = varietyKey(crop, { varietyName });
  return key
    ? crop.varieties.find((v) => varietyKey(crop, { varietyName: v.name }) === key)
    : undefined;
}

const keptAs = (crop: Crop, stock: Stock, varietyName: string): Kept => ({
  crop,
  stock,
  varietyId: varietyNamed(crop, varietyName)?.id,
});

/** What new seed or new sets are dated, which is for their next sowing or planting. */
function datesFor(kept: Kept, { frost, today }: Clock): Pick<Draft, 'year' | 'sowBy'> {
  const { packedYear, sowBy } = datesOfNew(kept, frost, today);
  return { year: packedYear ?? null, sowBy: sowBy ?? '' };
}

/** A packet that has just been bought, or is on its way from the old box into this one. */
export function newDraft(crop: Crop, varietyName: string, clock: Clock): Draft {
  const [stock] = stocksOf(crop);
  return {
    varietyName,
    ...withStock(crop, varietyName, stock, clock),
    amount: 'full',
    supplier: '',
    count: '',
    notes: '',
  };
}

/** The dates of seed do not go for sets, so those of new ones take their place. */
export function withStock(crop: Crop, varietyName: string, stock: Stock, clock: Clock) {
  const { today } = clock;
  // The year on a seed packet is most often the one in which it is added. What is planted is for a
  // season, which can be in the next year.
  return stock === 'seeds'
    ? { stock, year: yearOf(today), sowBy: '' }
    : { stock, ...datesFor(keptAs(crop, stock, varietyName), clock) };
}

/**
 * Sets, tubers, cloves and plants of another year are not new ones, so the last day for planting
 * those says nothing about them.
 */
export const withYear = (draft: Draft, year: number | null): Pick<Draft, 'year' | 'sowBy'> => ({
  year,
  sowBy: draft.stock === 'seeds' ? draft.sowBy : '',
});

/** Tomato seed can be worth keeping for ten years. What is planted does not keep at all. */
const OLDEST = { seeds: 12, planted: 2 };

/** The years that a packet can be of, newest first, from that of its next sowing or planting. */
export function yearsFor(
  crop: Crop,
  { stock, varietyName }: Pick<Draft, 'stock' | 'varietyName'>,
  clock: Clock,
  before?: Pick<SeedPacket, 'packedYear'>,
): number[] {
  const newest = Math.max(
    yearOf(clock.today),
    datesFor(keptAs(crop, stock, varietyName), clock).year ?? 0,
  );
  const past = OLDEST[stock === 'seeds' ? 'seeds' : 'planted'];
  const years = new Set(Array.from({ length: past + 1 }, (_, back) => newest - back));
  if (before?.packedYear) years.add(before.packedYear);
  return [...years].sort((a, b) => b - a);
}

/** What is already on record. */
export function draftOf(packet: SeedPacket, crop: Crop): Draft {
  return {
    varietyName: packet.varietyName,
    stock: stockIn(packet, crop),
    year: packet.packedYear ?? null,
    sowBy: packet.sowBy ?? '',
    amount: packet.finishedOn || packet.count === 0 ? 'empty' : (packet.amount ?? 'full'),
    supplier: packet.supplier ?? '',
    count: packet.count ? `${packet.count}` : '',
    notes: packet.notes ?? '',
  };
}

/** A whole number that was typed, or undefined. */
export function countOf(typed: string): number | undefined {
  const count = Number(typed.trim());
  return typed.trim() && Number.isInteger(count) && count >= 0 ? count : undefined;
}

/** What to save. Of a packet that is changed, what the form does not show stays as it was. */
export function packetFrom(
  draft: Draft,
  crop: Crop,
  today: ISODate,
  before?: SeedPacket,
): New<SeedPacket> {
  const { stock } = draft;
  const isWeighed = before?.unit === 'g' && stock === 'seeds';
  const count = countOf(draft.count);
  const amount = count === 0 ? 'empty' : draft.amount;
  return {
    cropId: crop.id,
    varietyId: varietyNamed(crop, draft.varietyName)?.id,
    varietyName: draft.varietyName.trim(),
    unit: isWeighed ? 'g' : stock,
    packedYear: draft.year ?? undefined,
    sowBy: draft.sowBy || undefined,
    ...leftAs(amount, today, before),
    count: amount === 'empty' ? undefined : count,
    supplier: draft.supplier.trim() || undefined,
    notes: draft.notes.trim() || undefined,
  };
}

/**
 * How much there is left. A number that was counted before is no longer true once some has been
 * used, and what is used up has a day on which that was so.
 */
export function leftAs(
  amount: Amount,
  today: ISODate,
  before?: Pick<SeedPacket, 'finishedOn'>,
): Pick<SeedPacket, 'amount' | 'count' | 'finishedOn'> {
  return {
    amount,
    count: undefined,
    finishedOn: amount === 'empty' ? (before?.finishedOn ?? today) : undefined,
  };
}
