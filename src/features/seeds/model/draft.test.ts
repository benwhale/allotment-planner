import { describe, expect, it } from 'vitest';
import { referenceFrost } from '@/domain/schedule';
import {
  countOf,
  draftOf,
  leftAs,
  newDraft,
  packetFrom,
  withStock,
  withYear,
  yearsFor,
} from './draft';
import { aPacket, cropOf, DECEMBER } from './test-packets';

const clock = { frost: referenceFrost(2027), today: DECEMBER };
const saved = (cropId: string, varietyName: string) => {
  const crop = cropOf(cropId);
  return packetFrom(newDraft(crop, varietyName, clock), crop, DECEMBER);
};

describe('a new packet', () => {
  it('needs nothing but a crop, and knows a variety of the library however it is written', () => {
    expect(saved('carrot', 'nantes 2')).toMatchObject({
      cropId: 'carrot',
      varietyId: 'nantes-2',
      varietyName: 'nantes 2',
      unit: 'seeds',
      packedYear: 2026,
      amount: 'full',
    });
    expect(saved('carrot', 'Purple Haze').varietyId).toBeUndefined();
    expect(saved('carrot', '')).toMatchObject({ varietyId: undefined, varietyName: '' });
  });

  it('dates sets, tubers and cloves for their next planting', () => {
    const potatoes = saved('potato-maincrop', '');
    expect(potatoes).toMatchObject({ unit: 'tubers', packedYear: 2027 });
    expect(potatoes.sowBy).toMatch(/^2027-0[45]/);
  });

  it('starts over with the dates when it holds sets and not seed', () => {
    const onion = cropOf('onion');
    const sets = withStock(onion, '', 'sets', clock);
    expect(sets).toMatchObject({ stock: 'sets', year: 2027 });
    expect(sets.sowBy).toMatch(/^2027-/);
    expect(withStock(onion, '', 'seeds', clock)).toEqual({ stock: 'seeds', year: 2026, sowBy: '' });
  });

  it('offers the years that it can be of, the next season first', () => {
    const seed = { stock: 'seeds', varietyName: '' } as const;
    const years = yearsFor(cropOf('carrot'), seed, clock);
    expect(years.slice(0, 3)).toEqual([2027, 2026, 2025]);
    expect(years).toHaveLength(13);
    // Once the sowing season is under way, nobody has a packet of the next one.
    expect(yearsFor(cropOf('carrot'), seed, { ...clock, today: '2027-05-01' })[0]).toBe(2027);
    const sets = { stock: 'sets', varietyName: '' } as const;
    expect(yearsFor(cropOf('onion'), sets, clock)).toEqual([2027, 2026, 2025]);
  });

  it('always offers the year that is on record', () => {
    const seed = { stock: 'seeds', varietyName: '' } as const;
    const years = yearsFor(cropOf('carrot'), seed, clock, { packedYear: 2009 });
    expect(years.at(-1)).toBe(2009);
    expect(new Set(years).size).toBe(years.length);
  });

  it('drops the last day for planting when it is of another year', () => {
    const onion = cropOf('onion');
    const sets = { ...newDraft(onion, '', clock), ...withStock(onion, '', 'sets', clock) };
    expect(withYear(sets, 2026)).toEqual({ year: 2026, sowBy: '' });
    // What a seed packet says does not depend on its year.
    const seed = { ...newDraft(onion, '', clock), sowBy: '2028-12-31' };
    expect(withYear(seed, 2025)).toEqual({ year: 2025, sowBy: '2028-12-31' });
  });

  it('takes whole numbers only', () => {
    expect([' 40 ', '0', '', '4.5', '-3', 'lots'].map(countOf)).toEqual([
      40,
      0,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('a packet that is changed', () => {
  const crop = cropOf('leek');

  it('comes back as it was when nothing is changed', () => {
    const packet = aPacket('leek', {
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
      unit: 'seeds',
      packedYear: 2025,
      sowBy: '2028-12-31',
      amount: 'some',
      count: 40,
      supplier: 'A shop',
      notes: 'From the swap',
    });
    const { id, createdAt, updatedAt, deletedAt, rev, ...fields } = packet;
    const same = packetFrom(draftOf(packet, crop), crop, DECEMBER, packet);
    expect(JSON.parse(JSON.stringify(same))).toEqual(fields);
  });

  it('stays weighed when it was, and keeps the day on which it was used up', () => {
    const packet = aPacket('phacelia', { unit: 'g', count: 5, finishedOn: '2026-08-01' });
    const draft = draftOf(packet, cropOf('phacelia'));
    expect(draft.amount).toBe('empty');
    const same = packetFrom(draft, cropOf('phacelia'), DECEMBER, packet);
    expect(same).toMatchObject({ unit: 'g', finishedOn: '2026-08-01' });
  });

  it('is used up when none are left, and is not counted any more once there is more', () => {
    const none = packetFrom({ ...newDraft(crop, '', clock), count: '0' }, crop, DECEMBER);
    expect(none).toMatchObject({ amount: 'empty', count: undefined, finishedOn: DECEMBER });
    const draft = draftOf(aPacket('leek', { count: 0 }), crop);
    expect(draft).toMatchObject({ amount: 'empty', count: '' });
    expect(packetFrom({ ...draft, amount: 'full' }, crop, DECEMBER)).toMatchObject({
      amount: 'full',
      count: undefined,
      finishedOn: undefined,
    });
  });

  it('forgets a number that was counted before some was used, and the day of an empty one', () => {
    expect(leftAs('some', DECEMBER)).toEqual({
      amount: 'some',
      count: undefined,
      finishedOn: undefined,
    });
    expect(leftAs('empty', DECEMBER)).toMatchObject({ amount: 'empty', finishedOn: DECEMBER });
  });
});
