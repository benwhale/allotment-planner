import { describe, expect, it } from 'vitest';
import starter from '../../../docs/starter-plot.json';
import type { Area, Bed, Rect, Structure, Tree } from '../types';
import {
  bedsDrawnOnBy,
  influenceOn,
  influencesOnBed,
  leafFactor,
  obstacles,
  rootsAbove,
  rootZones,
  type Surroundings,
  sunPosition,
  uptakePerEt0,
} from '.';
import { energyLost, isBehind, towards } from './sun';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, plotId: 'plot' };
const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });

/** The worked example of research 03 §3.2: 2 m canopy, roots to 5 m. */
const apple: Tree = {
  ...meta,
  id: 'apple',
  name: 'Apple tree',
  cropId: 'apple',
  x: 0,
  y: 0,
  canopyRadiusCm: 200,
  heightCm: 350,
  evergreen: false,
};
const hedge: Area = {
  ...meta,
  id: 'hedge',
  name: 'East hedge',
  kind: 'hedge',
  heightCm: 180,
  z: 0,
  shape: rect(1000, -2000, 40, 4000),
};
const structure = (kind: Structure['kind'], shape: Rect, heightCm?: number): Structure => ({
  ...meta,
  id: kind,
  name: kind,
  kind,
  z: 0,
  shape,
  ...(heightCm ? { heightCm } : {}),
});
const around = (over: Partial<Surroundings> = {}): Surroundings => ({
  plot: { northBearingDeg: 0 },
  trees: [],
  areas: [],
  structures: [],
  ...over,
});
const JULY = '2026-07-15';
const JANUARY = '2026-01-15';

describe('tree roots', () => {
  it('reproduces the worked example: about 1.2 mm a day under the canopy at 4 mm of ET0', () => {
    const under = influencesOnBed({ shape: rect(-50, -50, 100, 100) }, around({ trees: [apple] }));
    expect(influenceOn(under, JULY).uptakePerEt0 * 4).toBeCloseTo(1.23, 2);
  });

  it('are mostly as deep as those of vegetables', () => {
    expect(rootsAbove(0)).toBe(0);
    expect(rootsAbove(30)).toBeCloseTo(0.65, 2);
    // A grown apple tree took 70% of its water from the top 40 cm.
    expect(Math.abs(rootsAbove(40) - 0.7)).toBeLessThan(0.06);
    // The Forestry Commission's note on root depth: 80 to 90%, and 90 to 99%.
    expect(rootsAbove(60)).toBeGreaterThan(0.8);
    expect(rootsAbove(60)).toBeLessThan(0.9);
    expect(rootsAbove(100)).toBeGreaterThan(0.9);
    expect(rootsAbove(100)).toBeLessThan(0.99);
  });

  it('leaves a bed six metres away alone', () => {
    const far = influencesOnBed({ shape: rect(600, -60, 300, 120) }, around({ trees: [apple] }));
    expect(far.roots).toEqual([]);
    expect(influenceOn(far, JULY)).toMatchObject({ uptakePerEt0: 0, rainLostFrac: 0 });
  });

  it('fades between the canopy and the root edge', () => {
    const [zone] = rootZones({ trees: [apple], areas: [] });
    if (!zone) throw new Error('no zone');
    const at = (x: number) => uptakePerEt0(zone, { x, y: 0 });
    expect(at(0)).toBeCloseTo(at(199), 5);
    expect(at(350)).toBeCloseTo(at(0) / 2, 5);
    expect(at(500)).toBe(0);
  });

  it.each([
    ['a tree', { trees: [apple], areas: [] }],
    ['a hedge', { trees: [], areas: [{ ...hedge, shape: rect(-300, -50, 600, 100) }] }],
  ])('takes in total what %s drinks', (_, place) => {
    const [zone] = rootZones(place);
    if (!zone) throw new Error('no zone');
    let litres = 0;
    for (let x = -795; x < 800; x += 10) {
      for (let y = -795; y < 800; y += 10) litres += uptakePerEt0(zone, { x, y }) * 0.01;
    }
    expect(litres / zone.litresPerEt0).toBeCloseTo(1, 1);
  });

  it('only counts while there are leaves', () => {
    const bed = influencesOnBed({ shape: rect(-50, -50, 100, 100) }, around({ trees: [apple] }));
    expect(influenceOn(bed, JULY).rainLostFrac).toBeCloseTo(0.15, 5);
    expect(influenceOn(bed, JANUARY)).toMatchObject({ uptakePerEt0: 0, rainLostFrac: 0 });
    const spring = influenceOn(bed, '2026-04-16').uptakePerEt0;
    expect(spring).toBeGreaterThan(0);
    expect(spring).toBeLessThan(influenceOn(bed, JULY).uptakePerEt0 * 0.6);
  });

  it('keeps an evergreen drinking all year', () => {
    const bed = influencesOnBed(
      { shape: rect(-50, -50, 100, 100) },
      around({ trees: [{ ...apple, evergreen: true }] }),
    );
    expect(influenceOn(bed, JANUARY).uptakePerEt0).toBe(influenceOn(bed, JULY).uptakePerEt0);
  });

  it('opens and closes the leaf season gradually', () => {
    const season = { evergreen: false, leafSeason: ['04-15', '11-05'] as const };
    expect(leafFactor(season, '2026-04-14')).toBe(0);
    expect(leafFactor(season, '2026-04-15')).toBe(0.5);
    expect(leafFactor(season, '2026-06-01')).toBe(1);
    expect(leafFactor(season, '2026-11-05')).toBe(0.5);
    expect(leafFactor(season, '2026-11-06')).toBe(0);
  });
});

describe('hedges', () => {
  it('dry the ground out to twice their height, most of all right beside them', () => {
    const place = around({ areas: [hedge] }); // 1.8 m tall
    const uptake = (cmAway: number) => {
      const bed = { shape: rect(1000 - cmAway - 10, 0, 10, 300) };
      return influenceOn(influencesOnBed(bed, place), JULY).uptakePerEt0;
    };
    expect(uptake(0)).toBeGreaterThan(uptake(180));
    expect(uptake(180)).toBeCloseTo(uptake(0) / 2, 2);
    expect(uptake(340)).toBeGreaterThan(0);
    expect(uptake(360)).toBe(0);
  });

  it('keep off as much rain as was measured, from ground out to their own height', () => {
    // The measured hedges covered 0.84 of their height: 57% of the rain on that much ground, or 24%
    // over a strip two heights wide, was lost. Without leaves it was 49% and 19%.
    const height = 200;
    const width = 168;
    const measured = { ...hedge, heightCm: height, shape: rect(-width / 2, -2000, width, 4000) };
    const lost = (fromMiddle: number, date: string) => {
      const strip = { shape: rect(fromMiddle, -50, 10, 100) };
      return influenceOn(influencesOnBed(strip, around({ areas: [measured] })), date).rainLostFrac;
    };
    const overall = (date: string) => {
      let sum = 0;
      for (let x = 0; x < height; x += 10) sum += lost(x, date);
      return sum / (height / 10);
    };
    expect(overall(JULY)).toBeCloseTo(0.24, 2);
    expect(overall(JANUARY)).toBeGreaterThan(0.185);
    expect(overall(JANUARY)).toBeLessThan(0.21);
    expect(lost(90, JULY)).toBeGreaterThan(0.3);
    expect(lost(210, JULY)).toBe(0);
  });

  it('do the same all year when they are evergreen', () => {
    const taken = (evergreen: boolean, date: string) => {
      const place = around({ areas: [{ ...hedge, evergreen }] });
      const on = influenceOn(influencesOnBed({ shape: rect(960, 0, 40, 300) }, place), date);
      return [on.uptakePerEt0, on.rainLostFrac];
    };
    expect(taken(true, JANUARY)).toEqual(taken(true, JULY));
    expect(taken(true, JULY)).toEqual(taken(false, JULY));
    expect(taken(false, JANUARY)[0]).toBe(0);
  });
});

describe('walls and roofs', () => {
  const shed = structure('shed', rect(0, 0, 240, 180), 220);

  it('keep rain off the north-east side only', () => {
    const place = around({ structures: [shed] });
    const lost = (bed: Rect) => influencesOnBed({ shape: bed }, place).rainShadowFrac;
    expect(lost(rect(245, 20, 30, 100))).toBeGreaterThan(0.3); // east side
    expect(lost(rect(-35, 20, 30, 100))).toBe(0); // west side
    expect(lost(rect(340, 20, 100, 100))).toBe(0); // a metre away
  });

  it('count however thin they are', () => {
    const lost = (thick: number) =>
      influencesOnBed(
        { shape: rect(0, 0, 40, 300) },
        around({
          areas: [
            { ...hedge, kind: 'fence', heightCm: 180, shape: rect(-3 - thick, -100, thick, 500) },
          ],
        }),
      ).rainShadowFrac;
    expect(lost(2)).toBeGreaterThan(0.3);
    expect(lost(2)).toBeCloseTo(lost(10), 5);
  });

  it('are taken to be fence height when nobody has said', () => {
    const { heightCm: _, ...unmeasured } = hedge;
    const inJuly = (measured: { heightCm?: number }) =>
      influencesOnBed(
        { shape: rect(0, 0, 300, 100) },
        around({
          areas: [
            // To the south.
            { ...unmeasured, ...measured, kind: 'fence', shape: rect(-100, 110, 500, 5) },
          ],
        }),
      ).shadeByMonth[6] ?? 0;
    expect(inJuly({})).toBe(inJuly({ heightCm: 180 }));
    expect(inJuly({})).toBeGreaterThan(inJuly({ heightCm: 90 }) + 0.1);
  });

  it('turn with the plot', () => {
    // North points to the right of the map, so north-east is now below and to the right.
    const place = around({ structures: [shed], plot: { northBearingDeg: 90 } });
    expect(
      influencesOnBed({ shape: rect(60, 185, 100, 30) }, place).rainShadowFrac,
    ).toBeGreaterThan(0.3);
    expect(influencesOnBed({ shape: rect(60, -35, 100, 30) }, place).rainShadowFrac).toBe(0);
  });

  it('a tunnel drawn over a bed is a roof', () => {
    const place = around({ structures: [structure('polytunnel', rect(0, 0, 300, 600))] });
    expect(influencesOnBed({ shape: rect(20, 20, 120, 300) }, place).roof).toEqual({
      cover: 'polytunnel',
      frac: 1,
    });
    const half = influencesOnBed({ shape: rect(240, 20, 120, 300) }, place).roof?.frac;
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
    expect(influencesOnBed({ shape: rect(400, 20, 120, 300) }, place).roof).toBeNull();
  });
});

describe('sun', () => {
  it('is where an almanac puts it', () => {
    const noon = sunPosition(53, '2026-06-21', 12);
    expect(noon.azimuthDeg).toBeCloseTo(180, 0);
    expect(noon.altitudeDeg).toBeCloseTo(90 - 53 + 23.4, 0);
    expect(sunPosition(53, '2026-12-21', 12).altitudeDeg).toBeCloseTo(90 - 53 - 23.4, 0);
    const morning = sunPosition(53, '2026-03-20', 6.5);
    expect(morning.azimuthDeg).toBeGreaterThan(90);
    expect(morning.azimuthDeg).toBeLessThan(110);
  });

  it('is up for about seventeen hours at midsummer and under eight in midwinter', () => {
    const hoursUp = (date: string) =>
      Array.from({ length: 96 }, (_, quarter) => sunPosition(53, date, quarter / 4)).filter(
        ({ altitudeDeg }) => altitudeDeg > 0,
      ).length / 4;
    expect(hoursUp('2026-06-21')).toBeCloseTo(16.75, 0);
    expect(hoursUp('2026-12-21')).toBeCloseTo(7.5, 0);
  });

  it('a hedge to the south shades more than one to the north, and most in winter', () => {
    const shade = (hedgeY: number, date: string) =>
      energyLost(
        [{ x: 0, y: 0 }],
        obstacles(
          around({ areas: [{ ...hedge, evergreen: true, shape: rect(-1000, hedgeY, 2000, 40) }] }),
        ),
        around().plot,
        date,
      );
    expect(shade(60, JULY)).toBeGreaterThan(shade(-100, JULY));
    expect(shade(60, JANUARY)).toBeGreaterThan(shade(60, JULY));
    expect(shade(60, JANUARY)).toBeGreaterThan(0.8);
    expect(shade(-100, JANUARY)).toBeLessThan(0.05);
  });

  it('takes no shade for granted on a bed that is an L of narrow borders', () => {
    const points: [number, number][] = [
      [0, 0],
      [60, 0],
      [60, 540],
      [600, 540],
      [600, 600],
      [0, 600],
    ];
    const far = structure('shed', rect(300, 900, 180, 240)); // to the south of it
    const { shadeByMonth } = influencesOnBed(
      { shape: { type: 'polygon', points } },
      around({ structures: [far] }),
    );
    expect(shadeByMonth[6]).toBeLessThan(0.02);
    expect(shadeByMonth[0]).toBeGreaterThan(0.02);
    expect(shadeByMonth[0]).toBeLessThan(0.3);
  });

  it('is behind a thing that reaches up to it, and shines in below a crown', () => {
    const [shed, tree] = [
      ...obstacles(around({ structures: [structure('shed', rect(-100, 100, 200, 100), 220)] })),
      ...obstacles(around({ trees: [{ ...apple, y: 400 }] })),
    ];
    const south = towards(180, 0);
    const hides = (thing: typeof shed, altitudeDeg: number, x = 0, y = 0) =>
      thing && isBehind(thing, { x, y }, { altitudeDeg, azimuthDeg: 180 }, south);
    // It starts a metre away and is 2.2 m high: from 66° the sun stands over it.
    expect(hides(shed, 60)).toBe(true);
    expect(hides(shed, 67)).toBe(false);
    expect(hides(shed, 60, 150)).toBe(false); // past its end
    expect(hides(shed, 60, 0, 250)).toBe(false); // on its other side
    // The crown starts well above the ground, so a low sun shines in below it.
    expect(hides(tree, 30)).toBe(true);
    expect(hides(tree, 5)).toBe(false);
  });

  it('low sun passes under a tree and glass lets most of it through', () => {
    const at = (things: Partial<Surroundings>, x: number) =>
      energyLost([{ x, y: 0 }], obstacles(around(things)), around().plot, JULY);
    const underTree = at({ trees: [apple] }, 0);
    expect(underTree).toBeGreaterThan(0.5);
    expect(underTree).toBeLessThan(0.8);
    expect(
      at({ structures: [structure('greenhouse', rect(-100, -100, 200, 200))] }, 0),
    ).toBeCloseTo(0.2, 1);
  });
});

describe('the starter plot', () => {
  const beds = starter.beds.map(
    (b, i): Bed => ({
      ...meta,
      id: b.name,
      use: 'annual',
      z: i,
      soil: 'loam',
      soilDepthCm: null,
      raised: false,
      cover: 'open',
      mulch: 'none',
      exposure: 'normal',
      slope: false,
      ...(b as Pick<Bed, 'name' | 'shape'>),
    }),
  );
  const trees = starter.trees.map(
    (t, i): Tree => ({ ...meta, evergreen: false, ...t, id: `t${i}` }),
  );

  it('has the apple drawing on the beds nearest to it', () => {
    const drawn = bedsDrawnOnBy('t0', beds, around({ trees }));
    expect(drawn[0]?.bedId).toBe('Fruit bed');
    expect(drawn.map((d) => d.bedId)).toContain('Bed 1');
    expect(drawn.map((d) => d.bedId)).not.toContain('Bed 9');
    expect(bedsDrawnOnBy('gone', beds, around({ trees }))).toEqual([]);
  });
});
