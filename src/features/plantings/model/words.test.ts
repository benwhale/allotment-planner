import { describe, expect, it } from 'vitest';
import {
  firstEarlyPotato,
  garlic,
  leek,
  lettuce,
  parsnip,
  phacelia,
  rhubarb,
  tomato,
} from '@/domain/schedule/test-crops';
import { fitPlants } from '@/domain/spacing';
import type { Crop, Planting, Shape } from '@/domain/types';
import { aGrown } from './test-grown';
import {
  aboutWords,
  cropLabel,
  dayWords,
  fitWords,
  listOf,
  nounsOf,
  peekWords,
  statusWords,
  windowWords,
} from './words';

const says = (today: string, crop: Crop, over: Partial<Planting> = {}) =>
  statusWords(aGrown(today, crop, over), today);

describe('how a planting is doing', () => {
  it('says what to do first, and when', () => {
    const plan = { sowIndoors: { from: '2027-02-13', to: '2027-02-27' } };
    expect(says('2027-01-05', leek, { plan })).toBe('Sow indoors 13 to 27 Feb.');
    expect(says('2027-02-14', leek, { plan })).toBe('Sow indoors now, until Sat 27 Feb.');
    expect(says('2027-03-02', leek, { plan })).toBe(
      'Sow indoors soon. It was planned for 13 to 27 Feb.',
    );
  });

  it('says so when the season has gone by', () => {
    const plan = { sowIndoors: { from: '2027-02-13', to: '2027-02-27' } };
    expect(says('2027-08-02', leek, { plan })).toBe('It was not started in time for this season.');
  });

  it('follows young plants until they are out', () => {
    const actual = { sowIndoors: '2027-03-20' };
    expect(says('2027-04-02', tomato, { actual })).toBe(
      'Sown indoors Sat 20 Mar. Plant out from about late May.',
    );
    const hardening = { ...actual, hardenOff: '2027-05-10' };
    expect(says('2027-05-12', tomato, { actual: hardening })).toMatch(
      /^Began hardening off Mon 10 May\. Plant out from \w{3} 2\d May\.$/,
    );
    expect(says('2027-05-29', tomato, { actual: hardening })).toMatch(
      /^Began hardening off Mon 10 May\. Ready to plant out, until /,
    );
  });

  it('gives harvests as estimates', () => {
    const actual = { sowDirect: '2027-03-20' };
    expect(says('2027-04-02', parsnip, { actual })).toMatch(
      /^Sown outdoors Sat 20 Mar\. Ready to lift from about (early|mid|late) (Aug|Sep)\.$/,
    );
    expect(says('2027-11-02', parsnip, { actual })).toBe(
      'Sown outdoors Sat 20 Mar. Should be ready to lift by now.',
    );
  });

  it('says how much longer there is to pick', () => {
    const actual = { sowIndoors: '2027-03-20', plantOut: '2027-05-29', firstHarvest: '2027-08-02' };
    expect(says('2027-08-10', tomato, { actual })).toMatch(
      /^Picking since Mon 2 Aug\. Expect more until about \w+ Oct\.$/,
    );
    const potatoes = { plantOut: '2027-03-25', firstHarvest: '2027-06-20' };
    expect(says('2027-06-21', firstEarlyPotato, { actual: potatoes })).toMatch(
      /^Lifting since Sun 20 Jun\. Lift the rest by about (early|mid) Jul\.$/,
    );
  });

  it('knows the seasons of what crops every year', () => {
    const actual = { plantOut: '2024-03-20' };
    expect(says('2026-12-24', rhubarb, { actual, plan: {} })).toMatch(
      /^Planted Mar 2024\. Start pulling from about \w+ \w{3}\.$/,
    );
    expect(says('2027-05-10', rhubarb, { actual, plan: {} })).toMatch(
      /^Planted Mar 2024\. In season, until about /,
    );
  });

  it('digs in a green manure', () => {
    expect(says('2027-05-10', phacelia, { actual: { sowDirect: '2027-04-20' } })).toMatch(
      /^Sown outdoors Tue 20 Apr\. Dig in from about /,
    );
  });

  it('says when it went', () => {
    const actual = { plantOut: '2026-02-20', clear: '2026-08-02' };
    expect(says('2026-09-01', garlic, { actual })).toBe('Cleared Sun 2 Aug.');
    expect(says('2027-08-01', garlic, { actual })).toBe('Cleared Aug 2026.');
    expect(says('2026-09-01', garlic, { failed: true })).toBe('It failed.');
  });
});

describe('a bed in one line', () => {
  const today = '2027-06-10';
  const out = { actual: { plantOut: '2027-06-02' } };
  const inBed = (crop: Crop) => aGrown(today, crop, out);

  it('says what is growing and what comes next', () => {
    const garlics = aGrown(today, garlic, {
      plan: { plantOut: { from: '2027-10-08', to: '2027-10-22' } },
    });
    expect(peekWords({ now: [inBed(leek)], next: [garlics] })).toBe(
      'Growing leeks. Garlic comes next, in October.',
    );
    expect(peekWords({ now: [], next: [aGrown('2027-01-05', leek)] })).toMatch(
      /^Nothing growing\. Leeks come next, in (May|June)\.$/,
    );
    expect(peekWords({ now: [], next: [] })).toBe('Nothing growing.');
  });

  it('names a few crops and counts the rest', () => {
    const many = [leek, tomato, garlic, rhubarb, firstEarlyPotato].map(inBed);
    expect(peekWords({ now: many.slice(0, 4), next: [] })).toBe(
      'Growing leeks, outdoor tomatoes, garlic and rhubarb.',
    );
    expect(peekWords({ now: many, next: [] })).toBe(
      'Growing leeks, outdoor tomatoes, garlic and 2 more.',
    );
  });
});

describe('dates', () => {
  it('have a year when they are far from today', () => {
    expect(dayWords('2027-05-14', '2027-01-05')).toBe('Fri 14 May');
    expect(dayWords('2025-05-14', '2027-01-05')).toBe('May 2025');
    expect(aboutWords('2027-05-14', '2027-01-05')).toBe('mid May');
    expect(aboutWords('2028-05-14', '2027-01-05')).toBe('mid May 2028');
  });

  it('are exact for jobs and rough for harvests', () => {
    const when = { from: '2027-07-13', to: '2027-08-27' };
    expect(windowWords('plantOut', when, '2027-01-05')).toBe('13 Jul to 27 Aug');
    expect(windowWords('firstHarvest', when, '2027-01-05')).toBe('mid Jul to late Aug');
    expect(windowWords('sowDirect', { from: '2028-03-01', to: '2028-03-14' }, '2027-01-05')).toBe(
      '1 to 14 Mar 2028',
    );
  });
});

describe('how the plants are set out', () => {
  const bed: Shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 };
  const words = (crop: Crop, layout: Parameters<typeof fitPlants>[2], region = bed) =>
    fitWords(fitPlants(region, crop.spacing, layout), 'm');

  it('is counted in rows', () => {
    expect(words(leek, 'rows')).toBe('4 rows of 20, 15 cm apart with 30 cm between the rows');
    expect(words(tomato, 'rows', { ...bed, h: 80 })).toBe('One row of 6, 50 cm apart');
  });

  it('is the same each way in a block', () => {
    expect(words(lettuce, 'block')).toMatch(/^\d+ rows of (up to )?\d+, 30 cm apart each way$/);
  });

  it('does not count what is scattered', () => {
    expect(words(phacelia, 'broadcast')).toBe('Scattered over the ground and raked in');
  });

  it('says when there is one', () => {
    expect(words(rhubarb, 'single')).toBe('One, in the middle');
  });

  it('uses inches for a plot in feet', () => {
    const fit = fitPlants(bed, leek.spacing, 'rows');
    expect(fitWords(fit, 'ft')).toBe('4 rows of 20, 6 in apart with 1 ft between the rows');
  });
});

describe('lists', () => {
  it('read as a sentence would', () => {
    expect(listOf(['leeks'])).toBe('leeks');
    expect(listOf(['leeks', 'peas', 'kale'])).toBe('leeks, peas and kale');
    expect(nounsOf([{ noun: 'leeks' }, { noun: 'kale' }, { noun: 'leeks' }])).toBe(
      'the leeks and the kale',
    );
    expect(cropLabel(firstEarlyPotato)).toBe('First early potatoes');
  });
});
