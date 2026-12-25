/** What a packet holds, which ways of growing the crop start from that, and what to call it. */
import type { Crop, CropMethod, ISODate, New, SeedPacket, SeedUnit, Variety } from '../types';

/** What is in a packet. Seed is seed, whether it is counted or weighed. */
export type Stock = Exclude<SeedUnit, 'g'>;

const STARTS_FROM: Record<CropMethod['id'], Stock> = {
  'indoor-sow': 'seeds',
  'autumn-indoor-sow': 'seeds',
  'direct-sow': 'seeds',
  'autumn-direct-sow': 'seeds',
  sets: 'sets',
  'autumn-sets': 'sets',
  tubers: 'tubers',
  crowns: 'plants',
  'bare-root': 'plants',
  plants: 'plants',
  'autumn-plants': 'plants',
};

/** What a way of growing the crop starts from. Garlic is planted as cloves, not as sets. */
export function stockFor(crop: Pick<Crop, 'name'>, method: Pick<CropMethod, 'id'>): Stock {
  const stock = STARTS_FROM[method.id];
  return stock === 'sets' && /garlic/i.test(crop.name) ? 'cloves' : stock;
}

/**
 * What the crop can be kept as, seed first. Plants go straight into the ground, so they are only a
 * choice for a crop that comes in no other way.
 */
export function stocksOf(crop: Crop): readonly [Stock, ...Stock[]] {
  const all = new Set(crop.methods.map((method) => stockFor(crop, method)));
  const kept = (['seeds', 'sets', 'tubers', 'cloves'] as const).filter((stock) => all.has(stock));
  const [first = 'plants', ...others] = kept;
  return [first, ...others];
}

/** What is in a packet. One that does not say holds seed, or else whatever the crop comes as. */
export function stockIn({ unit }: Pick<SeedPacket, 'unit'>, crop: Crop): Stock {
  if (unit === 'g') return 'seeds';
  return unit ?? stocksOf(crop)[0];
}

/** The ways of growing the crop that start from this. */
export function waysFrom(crop: Crop, stock: Stock): readonly CropMethod[] {
  const ways = crop.methods.filter((method) => stockFor(crop, method) === stock);
  return ways.length > 0 ? ways : crop.methods;
}

/** The crop, with only the ways of growing it that start from this. */
export const cropFrom = ({ crop, stock }: { crop: Crop; stock: Stock }): Crop => ({
  ...crop,
  methods: [...waysFrom(crop, stock)],
});

/** Not every seed comes up, and not every seedling is kept. */
const SPARE_SEED = 1.25;

/** How many seeds, sets, tubers or cloves so many plants take at least. */
export const leastFor = (stock: Stock, plants: number): number =>
  stock === 'seeds' ? Math.ceil(plants * SPARE_SEED) : plants;

/** As it starts a sentence: 'Leek seed', 'Onion sets', 'Seed potatoes', 'Apple trees'. */
export function stockName(crop: Pick<Crop, 'name' | 'glyph'>, stock: Stock): string {
  // The kind of tomato or potato makes no difference to how it keeps.
  const [name = crop.name] = crop.name.split(/\s*[,(]/);
  if (stock === 'seeds') return `${name} seed`;
  if (stock === 'tubers' && /^potato\b/i.test(name)) return 'Seed potatoes';
  if (stock === 'plants' && crop.glyph === 'tree') return `${name} trees`;
  return `${name} ${stock}`;
}

/** The variety that a packet or a planting is of, when the library knows it. */
export const varietyOf = (
  crop: Crop,
  { varietyId }: { varietyId?: string | undefined },
): Variety | undefined => crop.varieties.find(({ id }) => id === varietyId);

/**
 * The same for every way of writing a variety down, so that one picked from the library and one
 * typed by hand are the same. Empty when no variety is named.
 */
export function varietyKey(
  crop: Crop,
  row: { varietyId?: string | undefined; varietyName?: string | undefined },
): string {
  const name = varietyOf(crop, row)?.name ?? row.varietyName ?? '';
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** How much is left, by eye. */
export type Amount = NonNullable<SeedPacket['amount']>;

/** What is left once some of it has been used. */
export function stepDown(amount: Amount | undefined): Amount {
  return ({ full: 'most', most: 'some', some: 'empty', empty: 'empty' } as const)[amount ?? 'full'];
}

/** Nothing is left in it. */
export const isUsedUp = ({ amount, count, finishedOn }: New<SeedPacket>): boolean =>
  amount === 'empty' || count === 0 || finishedOn !== undefined;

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
