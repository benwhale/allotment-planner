import { describe, expect, it } from 'vitest';
import type { ReplaceLine, Wish } from '@/domain/seeds';
import type { New, SeedPacket } from '@/domain/types';
import { aPacket, cropOf, DECEMBER, judged, meta } from './test-packets';
import {
  countWord,
  listText,
  orderWords,
  packetTitle,
  packetWords,
  planWords,
  stateWords,
  wantedTitle,
  whyWords,
} from './words';

const wordsFor = (cropId: string, over: Partial<New<SeedPacket>>) =>
  packetWords(aPacket(cropId, over), cropOf(cropId));

describe('a packet in the list', () => {
  it('is named by its crop and its variety, when it has one', () => {
    expect(packetTitle(cropOf('leek'), { varietyName: 'Musselburgh' })).toBe('Leek ‘Musselburgh’');
    expect(packetTitle(cropOf('leek'), { varietyName: '' })).toBe('Leek');
  });

  it('has its year and how much is left', () => {
    expect(wordsFor('carrot', { packedYear: 2024, amount: 'some' })).toBe('2024, some left');
    expect(wordsFor('carrot', { packedYear: 2026, amount: 'full' })).toBe('2026, full');
    expect(wordsFor('carrot', { packedYear: 2026 })).toBe('2026');
    expect(wordsFor('carrot', { amount: 'most' })).toBe('No year on it, most of it left');
  });

  it('gives a number that was counted before a word', () => {
    const counted = { packedYear: 2026, amount: 'most', count: 40 } as const;
    expect(wordsFor('leek', { ...counted, unit: 'seeds' })).toBe('2026, 40 seeds left');
    expect(wordsFor('leek', { ...counted, count: 1, unit: 'seeds' })).toBe('2026, 1 seed left');
    expect(wordsFor('phacelia', { ...counted, unit: 'g' })).toBe('2026, 40 g left');
  });

  it('counts what is in it, or weighs it', () => {
    expect(countWord('seeds')).toBe('seeds');
    expect(countWord('sets', { unit: 'sets' })).toBe('sets');
    expect(countWord('seeds', { unit: 'g' })).toBe('grams');
  });

  it('says for which season sets, tubers, cloves and plants are', () => {
    const sets = { unit: 'sets', packedYear: 2027, amount: 'full' } as const;
    expect(wordsFor('onion', sets)).toBe('Sets for 2027, full');
    expect(wordsFor('potato-maincrop', { packedYear: 2026 })).toBe('Tubers for 2026');
    expect(wordsFor('garlic', { amount: 'full' })).toBe('Cloves, no year on them, full');
  });

  it('is used up in each of the ways to say so', () => {
    for (const used of [{ amount: 'empty' as const }, { count: 0 }, { finishedOn: DECEMBER }]) {
      expect(wordsFor('leek', { packedYear: 2025, unit: 'seeds', ...used })).toBe('2025, used up');
    }
  });
});

describe('how good it is', () => {
  it('names the year when the next sowing is in another one', () => {
    const leek = aPacket('leek', { packedYear: 2026 });
    expect(stateWords(judged(leek), DECEMBER)).toBe('Use in 2027');
    const inMarch = judged(leek, { today: '2027-03-01' });
    expect(stateWords(inMarch, '2027-03-01')).toBe('Use this year');
  });

  it('gives its reasons with the name of what is in the packet', () => {
    const { reasons } = judged(aPacket('potato-maincrop', { packedYear: 2026 }));
    expect(whyWords(reasons, { crops: cropOf, today: DECEMBER })).toBe(
      'Seed potatoes do not keep until the next planting season.',
    );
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
    const sown = wish({ ...inBed, stock: 'seeds' });
    expect(words([], [sown])).toBe('In your plan: Bed 4, sown 12 Mar.');
    expect(words([], [wish({ ...inBed, stock: 'sets' }), sown])).toBe(
      'In your plan: Bed 4, planted 12 Mar, and once more.',
    );
    expect(words([inBed], [sown])).toBe('In your plan: Bed 4, mid Mar.');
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
