import { describe, expect, it } from 'vitest';
import type { Layout } from '@/db';
import type { Area, Plot, Structure, Tree } from '@/domain/types';
import type { ButtAdvice } from '@/domain/water';
import { testBed } from '@/test/growing';
import { inFull, openOnes } from './tips';

const shed = {
  id: 'shed',
  name: 'Shed',
  kind: 'shed',
  shape: { type: 'rect', x: 0, y: 100, w: 240, h: 180 },
} as Structure;
const butt = {
  id: 'butt',
  name: 'Old butt',
  kind: 'waterbutt',
  shape: { type: 'circle', cx: 40, cy: 50, r: 34 },
} as Structure;
const bed = testBed('Bed 3');
const layout: Layout = {
  plot: {} as Plot,
  beds: [bed],
  structures: [shed, butt],
  areas: [
    { id: 'hedge', kind: 'hedge' },
    { id: 'long', kind: 'path', name: 'Long path' },
  ] as Area[],
  trees: [{ id: 'tree', name: 'Bramley' }] as Tree[],
};
const spot = { at: { x: 300, y: 80 }, radiusCm: 40, walkM: 2.7, isShaded: false };
const tip = (over: Partial<ButtAdvice>, narrowed?: string): ButtAdvice => ({
  key: 'tip',
  kind: 'add',
  roofId: 'shed',
  capacityL: 200,
  soaks: 2,
  roofM2: 4,
  yearL: 2400,
  stormL: 33,
  spot: {
    ...spot,
    nearestBedId: bed.id,
    ...(narrowed && { narrows: { pastId: narrowed, fromCm: 80, toCm: 40 } }),
  },
  ...over,
});

describe('a tip in full', () => {
  it('has its place on the map, and the names of what is there', () => {
    const { title, why, place, from } = inFull(tip({}), layout);
    expect(title).toBe('Put a 200 litre butt by the shed');
    expect(why).toContain('nearest to Bed 3.');
    expect(place).toEqual({ type: 'circle', cx: 300, cy: 80, r: 40 });
    expect(from).toBeUndefined();
  });

  it('says what a place is in the way of, whatever that is', () => {
    const past = (id: string) => inFull(tip({}, id), layout).inShort;
    const all = ['shed', 'hedge', 'long', 'tree', bed.id].map(
      (id) => past(id).match(/to get past (.*), which/)?.[1],
    );
    expect(all).toEqual(['the shed', 'the hedge', 'Long path', 'Bramley', 'Bed 3']);
  });

  it('is about the butt that stands there, when there is one', () => {
    const { spot: _, ...link } = tip({ kind: 'link', buttId: 'butt' });
    expect(inFull(link, layout)).toMatchObject({
      title: 'Does the shed fill Old butt?',
      place: butt.shape,
    });
    expect(inFull(link, layout).why).not.toContain('share');
    const sharing = { capacityL: 200, levelL: 0, levelAt: '2026-05-01', roofStructureId: 'shed' };
    const other = { ...butt, id: 'other', name: 'Water butt 2', butt: sharing };
    const both = { ...layout, structures: [...layout.structures, other] };
    expect(inFull(link, both).why).toContain('It would share that with Water butt 2.');
    const move = inFull(tip({ kind: 'move', buttId: 'butt', walkNowM: 6 }), layout);
    expect(move).toMatchObject({
      title: 'Old butt could stand nearer to the beds',
      from: { x: 40, y: 50 },
    });
  });

  it('has no place when there is no room for one, or no bed to be near', () => {
    const { spot: _, ...full } = tip({});
    expect(inFull(full, layout)).not.toHaveProperty('place');
    expect(inFull(full, layout).why).toContain('There is no room for it there');
    expect(inFull(full, { ...layout, beds: [] }).why).toContain('Draw your beds first.');
  });
});

it('leaves out what the user has turned down', () => {
  const tips = [{ key: 'a' }, { key: 'b' }];
  const states = [
    { taskKey: 'a', state: 'dismissed' },
    { taskKey: 'b', state: 'done' },
  ] as const;
  expect(openOnes(tips, states)).toEqual([{ key: 'b' }]);
});
