import { describe, expect, it } from 'vitest';
import { garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import type { Bed, GrowItem } from '@/domain/types';
import type { Grown } from '../model/grown';
import { aBed, aGrown, growing } from '../model/test-grown';
import { type Held, handFrom, landIn, type Sketched } from './hand';

const today = '2026-12-24';
const bed = { ...aBed, name: 'Bed 1', plotId: 'plot' } as Bed;
const other = { ...bed, id: 'other', name: 'Bed 2' } as Bed;
const item = {
  id: 'leeks',
  plotId: 'plot',
  cropId: 'leek',
  seasonYear: 2027,
} as GrowItem;
const sketched = (over: Partial<Sketched> = {}): Sketched => ({
  all: [],
  items: [item],
  beds: [bed, other],
  growing: growing(today),
  ...over,
});
const leeks = (over: Partial<Grown['row']> = {}) =>
  aGrown(today, leek, { id: 'plan', growItemId: 'leeks', ...over });
const plan: Held = { kind: 'plan', id: 'plan' };

describe('what is in hand', () => {
  it('is a crop on the grow list, until that has a bed', () => {
    const held: Held = { kind: 'item', id: 'leeks' };
    expect(handFrom(held, sketched())).toMatchObject({
      name: 'Leek',
      wanted: { seasonYear: 2027 },
    });
    expect(handFrom(held, sketched({ all: [leeks()] }))).toBeNull();
    expect(handFrom({ ...held, id: 'gone' }, sketched())).toBeNull();
  });

  it('is any crop of the library that grows in beds, for the season that it can next be had', () => {
    const held: Held = { kind: 'crop', id: 'garlic' };
    const hand = handFrom(held, sketched({ items: [] }));
    expect(hand).toMatchObject({ held, name: 'Garlic', wanted: { seasonYear: 2027 } });
    expect(hand?.subject.plan).toBeUndefined();
    expect(handFrom({ kind: 'crop', id: 'apple' }, sketched())).toBeNull();
    expect(handFrom({ kind: 'crop', id: 'gone' }, sketched())).toBeNull();
  });

  it('is a plan with the sowings that nobody has made, until it is sown itself', () => {
    const series = { successionGroupId: 'plan', methodId: 'direct-sow' } as const;
    const sowings = [0, 1, 2].map((n) =>
      aGrown(today, lettuce, {
        ...series,
        id: n === 0 ? 'plan' : `plan-${n}`,
        successionIndex: n,
        ...(n === 0 && { actual: { sowDirect: '2026-12-01' } }),
      }),
    );
    const now = sketched({ all: sowings });
    expect(handFrom(plan, now)).toBeNull();
    const hand = handFrom({ kind: 'plan', id: 'plan-2' }, now);
    expect(hand?.subject.plan?.plantings.map(({ row }) => row.id)).toEqual(['plan-1', 'plan-2']);
    expect(hand?.subject.plan?.bed).toEqual(bed);
  });
});

describe('where it lands', () => {
  const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;

  it('is the end of the bed that is pointed at', () => {
    const now = sketched({ items: [{ ...item, amount: 'little' }] });
    const hand = handFrom({ kind: 'item', id: 'leeks' }, now);
    if (!hand) throw new Error('nothing in hand');
    const regionAt = (x: number) =>
      landIn(hand.subject, bed, { x, y: 120 }, now).proposal.sowings[0]?.region;
    const [left, right] = [regionAt(50), regionAt(330)];
    expect(left).toMatchObject({ x: 0 });
    expect(right).toMatchObject({ type: 'rect' });
    if (right?.type === 'rect') expect(right.x + right.w).toBe(300);
  });

  it('is the other end for a plan that moves in its own bed, with as many plants', () => {
    const planned = leeks({ region: half, plantCount: 40 });
    const now = sketched({ all: [planned] });
    const hand = handFrom(plan, now);
    if (!hand) throw new Error('nothing in hand');
    const there = landIn(hand.subject, bed, { x: 330, y: 120 }, now);
    expect(there.isSame).toBe(false);
    expect(there.instead).toEqual([planned]);
    const [sowing] = there.proposal.sowings;
    expect(sowing?.fit.count).toBe(40);
    expect(sowing?.region?.type === 'rect' && sowing.region.x).toBeGreaterThan(100);
  });

  it('is where it was when it has all of its bed', () => {
    const now = sketched({ all: [leeks()] });
    const hand = handFrom(plan, now);
    if (!hand) throw new Error('nothing in hand');
    expect(landIn(hand.subject, bed, { x: 330, y: 120 }, now).isSame).toBe(true);
    expect(landIn(hand.subject, other, { x: 330, y: 120 }, now).isSame).toBe(false);
  });

  it('is beside what is there at that time', () => {
    // Garlic stands until July, so leeks that go out in June have half of the bed.
    const now = sketched({
      all: [
        aGrown(today, garlic, { id: 'garlic', region: half, actual: { plantOut: '2026-10-20' } }),
      ],
    });
    const hand = handFrom({ kind: 'item', id: 'leeks' }, now);
    if (!hand) throw new Error('nothing in hand');
    const { proposal } = landIn(hand.subject, bed, { x: 60, y: 120 }, now);
    const region = proposal.sowings[0]?.region;
    expect(region?.type === 'rect' && region.x).toBeGreaterThanOrEqual(150);
  });
});
