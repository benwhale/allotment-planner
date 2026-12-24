import { expect, it } from 'vitest';
import { waterline } from './drop';

it('stands at the foot of an empty drop and the tip of a full one', () => {
  expect(waterline(0)).toBe(22.5);
  expect(waterline(1)).toBe(3);
});

it('draws a third and two thirds where they look right, not at thirds of the height', () => {
  expect(waterline(1 / 3)).toBeCloseTo(17.5);
  expect(waterline(2 / 3)).toBeCloseTo(13);
});

it('rises as the bed fills', () => {
  const lines = [0, 0.1, 0.35, 0.5, 0.7, 0.9, 1].map(waterline);
  expect(lines).toEqual([...lines].sort((a, b) => b - a));
});

it('keeps a share from outside 0 to 1, or one that is not a number, inside the drop', () => {
  expect(waterline(-2)).toBe(22.5);
  expect(waterline(7)).toBe(3);
  expect(waterline(Number.NaN)).toBe(22.5);
});
