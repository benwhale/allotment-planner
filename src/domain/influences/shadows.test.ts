import { describe, expect, it } from 'vitest';
import { boundsOfPoints } from '../geometry';
import type { Area, Plot, Structure, Tree } from '../types';
import { type Surroundings, shadowsAt, solarHour, sunlitShare } from '.';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, plotId: 'plot', z: 0 };
const JUNE = '2026-06-15';
const DECEMBER = '2026-12-15';
/** Two metres each way, and two high, with its middle at 0, 0. */
const shed: Structure = {
  ...meta,
  id: 'shed',
  name: 'Shed',
  kind: 'shed',
  shape: { type: 'rect', x: -100, y: -100, w: 200, h: 200 },
  heightCm: 200,
};
const tree: Tree = {
  ...meta,
  id: 'apple',
  name: 'Apple',
  x: 0,
  y: 0,
  canopyRadiusCm: 100,
  heightCm: 400,
  evergreen: false,
};

const around = (over: Partial<Omit<Surroundings, 'plot'>>, north = 0): Surroundings => ({
  plot: { northBearingDeg: north } satisfies Partial<Plot>,
  trees: [],
  areas: [],
  structures: [],
  ...over,
});
/** How far the only shadow reaches each way. */
function reach(place: Surroundings, date: string, hour: number) {
  const shadows = shadowsAt(place, date, hour) ?? [];
  expect(shadows).toHaveLength(1);
  const { x, y, w, h } = boundsOfPoints(shadows[0]?.outlines.flat() ?? []);
  return { left: x, right: x + w, top: y, bottom: y + h };
}

describe('the time by the sun', () => {
  it('is an hour behind the clock in summer time, and a little more in the west', () => {
    expect(solarHour(13, JUNE)).toBeCloseTo(11.9, 1);
    expect(solarHour(12, DECEMBER)).toBeCloseTo(12, 1);
    // In early November the sun is 16 minutes ahead, and in February 14 behind.
    const greenwich = { lon: 0, timezone: 'Europe/London' };
    expect((solarHour(12, '2026-11-03', greenwich) - 12) * 60).toBeCloseTo(16.4, 0);
    expect((solarHour(12, '2026-02-11', greenwich) - 12) * 60).toBeCloseTo(-14.5, 0);
  });

  it('goes by the time zone of the plot', () => {
    expect(solarHour(12, JUNE, { lon: 172.6, timezone: 'Pacific/Auckland' })).toBeCloseTo(11.5, 1);
  });
});

describe('shadowsAt', () => {
  it('throws a short shadow to the north at noon in June, and a long one in December', () => {
    const june = reach(around({ structures: [shed] }), JUNE, 13);
    // The sun is 60° up at 53° north: 200 cm throws 114 cm.
    expect(june.top).toBeCloseTo(-215, -1);
    expect(june.bottom).toBeCloseTo(100, 0);
    const december = reach(around({ structures: [shed] }), DECEMBER, 12);
    // It is 14° up.
    expect(december.top).toBeLessThan(-850);
  });

  it('throws it away from the sun, whichever way the map lies', () => {
    const morning = reach(around({ structures: [shed] }), JUNE, 8);
    expect(morning.left).toBeLessThan(-250);
    expect(morning.right).toBeCloseTo(100, 0);
    const evening = reach(around({ structures: [shed] }), JUNE, 18);
    expect(evening.right).toBeGreaterThan(250);
    // With north to the right of the map, noon's shadow falls to the right.
    const turned = reach(around({ structures: [shed] }, 90), JUNE, 13);
    expect(turned.right).toBeCloseTo(215, -1);
    expect(turned.top).toBeGreaterThan(-110); // six minutes before the sun is due south
  });

  it('lets the sun in under a tree', () => {
    const { left, right } = reach(around({ trees: [tree] }), JUNE, 18);
    // The crown starts a metre up, so its shadow starts away from the trunk.
    expect(left).toBeGreaterThan(20);
    expect(right).toBeGreaterThan(500);
  });

  it('fills as one shape, because every outline runs the same way round', () => {
    const hedge: Area = {
      ...meta,
      id: 'hedge',
      kind: 'hedge',
      shape: {
        type: 'polygon',
        points: [
          [0, 0],
          [0, 300],
          [60, 300],
          [60, 60],
          [300, 60],
          [300, 0],
        ],
      },
    };
    for (const hour of [8, 12, 17]) {
      const shadows = shadowsAt(around({ areas: [hedge], trees: [tree] }), JUNE, hour) ?? [];
      expect(shadows.map((s) => s.id)).toEqual(['apple', 'hedge']);
      for (const ring of shadows.flatMap((s) => s.outlines)) {
        const area = ring.reduce((sum, a, i) => {
          const b = ring[(i + 1) % ring.length] ?? a;
          return sum + a.x * b.y - b.x * a.y;
        }, 0);
        expect(area).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('is thin under branches that are not in full leaf, and glass throws none', () => {
    const isThin = (place: Surroundings, date: string) =>
      shadowsAt(place, date, 12)?.map((shadow) => shadow.isThin);
    expect(isThin(around({ trees: [tree] }), JUNE)).toEqual([false]);
    expect(isThin(around({ trees: [tree] }), '2026-04-15')).toEqual([true]);
    expect(isThin(around({ trees: [tree] }), DECEMBER)).toEqual([true]);
    expect(isThin(around({ structures: [{ ...shed, kind: 'greenhouse' }] }), JUNE)).toEqual([]);
  });

  it('has none while the sun is down', () => {
    expect(shadowsAt(around({ structures: [shed] }), DECEMBER, 18)).toBeNull();
  });
});

describe('sunlitShare', () => {
  const lit = (x: number, hour: number, things = around({ structures: [shed] }), date = JUNE) =>
    sunlitShare({ shape: { type: 'rect', x, y: -50, w: 100, h: 100 } }, things, date, hour);

  it('is how much of a bed no shadow lies on', () => {
    // In the evening the shadow of the shed reaches 2.5 m to the east of it.
    expect(lit(110, 18)).toBe(0);
    expect(lit(-250, 18)).toBe(1);
    expect(lit(110, 9)).toBe(1);
    const { right } = reach(around({ structures: [shed] }), JUNE, 18);
    expect(lit(right - 50, 18)).toBeCloseTo(0.5, 0);
    expect(lit(right + 10, 18)).toBe(1);
  });

  it('agrees with the shadows that are drawn: some light between bare branches, all of it under glass', () => {
    const [orchard, glass] = [
      around({ trees: [tree] }),
      around({ structures: [{ ...shed, kind: 'greenhouse' }] }),
    ];
    expect(lit(-50, 13, orchard)).toBeLessThan(0.2);
    // At noon in December the sun is so low that it shines in below the crown.
    expect(lit(-50, 12, orchard, DECEMBER)).toBe(1);
    expect(lit(-50, 13, glass)).toBe(1);
  });

  it('is nothing while the sun is down', () => {
    expect(lit(110, 23)).toBe(0);
  });
});
