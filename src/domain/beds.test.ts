import { describe, expect, it } from 'vitest';
import { edgingOf, isNoDig, layoutOn, placesMoved, shiftThen } from './beds';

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

it('measures the earlier places from another corner as well when the plot grows', () => {
  const at = (x: number) => ({ type: 'rect' as const, x, y: 0, w: 100, h: 50 });
  const corner = { x: -20, y: 0 };
  const bed = {
    id: 'a',
    shape: at(300),
    earlier: [{ until: '2027-04-20', shape: at(10), corner }],
  };
  const moved = { ...bed, ...placesMoved(bed, { x: 200, y: 0 }) };
  expect(moved.shape).toEqual(at(500));
  const [then] = layoutOn({ beds: [moved] }, '2027-04-19').beds;
  expect(then?.shape).toEqual(at(210));
  expect(then && shiftThen(then)).toEqual({ x: 20, y: 0 });
  expect(shiftThen(moved)).toBeNull();
  expect(placesMoved({ shape: at(0) }, { x: 5, y: 0 }).earlier).toBeUndefined();
});
