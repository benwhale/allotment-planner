import { describe, expect, it } from 'vitest';
import type { Rect, Shape } from '@/domain/types';
import type { Grip } from './model/handles';
import { fromTyped, toTyped } from './model/typed';
import { dragWords } from './words';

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

  it('says how far it is turned', () => {
    const turned = { ...bed, rotationDeg: 15 };
    expect(words(turned, { type: 'turn', at, from: at })).toEqual(['Turned 15°']);
    expect(words(bed, { type: 'turn', at, from: at })).toEqual(['Turned 0°']);
  });
});

describe('a typed length', () => {
  it('is in the unit of the owner', () => {
    expect(toTyped(340, 'm')).toBe(3.4);
    expect(toTyped(340, 'cm')).toBe(340);
    expect(toTyped(244, 'ft')).toBe(8.01);
    expect(fromTyped(3.4, 'm', 1520)).toBe(340);
    expect(fromTyped(-0.8, 'm', 1520)).toBe(-80);
    expect(fromTyped(340, 'cm', 1520)).toBe(340);
    expect(fromTyped(8, 'ft', 1520)).toBe(244);
  });

  it('is read as centimetres when it cannot be metres', () => {
    expect(fromTyped(120, 'm', 1520)).toBe(120);
    expect(fromTyped(12, 'm', 1520)).toBe(1200);
    expect(fromTyped(5000, 'cm', 1520)).toBe(5000);
    // On a plot of 4 m, 5 is a slip or a new size, but not the width of a hand.
    expect(fromTyped(5, 'm', 400)).toBe(500);
    // Feet are told from centimetres by whoever types them.
    expect(fromTyped(60, 'ft', 1520)).toBe(1829);
  });
});
