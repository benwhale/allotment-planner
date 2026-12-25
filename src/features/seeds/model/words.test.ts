import { describe, expect, it } from 'vitest';
import type { ReplaceLine, Wish } from '@/domain/seeds';
import type { SeedPacket } from '@/domain/types';
import { aPacket, cropOf, judged, meta } from './test-packets';
import {
  amountsAfter,
  heldWords,
  listText,
  orderWords,
  packetTitle,
  planWords,
  wantedTitle,
} from './words';

describe('a packet in the list', () => {
  it('is named by its crop and its variety, when it has one', () => {
    expect(packetTitle(cropOf('leek'), { varietyName: 'Musselburgh' })).toBe('Leek ‘Musselburgh’');
    expect(packetTitle(cropOf('leek'), { varietyName: '' })).toBe('Leek');
  });
});

describe('what the plan has for it', () => {
  const beds = [{ id: 'bed-4', name: 'Bed 4' }];
  const wish = (over: object) => ({ start: '2027-03-12', ...over }) as unknown as Wish;
  const inBed = wish({ planting: { bedId: 'bed-4' } });

  const words = (inPlan: Wish[], underWay: Wish[] = []) => planWords({ inPlan, underWay }, beds);

  it('names the bed and about when', () => {
    expect(words([])).toBe('Not in your plan yet.');
    expect(words([inBed])).toBe('In your plan: Bed 4, mid Mar.');
    expect(words([inBed, inBed])).toBe('In your plan: Bed 4, mid Mar, and once more.');
    expect(words([inBed, inBed, inBed])).toBe('In your plan: Bed 4, mid Mar, and 2 times more.');
  });

  it('says when it has no bed yet', () => {
    expect(words([wish({ item: meta() })])).toBe('In your plan: no bed yet, mid Mar.');
  });

  it('says what has been sown, unless more of it waits', () => {
    const done = (actual: object) => wish({ planting: { bedId: 'bed-4', actual } });
    // Sown on one day and planted out on another: it is the first that took the seed.
    const sown = done({ plantOut: '2027-04-20', sowIndoors: '2027-03-12' });
    expect(words([], [sown])).toBe('In your plan: Bed 4, sown 12 Mar.');
    expect(words([], [done({ plantOut: '2027-03-14' }), sown])).toBe(
      'In your plan: Bed 4, planted 14 Mar, and once more.',
    );
    expect(words([], [done({ firstHarvest: '2027-06-14' })])).toBe(
      'In your plan: Bed 4, growing already.',
    );
    expect(words([inBed], [sown])).toBe('In your plan: Bed 4, mid Mar.');
  });
});

describe('the question after a sowing', () => {
  const held = (cropId: string, over: Partial<SeedPacket>, left?: number) =>
    heldWords({ packet: judged(aPacket(cropId, over)), plantings: [], left });

  it('names the packet and what was in it', () => {
    const musselburgh = { varietyId: 'musselburgh', varietyName: 'Musselburgh', packedYear: 2026 };
    expect(held('leek', musselburgh)).toBe(
      'Leek seed ‘Musselburgh’ from 2026. It was full before.',
    );
    expect(held('leek', { ...musselburgh, amount: 'some' })).toBe(
      'Leek seed ‘Musselburgh’ from 2026. Some of it was left before.',
    );
    expect(held('leek', {})).toBe('Leek seed. It was full before.');
  });

  it('says what a count comes to', () => {
    const sets = { unit: 'sets', packedYear: 2027, count: 50 } as const;
    expect(held('onion', sets, 26)).toBe(
      'Onion sets for 2027. There were 50 before, so about 26 should be left.',
    );
    expect(held('onion', sets, 0)).toBe(
      'Onion sets for 2027. There were 50 before, so none should be left.',
    );
    expect(held('phacelia', { unit: 'g', count: 20 }, 20)).toBe(
      'Phacelia seed. There were 20 g before.',
    );
  });

  it('has no answer that is more than there was', () => {
    const labels = (amount?: SeedPacket['amount']) =>
      amountsAfter({ amount }).map(({ label }) => label);
    expect(labels()).toEqual(['Most', 'Some', 'Empty']);
    expect(labels('full')).toEqual(['Most', 'Some', 'Empty']);
    expect(labels('most')).toEqual(['Most', 'Some', 'Empty']);
    expect(labels('some')).toEqual(['Some', 'Empty']);
  });
});

describe('the shopping list', () => {
  const line = (cropId: string, over: Partial<ReplaceLine> = {}): ReplaceLine => ({
    crop: cropOf(cropId),
    stock: 'seeds',
    variety: '',
    varietyName: '',
    why: 'missing',
    reasons: [],
    wishes: [],
    seasonYear: 2027,
    ...over,
  });

  it('says what to ask for', () => {
    expect(wantedTitle(line('leek', { varietyName: 'Musselburgh' }))).toBe(
      'Leek seed ‘Musselburgh’',
    );
    expect(wantedTitle(line('onion', { stock: 'sets', varietyName: 'Sturon' }))).toBe(
      'Onion sets ‘Sturon’',
    );
    expect(wantedTitle(line('potato-first-early', { stock: 'tubers' }))).toBe(
      'Seed potatoes, first early',
    );
    expect(wantedTitle(line('tomato'))).toBe('Tomato seed, outdoor');
  });

  it('is copied as plain text, one line for each, with what needs a test at the end', () => {
    const lines = [
      line('carrot', { varietyName: 'Nantes 2', why: 'old', state: 'test-first' }),
      line('leek', { varietyName: 'Musselburgh', why: 'used-up', state: 'replace' }),
      line('onion', { stock: 'sets', varietyName: 'Sturon', need: 50 }),
    ];
    expect(listText(lines)).toBe(
      [
        'Leek seed ‘Musselburgh’',
        'Onion sets ‘Sturon’, at least 50',
        'Carrot seed ‘Nantes 2’, if a test fails',
      ].join('\n'),
    );
  });

  it('is named on Today by its first few crops', () => {
    const crops = ['leek', 'carrot', 'leek', 'parsnip'].map((id) => line(id));
    expect(orderWords(crops)).toBe('You may need new seed for leeks, carrots and parsnips.');
    const five = ['leek', 'carrot', 'parsnip', 'radish', 'broad-bean'].map((id) => line(id));
    expect(orderWords(five)).toBe(
      'You may need new seed for leeks, carrots, parsnips, radishes and broad beans.',
    );
    const six = [...five, line('garlic')];
    expect(orderWords(six)).toBe(
      'You may need new seed for leeks, carrots, parsnips, radishes and 2 more crops.',
    );
  });
});
