import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import {
  anotherLot,
  answerTo,
  type Draft,
  draftOf,
  type Item,
  listedWords,
  namedAs,
  TYPED,
} from './want';

const now = { frost: referenceFrost(2027), today: '2026-12-24' };
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const growing = (id: string) => ({ crop: crop(id), variety: undefined });
const item = (over: Partial<Item> = {}): Item => ({ seasonYear: 2027, ...over });
const draft = (id: string, over: Partial<Draft> = {}, from = item()): Draft => ({
  ...draftOf(from, growing(id), now),
  ...over,
});
const answer = (id: string, over: Partial<Draft>, from = item()) =>
  answerTo(draft(id, over, from), from, crop(id), now);

describe('the form for a crop on the list', () => {
  it('opens at the best time, with a month and a day to go on from', () => {
    expect(draft('leek')).toEqual({
      when: 'best',
      month: 3,
      day: '2027-03-06',
      methodId: '',
      varietyId: '',
      amount: 'some',
      succession: false,
    });
  });

  it('opens as it was saved', () => {
    const may = { from: '2027-05-01', to: '2027-05-31' };
    expect(draft('leek', {}, item({ start: may }))).toMatchObject({ when: 'month', month: 5 });
    const day = { from: '2027-04-14', to: '2027-04-14' };
    const rest = { methodId: 'indoor-sow', amount: 'lots', succession: true } as const;
    expect(draft('leek', {}, item({ start: day, ...rest }))).toMatchObject({
      when: 'day',
      month: 4,
      day: '2027-04-14',
      ...rest,
    });
    expect(draft('leek', {}, item({ varietyId: 'oarsman', varietyName: 'Oarsman' }))).toMatchObject(
      { varietyId: 'oarsman' },
    );
    // Somebody typed it, so the library does not know it.
    expect(draft('leek', {}, item({ varietyName: 'Grandad’s' })).varietyId).toBe(TYPED);
  });

  it('makes a crop one for the season that its variety is for', () => {
    const leeks = crop('leek');
    const seasonOf = (id: string, month: string) => {
      const start = { from: `2027-${month}-01`, to: `2027-${month}-30` };
      const variety = leeks.varieties.find((v) => v.id === id);
      return namedAs(item({ start }), { crop: leeks, variety }, now);
    };
    expect(seasonOf('musselburgh', '04')).toEqual({
      varietyId: 'musselburgh',
      varietyName: 'Musselburgh',
      seasonYear: 2027,
    });
    // Sown this late, it stands into the next spring.
    expect(seasonOf('bandit', '08').seasonYear).toBe(2028);
  });

  it('says when the variety is best started, or which ones to look for', () => {
    const autumn = { methodId: 'autumn-direct-sow' } as const;
    const of = (varietyId: string) => answer('broad-bean', { varietyId });
    expect(of('aquadulce-claudia')).toMatchObject({
      hint: 'Best sown in November. You can also sow it from February to March.',
      outlook: { method: { id: 'direct-sow' }, seasonYear: 2027 },
      caution: null,
    });
    expect(answer('pea', autumn).hint).toBe(
      'Choose a variety that suits this, such as Meteor or Douce Provence.',
    );
    expect(answer('pea', {}).hint).toBeNull();
    // Nobody knows about one that somebody typed.
    const typed = item({ varietyName: 'Grandad’s' });
    expect(answer('pea', autumn, typed).hint).toBeNull();
    expect(answer('broad-bean', { varietyId: 'witkiem-manita', ...autumn }).caution).toMatchObject({
      title: 'Not how Witkiem Manita is usually grown',
    });
  });

  it('stores nothing for what is left as it is', () => {
    expect(answer('leek', {}).fields).toEqual({ seasonYear: 2027 });
  });

  it('stores what was chosen, and the season that it is for', () => {
    const { fields, problem, caution } = answer('garlic', {
      when: 'month',
      month: 10,
      amount: 'little',
      varietyId: crop('garlic').varieties[0]?.id ?? '',
    });
    expect(fields).toMatchObject({
      // Garlic that goes in next October is for the year after.
      seasonYear: 2028,
      start: { from: '2027-10-01', to: '2027-10-31' },
      amount: 'little',
      varietyId: crop('garlic').varieties[0]?.id,
      varietyName: crop('garlic').varieties[0]?.name,
    });
    expect(problem).toBeUndefined();
    expect(caution).toBeNull();
  });

  it('goes back to the next season with the best time', () => {
    const put = item({ seasonYear: 2028, start: { from: '2027-10-01', to: '2027-10-31' } });
    expect(answer('garlic', { when: 'best' }, put).fields).toEqual({ seasonYear: 2027 });
    // One that was for 2028 from the start stays there.
    expect(answer('garlic', {}, item({ seasonYear: 2028 })).fields.seasonYear).toBe(2028);
  });

  it('keeps a name that the library does not know', () => {
    const typed = item({ varietyName: 'Grandad’s' });
    expect(answer('leek', {}, typed).fields.varietyName).toBe('Grandad’s');
    expect(answer('leek', { varietyId: '' }, typed).fields.varietyName).toBeUndefined();
  });

  it('keeps the packet for as long as the crop can come from it', () => {
    const packetFor = (id: string, over: Partial<Draft>, from: Partial<Item>) =>
      answer(id, over, item({ seedPacketId: 'packet', ...from })).fields.seedPacketId;
    const named = { varietyId: 'musselburgh', varietyName: 'Musselburgh' };
    expect(packetFor('leek', { when: 'month', month: 4 }, named)).toBe('packet');
    expect(packetFor('leek', { methodId: 'indoor-sow' }, named)).toBe('packet');
    expect(packetFor('leek', { varietyId: '' }, named)).toBeUndefined();
    expect(packetFor('leek', { varietyId: 'oarsman' }, named)).toBeUndefined();
    expect(packetFor('leek', { methodId: 'plants' }, named)).toBeUndefined();
    // The packet is all that says whether these onions are from seed.
    const seed = { methodId: 'indoor-sow', varietyName: 'Grandad’s' } as const;
    expect(packetFor('onion', { amount: 'lots' }, seed)).toBe('packet');
    expect(packetFor('onion', { methodId: '' }, seed)).toBeUndefined();
    expect(packetFor('onion', { methodId: 'sets' }, seed)).toBeUndefined();
  });

  it('refuses a day that has gone by, and none at all', () => {
    expect(answer('leek', { when: 'day', day: '2026-12-23' }).problem).toBe(
      'That day has gone by.',
    );
    expect(answer('leek', { when: 'day', day: '' }).problem).toBe('Pick a day.');
    expect(answer('leek', { when: 'day', day: '2026-12-24' }).problem).toBeUndefined();
    // It is not what counts.
    expect(answer('leek', { when: 'best', day: '' }).problem).toBeUndefined();
  });

  it('keeps a time that does not suit the crop, and says so', () => {
    const { fields, caution } = answer('courgette', { when: 'month', month: 9 });
    expect(fields.start).toEqual({ from: '2027-09-01', to: '2027-09-30' });
    expect(caution).toMatchObject({ title: 'That is late to start' });
    expect(answer('courgette', { when: 'month', month: 4 }).caution).toBeNull();
  });
});

it('says which season’s list it is on', () => {
  expect(listedWords('Leeks', true, 2027)).toBe('Leeks are on your grow list for 2027');
  expect(listedWords('Garlic', false, 2028)).toBe('Garlic is on your grow list for 2028');
});

describe('a further lot of a crop', () => {
  const start = (id: string, ...others: string[]) =>
    anotherLot(
      crop(id),
      others.map((from) => ({ from, to: from })),
      now,
    );

  it('begins with the other season of a crop that has two', () => {
    // Beans from autumn are in the ground, so the others are for spring, and the other way round.
    expect(start('broad-bean', '2026-11-05')).toMatchObject({ seasonYear: 2027 });
    expect(start('broad-bean', '2026-11-05').start?.from).toMatch(/^2027-0[1-4]-01$/);
    const autumn = start('broad-bean', '2027-03-01');
    expect(autumn.start?.from).toMatch(/^2027-1[0-2]-01$/);
    expect(autumn.seasonYear).toBe(2028);
  });

  it('is well away from each of the others', () => {
    const { start: next } = start('lettuce-loose-leaf', '2027-03-10');
    expect(next?.from).toBe('2027-05-01');
  });

  it('is at the best time again for a crop with one season', () => {
    expect(start('potato-maincrop', '2027-04-10')).toEqual({ seasonYear: 2027 });
  });
});
