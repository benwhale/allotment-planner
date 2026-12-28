import { describe, expect, it } from 'vitest';
import { carriedTo, wayOf } from './pull';

describe('a finger on a crop in the strip', () => {
  it('pulls it out when it goes up, and scrolls the strip when it goes sideways', () => {
    expect(wayOf({ x: 2, y: -6 }, 'touch')).toBeUndefined();
    expect(wayOf({ x: 6, y: -14 }, 'touch')).toBe('out');
    expect(wayOf({ x: 14, y: -11 }, 'touch')).toBe('along');
    expect(wayOf({ x: -3, y: 14 }, 'touch')).toBe('along');
  });

  it('pulls it to the left out of a panel beside the plot, where up and down scroll', () => {
    expect(wayOf({ x: -14, y: 6 }, 'touch', true)).toBe('out');
    expect(wayOf({ x: 6, y: -14 }, 'touch', true)).toBe('along');
    expect(wayOf({ x: 14, y: 2 }, 'touch', true)).toBe('along');
  });

  it('is a mouse that can take it in any direction', () => {
    expect(wayOf({ x: 3, y: 0 }, 'mouse')).toBeUndefined();
    expect(wayOf({ x: 9, y: 2 }, 'mouse')).toBe('out');
  });
});

describe('where a crop lands', () => {
  it('is above the finger, once that has set off', () => {
    const from = { x: 100, y: 300 };
    expect(carriedTo(from, { x: 100, y: 295 }, 'touch')).toEqual({ x: 100, y: 290 });
    expect(carriedTo(from, { x: 100, y: 200 }, 'touch')).toEqual({ x: 100, y: 160 });
  });

  it('is right at a mouse', () => {
    expect(carriedTo({ x: 0, y: 0 }, { x: 80, y: 90 }, 'mouse')).toEqual({ x: 80, y: 90 });
  });
});
