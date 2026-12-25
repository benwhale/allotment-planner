import { describe, expect, it } from 'vitest';
import { aboutHours, type BedSun, midsummerWords, type Shade, shadesInWords } from '.';

const sun = (hours: number, ...shades: Shade[]): BedSun => ({ hours, openHours: 14, shades });
const shade = (name: string, hours: number, when: Shade['when'] = 'day'): Shade => ({
  kind: 'tree',
  id: name.toLowerCase(),
  name,
  hours,
  when,
});
/** From January to December. */
const yearOf = (june: BedSun, march = sun(9)) =>
  Array.from({ length: 12 }, (_, i) => (i === 5 ? june : i === 2 ? march : sun(5)));

it('says hours as people do', () => {
  expect([0, 0.4, 0.6, 1.4, 9.5].map(aboutHours)).toEqual([
    'less than an hour',
    'less than an hour',
    'about 1 hour',
    'about 1 hour',
    'about 10 hours',
  ]);
});

it('calls a bed what gardeners do, by its sun at midsummer', () => {
  const say = (hours: number) => midsummerWords(yearOf(sun(hours)));
  expect(say(14)).toBe(
    'On a clear day in June it gets about 14 hours of sun, which counts as full sun.',
  );
  expect(say(4.8)).toMatch(/about 5 hours of sun, which counts as part shade\.$/);
  expect(say(0.2)).toMatch(/less than an hour of sun, which counts as shade\.$/);
});

describe('what shades a bed', () => {
  it('has its hours in June and in March, and when in the day it does most of that', () => {
    const june = sun(5, shade('Apple', 6.2, 'afternoon'), shade('Plum', 2, 'morning'));
    const march = sun(4, shade('Apple', 3.6, 'midday'));
    expect(shadesInWords(yearOf(june, march))).toEqual([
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

  it('includes what only the lower sun of spring meets', () => {
    const march = sun(6, shade('Hedge', 3, 'midday'), shade('Shed', 0.6));
    expect(shadesInWords(yearOf(sun(14), march)).map(({ name, words }) => [name, words])).toEqual([
      ['Hedge', 'About 3 hours in March, mostly around midday'],
      ['Shed', 'About 1 hour in March'],
    ]);
  });

  it('is nothing for an open bed', () => {
    expect(shadesInWords(yearOf(sun(14)))).toEqual([]);
  });
});
