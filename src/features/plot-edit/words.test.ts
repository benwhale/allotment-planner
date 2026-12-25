import { describe, expect, it } from 'vitest';
import type { Polygon, Rect, Shape } from '@/domain/types';
import type { LengthUnit } from '@/ui/format';
import type { Grip } from './model/handles';
import { meantBy, toCm, toTyped } from './model/typed';
import { dragWords, sideWords } from './words';

const bed: Rect = { type: 'rect', x: 240, y: 310, w: 120, h: 300 };
const plot = { w: 1520, h: 850 };
const at = { x: 0, y: 0 };
const words = (shape: Shape, grip: Grip, same: string | null = null, turn: 0 | 90 = 0) =>
  dragWords(shape, grip, same, { plot, turn, unit: 'm', mark: 'edge' });

describe('beside the finger', () => {
  it('says how far a thing is from the left and the top of the screen', () => {
    expect(words(bed, { type: 'move' })).toEqual(['2.4 m from the left', '3.1 m from the top']);
    // Turned a quarter, the bottom of the plot is on the left: 850 − 310 − 300.
    expect(words(bed, { type: 'move' }, null, 90)).toEqual([
      '2.4 m from the left',
      '2.4 m from the top',
    ]);
  });

  it('measures a tree to its trunk, as its sheet does', () => {
    const tree: Shape = { type: 'circle', cx: 740, cy: 150, r: 200 };
    expect(
      dragWords(tree, { type: 'move' }, null, { plot, turn: 0, unit: 'm', mark: 'middle' }),
    ).toEqual(['7.4 m from the left', '1.5 m from the top']);
  });

  it('says how large it is, across and then down', () => {
    const size: Grip = { type: 'size', sides: { x: 1, y: 0 }, at };
    expect(words(bed, size)).toEqual(['1.2 × 3 m']);
    expect(words(bed, size, null, 90)).toEqual(['3 × 1.2 m']);
    expect(words(bed, size, 'Bed 3')).toEqual(['1.2 × 3 m', 'Same as Bed 3']);
    expect(words({ type: 'circle', cx: 0, cy: 0, r: 90 }, size, null, 90)).toEqual([
      '1.8 m across',
    ]);
  });

  it('says how long the two sides are that a corner or a side changes', () => {
    const ell: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [300, 0],
        [300, 100],
        [120, 100],
        [120, 200],
        [0, 200],
      ],
    };
    expect(words(ell, { type: 'corner', corner: 2, at })).toEqual(['Side B 1 m', 'Side C 1.8 m']);
    expect(words(ell, { type: 'corner', corner: 0, at })).toEqual(['Side A 3 m', 'Side F 2 m']);
    expect(words(ell, { type: 'edge', edge: 3, at })).toEqual(['Side C 1.8 m', 'Side E 1.2 m']);
    expect(words(ell, { type: 'edge', edge: 5, at })).toEqual(['Side A 3 m', 'Side E 1.2 m']);
  });

  it('says how far it is turned', () => {
    const turned = { ...bed, rotationDeg: 15 };
    expect(words(turned, { type: 'turn', at, from: at })).toEqual(['Turned 15°']);
    expect(words(bed, { type: 'turn', at, from: at })).toEqual(['Turned 0°']);
  });
});

describe('a side that has been given a length', () => {
  const before: Polygon = {
    type: 'polygon',
    points: [
      [0, 0],
      [300, 0],
      [300, 100],
      [120, 100],
      [120, 200],
      [0, 200],
    ],
  };
  const { points } = before;
  const wider: Polygon = { ...before, points: points.map(([x, y]) => [x === 300 ? 320 : x, y]) };
  const larger: Polygon = { ...before, points: points.map(([x, y]) => [x * 2, y]) };
  const byAHair: Polygon = { ...before, points: points.map(([x, y]) => [x === 300 ? 299 : x, y]) };
  const said = (now: Polygon | null, typed: number[], unit: LengthUnit = 'm') =>
    sideWords(before, now, { side: 2, cm: 200, typed, unit });

  it('is news when another one that was measured is not what it was', () => {
    expect(said(wider, [1, 0])).toBe('Side A is 3.2 m now, to fit side C.');
    expect(said(wider, [0], 'ft')).toBe('Side A is 10 ft 6 in now, to fit side C.');
    expect(said(wider, [1])).toBeNull();
    expect(said(larger, [4, 1, 0])).toBe('Side A is 6 m and side E is 2.4 m now, to fit side C.');
  });

  it('is no news when it is said as before', () => {
    expect(said(byAHair, [0], 'ft')).toBeNull();
    expect(said(byAHair, [0])).toBe('Side A is 2.99 m now, to fit side C.');
  });

  it('is news when it cannot be', () => {
    expect(said(null, [])).toBe("Side C can't be 2 m. Change another first.");
  });
});

describe('a typed length', () => {
  it('is in the unit of the owner', () => {
    expect(toTyped(340, 'm')).toBe(3.4);
    expect(toTyped(340, 'cm')).toBe(340);
    expect(toTyped(244, 'ft')).toBe(8.01);
    expect(toCm(3.4, 'm')).toBe(340);
    expect(toCm(-0.8, 'm')).toBe(-80);
    expect(toCm(340, 'cm')).toBe(340);
    expect(toCm(8, 'ft')).toBe(244);
  });

  it('is read as centimetres when it cannot be metres', () => {
    expect(meantBy(120, 'm', 1520)).toBe(1.2);
    expect(meantBy(12, 'm', 1520)).toBe(12);
    expect(meantBy(5000, 'cm', 1520)).toBe(5000);
    // On a plot of 4 m, 5 is a slip or a new size, but not the width of a hand.
    expect(meantBy(5, 'm', 400)).toBe(5);
    // Feet are told from centimetres by whoever types them.
    expect(meantBy(60, 'ft', 1520)).toBe(60);
  });
});
