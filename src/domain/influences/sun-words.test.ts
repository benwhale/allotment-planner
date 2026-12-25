import { describe, expect, it } from 'vitest';
import {
  aboutHours,
  type BedSun,
  isShaded,
  litWords,
  type Shade,
  shadesInWords,
  shadesOverlap,
  sunInWords,
  sunOfMonth,
} from '.';

const OPEN = 14;
const sun = (hours: number, ...shades: Shade[]): BedSun => ({ hours, openHours: OPEN, shades });
const shade = (name: string, hours: number, when: Shade['when'] = 'day'): Shade => ({
  kind: 'tree',
  id: name.toLowerCase(),
  name,
  hours,
  when,
});
/** From January to December, in the open but for the months that are given. */
const yearOf = (months: Record<number, BedSun>) =>
  Array.from({ length: 12 }, (_, i) => months[i + 1] ?? sun(OPEN));

it('says in a line what a bed gets in one month', () => {
  expect([sunOfMonth(9.2, 6), sunOfMonth(4, 9), sunOfMonth(0.2, 12)]).toEqual([
    'Full sun, about 9 hours on a clear day in June',
    'Part shade, about 4 hours on a clear day in September',
    'Shade, less than an hour on a clear day in December',
  ]);
});

it('says hours as people do', () => {
  expect([0, 0.4, 0.6, 1.4, 9.5].map(aboutHours)).toEqual([
    'less than an hour',
    'less than an hour',
    'about 1 hour',
    'about 1 hour',
    'about 10 hours',
  ]);
});

it('calls a bed what gardeners do, by its sun at midsummer, and says the least that it gets', () => {
  const say = (june: number, december: number) =>
    sunInWords(yearOf({ 6: sun(june), 12: sun(december) }));
  expect(say(14, 4)).toBe(
    'On a clear day in June it gets about 14 hours of sun, which counts as full sun. In December it gets about 4 hours.',
  );
  expect(say(4.8, 0.2)).toBe(
    'On a clear day in June it gets about 5 hours of sun, which counts as part shade. In December it gets less than an hour.',
  );
  expect(say(0.2, 0)).toContain('less than an hour of sun, which counts as shade.');
});

it('knows a bed that something shades in any month', () => {
  expect(isShaded(yearOf({}))).toBe(false);
  expect(isShaded(yearOf({ 6: sun(OPEN - 0.2) }))).toBe(false);
  expect(isShaded(yearOf({ 12: sun(OPEN - 0.6) }))).toBe(true); // several small things
  // What is named among those that stand in the way does shade it, whatever the rounding.
  expect(isShaded(yearOf({ 1: sun(OPEN - 0.4999999, shade('Fence', 0.5)) }))).toBe(true);
});

describe('what shades a bed', () => {
  const words = (months: Record<number, BedSun>) =>
    shadesInWords(yearOf(months)).map((thing) => [thing.name, thing.words]);

  it('has its hours in June and in March, and when in the day it does most of that', () => {
    const june = sun(5, shade('Apple', 6.2, 'afternoon'), shade('Plum', 2, 'morning'));
    const march = sun(4, shade('Apple', 3.6, 'midday'));
    expect(shadesInWords(yearOf({ 3: march, 6: june }))).toEqual([
      {
        kind: 'tree',
        id: 'apple',
        name: 'Apple',
        words: 'About 6 hours in June, mostly in the afternoon, and 4 in March',
      },
      {
        kind: 'tree',
        id: 'plum',
        name: 'Plum',
        words: 'About 2 hours in June, mostly in the morning',
      },
    ]);
  });

  it('includes what only the lower sun of the rest of the year meets, from when to when', () => {
    const fence = (hours: number) => shade('Fence', hours, 'midday');
    const found = words({
      1: sun(1, fence(4.6)),
      2: sun(2, fence(2)),
      6: sun(13, shade('Shed', 1)),
      10: sun(3, fence(3), shade('Hedge', 0.6)),
      11: sun(1, fence(5.2)),
      12: sun(0, fence(4)),
    });
    expect(found).toEqual([
      ['Shed', 'About 1 hour in June'],
      ['Fence', 'From October to February, up to 5 hours a day, mostly around midday'],
      ['Hedge', 'About 1 hour in October'],
    ]);
  });

  it('leaves out the months between, when the sun of winter stands clear of a thing in the east', () => {
    const wall = (hours: number) => sun(12, shade('Wall', hours, 'morning'));
    expect(words({ 3: wall(1), 4: wall(1.8), 5: wall(1), 8: wall(1.6), 9: wall(1) })).toEqual([
      [
        'Wall',
        'From March to May and from August to September, up to 2 hours a day, mostly in the morning',
      ],
    ]);
    expect(words({ 3: wall(1), 9: wall(1.2) })).toEqual([
      ['Wall', 'In March and in September, up to 1 hour a day, mostly in the morning'],
    ]);
  });

  it('is nothing for a bed in the open', () => {
    expect(words({})).toEqual([]);
  });

  it('may do so at the same time', () => {
    const both = [shade('Apple', 4), shade('Plum', 3)];
    expect(shadesOverlap(yearOf({ 6: sun(OPEN - 7, ...both) }))).toBe(false);
    expect(shadesOverlap(yearOf({ 6: sun(OPEN - 5, ...both) }))).toBe(true);
    expect(shadesOverlap(yearOf({ 12: sun(OPEN - 4, ...both) }))).toBe(true);
    expect(shadesOverlap(yearOf({}))).toBe(false);
  });
});

it('says how a bed lies at one time of day', () => {
  expect([1, 0.95, 0.7, 0.2, 0.05, 0].map(litWords)).toEqual([
    'in the sun',
    'in the sun',
    'partly in shade',
    'partly in shade',
    'in shade',
    'in shade',
  ]);
});
