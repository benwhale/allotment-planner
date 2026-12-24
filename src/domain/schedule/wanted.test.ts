import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { addDays } from '../dates';
import type { Crop, CropMethod, ISODate } from '../types';
import { startWindow } from './resolve';
import { frost, garlic, leek } from './test-crops';
import {
  daysFor,
  isWholeMonth,
  methodFor,
  monthAhead,
  offSeason,
  offSeasonWords,
  usualMonths,
  wantedWords,
} from './wanted';

const library = (id: string) => builtInCatalogue.crop(id) as Crop;
/** It has two ways of growing with a time of their own. */
const sweetcorn = library('sweetcorn');
const [indoors] = sweetcorn.methods.filter(({ id }) => id === 'indoor-sow') as [CropMethod];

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
  it('goes by the days that are left of a month', () => {
    // It is sown indoors in most of May, and at the end of it where it is to grow.
    expect(methodId(sweetcorn, '2027-05-28', '2027-05-31')).toBe('direct-sow');
  });

  it('is the one that is usually started then', () => {
    expect(methodId(sweetcorn, '2027-04-01', '2027-04-30')).toBe('indoor-sow');
    expect(methodId(sweetcorn, '2027-06-08')).toBe('direct-sow');
    expect(methodId(garlic, '2027-10-01', '2027-10-31')).toMatch(/^autumn/);
    expect(methodId(garlic, '2027-02-20')).not.toMatch(/^autumn/);
  });

  it('stays the usual one while two weeks of the month are right for it', () => {
    // Leeks start in a seedbed. That is from early March, and indoors it could be all of the month.
    expect(methodId(library('leek'), '2027-03-01', '2027-03-31')).toBe('direct-sow');
    // Beetroot goes in the ground from late March, so most of the month is for sowing indoors.
    expect(methodId(library('beetroot'), '2027-03-01', '2027-03-31')).toBe('indoor-sow');
    expect(methodId(library('beetroot'), '2027-04-01', '2027-04-30')).toBe('direct-sow');
  });

  it('is the nearest one when nothing is started then', () => {
    expect(methodId(garlic, '2027-08-20')).toMatch(/^autumn/);
  });
});

describe('a time outside the season', () => {
  const library = (id: string) => builtInCatalogue.crop(id) as Crop;
  const timing = (crop: Crop, start: { from: ISODate; to: ISODate }, method?: CropMethod) =>
    offSeason({ crop, variety: undefined, method }, start, frost);
  const wordsFor = (crop: Crop, date: ISODate, method?: CropMethod) => {
    const off = timing(crop, daysFor(day(date), date), method);
    return off && offSeasonWords(off, crop, '2026-12-24');
  };

  it('is early or late, and says when the next good chance is', () => {
    expect(timing(leek, monthAhead(9, '2027-01-01'))).toMatchObject({ isEarly: false });
    expect(timing(leek, monthAhead(9, '2027-01-01'))?.next.from.slice(0, 4)).toBe('2028');
    expect(wordsFor(sweetcorn, '2027-02-10')).toEqual({
      title: 'That is early to start',
      detail: 'The next good chance is to sow indoors from mid Apr.',
    });
  });

  it('names the next chance in any way of growing, unless one was chosen', () => {
    // Too late for the autumn, but nobody has to wait for the next one.
    const broadBean = library('broad-bean');
    expect(wordsFor(broadBean, '2026-12-24')).toEqual({
      title: 'That is late to start',
      detail: 'The next good chance is to sow indoors from mid Feb.',
    });
    expect(wordsFor(library('garlic'), '2026-12-24')?.detail).toMatch(/plant from early Feb/);
    const autumn = broadBean.methods.find(({ id }) => id === 'autumn-direct-sow');
    expect(autumn).toBeDefined();
    expect(wordsFor(broadBean, '2026-12-24', autumn)?.detail).toMatch(/sow outdoors from .* Oct/);
  });

  it('is not one that is a few days out, or a month that is partly right', () => {
    const { from } = startWindow(
      { crop: sweetcorn, variety: undefined, method: indoors },
      frost,
      2027,
    );
    const ahead = (days: number) => timing(sweetcorn, day(addDays(from, -days)), indoors);
    expect(ahead(0)).toBeNull();
    expect(ahead(10)).toBeNull();
    expect(ahead(11)).toMatchObject({ isEarly: true });
    // Leeks are sown outdoors from about the end of March.
    const season = [1, 2, 3, 4].map((m) => timing(leek, monthAhead(m, '2027-01-01')));
    expect(season.at(-1)).toBeNull();
  });
});

it('marks the months in which a crop is usually started, in any way or in one', () => {
  const months = (method?: CropMethod) =>
    usualMonths({ crop: sweetcorn, variety: undefined, method }, frost, '2026-12-24');
  expect(months()).toEqual([4, 5, 6]);
  expect(months(indoors)).toEqual([4, 5]);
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
