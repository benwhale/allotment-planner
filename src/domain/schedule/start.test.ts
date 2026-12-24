import { describe, expect, it } from 'vitest';
import type { Crop } from '../types';
import { nextStart, nextWindow, startWords, usualMethod } from './start';
import { aCrop, frost, garlic, leek, lettuce } from './test-crops';

const start = (crop: Crop, today: string) => nextStart({ crop, variety: undefined }, frost, today);
const methodId = (crop: Crop, today: string) =>
  usualMethod({ crop, variety: undefined }, frost, today).id;

describe('the way of growing a crop', () => {
  it('is the one that the library puts first', () => {
    expect(methodId(leek, '2027-01-05')).toBe('indoor-sow');
    expect(methodId(lettuce, '2027-01-05')).toBe('direct-sow');
  });

  it('is another when that can start now and the first cannot', () => {
    const crop = aCrop({
      ...leek,
      methods: [
        ...leek.methods,
        {
          id: 'plants',
          label: 'Buy plants',
          anchor: 'last-frost',
          sowWeeks: [0, 9],
          frostShift: 'with-frost',
        },
      ],
    });
    expect(methodId(crop, '2027-06-10')).toBe('plants');
    expect(methodId(crop, '2027-01-05')).toBe('indoor-sow');
  });

  it('is never one that would take another year', () => {
    // Spring planting is over in July, and cloves go in again in October.
    expect(methodId(garlic, '2027-07-10')).toMatch(/^autumn/);
  });
});

describe('when a crop can next be started', () => {
  it('is the season that is open, or else the next one', () => {
    const open = start(leek, '2027-03-20');
    expect(open.isOpen).toBe(true);
    expect(open.window.from <= '2027-03-20' && open.window.to >= '2027-03-20').toBe(true);
    expect(open.bestUntil <= open.window.to).toBe(true);

    const over = start(leek, '2027-08-01');
    expect(over.isOpen).toBe(false);
    expect(over.window.from.slice(0, 4)).toBe('2028');
  });

  it('is asked of one way of growing it, when that is known', () => {
    const [method] = garlic.methods;
    if (!method) throw new Error('garlic has no method');
    const choice = { crop: garlic, variety: undefined, method };
    expect(nextStart(choice, frost, '2027-07-10')).toMatchObject({
      method,
      window: nextWindow(choice, frost, '2027-07-10'),
    });
  });

  it('says what to do and until when', () => {
    const words = (today: string, crop: Crop) => startWords(crop, start(crop, today), today);
    expect(words('2027-01-05', leek)).toBe('Sow indoors from mid Feb');
    expect(words('2027-03-20', leek)).toBe('Sow indoors now, until early May');
    // With little time left, the day counts.
    expect(words('2027-04-28', leek)).toMatch(/^Sow indoors now, until \w{3} \d May$/);
    // The best time ends in July, and there is still time for a crop a week later.
    expect(words('2027-07-20', lettuce)).toBe('Sow outdoors now, until Sat 31 Jul');
    expect(words('2027-08-02', lettuce)).toBe('Sow outdoors now, by Fri 6 Aug at the latest');
    expect(words('2027-06-01', garlic)).toMatch(/^Plant from /);
  });

  it('gives the year when that is nearly a year away', () => {
    const [from, to] = ['2028-02-14', '2028-03-20'];
    const [method] = leek.methods;
    if (!method) throw new Error('leek has no method');
    const words = (today: string) =>
      startWords(leek, { method, window: { from, to }, bestUntil: to, isOpen: false }, today);
    expect(words('2027-03-10')).toBe('Sow indoors from mid Feb 2028');
    expect(words('2027-06-10')).toBe('Sow indoors from mid Feb');
  });
});
