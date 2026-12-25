import { expect, it } from 'vitest';
import { BUTT_PATH, buttWater, buttWaterline } from './butt';

it('stands half way up when it is half full, because its walls are straight', () => {
  expect([0, 0.5, 1].map(buttWaterline)).toEqual([21, 12, 3]);
});

it('keeps a share from outside 0 to 1, or one that is not a number, inside the butt', () => {
  expect([-1, 3, Number.NaN].map(buttWaterline)).toEqual([21, 3, 21]);
});

it('fills the whole butt when it is full', () => {
  expect(buttWater(1)).toBe(BUTT_PATH);
});
