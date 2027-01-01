import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { packetsIn } from '@/domain/seeds';
import { drafting } from '@/domain/suggest';
import type { SeedPacket } from '@/domain/types';
import { crop, frost, grew, inputFor, list, planned, plot, SEASON, TODAY } from '@/test/drafting';
import { howMuchWords, listedAs, offersFor, offersNamed } from './offers';

const { crops } = builtInCatalogue;

const packet = (cropId: string, varietyName = '', over: Partial<SeedPacket> = {}): SeedPacket => ({
  id: `${cropId} ${varietyName}`,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  cropId,
  varietyName,
  packedYear: 2026,
  ...over,
});

const offers = ({
  packets = [],
  records = {},
  items = [],
}: {
  packets?: SeedPacket[];
  records?: Parameters<typeof plot>[0];
  items?: ReturnType<typeof list>;
} = {}) =>
  offersFor(
    crops,
    packetsIn({ packets, crops: builtInCatalogue.crop, frost, today: TODAY }),
    inputFor(items, plot(records)),
  );
const ids = (found: ReturnType<typeof offers>, id: string) =>
  found.groups.find((group) => group.id === id)?.offers.map((offer) => offer.crop.id);

describe('the crops to choose from', () => {
  it('are the popular ones when nothing is known, by name, and only those with a group', () => {
    const { groups, planned: none } = offers();
    expect(groups.map(({ id }) => id)).toEqual(['usual']);
    const names = groups[0]?.offers.map((offer) => offer.crop.name) ?? [];
    expect(names.length).toBeGreaterThan(20);
    expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b)));
    expect(none).toEqual([]);
  });

  it('begin with how they did last time, what failed first, and are in no group but the seed box then', () => {
    const leeks = { ...grew('leek', 'Bed 1'), id: 'leeks' };
    const failed = { ...grew('tomato', 'Bed 1'), failed: true };
    const old = { ...grew('carrot', 'Bed 1', SEASON - 3), failed: true };
    const trug = { kind: 'rough', size: 'trug' } as const;
    const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
    const found = offers({
      packets: [packet('leek', 'Musselburgh'), packet('carrot')],
      records: {
        plantings: [leeks, failed, old, grew('beetroot', 'Bed 2')],
        harvests: [{ ...meta, id: 'h', plantingId: 'leeks', date: '2026-10-01', quantity: trug }],
      },
    });
    expect(found.known.map(({ crop, result }) => [crop.id, result.outcome])).toEqual([
      ['tomato', 'failed'],
      ['leek', 'well'],
    ]);
    // It is the one that there is seed of.
    expect(found.known[1]?.varietyName).toBe('Musselburgh');
    expect(ids(found, 'box')).toEqual(['carrot', 'leek']);
    expect(ids(found, 'last')).toEqual(['beetroot']);
    expect(ids(found, 'usual')).not.toContain('tomato');
  });

  it('do not say of a crop that it was grown when it was only planned', () => {
    const date = `${SEASON - 1}-07-10`;
    const spinach = {
      ...grew('perpetual-spinach', 'Bed 1'),
      actual: {},
      plan: { sowDirect: { from: date, to: date } },
    };
    const found = offers({ records: { plantings: [spinach, grew('beetroot', 'Bed 2')] } });
    expect(ids(found, 'last')).toEqual(['beetroot']);
  });

  it('are each in the first group that they belong to', () => {
    const found = offers({
      packets: [packet('leek')],
      records: { plantings: [grew('leek', 'Bed 1'), grew('carrot', 'Bed 2')] },
    });
    expect(found.groups.map(({ id }) => id)).toEqual(['box', 'last', 'usual']);
    expect(ids(found, 'box')).toEqual(['leek']);
    expect(ids(found, 'last')).toEqual(['carrot']);
    expect(ids(found, 'usual')).not.toContain('leek');
    expect(ids(found, 'usual')).not.toContain('carrot');
  });

  it('do not have last year’s from longer ago, what stays for years, or a green manure', () => {
    const plantings = [
      grew('leek', 'Bed 1', SEASON - 2),
      grew('rhubarb', 'Bed 1'),
      grew('phacelia', 'Bed 2'),
    ];
    expect(ids(offers({ records: { plantings } }), 'last')).toBeUndefined();
  });

  it('have the variety of a packet, unless there are several to choose from', () => {
    const [one] = offers({ packets: [packet('leek', 'Musselburgh')] }).groups[0]?.offers ?? [];
    expect(one).toMatchObject({ varietyName: 'Musselburgh' });
    expect(one?.varietyId).toBeDefined();
    const two = [packet('leek', 'Musselburgh'), packet('leek', 'My own')];
    const box = offers({ packets: two }).groups[0]?.offers;
    expect(box).toEqual([{ crop: crop('leek') }]);
  });

  it('do not have seed that is too old', () => {
    const old = packet('parsnip', '', { packedYear: 2015 });
    expect(ids(offers({ packets: [old] }), 'box')).toBeUndefined();
  });

  it('leave out what is in the plan for the season', () => {
    const plantings = [planned('leek', 'Bed 1', '2027-03-20')];
    const found = offers({ records: { plantings } });
    expect(found.planned.map(({ id }) => id)).toEqual(['leek']);
    expect(ids(found, 'usual')).not.toContain('leek');
  });

  it('name apart what is planned and has lost its bed', () => {
    const plantings = [planned('leek', 'Bed 1', '2027-03-20', { bedId: null })];
    const found = offers({ records: { plantings } });
    expect(found.planned).toEqual([]);
    expect(found.homeless.map(({ id }) => id)).toEqual(['leek']);
  });

  it('are found by name, also those of a variety, but never a tree', () => {
    expect(offersNamed(crops, 'celeriac')[0]).toEqual({ crop: crop('celeriac') });
    expect(offersNamed(crops, 'musselburgh')[0]).toMatchObject({
      crop: { id: 'leek' },
      varietyName: 'Musselburgh',
      isOfVariety: true,
    });
    expect(offersNamed(crops, 'apple').map((offer) => offer.crop.id)).not.toContain('apple');
  });
});

describe('what is on the list', () => {
  const [leek] = list(['leek', { varietyId: 'musselburgh' }]);
  const input = inputFor(leek ? [leek] : [], plot());

  it('is any of the crop, or only those of the variety that was found', () => {
    expect(listedAs({ crop: crop('leek') }, input)).toEqual([leek]);
    const other = { crop: crop('leek'), varietyId: 'other', isOfVariety: true };
    expect(listedAs(other, input)).toEqual([]);
  });

  it('is not what is for another season, or has become a planting', () => {
    const offer = { crop: crop('leek') };
    expect(listedAs(offer, { ...input, season: SEASON + 1 })).toEqual([]);
    const plantings = [planned('leek', 'Bed 1', '2027-03-20', { growItemId: 'leek' })];
    expect(listedAs(offer, { ...input, records: plot({ plantings }) })).toEqual([]);
  });
});

it('says how much an amount comes to', () => {
  const tomato = { crop: crop('tomato'), item: {} };
  expect(howMuchWords(tomato, { plants: 6, asked: 6 }, 2)).toBe(
    '6 plants. Half of UK growers get about 4 to 17 kg from that much ground.',
  );
  expect(howMuchWords(tomato, null, 2)).toBe(
    '6 plants. Half of UK growers get about 4 to 17 kg from that much ground.',
  );
  const many = { ...tomato, item: { plants: 20 } };
  expect(howMuchWords(many, { plants: 8, asked: 20 }, 2)).toBe(
    '20 plants. Half of UK growers get about 15 to 56 kg from that much ground. A bed holds about 8. The usual for 2 people is 6.',
  );
  const parsley = { crop: crop('parsley'), item: {} };
  expect(howMuchWords(parsley, { plants: 10, asked: 10 }, 2)).toBe(
    'About an eighth of a bed, about 10 plants.',
  );
});

it('does not take a short season for a full bed', () => {
  // There is time for three sowings of the four that are usual.
  const item = { succession: true };
  const [listed] = list(['dwarf-french-bean', item]);
  if (!listed) throw new Error('It is on the list');
  const inBed = drafting(inputFor([listed], plot())).plantsOf(listed.id);
  expect(inBed).toEqual({ plants: 18, asked: 18 });
  expect(howMuchWords({ crop: crop('dwarf-french-bean'), item }, inBed, 2)).toBe(
    '6 plants at a time, every 3 weeks.',
  );
});

it('says why a few of sweetcorn are too few', () => {
  const corn = { crop: crop('sweetcorn'), item: { plants: 4 } };
  expect(howMuchWords(corn, null, 2)).toBe(
    '4 plants, for about 5 cobs. Fewer than 9 may not pollinate each other well. The usual for 2 people is 12.',
  );
});
