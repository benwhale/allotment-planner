import { describe, expect, it } from 'vitest';
import { contains, rotatePoint, type Vec } from '../geometry';
import type { Rect } from '../types';
import { type Fit, fitAmong, fitPlants, type Spacing } from '.';

const bed: Rect = { type: 'rect', x: 0, y: 0, w: 240, h: 120 };
const cornSpacing: Spacing = { inRowCm: 40, betweenRowCm: 40 };
const corn = fitPlants(bed, cornSpacing, 'block');
const parsnips = fitPlants(bed, { inRowCm: 15, betweenRowCm: 30 }, 'rows');
const beans: Spacing = { inRowCm: 20, betweenRowCm: 60 };
const lettuce: Spacing = { inRowCm: 15, betweenRowCm: 30 };
const radish: Spacing = { inRowCm: 3, betweenRowCm: 15 };
const squash: Spacing = { inRowCm: 100, betweenRowCm: 100 };

const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/** How near any plant of the one stands to any of the other. */
const nearest = (a: Fit, b: Fit) =>
  Math.min(...a.positions.flatMap((p) => b.positions.map((q) => apart(p, q))));

describe('climbers', () => {
  it('stand one at the foot of each plant of the host', () => {
    const fit = fitAmong(bed, corn, { way: 'climbs', spacing: beans, layout: 'rows' });
    expect(corn.count).toBe(18);
    expect(fit).toMatchObject({ count: 18, capacity: 18, rows: 3, pattern: 'beside' });
    for (const [i, p] of fit.positions.entries()) {
      expect(apart(p, corn.positions[i] as Vec)).toBeCloseTo(8);
    }
  });

  it('go in as many as are wanted, but no more than there are to climb', () => {
    const guest = { way: 'climbs' as const, spacing: beans, layout: 'rows' as const };
    expect(fitAmong(bed, corn, { ...guest, plantCount: 5 })).toMatchObject({
      count: 5,
      capacity: 18,
    });
    expect(fitAmong(bed, corn, { ...guest, plantCount: 40 })).toMatchObject({ count: 18 });
  });
});

describe('what sprawls below a tall crop', () => {
  it('gets a square metre each, in the gaps between four plants', () => {
    const fit = fitAmong(bed, corn, { way: 'covers', spacing: squash, layout: 'rows' });
    expect(fit).toMatchObject({ count: 2, tight: false });
    expect(nearest(fit, corn)).toBeCloseTo(Math.hypot(20, 20));
    const [one, other] = fit.positions;
    expect(apart(one as Vec, other as Vec)).toBeGreaterThan(80);
  });

  it('is spread over the ground when fewer are wanted', () => {
    const long: Rect = { ...bed, w: 600 };
    const host = fitPlants(long, cornSpacing, 'block');
    const guest = { way: 'covers' as const, spacing: squash, layout: 'rows' as const };
    const fit = fitAmong(long, host, { ...guest, plantCount: 2 });
    expect(fit).toMatchObject({ count: 2, capacity: 6 });
    const xs = fit.positions.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(250);
    expect(Math.max(...xs)).toBeGreaterThan(350);
  });
});

describe('rows between those of the host', () => {
  const between = { way: 'between' as const, layout: 'rows' as const };

  it('run half way, at their own distance along the row', () => {
    const fit = fitAmong(bed, parsnips, { ...between, spacing: radish });
    expect(parsnips.rows).toBe(4);
    expect(fit).toMatchObject({ rows: 3, count: 240, pattern: 'rows', inRowCm: 3 });
    expect([...new Set(fit.positions.map((p) => p.y))]).toEqual([30, 60, 90]);
    expect(nearest(fit, parsnips)).toBeGreaterThanOrEqual(15);
  });

  it('follow the host when the bed is turned', () => {
    const turned: Rect = { ...bed, rotationDeg: 20 };
    const host = fitPlants(turned, { inRowCm: 15, betweenRowCm: 30 }, 'rows');
    const fit = fitAmong(turned, host, { ...between, spacing: lettuce });
    expect(fit.rowDirectionDeg).toBe(host.rowDirectionDeg);
    expect(fit.positions.every((p) => contains(turned, p))).toBe(true);
    const levels = (f: Fit) =>
      new Set(f.positions.map((p) => Math.round(rotatePoint(p, { x: 0, y: 0 }, -20).y)));
    expect([...levels(fit)].some((y) => levels(host).has(y))).toBe(false);
  });

  it('stand between the plants themselves in a bed with one row', () => {
    const narrow: Rect = { ...bed, h: 40 };
    const host = fitPlants(narrow, { inRowCm: 60, betweenRowCm: 75 }, 'rows');
    const fit = fitAmong(narrow, host, { ...between, spacing: lettuce });
    expect(host.rows).toBe(1);
    expect(fit.count).toBeGreaterThan(0);
    expect(nearest(fit, host)).toBeGreaterThanOrEqual(15);
  });

  it('keep off what is there already, and say so when that leaves no room', () => {
    const early = fitAmong(bed, corn, { way: 'covers', spacing: squash, layout: 'rows' });
    const free = fitAmong(bed, corn, { ...between, spacing: lettuce });
    const fit = fitAmong(bed, corn, { ...between, spacing: lettuce, others: [early] });
    expect(fit.count).toBeLessThan(free.count);
    expect(nearest(fit, early)).toBeGreaterThan(15);

    const rows = fitAmong(bed, parsnips, { ...between, spacing: radish });
    const crowded = fitAmong(bed, parsnips, { ...between, spacing: lettuce, others: [rows] });
    expect(crowded).toMatchObject({ count: 1, tight: true });
  });
});

it('counts seed that is scattered below the host by area, without places', () => {
  const clover: Spacing = { inRowCm: 3, betweenRowCm: 15 };
  const fit = fitAmong(bed, corn, { way: 'under', spacing: clover, layout: 'broadcast' });
  expect(fit).toMatchObject({ pattern: 'scatter', positions: [], count: 640 });
});
