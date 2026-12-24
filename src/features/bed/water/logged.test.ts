/** What the water part of the sheet reads from the user's own notes: waterings, checks and rain. */
import { describe, expect, it } from 'vitest';
import type { ISODate, RainReading, SoilCheck, WateringEvent } from '@/domain/types';
import { checkOn } from './checks';
import { collectingFrom, lastEmptied } from './gauge';
import { latestOn } from './waterings';

const TODAY = '2026-06-15';
let count = 0;
/** Rows in the order they were written. */
const row = (date: ISODate) => ({
  id: `row-${++count}`,
  createdAt: count,
  updatedAt: count,
  deletedAt: null,
  rev: 1,
  date,
});
const watering = (date: ISODate, over: Partial<WateringEvent> = {}): WateringEvent => ({
  ...row(date),
  bedId: 'bed',
  kind: 'soak',
  litres: 40,
  method: 'can',
  ...over,
});
const check = (date: ISODate, state: SoilCheck['state']): SoilCheck => ({
  ...row(date),
  bedId: 'bed',
  state,
});
const reading = (date: ISODate, over: Partial<RainReading> = {}): RainReading => ({
  ...row(date),
  plotId: 'plot',
  mm: 4,
  ...over,
});

describe('the last watering of a day', () => {
  it('is the one that was written down last', () => {
    const [first, second] = [watering(TODAY), watering(TODAY)];
    expect(latestOn([second, first, watering('2026-06-14')], TODAY)).toBe(second);
  });

  it('is not one that was removed', () => {
    expect(latestOn([watering(TODAY, { deletedAt: 5 })], TODAY)).toBeUndefined();
  });
});

describe('the soil check that stands', () => {
  it('is the latest of today', () => {
    const found = check(TODAY, 'moist');
    expect(checkOn(TODAY, [found, check('2026-06-14', 'dry')], [])).toBe(found);
  });

  it('no longer stands once the bed has been watered', () => {
    const before = check(TODAY, 'dry');
    const watered = [watering(TODAY)];
    expect(checkOn(TODAY, [before], watered)).toBeUndefined();
    const after = check(TODAY, 'wet');
    expect(checkOn(TODAY, [before, after], watered)).toBe(after);
  });
});

describe('the rain gauge', () => {
  it('was emptied at the last reading, or yesterday when that is long ago', () => {
    expect(lastEmptied([reading('2026-06-09'), reading('2026-06-04')], TODAY)).toBe('2026-06-09');
    expect(lastEmptied([reading('2026-04-01')], TODAY)).toBe('2026-06-14');
    expect(lastEmptied([], TODAY)).toBe('2026-06-14');
  });

  it('is not taken to be empty since a reading of today, which is about to be put right', () => {
    expect(lastEmptied([reading(TODAY), reading('2026-06-12')], TODAY)).toBe('2026-06-12');
  });

  it('holds the rain from the day it was emptied, unless that day was written down', () => {
    expect(collectingFrom('2026-06-12', [], TODAY)).toBe('2026-06-12');
    expect(collectingFrom('2026-06-12', [reading('2026-06-12')], TODAY)).toBe('2026-06-13');
    expect(collectingFrom('2026-06-12', [reading('2026-06-12', { deletedAt: 5 })], TODAY)).toBe(
      '2026-06-12',
    );
    expect(collectingFrom(TODAY, [reading(TODAY)], TODAY)).toBe(TODAY);
  });
});
