import { describe, expect, it } from 'vitest';
import { edgingOf, isNoDig } from './beds';

it('takes a raised bed to have boards and one at ground level none, unless it is said', () => {
  expect(edgingOf({ raised: true })).toBe('timber');
  expect(edgingOf({ raised: false })).toBe('none');
  expect(edgingOf({ raised: true, edging: 'none' })).toBe('none');
  expect(edgingOf({ raised: true, edging: 'brick' })).toBe('brick');
  expect(edgingOf({ raised: false, edging: 'timber' })).toBe('timber');
});

describe('no-dig', () => {
  it('is what the owner says', () => {
    expect(isNoDig({ use: 'annual', noDig: false })).toBe(false);
    expect(isNoDig({ use: 'perennial', noDig: true })).toBe(true);
  });

  it('is usual where nobody has said, but for crops that stay', () => {
    for (const use of ['annual', 'nursery', 'fallow'] as const) {
      expect(isNoDig({ use }), use).toBe(true);
    }
    expect(isNoDig({ use: 'perennial' })).toBe(false);
  });
});
