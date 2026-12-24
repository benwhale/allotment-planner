/**
 * A small seeded random source. The same seed always gives the same numbers, so a planting keeps
 * its look from one render to the next and nothing on the map flickers.
 */
export interface Rng {
  /** A number from 0 up to, but not including, 1. */
  (): number;
  /** A number between two bounds. */
  range(min: number, max: number): number;
  /** A whole number between two bounds, both included. */
  int(min: number, max: number): number;
  /** A value near `value`: within `by` of it either way. */
  around(value: number, by: number): number;
  /** One item of a list. */
  pick<T>(items: readonly [T, ...T[]]): T;
}

/** FNV-1a, so that a word such as a glyph's name can stir the seed. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32. `salt` keeps two drawings with the same seed from sharing their numbers. */
export function rng(seed: number, salt = ''): Rng {
  let state = (Math.trunc(seed) ^ hash(salt)) >>> 0;
  const next = (() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  next.range = (min, max) => min + (max - min) * next();
  next.int = (min, max) => Math.floor(next.range(min, max + 1));
  next.around = (value, by) => value + (next() * 2 - 1) * by;
  next.pick = (items) => items[Math.floor(next() * items.length)] ?? items[0];
  // The first few numbers of nearby seeds are close together; step past them.
  next();
  next();
  return next;
}
