import { describe, expect, it } from 'vitest';
import { leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Rect } from '@/domain/types';
import { testBed } from '@/test/growing';
import { gapOn, gapWords, neighboursIn, weeksFree } from './gaps';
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
    expect(gapWords(gap, '2026-09-01')).toMatch(/^Free until leeks in (early|mid|late) \w{3}/);
  });
});
