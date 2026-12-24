import { expect, it } from 'vitest';
import { sizeAfterPull, sizeAfterTap } from './sheet-size';

it('moves one height for a steady pull', () => {
  expect(sizeAfterPull('peek', -120, 330)).toBe('half');
  expect(sizeAfterPull('half', -120, 330)).toBe('full');
  expect(sizeAfterPull('full', 120, 330)).toBe('half');
  expect(sizeAfterPull('half', 120, 330)).toBe('peek');
});

it('stays for a nudge, and for a slow look that ends near where it began', () => {
  expect(sizeAfterPull('peek', -30, 60)).toBe('peek');
  expect(sizeAfterPull('half', -100, 900)).toBe('half');
});

it('stops at the ends when pulled, and comes back round when tapped', () => {
  expect(sizeAfterPull('full', -200, 300)).toBe('full');
  expect(sizeAfterPull('peek', 60, 100)).toBe('peek');
  expect(sizeAfterTap.half).toBe('full');
  expect(sizeAfterTap.full).toBe('peek');
});
