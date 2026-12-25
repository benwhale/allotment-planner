import { expect, it } from 'vitest';
import { drafting } from '@/domain/suggest';
import { at, inputFor, list, planting, plot, starterPlot } from '@/test/drafting';
import { aroundBeds, seenOn } from './picture';

const input = inputFor(
  list(['tomato', at('Bed 1', 0, 6)], ['garlic', at('Bed 2', 0, 12)]),
  plot({
    plantings: [
      planting('leek', 'Bed 1', { actual: { sowDirect: '2026-04-05', plantOut: '2026-06-20' } }),
    ],
  }),
);
const { draft } = drafting(input);
const seen = (date: string) => seenOn(draft, input, date);

it('shows what is in the ground on a day, and tells what is only drafted', () => {
  expect(seen('2027-01-10').map(({ crop, isDrafted }) => [crop.id, isDrafted])).toEqual([
    ['leek', false],
  ]);
  const summer = seen('2027-07-10');
  expect(summer.map(({ crop, bedId }) => [crop.id, bedId])).toEqual([
    ['tomato', 'Bed 1'],
    ['garlic', 'Bed 2'],
  ]);
  expect(summer.every(({ looks }) => looks.every(({ planned }) => planned))).toBe(true);
});

it('has the ground of each, and all of a bed without a shape of its own', () => {
  const [tomatoes, garlic] = seen('2027-07-10');
  expect(tomatoes?.region).toEqual({ type: 'rect', x: 0, y: 0, w: 150, h: 120 });
  expect(garlic?.region).toBeUndefined();
});

it('is about the beds that are drafted for, and never more than the plot', () => {
  const { plot: ground, beds } = starterPlot();
  const size = { widthCm: 1500, heightCm: 1500, ...ground };
  const box = aroundBeds(drafting(inputFor([], starterPlot())).draft, size);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.w).toBeLessThanOrEqual(size.widthCm);
  expect(box.y + box.h).toBeLessThanOrEqual(size.heightCm);
  expect(beds.length).toBeGreaterThan(0);
});
