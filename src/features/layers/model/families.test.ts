import { describe, expect, it } from 'vitest';
import type { Amendment, Planting } from '@/domain/types';
import { testAmendment, testCrops, testPlanting } from '@/test/growing';
import { type Families, familiesOn, familyWords, lettersOf, namesOf, presentIn } from './families';

/** In the ground from one day to another, or for good. It is stored with the year of its harvest. */
const grew = (cropId: string, from: string, to?: string) =>
  testPlanting('Bed 1', cropId, Number((to ?? from).slice(0, 4)), {
    actual: { plantOut: from, ...(to && { clear: to }) },
  });
const on = (date: string, ...plantings: Planting[]) =>
  familiesOn('Bed 1', { plantings, crops: testCrops }, date);

describe('the families of a bed', () => {
  const beans = grew('broad-bean', '2025-03-10', '2025-08-01');
  const onions = grew('onion', '2026-03-20', '2026-08-10');
  const carrots = grew('carrot', '2026-04-10', '2026-09-20');

  it('are those of the season, each once, and those of the season before', () => {
    const leeks = grew('leek', '2026-07-01', '2026-12-01');
    expect(on('2026-06-15', carrots, onions, leeks, beans)).toEqual({
      season: 2026,
      now: ['allium', 'umbellifer'],
      before: ['legume'],
    });
    // The whole season counts, also after it has all come out.
    expect(on('2026-12-25', beans, onions).now).toEqual(['allium']);
    expect(on('2027-01-01', beans, onions)).toEqual({ season: 2027, now: [], before: ['allium'] });
  });

  it('go on to the next season with a crop that went in for it', () => {
    const garlic = grew('garlic', '2026-10-20', '2027-07-01');
    expect(on('2026-10-19', beans, carrots, garlic)).toMatchObject({ season: 2026 });
    expect(on('2026-10-20', beans, carrots, garlic)).toEqual({
      season: 2027,
      now: ['allium'],
      before: ['umbellifer'],
    });
  });

  it('take in what still stands from the season before, and count it once', () => {
    const broccoli = grew('purple-sprouting-broccoli', '2025-06-25', '2026-05-01');
    expect(on('2025-12-01', beans, broccoli)).toMatchObject({ now: ['legume', 'brassica'] });
    expect(on('2026-04-01', beans, broccoli, carrots)).toEqual({
      season: 2026,
      now: ['brassica', 'umbellifer'],
      before: ['legume'],
    });
    expect(on('2026-06-01', beans, broccoli, carrots)).toEqual({
      season: 2026,
      now: ['umbellifer'],
      before: ['legume', 'brassica'],
    });
  });

  it('are the same year after year where a crop stays', () => {
    const crowns = grew('rhubarb', '2023-11-15');
    expect(on('2026-06-15', crowns)).toEqual({ season: 2026, now: ['perennial'], before: [] });
    expect(on('2027-12-25', crowns)).toEqual({ season: 2027, now: ['perennial'], before: [] });
  });

  it('come from the ledger too, for a green manure, until it is dug in or a year has gone by', () => {
    const sown = testAmendment('Bed 1', 'green-manure-sown', '2025-09-10');
    const green = (date: string, ...amendments: Amendment[]) => {
      const ctx = { plantings: [], crops: testCrops, amendments: [sown, ...amendments] };
      const { now, before } = familiesOn('Bed 1', ctx, date);
      return [now, before];
    };
    const [there, over, forgotten] = [
      [['green-manure'], []],
      [[], ['green-manure']],
      [[], []],
    ];
    expect(green('2025-12-01')).toEqual(there);
    expect(green('2026-02-01')).toEqual(there);
    expect(green('2026-09-10')).toEqual(over);
    expect(green('2028-06-15')).toEqual(forgotten);
    const dugIn = testAmendment('Bed 1', 'green-manure-dug-in', '2026-03-10');
    expect(green('2026-03-09', dugIn)).toEqual(there);
    expect(green('2026-03-10', dugIn)).toEqual(over);
  });

  it('go with their season when nobody has said or planned when a crop is over', () => {
    const forgotten = testPlanting('Bed 1', 'leek', 2026, { actual: { plantOut: '2026-06-25' } });
    expect(on('2026-12-25', forgotten).now).toEqual(['allium']);
    expect(on('2027-06-15', forgotten)).toEqual({ season: 2027, now: [], before: ['allium'] });
  });
});

describe('the words for them', () => {
  const beds: Families[] = [
    { season: 2026, now: ['umbellifer', 'allium'], before: ['legume'] },
    { season: 2027, now: ['allium'], before: [] },
    { season: 2026, now: [], before: ['solanaceae'] },
    { season: 2026, now: [], before: [] },
  ];

  it('name each family once in the key, in the same order every time', () => {
    expect(presentIn(beds.map(({ now }) => now))).toEqual(['allium', 'umbellifer']);
  });

  it('are names, or letters where there is little room', () => {
    expect(namesOf(['allium', 'umbellifer'])).toBe('Alliums, Carrot family');
    expect(lettersOf(['allium', 'umbellifer'])).toBe('A R');
  });

  it('say which season each was in', () => {
    expect(beds.map(familyWords)).toEqual([
      'Carrot family, Alliums in 2026. Legumes in 2025',
      'Alliums in 2027',
      'Potato family in 2025',
      'Nothing written down',
    ]);
  });
});
