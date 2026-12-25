import { describe, expect, it } from 'vitest';
import { contains, rotatePoint, type Vec } from '../geometry';
import type { Polygon, Rect } from '../types';
import { type Fit, fitAmong, fitBeside, fitPlants, type Spacing } from '.';

const bed: Rect = { type: 'rect', x: 0, y: 0, w: 240, h: 120 };
const cornSpacing: Spacing = { inRowCm: 40, betweenRowCm: 40 };
const corn = fitPlants(bed, cornSpacing, 'block');
const parsnips = fitPlants(bed, { inRowCm: 15, betweenRowCm: 30 }, 'rows');
const beans: Spacing = { inRowCm: 20, betweenRowCm: 60 };
const lettuce: Spacing = { inRowCm: 15, betweenRowCm: 30 };
const radish: Spacing = { inRowCm: 3, betweenRowCm: 15 };
const squash: Spacing = { inRowCm: 100, betweenRowCm: 100 };

/** 3.2 by 3 m, with a path of 60 cm that runs half way into it. */
const withPath: Polygon = {
  type: 'polygon',
  points: [
    ...[
      [0, 0],
      [320, 0],
      [320, 300],
      [190, 300],
    ],
    ...[
      [190, 150],
      [130, 150],
      [130, 300],
      [0, 300],
    ],
  ] as [number, number][],
};

const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
/** How near any plant of the one stands to any of the other. */
const nearest = (a: Fit, b: Fit) =>
  Math.min(...a.positions.flatMap((p) => b.positions.map((q) => apart(p, q))));

describe('climbers', () => {
  it('stand one at the foot of each plant of the host', () => {
    const fit = fitAmong(bed, corn, 'climbs', { spacing: beans, layout: 'rows' });
    expect(corn.count).toBe(18);
    expect(fit).toMatchObject({ count: 18, capacity: 18, rows: 3, pattern: 'beside' });
    for (const [i, p] of fit.positions.entries()) {
      expect(apart(p, corn.positions[i] as Vec)).toBeCloseTo(8);
    }
  });

  it('go in as many as are wanted, and there is one place at each plant to climb', () => {
    const guest = { spacing: beans, layout: 'rows' as const };
    expect(fitAmong(bed, corn, 'climbs', { ...guest, plantCount: 5 })).toMatchObject({
      count: 5,
      capacity: 18,
    });
    // More than fit is still what was sown there, as for a crop by itself.
    const many = fitAmong(bed, corn, 'climbs', { ...guest, plantCount: 40 });
    expect(many).toMatchObject({ count: 40, capacity: 18 });
    expect(many.positions).toHaveLength(18);
    expect(fitAmong(bed, corn, 'climbs', { ...guest, layout: 'single' })).toMatchObject({
      count: 1,
      capacity: 1,
    });
  });
});

describe('what sprawls below a tall crop', () => {
  it('gets a square metre each, in the gaps between four plants', () => {
    const fit = fitAmong(bed, corn, 'covers', { spacing: squash, layout: 'rows' });
    expect(fit).toMatchObject({ count: 2, pattern: 'gaps', tight: false });
    expect(nearest(fit, corn)).toBeCloseTo(Math.hypot(20, 20));
    const [one, other] = fit.positions;
    expect(apart(one as Vec, other as Vec)).toBeGreaterThanOrEqual(75);
    // Each in a lane of its own, rather than side by side in one of the two.
    expect(new Set(fit.positions.map(({ y }) => Math.round(y))).size).toBe(2);
  });

  it('stands where there is most room when the tall crop is thin on the ground', () => {
    const three = fitPlants(bed, { inRowCm: 50, betweenRowCm: 70 }, 'rows', { plantCount: 3 });
    const fit = fitAmong(bed, three, 'covers', { spacing: squash, layout: 'rows' });
    const [one, other] = fit.positions;
    expect(fit.count).toBe(2);
    expect(nearest(fit, three)).toBeGreaterThan(30);
    expect(apart(one as Vec, other as Vec)).toBeGreaterThanOrEqual(75);
  });

  it('keeps off others, and stays on its ground however small that is', () => {
    const lettuces = fitPlants(bed, lettuce, 'rows');
    const taken = { spacing: squash, layout: 'rows' as const, others: [lettuces], plantCount: 1 };
    expect(fitAmong(bed, corn, 'covers', taken)).toMatchObject({ count: 1, tight: true });
    const half = { ...lettuces, positions: lettuces.positions.filter((p) => p.x < 120) };
    const fit = fitAmong(bed, corn, 'covers', { ...taken, others: [half] });
    expect(fit).toMatchObject({ count: 1, tight: false });
    expect(nearest(fit, half)).toBeGreaterThan(28);

    for (const cm of [30, 45, 70]) {
      const spot: Rect = { ...bed, w: cm, h: cm };
      const host = fitPlants(spot, { inRowCm: 60, betweenRowCm: 60 }, 'rows');
      const { positions, tight } = fitAmong(spot, host, 'covers', taken);
      expect({ cm, tight, inside: positions.every((p) => contains(spot, p)) }).toEqual({
        cm,
        tight: true,
        inside: true,
      });
    }
  });

  it('leaves a path that runs into the bed free', () => {
    const lettuces = fitPlants(withPath, lettuce, 'rows');
    for (const inRowCm of [40, 50, 75]) {
      const host = fitPlants(withPath, { inRowCm, betweenRowCm: 40 }, 'block');
      for (const way of ['covers', 'between'] as const) {
        const guest = { spacing: squash, layout: 'rows' as const, others: [lettuces] };
        const { positions } = fitAmong(withPath, host, way, guest);
        expect({ inRowCm, way, inside: positions.every((p) => contains(withPath, p)) }).toEqual({
          inRowCm,
          way,
          inside: true,
        });
      }
    }
  });

  it('is spread over the ground when fewer are wanted', () => {
    const long: Rect = { ...bed, w: 600 };
    const host = fitPlants(long, cornSpacing, 'block');
    const guest = { spacing: squash, layout: 'rows' as const };
    const fit = fitAmong(long, host, 'covers', { ...guest, plantCount: 2 });
    expect(fit).toMatchObject({ count: 2, capacity: 6 });
    const xs = fit.positions.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(250);
    expect(Math.max(...xs)).toBeGreaterThan(350);
  });
});

describe('rows between those of the host', () => {
  const between = { layout: 'rows' as const };

  it('run half way, at their own distance along the row', () => {
    const fit = fitAmong(bed, parsnips, 'between', { ...between, spacing: radish });
    expect(parsnips.rows).toBe(4);
    expect(fit).toMatchObject({ rows: 3, count: 240, pattern: 'rows', inRowCm: 3 });
    expect([...new Set(fit.positions.map((p) => p.y))]).toEqual([30, 60, 90]);
    expect(nearest(fit, parsnips)).toBeGreaterThanOrEqual(15);
  });

  it('follow the host when the bed is turned', () => {
    const turned: Rect = { ...bed, rotationDeg: 20 };
    const host = fitPlants(turned, { inRowCm: 15, betweenRowCm: 30 }, 'rows');
    const fit = fitAmong(turned, host, 'between', { ...between, spacing: lettuce });
    expect(fit.rowDirectionDeg).toBe(host.rowDirectionDeg);
    expect(fit.positions.every((p) => contains(turned, p))).toBe(true);
    const levels = (f: Fit) =>
      new Set(f.positions.map((p) => Math.round(rotatePoint(p, { x: 0, y: 0 }, -20).y)));
    expect([...levels(fit)].some((y) => levels(host).has(y))).toBe(false);
  });

  it('stand between the plants themselves in a bed with one row', () => {
    const narrow: Rect = { ...bed, h: 40 };
    const host = fitPlants(narrow, { inRowCm: 60, betweenRowCm: 75 }, 'rows');
    const fit = fitAmong(narrow, host, 'between', { ...between, spacing: lettuce });
    expect(host.rows).toBe(1);
    expect(fit.count).toBeGreaterThan(0);
    expect(nearest(fit, host)).toBeGreaterThanOrEqual(15);
  });

  it('keep off what is there already, and say so when that leaves no room', () => {
    const early = fitAmong(bed, corn, 'covers', { spacing: squash, layout: 'rows' });
    const free = fitAmong(bed, corn, 'between', { ...between, spacing: lettuce });
    const fit = fitAmong(bed, corn, 'between', { ...between, spacing: lettuce, others: [early] });
    expect(fit.count).toBeLessThan(free.count);
    expect(nearest(fit, early)).toBeGreaterThan(15);

    const rows = fitAmong(bed, parsnips, 'between', { ...between, spacing: radish });
    const crowded = fitAmong(bed, parsnips, 'between', {
      ...between,
      spacing: lettuce,
      others: [rows],
    });
    expect(crowded).toMatchObject({ count: 1, tight: true });
  });
});

describe('a crop with nobody to go by', () => {
  it('stands as if it were alone, but not on top of the others', () => {
    const joining = { spacing: beans, layout: 'rows' as const };
    const alone = fitPlants(bed, beans, 'rows');
    expect(fitBeside(bed, joining)).toEqual(alone);
    expect(fitBeside(bed, { ...joining, plantCount: 5 })).toEqual(
      fitPlants(bed, beans, 'rows', { plantCount: 5 }),
    );
    const two = fitAmong(bed, corn, 'covers', { spacing: squash, layout: 'rows' });
    const fit = fitBeside(bed, { ...joining, others: [two] });
    expect(fit.count).toBeLessThan(alone.count);
    expect(fit.count).toBeGreaterThan(alone.count / 2);
    expect(nearest(fit, two)).toBeGreaterThanOrEqual(20);
    // Every place is taken by the same crop.
    expect(fitBeside(bed, { ...joining, others: [alone] })).toMatchObject({
      count: 1,
      tight: true,
    });
  });
});

it('goes by itself where the ground of the host is elsewhere', () => {
  const right: Rect = { ...bed, x: 300 };
  const joining = { spacing: lettuce, layout: 'rows' as const };
  expect(fitAmong(right, corn, 'between', joining)).toEqual(fitPlants(right, lettuce, 'rows'));
});

it('counts seed that is scattered below the host by area, without places', () => {
  const clover: Spacing = { inRowCm: 3, betweenRowCm: 15 };
  const fit = fitAmong(bed, corn, 'under', { spacing: clover, layout: 'broadcast' });
  expect(fit).toMatchObject({ pattern: 'scatter', positions: [], count: 640 });
});
