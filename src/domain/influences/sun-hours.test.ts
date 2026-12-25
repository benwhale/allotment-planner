import { describe, expect, it } from 'vitest';
import type { Area, Plot, Rect, Structure, Tree } from '../types';
import { type Surroundings, sunLevel, sunOnBed } from '.';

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

  it('lets some of the sun through bare branches, and all of its hours through glass', () => {
    const tree: Tree = {
      ...meta,
      id: 'apple',
      name: 'Apple',
      x: 50,
      y: 100,
      canopyRadiusCm: 200,
      heightCm: 350,
      evergreen: false,
    } as Tree;
    const under = (month: number) => sunBeside({ trees: [tree] }, month);
    const lost = (month: number) => 1 - under(month).hours / under(month).openHours;
    expect(lost(7)).toBeGreaterThan(0.4);
    expect(lost(1)).toBeLessThan(0.35);
    for (const kind of ['greenhouse', 'polytunnel', 'fruitcage'] as const) {
      const inside = sunBeside({ structures: [shed(rect(-50, -50, 200, 300), kind)] });
      expect(inside, kind).toMatchObject({ hours: inside.openHours, shades: [] });
    }
  });
});

it('calls it full sun, part shade or shade by the hours that it shows', () => {
  expect([14, 6, 5.5].map(sunLevel)).toEqual(['full', 'full', 'full']);
  expect([5.4, 3, 2.5].map(sunLevel)).toEqual(['part', 'part', 'part']);
  expect([2.4, 0].map(sunLevel)).toEqual(['shade', 'shade']);
});
