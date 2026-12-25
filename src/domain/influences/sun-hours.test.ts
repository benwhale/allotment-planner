import { describe, expect, it } from 'vitest';
import type { Area, Plot, Rect, Structure, Tree } from '../types';
import { type Surroundings, sunLevel, sunOnBed, sunThroughYear } from '.';
import { sunTaken } from './sun-hours';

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

  it('counts the dappled light under a tree as shade, but not all of it between bare branches', () => {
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
    const under = (month: number) =>
      sunOnBed({ shape: rect(0, 0, 300, 120) }, around({ trees: [apple] }), month);
    // Only the lower sun of morning and evening shines in below its crown.
    expect(sunLevel(under(JUNE).hours)).toBe('part');
    const holly = { ...apple, canopyRadiusCm: 400, heightCm: 1000, evergreen: true };
    for (const month of [JUNE, DECEMBER]) {
      const { hours } = sunOnBed(
        { shape: rect(0, 0, 300, 120) },
        around({ trees: [holly] }),
        month,
      );
      expect(sunLevel(hours)).not.toBe('full');
    }
    const late = under(2);
    expect(late.hours).toBeLessThan(late.openHours);
    expect(late.hours / late.openHours).toBeGreaterThan(0.7);
  });

  it('goes by what a gardener calls shade, however much light gets through', () => {
    // A shed, a hedge in leaf, a tree in leaf, bare branches, a polytunnel, glass and a net.
    expect([1, 0.95, 0.75, 0.3, 0.25, 0.2, 0.1].map(sunTaken)).toEqual([1, 1, 1, 0.3, 0, 0, 0]);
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
