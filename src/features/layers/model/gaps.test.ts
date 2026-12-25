import { describe, expect, it } from 'vitest';
import { addDays } from '@/domain/dates';
import { leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Rect, Shape, Tree } from '@/domain/types';
import { testBed } from '@/test/growing';
import { freeGround, gapOn, gapWords, isForCrops, neighboursIn, onGround, weeksFree } from './gaps';
import { aGrown } from './test-grown';

const bed = testBed('bed'); // 3 by 1.2 m
const left: Rect = { type: 'rect', x: 0, y: 0, w: 150, h: 120 };
const right: Rect = { type: 'rect', x: 150, y: 0, w: 150, h: 120 };
const today = '2027-04-01';

const lettuces = aGrown(
  lettuce,
  { id: 'lettuces', region: left, actual: { sowDirect: '2027-03-20', clear: '2027-07-01' } },
  '2027-08-01',
);
const beans = aGrown(runnerBean, { id: 'beans', region: right }, today);
const beansIn = beans.ground?.from as string;
const on = (date: string, ...all: Parameters<typeof neighboursIn>[1]) =>
  gapOn(bed, neighboursIn('bed', all), date);

describe('the ground that is free', () => {
  it('is all of a bed with nothing in it', () => {
    const gap = on(today);
    const ground = { type: 'rect', x: 0, y: 0, w: 300, h: 120 };
    expect(gap).toEqual({ ground, share: 1, next: null });
    expect(gap && weeksFree(gap, today)).toBeNull();
    expect(gapWords(gap, today)).toBe('Free, and nothing is planned');
  });

  it('is what the crops leave, for as long as nothing else is to go in there', () => {
    const gap = on(today, lettuces, beans);
    expect(gap?.ground).toEqual(right);
    expect(gap?.next).toEqual({ noun: 'runner beans', from: beansIn });
    const weeks = gap && weeksFree(gap, today);
    expect(weeks).toBeGreaterThan(4);
    expect(gapWords(gap, today)).toBe(`About half free for ${weeks} weeks, until runner beans`);
  });

  it('is measured over all of the bed, whatever its form and however many pieces are free', () => {
    const shareOf = (shape: Shape) => gapOn({ shape }, [], today)?.share;
    expect(shareOf({ type: 'circle', cx: 100, cy: 100, r: 100 })).toBeCloseTo(1);
    const inL = '0,0 300,0 300,100 100,100 100,300 0,300';
    const points = inL.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
    expect(shareOf({ type: 'polygon', points })).toBeCloseTo(1);
    // Two thirds are free, one at each end.
    const middle: Rect = { type: 'rect', x: 100, y: 0, w: 100, h: 120 };
    const leeks = aGrown(leek, { region: middle, actual: { plantOut: '2027-03-20' } }, today);
    expect(gapWords(on(today, leeks), today)).toBe('About two thirds free, and nothing is planned');
  });

  it('is the same when it is remembered from week to week', () => {
    const neighbours = neighboursIn('bed', [lettuces, beans]);
    const freeIn = freeGround(bed, neighbours);
    const isOn = onGround();
    const year = Array.from({ length: 53 }, (_, week) => addDays('2027-01-01', week * 7));
    const remembered = [...year, ...year].map((date) => gapOn(bed, neighbours, date, freeIn, isOn));
    expect(remembered).toEqual([...year, ...year].map((date) => gapOn(bed, neighbours, date)));
    expect(new Set(remembered.map((gap) => gap?.share)).size).toBeGreaterThan(2);
  });

  it('counts only what stays free for as long as the words say', () => {
    const from = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });
    const leeks = aGrown(
      leek,
      { id: 'leeks', region: from(120, 100), actual: { plantOut: '2027-03-20' } },
      today,
    );
    /** Planned for the smaller end of the bed. */
    const lettucesOn = (day: string) => {
      const plan = { sowDirect: { from: day, to: day } };
      return aGrown(lettuce, { id: 'planned', region: from(220, 80), plan }, today);
    };
    // However late that is, something is planned there.
    for (const soon of [lettucesOn('2027-05-06'), lettucesOn('2027-12-01')]) {
      const gap = on(today, leeks, soon);
      expect(gap).toMatchObject({ ground: from(0, 120), next: null });
      expect(gapWords(gap, today)).toBe('About a third free, and nothing is planned');
    }
    // On both ends, the larger one is what the words are about.
    const later = aGrown(
      runnerBean,
      {
        id: 'beans',
        region: from(0, 120),
        plan: { sowDirect: { from: '2027-06-10', to: '2027-06-10' } },
      },
      today,
    );
    expect(gapWords(on(today, leeks, later, lettucesOn('2027-05-06')), today)).toBe(
      'About a third free for 10 weeks, until runner beans',
    );
    expect(gapWords(on(today, leeks, later, lettucesOn('2027-06-10')), today)).toBe(
      'About two thirds free for 10 weeks, until runner beans',
    );
  });

  it('is not in a bed with a tree in it, or that is kept for something else', () => {
    const tree = { x: 150, y: 60 } as Tree;
    expect(isForCrops(bed, [])).toBe(true);
    expect(isForCrops(bed, [tree])).toBe(false);
    expect(isForCrops(bed, [{ ...tree, x: 900 }])).toBe(true);
    expect(isForCrops({ ...bed, use: 'nursery' }, [])).toBe(false);
  });

  it('is told by how much of the bed it is, unless that is nearly all', () => {
    const words = [0.05, 0.27, 0.35, 0.7, 0.8, 0.95].map((share) =>
      gapWords({ ground: left, share, next: null }, today).replace(', and nothing is planned', ''),
    );
    expect(words).toEqual([
      'A small part free',
      'About a quarter free',
      'About a third free',
      'About two thirds free',
      'About three quarters free',
      'Free',
    ]);
  });

  it('is none for a crop once less than three weeks are left of it', () => {
    const daysBefore = (n: number) =>
      new Date(Date.parse(beansIn) - n * 86_400_000).toISOString().slice(0, 10);
    expect(on(daysBefore(21), lettuces, beans)?.ground).toEqual(right);
    expect(on(daysBefore(20), lettuces, beans)).toBeNull();
    expect(gapWords(null, today)).toBe('In use');
  });

  it('comes back when a crop is cleared', () => {
    expect(on('2027-06-30', lettuces, beans)).toBeNull();
    expect(on('2027-07-01', lettuces, beans)?.ground).toEqual(left);
  });

  it('is not what the crops of another bed leave, nor what a crop that stays has taken', () => {
    const elsewhere = aGrown(leek, { id: 'leeks', bedId: 'other' }, today);
    expect(on('2027-06-01', elsewhere)?.next).toBeNull();
    const crowns = aGrown(rhubarb, { actual: { plantOut: '2024-11-20' } }, today);
    expect(on('2030-01-01', crowns)).toBeNull();
  });

  it('has no number of weeks when it is as good as for good', () => {
    const late = aGrown(leek, { id: 'leeks' }, '2026-09-01');
    const gap = gapOn(bed, neighboursIn('bed', [late]), '2026-09-01');
    expect(gap?.next?.noun).toBe('leeks');
    expect(gap && weeksFree(gap, '2026-09-01')).toBeNull();
    expect(gapWords(gap, '2026-09-01')).toMatch(/^Free until leeks in (early|mid|late) \w{3}$/);
    const before = gapOn(bed, neighboursIn('bed', [late]), '2025-01-01');
    expect(gapWords(before, '2025-01-01')).toMatch(/^Free until leeks in \w+ \w{3} 2027$/);
  });
});
