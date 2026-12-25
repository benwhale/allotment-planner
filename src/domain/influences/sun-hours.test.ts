import { describe, expect, it } from 'vitest';
import type { Area, Plot, Rect, Structure, Tree } from '../types';
import { obstacles, type Surroundings, sunLevel, sunOnBed, sunThroughYear } from '.';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, plotId: 'plot', z: 0 };
const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
/** One metre by two, with north at the top of the map. */
const bed = { shape: rect(0, 0, 100, 200) };
const JUNE = 6;
const DECEMBER = 12;

const around = (over: Partial<Omit<Surroundings, 'plot'>> = {}, north = 0): Surroundings => ({
  plot: { northBearingDeg: north } satisfies Partial<Plot>,
  trees: [],
  areas: [],
  structures: [],
  ...over,
});
const hedge = (shape: Rect, over: Partial<Area> = {}): Area => ({
  ...meta,
  id: 'hedge',
  name: 'Hedge',
  kind: 'hedge',
  shape,
  heightCm: 250,
  evergreen: true,
  ...over,
});
const shed = (shape: Rect, kind: Structure['kind'] = 'shed'): Structure => ({
  ...meta,
  id: kind,
  name: kind,
  kind,
  shape,
});
const apple: Tree = {
  ...meta,
  id: 'apple',
  name: 'Apple',
  x: 150,
  y: 60,
  canopyRadiusCm: 200,
  heightCm: 350,
  evergreen: false,
};
const sunBeside = (things: Partial<Omit<Surroundings, 'plot'>>, month = JUNE, north = 0) =>
  sunOnBed(bed, around(things, north), month);

describe('sunOnBed', () => {
  it('gives an open bed all the hours that the sun is well up', () => {
    const june = sunBeside({});
    expect(june.hours).toBeCloseTo(june.openHours, 5);
    expect(june).toMatchObject({ openHours: 14, shades: [] });
    expect(sunBeside({}, 3).openHours).toBeCloseTo(9, 0);
    expect(sunBeside({}, DECEMBER).openHours).toBeCloseTo(4, 0);
  });

  it('knows a bed that is an L of narrow borders', () => {
    const points: [number, number][] = [
      [0, 0],
      [60, 0],
      [60, 540],
      [600, 540],
      [600, 600],
      [0, 600],
    ];
    const { hours, openHours } = sunOnBed({ shape: { type: 'polygon', points } }, around(), JUNE);
    expect(hours).toBeCloseTo(openHours, 5);
  });

  it('says what keeps the sun off, and when', () => {
    const shadeOf = (shape: Rect, north = 0) =>
      sunBeside({ areas: [hedge(shape)] }, JUNE, north).shades.map((s) => [s.name, s.when]);
    const [east, west, south] = [
      rect(150, -300, 60, 800),
      rect(-110, -300, 60, 800),
      rect(-300, 210, 700, 60),
    ];
    expect(shadeOf(east)).toEqual([['Hedge', 'morning']]);
    expect(shadeOf(west)).toEqual([['Hedge', 'afternoon']]);
    // The midday sun of June stands so high that a hedge to the south hardly matters, but it is all there is.
    expect(sunBeside({ areas: [hedge(south)] }, 3).shades[0]?.hours).toBeGreaterThan(2);
    expect(shadeOf(rect(-300, -270, 700, 60))).toEqual([]);
    // With north to the right of the map, its top is the west.
    expect(shadeOf(rect(-300, -120, 700, 60), 90)).toEqual([['Hedge', 'afternoon']]);
  });

  it('gives each thing its own hours, the most first, and the bed what they leave together', () => {
    const near = shed(rect(-250, 0, 200, 200));
    const far = hedge(rect(300, -300, 60, 800));
    const { hours, openHours, shades } = sunBeside({ structures: [near], areas: [far] });
    expect(shades.map((s) => s.id)).toEqual(['shed', 'hedge']);
    const [a = 0, b = 0] = shades.map((s) => s.hours);
    expect(a).toBeGreaterThan(b);
    // One shades the evening and the other the morning, so they add up.
    expect(openHours - hours).toBeCloseTo(a + b, 1);
    const twice = sunBeside({
      areas: [far, { ...far, id: 'behind', shape: rect(380, -300, 60, 800) }],
    });
    // The one behind it takes hardly anything more.
    const alone = sunBeside({ areas: [far] });
    expect(alone.hours - twice.hours).toBeLessThan(0.3);
  });

  it('counts the dappled light under a tree as shade, but not all of it between bare branches', () => {
    const under = (month: number) =>
      sunOnBed({ shape: rect(0, 0, 300, 120) }, around({ trees: [apple] }), month);
    // Only the lower sun of morning and evening shines in below its crown.
    expect(sunLevel(under(JUNE).hours)).toBe('part');
    const late = under(2);
    expect(late.hours).toBeLessThan(late.openHours);
    expect(late.hours / late.openHours).toBeGreaterThan(0.7);
  });

  it('never calls a bed right under a tree full sun, however tall the tree has grown', () => {
    // A bush keeps its short stem, so it lets no more sun in below its crown when it is taller.
    const under = (tree: Partial<Tree>) =>
      sunOnBed({ shape: rect(90, 0, 120, 120) }, around({ trees: [{ ...apple, ...tree }] }), JUNE);
    for (const heightCm of [200, 300, 400, 450, 500, 800]) {
      const { hours } = under({ canopyRadiusCm: 150, heightCm });
      expect(sunLevel(hours), `${heightCm} cm`).not.toBe('full');
    }
    const holly = { canopyRadiusCm: 400, heightCm: 1000, evergreen: true };
    expect(sunLevel(under(holly).hours)).toBe('shade');
  });

  it('counts a long row of trees as it stands, not by a few places that all lie under one', () => {
    // Five small apples, 3 m apart in a bed 13 m long. A fine grid gives 1.7 hours, and 5.9 if the
    // row runs from north to south.
    const row = [0, 1, 2, 3, 4].map((i) => ({
      ...apple,
      id: `apple ${i}`,
      x: 50 + i * 300,
      canopyRadiusCm: 135,
      heightCm: 270,
    }));
    const along = (north: number) =>
      sunOnBed({ shape: rect(0, 0, 1300, 120) }, around({ trees: row }, north), JUNE).hours;
    expect(Math.abs(along(0) - 1.7)).toBeLessThan(0.3);
    expect(Math.abs(along(90) - 5.9)).toBeLessThan(0.3);
  });

  it('goes by what a gardener calls shade, however much light gets through', () => {
    const taken = (things: Partial<Surroundings>, date = '2026-07-15') =>
      obstacles(around(things)).map((thing) => thing.sunTaken(date));
    const kinds = ['shed', 'bench', 'greenhouse', 'polytunnel', 'fruitcage'] as const;
    const structures = kinds.map((kind) => shed(rect(0, 0, 100, 100), kind));
    expect(taken({ structures })).toEqual([1, 1, 0, 0, 0]);
    const trees = [apple, { ...apple, evergreen: true }];
    expect(taken({ trees })).toEqual([1, 1]);
    expect(taken({ trees }, '2026-02-15')).toEqual([0.3, 1]);
    // Its leaves are half out by the middle of April.
    expect(taken({ trees: [apple] }, '2026-04-15')[0]).toBeCloseTo(0.65, 5);
    // A bare hedge is denser than the branches of a tree.
    const beech = [hedge(rect(0, 0, 100, 100), { evergreen: false })];
    expect(taken({ areas: beech }, '2026-02-15')[0]).toBeCloseTo(0.38, 5);
    expect(taken({ areas: beech })).toEqual([1]);
  });

  it('lets the sun into a tunnel, a greenhouse and a cage', () => {
    for (const kind of ['greenhouse', 'polytunnel', 'fruitcage'] as const) {
      const inside = sunBeside({ structures: [shed(rect(-50, -50, 200, 300), kind)] });
      expect(inside, kind).toMatchObject({ hours: inside.openHours, shades: [] });
    }
  });
});

it('goes through the year from January to December', () => {
  // A long hedge to the south keeps off the low sun of winter, and none of it in summer.
  const south = { areas: [hedge(rect(-2000, 500, 4000, 60), { heightCm: 180 })] };
  const year = sunThroughYear(bed, around(south));
  expect(year).toHaveLength(12);
  expect(year[JUNE - 1]).toEqual(sunBeside(south, JUNE));
  expect(year[JUNE - 1]).toMatchObject({ hours: 14, shades: [] });
  expect(year[DECEMBER - 1]?.hours).toBeLessThan(0.5);
  // The sun is well up for only four hours then, so it shades the bed all day long.
  expect(year[DECEMBER - 1]?.shades[0]).toMatchObject({ name: 'Hedge', when: 'day' });
});

it('calls it full sun, part shade or shade by the hours that it shows', () => {
  expect([14, 6, 5.5].map(sunLevel)).toEqual(['full', 'full', 'full']);
  expect([5.4, 3, 2.5].map(sunLevel)).toEqual(['part', 'part', 'part']);
  expect([2.4, 0].map(sunLevel)).toEqual(['shade', 'shade']);
});
