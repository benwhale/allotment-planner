/** What the water part of the sheet reads from the user's own notes: waterings, checks and rain. */
import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import type { ISODate, RainReading, SoilCheck, WateringEvent } from '@/domain/types';
import { justFound } from './checks';
import { collectingFrom, lastEmptied, readingsOf, totalOf } from './gauge';
import { latestOn } from './waterings';

const TODAY = '2026-06-15';
const at = (time: string, date = TODAY) => Date.parse(`${date}T${time}:00Z`);
let count = 0;
/** Rows in the order they were written, a minute apart, unless a test says when. */
const row = (date: ISODate) => ({
  id: `row-${++count}`,
  createdAt: at('08:00') + count * 60_000,
  updatedAt: at('08:00') + count * 60_000,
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
const check = (state: SoilCheck['state'], createdAt: number): SoilCheck => ({
  ...row(TODAY),
  bedId: 'bed',
  state,
  createdAt,
});
/** A reading as it is kept: the rain of each day from one on, written down on the last of them. */
const reading = (from: ISODate, to: ISODate, mm: number[], time = '09:00'): RainReading[] =>
  mm.map((share, i) => ({
    ...row(addDays(from, i)),
    plotId: 'plot',
    mm: share,
    createdAt: at(time, to) + i,
  }));

describe('the last watering of a day', () => {
  it('is the one that was written down last', () => {
    const [first, second] = [watering(TODAY), watering(TODAY)];
    expect(latestOn([second, first, watering('2026-06-14')], TODAY)).toBe(second);
  });

  it('is not one that was removed', () => {
    expect(latestOn([watering(TODAY, { deletedAt: 5 })], TODAY)).toBeUndefined();
  });
});

describe('a soil check', () => {
  it('stands for as long as a slip is put right in, and is a new question after that', () => {
    const [slip, found] = [check('wet', at('09:00')), check('dry', at('09:01'))];
    expect(justFound(at('09:02'), [found, slip], [])).toBe(found);
    // By the evening it may have rained, or not have rained when it was said to.
    expect(justFound(at('19:00'), [found, slip], [])).toBeUndefined();
  });

  it('no longer stands once the bed has been watered', () => {
    const before = check('dry', at('09:00'));
    const watered = [watering(TODAY, { createdAt: at('09:05') })];
    expect(justFound(at('09:06'), [before], watered)).toBeUndefined();
    const after = check('wet', at('09:07'));
    expect(justFound(at('09:08'), [before, after], watered)).toBe(after);
  });

  it('is gone when it was taken back', () => {
    const undone = { ...check('dry', at('09:00')), deletedAt: at('09:01') };
    expect(justFound(at('09:02'), [undone], [])).toBeUndefined();
  });
});

describe('the rain gauge', () => {
  const split = (...readings: RainReading[][]) => readingsOf(readings.flat(), TODAY, 'UTC');

  it('was emptied at the last reading, or yesterday when that is long ago', () => {
    const emptied = (...readings: RainReading[][]) => {
      const { todays, older } = split(...readings);
      return lastEmptied(todays, older, TODAY);
    };
    expect(emptied(reading('2026-06-03', '2026-06-04', [1, 2]))).toBe('2026-06-04');
    expect(emptied(reading('2026-04-01', '2026-04-01', [4]))).toBe('2026-06-14');
    expect(emptied()).toBe('2026-06-14');
  });

  it('holds the rain from the day it was emptied, unless that day was written down', () => {
    const { older } = split(reading('2026-06-11', '2026-06-12', [3, 4]));
    expect(collectingFrom('2026-06-12', older)).toBe('2026-06-13');
    expect(collectingFrom('2026-06-10', older)).toBe('2026-06-10');
    const undone = older.map((r) => ({ ...r, deletedAt: 5 }));
    expect(collectingFrom('2026-06-12', split(undone).older)).toBe('2026-06-12');
  });

  it('is read once a day: opened again, it starts from the days and the total of before', () => {
    const last = reading('2026-06-10', '2026-06-11', [6, 1]);
    const first = reading('2026-06-12', TODAY, [3.3, 0, 1.7, 0]);
    const { todays, older } = split(last, first);
    expect([todays, older]).toEqual([first, last]);
    expect(totalOf(todays)).toBe(5);
    // It was emptied on the 11th, whose rain is written down.
    expect(lastEmptied(todays, older, TODAY)).toBe('2026-06-11');
    expect(collectingFrom('2026-06-11', older)).toBe('2026-06-12');
    // With nothing before it, it was emptied on the first day that it has rain for.
    expect(lastEmptied(todays, [], TODAY)).toBe('2026-06-12');
    expect(collectingFrom('2026-06-12', [])).toBe('2026-06-12');
  });

  it('goes by the date on the plot', () => {
    // Half past midnight in summer time, and still yesterday in UTC.
    const rows = reading('2026-06-15', '2026-06-14', [2], '23:30');
    expect(readingsOf(rows, TODAY, 'Europe/London').todays).toEqual(rows);
    expect(readingsOf(rows, TODAY, 'UTC').todays).toEqual([]);
  });
});
