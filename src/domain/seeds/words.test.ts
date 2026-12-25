import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import type { SeedPacket } from '../types';
import { countWord, packetWords, stateWords, whyWords } from './words';

const DECEMBER = '2026-12-24';

function wordsFor(cropId: string, over: Partial<SeedPacket>): string {
  const crop = builtInCrops.find(({ id }) => id === cropId);
  if (!crop) throw new Error(`No crop "${cropId}"`);
  const row = { id: 'packet', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
  return packetWords({ ...row, cropId, varietyName: '', ...over }, crop);
}

describe('a packet in words', () => {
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

describe('its state in words', () => {
  it('comes with its reasons, which name what is in the packet', () => {
    const crops = (id: string) => builtInCrops.find((crop) => crop.id === id);
    const season = { kind: 'seed-season', cropId: 'potato-maincrop', unit: 'tubers' } as const;
    expect(whyWords([{ ...season, over: true }], { crops, today: DECEMBER })).toBe(
      'Seed potatoes do not keep until the next planting season.',
    );
  });

  it('names the year when the next sowing is in another one', () => {
    const inMarch = { state: 'use-this-year', nextUse: '2027-03-12' } as const;
    expect(stateWords(inMarch, DECEMBER)).toBe('Use in 2027');
    expect(stateWords(inMarch, '2027-03-01')).toBe('Use this year');
  });

  it('has a word or two for each of the others', () => {
    const words = (['good', 'test-first', 'replace'] as const).map((state) =>
      stateWords({ state, nextUse: '2027-03-12' }, DECEMBER),
    );
    expect(words).toEqual(['Good', 'Test first', 'Replace']);
  });
});
