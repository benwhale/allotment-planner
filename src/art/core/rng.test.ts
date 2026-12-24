import { describe, expect, it } from 'vitest';
import { rng } from './rng';

const take = (next: () => number, count = 6) => Array.from({ length: count }, () => next());

describe('rng', () => {
  it('gives the same numbers for the same seed', () => {
    expect(take(rng(42, 'leek'))).toEqual(take(rng(42, 'leek')));
  });

  it('gives different numbers for another seed or another salt', () => {
    expect(take(rng(42, 'leek'))).not.toEqual(take(rng(43, 'leek')));
    expect(take(rng(42, 'leek'))).not.toEqual(take(rng(42, 'beet')));
  });

  it('accepts any number as a seed', () => {
    for (const seed of [0, -1, 1.7, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
      for (const value of take(rng(seed))) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
      }
    }
  });

  it('spreads its numbers evenly', () => {
    const next = rng(7);
    const values = take(next, 4000);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
    for (let tenth = 0; tenth < 10; tenth++) {
      const share = values.filter((v) => Math.floor(v * 10) === tenth).length / values.length;
      expect(share).toBeGreaterThan(0.07);
      expect(share).toBeLessThan(0.13);
    }
  });

  it('does not give neighbouring seeds neighbouring first numbers', () => {
    const firsts = Array.from({ length: 50 }, (_, seed) => rng(seed, 'x')());
    const steps = firsts.slice(1).map((v, i) => Math.abs(v - (firsts[i] ?? 0)));
    expect(steps.filter((s) => s > 0.1).length).toBeGreaterThan(30);
  });

  it('keeps range, int, around and pick within their bounds', () => {
    const next = rng(3);
    for (let i = 0; i < 500; i++) {
      const r = next.range(-2, 5);
      expect(r).toBeGreaterThanOrEqual(-2);
      expect(r).toBeLessThan(5);
      const n = next.int(1, 3);
      expect([1, 2, 3]).toContain(n);
      const a = next.around(10, 2);
      expect(Math.abs(a - 10)).toBeLessThanOrEqual(2);
      expect(['a', 'b']).toContain(next.pick(['a', 'b']));
    }
  });
});
