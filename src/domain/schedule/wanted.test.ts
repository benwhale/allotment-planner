import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import type { Crop, ISODate } from '../types';
import { frost, garlic, leek } from './test-crops';
import {
  daysFor,
  isWholeMonth,
  methodFor,
  monthAhead,
  offSeason,
  offSeasonWords,
  wantedWords,
} from './wanted';

/** It has two ways of growing with a time of their own. */
const sweetcorn = builtInCatalogue.crop('sweetcorn') as Crop;

const day = (date: ISODate) => ({ from: date, to: date });
const methodId = (crop: Crop, from: ISODate, to = from) =>
  methodFor({ crop, variety: undefined }, { from, to }, frost).id;

describe('a month', () => {
  it('is the next one of that name, or the one that has begun', () => {
    expect(monthAhead(3, '2026-12-24')).toEqual({ from: '2027-03-01', to: '2027-03-31' });
    expect(monthAhead(12, '2026-12-24')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthAhead(11, '2026-12-24')).toEqual({ from: '2027-11-01', to: '2027-11-30' });
    expect(monthAhead(2, '2028-01-31')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('is known by its name, and other days are not', () => {
    for (let month = 1; month <= 12; month++) {
      expect(isWholeMonth(monthAhead(month, '2026-12-24')), `${month}`).toBe(true);
    }
    expect(isWholeMonth(day('2027-03-01'))).toBe(false);
    expect(isWholeMonth({ from: '2027-03-01', to: '2027-04-30' })).toBe(false);
    expect(isWholeMonth({ from: '2027-03-02', to: '2027-03-31' })).toBe(false);
  });

  it('is what is left of it once it has begun', () => {
    const april = monthAhead(4, '2027-04-12');
    expect(daysFor(april, '2027-02-01')).toEqual(april);
    expect(daysFor(april, '2027-04-12')).toEqual({ from: '2027-04-12', to: '2027-04-30' });
  });
});

it('nobody sows to the day, so a day opens a week', () => {
  expect(daysFor(day('2027-03-14'), '2027-02-01')).toEqual({
    from: '2027-03-14',
    to: '2027-03-20',
  });
});

describe('the way of growing for a time', () => {
  it('is the one that is usually started then', () => {
    expect(methodId(sweetcorn, '2027-04-01', '2027-04-30')).toBe('indoor-sow');
    expect(methodId(sweetcorn, '2027-06-08')).toBe('direct-sow');
    expect(methodId(garlic, '2027-10-01', '2027-10-31')).toMatch(/^autumn/);
    expect(methodId(garlic, '2027-02-20')).not.toMatch(/^autumn/);
  });

  it('is the nearest one when nothing is started then', () => {
    expect(methodId(garlic, '2027-08-20')).toMatch(/^autumn/);
  });
});

describe('a time outside the season', () => {
  const timing = (crop: Crop, start: { from: ISODate; to: ISODate }) => {
    const method = methodFor({ crop, variety: undefined }, start, frost);
    return offSeason({ crop, variety: undefined, method }, start, frost);
  };

  it('is early or late, and says when the next good time is', () => {
    expect(timing(leek, monthAhead(9, '2027-01-01'))).toMatchObject({ isEarly: false });
    expect(timing(leek, monthAhead(9, '2027-01-01'))?.next.from.slice(0, 4)).toBe('2028');
    const early = timing(sweetcorn, day('2027-02-10'));
    expect(early).toMatchObject({ isEarly: true });
    if (!early) throw new Error('February is too soon');
    expect(offSeasonWords(early, '2026-12-24')).toEqual({
      title: 'That is early to start',
      detail: 'The next good time here is from mid Apr.',
    });
  });

  it('is not one that only begins a little too soon, or a month that is partly right', () => {
    const start = { crop: leek, variety: undefined };
    const method = methodFor(start, day('2027-03-20'), frost);
    expect(offSeason({ ...start, method }, day('2027-03-20'), frost)).toBeNull();
    // Leeks are sown outdoors from about the end of March.
    const season = [1, 2, 3, 4].map((m) => timing(leek, monthAhead(m, '2027-01-01')));
    expect(season.at(-1)).toBeNull();
  });
});

it('says when in as few words as the owner did', () => {
  const [method] = garlic.methods;
  if (!method) throw new Error('garlic has no method');
  const words = (start: { from: ISODate; to: ISODate }, today = '2026-12-24') =>
    wantedWords(garlic, method, start, today);
  expect(words(monthAhead(2, '2026-12-24'))).toBe('Plant in February');
  expect(words(day('2027-03-14'))).toBe('Plant on Sun 14 Mar');
  expect(words({ from: '2027-03-14', to: '2027-03-20' })).toBe('Plant from 14 to 20 Mar');
  expect(words(monthAhead(12, '2027-01-02'), '2027-01-02')).toBe('Plant in December 2027');
});
