import { describe, expect, it } from 'vitest';
import { frost, garlic, leek, lettuce, tomato } from '@/domain/schedule/test-crops';
import type { Crop } from '@/domain/types';
import { type Place, propose, usualWish } from './propose';
import { day, threeSisters } from './test-grown';
import { growBy, type Own, sayWhen, shareGround, type When, whenOf, whenProblem } from './when';

const bed = { shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 } } as const;
const today = '2027-06-10';
const place: Place = { bed, neighbours: [], frost, today };
const july = { from: '2027-07-01', to: '2027-07-31' };

/** The form as it stands when these have been set. */
function form(crop: Crop, own: Own = {}) {
  const usual = usualWish({ crop, variety: undefined }, place, own);
  return propose(
    { crop, variety: undefined },
    { ...usual, ...own, method: own.method ?? usual.method },
    place,
  );
}
/** What the user has set after they turn to another way of saying when. */
const turnedTo = (when: When, crop: Crop, own: Own = {}, known: Own = {}): Own => ({
  ...own,
  ...sayWhen(when, form(crop, own), place, known),
});
const way = ({ methods }: Crop, id: string) => {
  const method = methods.find((m) => m.id === id);
  if (!method) throw new Error(`no ${id}`);
  return method;
};
/** The dates of a plan that exists. */
const kept = form(leek).sowings.map(({ plan, pinned }) => ({ plan, pinned }));

describe('the way of saying when', () => {
  it('goes by what is set', () => {
    expect(whenOf({})).toBe('best');
    expect(whenOf({ start: day(today) })).toBe('day');
    expect(whenOf({ start: july })).toBe('month');
    expect(whenOf({ started: { as: 'sown', date: today } })).toBe('started');
    expect(whenOf({ kept })).toBe('kept');
  });

  it('begins with the day or the month that was proposed', () => {
    const planned = form(garlic).sowings[0]?.plan.plantOut?.from ?? '';
    expect(turnedTo('day', garlic).start).toEqual(day(planned));
    expect(turnedTo('month', garlic).start).toMatchObject({ from: `${planned.slice(0, 7)}-01` });
    expect(turnedTo('day', lettuce, { start: july }).start).toEqual(day('2027-07-01'));
    // A month that has begun is this one, and not that of next year.
    expect(turnedTo('month', lettuce, { start: day(today) }).start).toEqual({
      from: '2027-06-01',
      to: '2027-06-30',
    });
  });

  it('begins with a guess for what is growing already', () => {
    const own = turnedTo('started', garlic, { repeat: { everyDays: 14, times: 2 } });
    expect(own.started?.date.slice(0, 7)).toBe('2026-11');
    expect(own).toMatchObject({ start: undefined, repeat: undefined, method: undefined });
  });

  it('forgets the days for the best time, but not the way of growing that was picked', () => {
    const own = turnedTo('best', lettuce, { started: { as: 'sown', date: '2027-05-01' } });
    expect(own).toMatchObject({ start: undefined, started: undefined, method: undefined });
    const method = way(lettuce, 'indoor-sow');
    expect(turnedTo('best', lettuce, { start: july, method }).method).toBe(method);
  });

  it('keeps a day that has gone by as the day it was done', () => {
    const own = turnedTo('started', lettuce, { start: day('2027-05-03') });
    expect(own.started).toEqual({ as: 'sown', date: '2027-05-03' });
    const cloves = { start: day('2026-11-20'), method: way(garlic, 'autumn-sets') };
    expect(turnedTo('started', garlic, cloves).started).toEqual({
      as: 'planted',
      date: '2026-11-20',
    });
    // A day that was only proposed says nothing about the past.
    expect(turnedTo('started', lettuce, { start: day(today) }).started?.date).not.toBe(today);
  });

  it('keeps a day that is still to come as the day to do it', () => {
    const own = turnedTo('day', lettuce, { started: { as: 'sown', date: '2027-07-01' } });
    expect(own).toMatchObject({ start: day('2027-07-01'), started: undefined });
    const past = turnedTo('day', lettuce, { started: { as: 'sown', date: '2027-05-01' } });
    expect(past.start).toEqual(day(today));
  });

  it('can go back to the dates of a plan, with the way of growing that they were for', () => {
    const known = { kept, method: way(leek, 'direct-sow') };
    const other = turnedTo('month', leek, known, known);
    expect(other).toMatchObject({ kept: undefined, method: undefined });
    expect(turnedTo('kept', leek, other, known)).toMatchObject({ ...known, start: undefined });
  });
});

describe('another way of growing it', () => {
  const started = { as: 'planted', date: '2027-05-20' } as const;

  it('was sown and not planted out, when it is sown where it grows', () => {
    const own = growBy(way(lettuce, 'direct-sow'), { started });
    expect(own.started).toEqual({ as: 'sown', date: '2027-05-20' });
    expect(form(lettuce, own).sowings[0]?.actual).toEqual({ sowDirect: '2027-05-20' });
  });

  it('keeps how far it has got where it can', () => {
    expect(growBy(way(tomato, 'indoor-sow'), { started }).started).toEqual(started);
    const sown = { ...started, as: 'sown' } as const;
    expect(growBy(way(leek, 'indoor-sow'), { started: sown }).started).toEqual(sown);
    // Cloves are only ever planted.
    expect(growBy(way(garlic, 'sets'), { started: sown }).started).toEqual(started);
  });

  it('has dates of its own, so a plan does not keep those it had', () => {
    const method = way(leek, 'indoor-sow');
    expect(growBy(method, {})).toEqual({ method, kept: undefined });
  });
});

describe('the same ground as another crop', () => {
  const [corn, , squash] = threeSisters(today);
  const picked = { method: way(lettuce, 'indoor-sow'), start: july };
  const planned = { ...picked, kept, amount: { plants: 6 } };
  const own = { ...planned, repeat: { everyDays: 14, times: 3 }, near: { x: 0, y: 0 } };

  it('has room and dates of its own, and leaves the way of growing and the day that were picked', () => {
    expect(shareGround({ among: [corn] }, own)).toEqual({ ...picked, among: [corn] });
    expect(shareGround({}, { ...own, among: [corn] })).toEqual({ ...picked, among: undefined });
  });

  it('is what a main crop had before, with as many plants, on the days that it was planned for', () => {
    expect(shareGround({ around: [squash] }, own)).toEqual({ ...planned, around: [squash] });
    expect(shareGround({}, { ...own, around: [squash] })).toEqual({
      ...planned,
      around: undefined,
    });
  });
});

describe('a day that cannot be right', () => {
  it('is one that has gone by, for something that is still to be done', () => {
    expect(whenProblem({ start: day('2027-06-09') }, today)).toContain('gone by');
    expect(whenProblem({ start: day(today) }, today)).toBeUndefined();
    expect(whenProblem({ start: { from: '2027-06-01', to: '2027-06-30' } }, today)).toBeUndefined();
    expect(whenProblem({}, today)).toBeUndefined();
  });

  it('is one that is still to come, for something that has been done', () => {
    const on = (date: string) => whenProblem({ started: { as: 'sown', date } }, today);
    expect(on('2027-06-11')).toContain('still to come');
    expect(on(today)).toBeUndefined();
  });
});
