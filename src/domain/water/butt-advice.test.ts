import { describe, expect, it } from 'vitest';
import starter from '../../../docs/starter-plot.json';
import { contains, distanceToShape, outline } from '../geometry';
import { NO_INFLUENCES } from '../influences';
import type { Area, Bed, Polygon, Rect, Shape, Structure, Tree } from '../types';
import { type ButtAdvice, buttAdvice, plotInfluences, roofSheds } from '.';
import { usualWeather } from './butt-spot';
import { makeBed, meta } from './fixtures/build';

const rect = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });
const thing = (
  kind: Structure['kind'],
  shape: Shape,
  over: Partial<Structure> = {},
): Structure => ({
  ...meta(),
  id: kind,
  plotId: 'plot',
  name: kind,
  z: 0,
  kind,
  shape,
  ...over,
});
const buttAt = (cx: number, cy: number, over: Partial<NonNullable<Structure['butt']>> = {}) =>
  thing(
    'waterbutt',
    { type: 'circle', cx, cy, r: 30 },
    { butt: { capacityL: 200, levelL: 0, levelAt: '2026-05-01', ...over } },
  );
const bed = (id: string, shape: Shape, over: Partial<Bed> = {}) => makeBed({ id, shape, ...over });

/** Ten metres square with a shed of 1.8 by 2.4 m in the middle, and north at the top. */
const shed = thing('shed', rect(400, 400, 240, 180));
const plot = {
  widthCm: 1000,
  heightCm: 1000,
  northBearingDeg: 0,
  defaults: { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 },
} as const;
const placeOf = (over: Partial<Parameters<typeof buttAdvice>[0]> = {}) => ({
  plot,
  beds: [bed('east', rect(850, 440, 100, 100))],
  structures: [shed],
  areas: [] as Area[],
  trees: [] as Tree[],
  ...over,
});
/** Beds on every side of the shed, with a path of this width round it. */
const bedsRound = (pathCm: number, southCm = pathCm) => [
  bed('n', rect(300, 300 - pathCm, 440, 100)),
  bed('e', rect(640 + pathCm, 330, 100, 320)),
  bed('s', rect(300, 580 + southCm, 440, 100)),
  bed('w', rect(300 - pathCm, 330, 100, 320)),
];
const only = (tips: ButtAdvice[]): ButtAdvice => {
  expect(tips).toHaveLength(1);
  return tips[0] as ButtAdvice;
};

describe('buttAdvice', () => {
  it('puts a butt by a roof that has none, on the side of the beds', () => {
    const tip = only(buttAdvice(placeOf()));
    expect(tip).toMatchObject({ kind: 'add', roofId: 'shed', capacityL: 200 });
    // About 2,400 litres a year, but only some 30 from a summer storm.
    expect(tip.yearL).toBeGreaterThan(2200);
    expect(tip.yearL).toBeLessThan(2600);
    expect(tip.stormL).toBeCloseTo(4.32 * 9.5 * 0.8, 5);
    // The bed is one square metre, and a tenth of what a can pours goes astray.
    expect(tip.soaks).toBeCloseTo(200 / (20 / 0.9), 5);

    const { at, walkM, nearestBedId } = tip.spot ?? {};
    expect(at?.x).toBe(640 + 34 + 5);
    expect(walkM).toBeCloseTo((850 - 679) / 100, 1);
    expect(nearestBedId).toBe('east');
  });

  it('chooses the shaded side when the walk is much the same', () => {
    const west = bed('west', rect(50, 440, 100, 100));
    const beds = [bed('east', rect(890, 440, 100, 100)), west];
    const spotWith = (northBearingDeg: number) =>
      only(buttAdvice(placeOf({ beds, plot: { ...plot, northBearingDeg } }))).spot;
    expect(spotWith(0)).toMatchObject({ at: { y: 400 - 39 }, isShaded: true });
    expect(spotWith(180)).toMatchObject({ at: { y: 580 + 39 }, isShaded: true });
  });

  it('goes by where the water is needed, not by the nearest bed', () => {
    const beds = [
      bed('east', rect(850, 440, 100, 100)),
      bed('west', rect(100, 440, 100, 100), { cover: 'polytunnel' }),
    ];
    const isWest = (tip: ButtAdvice) => (tip.spot?.at.x ?? 0) < 520;
    // No rain gets into the tunnel. Nearly all that it loses has to be carried there.
    expect(isWest(only(buttAdvice(placeOf({ beds }))))).toBe(true);
    // A tree drinks from the bed in the east.
    const tree = {
      kind: 'tree' as const,
      id: 'oak',
      name: 'Oak',
      uptakePerEt0: 0.6,
      interceptionFrac: 0.2,
      bareInterceptionFrac: 0,
      leafSeason: ['04-20', '11-10'] as const,
      evergreen: false,
    };
    const influences = new Map([['east', { ...NO_INFLUENCES, roots: [tree] }]]);
    expect(isWest(only(buttAdvice(placeOf({ beds }), { influences })))).toBe(false);
    // Nobody waters a bed that is resting.
    const fallow = beds.map((b) => (b.id === 'west' ? { ...b, use: 'fallow' as const } : b));
    expect(isWest(only(buttAdvice(placeOf({ beds: fallow }))))).toBe(false);
  });

  it('leaves room to get past, and says so where there is none', () => {
    // A path of 80 cm on the side of the beds, and open ground on the others.
    const close = [bed('east', rect(720, 300, 200, 400))];
    const free = only(buttAdvice(placeOf({ beds: close }))).spot;
    expect(free?.at.x).toBeLessThanOrEqual(640);
    expect(free?.narrows).toBeUndefined();

    // A butt of 68 cm stands 5 cm from the wall. In the south there is more room.
    const within = (southCm: number) =>
      only(buttAdvice(placeOf({ beds: bedsRound(80, southCm) }))).spot;
    expect(within(80)?.narrows?.toCm).toBe(80 - 73);
    expect(within(110)?.narrows).toEqual({ pastId: 's', fromCm: 110, toCm: 110 - 73 });
    // Enough for a person, but not with a wheelbarrow.
    expect(within(128)?.narrows).toEqual({ pastId: 's', fromCm: 128, toCm: 55 });
    expect(within(135)).not.toHaveProperty('narrows');
  });

  it('does not take what is inside the roof for something across from it', () => {
    const tunnel = thing('polytunnel', rect(350, 300, 300, 400));
    const inside = [bed('left', rect(360, 310, 90, 380)), bed('right', rect(550, 310, 90, 380))];
    const { spot } = only(buttAdvice(placeOf({ structures: [tunnel], beds: inside })));
    expect(spot).toBeDefined();
    expect(spot).not.toHaveProperty('narrows');
    // Along the back wall, which is the shaded one, it is nearest to the border inside it.
    const greenhouse = thing('greenhouse', rect(400, 400, 240, 180));
    const border = [bed('border', rect(400, 400, 240, 70))];
    const beside = only(buttAdvice(placeOf({ structures: [greenhouse], beds: border }))).spot;
    expect(beside).toMatchObject({ at: { x: 434, y: 361 }, isShaded: true });
    expect(beside?.walkM).toBeCloseTo(0.39, 2);
  });

  it('takes nothing from the way past a bed beside it, round the corner of the wall', () => {
    // The shed ends at 640, and so does a butt at the end of its north wall.
    for (const x of [690, 660]) {
      const beds = [bed('beside', rect(x, 300, 200, 400))];
      const { spot } = only(buttAdvice(placeOf({ beds })));
      expect(spot).toMatchObject({ at: { x: 606, y: 361 }, nearestBedId: 'beside' });
      expect(spot).not.toHaveProperty('narrows');
    }
    // Places are in whole centimetres, so on a turned shed it may be a hair nearer than the wall.
    const turned = thing('shed', { ...rect(400, 400, 240, 180), rotationDeg: -20 });
    const beds = [bed('beside', { ...rect(666, 210, 150, 400), rotationDeg: -20 })];
    const { spot } = only(buttAdvice(placeOf({ structures: [turned], beds })));
    expect(spot?.isShaded).toBe(true);
    expect(spot).not.toHaveProperty('narrows');
  });

  it('knows a bed that reaches round the corner for one across from it', () => {
    const points: Polygon['points'] = [
      [300, 200],
      [860, 200],
      [860, 600],
      [760, 600],
      [760, 300],
      [300, 300],
    ];
    const round = bed('round', { type: 'polygon', points });
    const free = only(buttAdvice(placeOf({ beds: [round] }))).spot;
    expect(free).toMatchObject({ at: { x: 361, y: 434 } });
    expect(free).not.toHaveProperty('narrows');
    // With no room there or in the south, it stands where it leaves 47 cm, not where it leaves 27.
    const taken = [bed('w', rect(290, 400, 100, 180)), bed('s', rect(400, 590, 240, 100))];
    expect(only(buttAdvice(placeOf({ beds: [round, ...taken] }))).spot?.narrows).toEqual({
      pastId: 'round',
      fromCm: 120,
      toCm: 47,
    });
  });

  it('measures a way past where the butt stands, however near the two come elsewhere', () => {
    // An L-shaped bed, 120 cm from another along a strip, but 50 at its inner corner.
    const points: Polygon['points'] = [
      [100, 100],
      [900, 100],
      [900, 350],
      [400, 350],
      [400, 440],
      [100, 440],
    ];
    const beds = [bed('round', { type: 'polygon', points }), bed('b', rect(440, 470, 300, 120))];
    const { spot } = only(buttAdvice(placeOf({ structures: [], beds })));
    // The strip would be a shorter walk, but the butt would leave 54 cm of it.
    expect(spot).toMatchObject({ at: { x: 325, y: 479 } });
    expect(spot).not.toHaveProperty('narrows');
  });

  it('counts what it takes from the way past where it takes the most', () => {
    // On the north wall it would leave 46 cm to the bed at the corner, but only 17 in front of it.
    const beds = [bed('n', rect(300, 210, 330, 100)), bed('corner', rect(680, 30, 200, 300))];
    const { spot } = only(buttAdvice(placeOf({ beds })));
    expect(spot).toMatchObject({ at: { x: 679, y: 434 } });
    expect(spot).not.toHaveProperty('narrows');
  });

  it('counts the path between two beds as narrower where a butt sticks out into it', () => {
    const between = (gapCm: number, w: number) => {
      const beds = [bed('a', rect(300, 300, w, 240)), bed('b', rect(300 + w + gapCm, 350, w, 240))];
      return only(buttAdvice(placeOf({ structures: [], beds }))).spot;
    };
    // At the south end of the first bed it would leave 52 of the 66 cm.
    expect(between(66, 80)).toMatchObject({ at: { x: 360, y: 261 } });
    expect(between(66, 80)).not.toHaveProperty('narrows');
    // From 40 to 36 cm is hardly worse than it was, and saves a few steps.
    const near = { x: 390, y: 579 };
    const narrows = { pastId: 'b', fromCm: 40, toCm: 36 };
    expect(between(40, 120)).toMatchObject({ at: near, narrows });
    // Nobody walks between beds that are closer than this.
    expect(between(28, 120)).toMatchObject({ at: near });
    expect(between(28, 120)).not.toHaveProperty('narrows');
  });

  it('keeps clear of trunks', () => {
    const { spot } = only(buttAdvice(placeOf()));
    const { x = 0, y = 0 } = spot?.at ?? {};
    const tree: Tree = {
      ...meta(),
      plotId: 'plot',
      name: 'Pear',
      x: x + 40,
      y,
      canopyRadiusCm: 150,
      heightCm: 300,
      evergreen: false,
    };
    const beside = only(buttAdvice(placeOf({ trees: [tree] }))).spot;
    const gap = Math.hypot((beside?.at.x ?? 0) - tree.x, (beside?.at.y ?? 0) - tree.y);
    expect(gap).toBeGreaterThanOrEqual(34 + 20);
  });

  it('stays inside the boundary of a plot that is no rectangle', () => {
    /** With a bite out of the east side, up to 60 cm from the shed. */
    const boundary: Polygon = {
      type: 'polygon',
      points: [
        [0, 0],
        [1000, 0],
        [1000, 430],
        [700, 430],
        [700, 600],
        [1000, 600],
        [1000, 1000],
        [0, 1000],
      ],
    };
    const isInside = ({ spot }: ButtAdvice) =>
      outline({ type: 'circle', cx: spot?.at.x ?? 0, cy: spot?.at.y ?? 0, r: 33.9 }).every((p) =>
        contains(boundary, p),
      );
    expect(isInside(only(buttAdvice(placeOf())))).toBe(false);
    expect(isInside(only(buttAdvice(placeOf({ plot: { ...plot, boundary } }))))).toBe(true);
  });

  it('names a smaller butt where only that fits, and no place where nothing does', () => {
    /** The whole plot is beds, but for a strip round the shed. */
    const tight = (gap: number) => {
      const [top, height] = [400 - gap, 180 + 2 * gap];
      const beds = [
        bed('n', rect(0, 0, 1000, top)),
        bed('s', rect(0, top + height, 1000, 1000 - top - height)),
        bed('w', rect(0, top, 400 - gap, height)),
        bed('e', rect(640 + gap, top, 360 - gap, height)),
      ];
      return only(buttAdvice(placeOf({ beds })));
    };
    expect(tight(80)).toMatchObject({ capacityL: 200, spot: { radiusCm: 34 } });
    expect(tight(50)).toMatchObject({ capacityL: 100, spot: { radiusCm: 20 } });
    expect(tight(20)).toMatchObject({ kind: 'add', capacityL: 200 });
    expect(tight(20).spot).toBeUndefined();
  });

  it('says nothing about a roof with a good butt in a good place', () => {
    const { spot } = only(buttAdvice(placeOf()));
    const { x = 0, y = 0 } = spot?.at ?? {};
    const done = placeOf({ structures: [shed, buttAt(x, y, { roofStructureId: 'shed' })] });
    expect(buttAdvice(done)).toEqual([]);
  });

  it('asks whether a roof fills the butt that stands by it', () => {
    const tip = only(buttAdvice(placeOf({ structures: [shed, buttAt(520, 360)] })));
    expect(tip).toMatchObject({
      kind: 'link',
      roofId: 'shed',
      buttId: 'waterbutt',
      capacityL: 200,
    });
    // Between two roofs, it is the nearer one.
    const greenhouse = thing('greenhouse', rect(400, 190, 240, 100));
    const between = buttAdvice(placeOf({ structures: [greenhouse, shed, buttAt(520, 360)] }));
    expect(between.map((t) => [t.kind, t.roofId])).toEqual([
      ['link', 'shed'],
      ['add', 'greenhouse'],
    ]);
  });

  it('asks about the part of the roof that the other butts leave', () => {
    /** The shed is 4.32 m². */
    const askedM2 = (partM2?: number) => {
      const part = partM2 === undefined ? {} : { roofAreaM2: partM2 };
      const linked = { ...buttAt(520, 360, { roofStructureId: 'shed', ...part }), id: 'linked' };
      const tips = buttAdvice(placeOf({ structures: [shed, linked, buttAt(600, 360)] }));
      return tips.find(({ kind }) => kind === 'link')?.roofM2;
    };
    expect(askedM2()).toBeCloseTo(4.32);
    expect(askedM2(2)).toBeCloseTo(2.32);
    // With nothing left there is nothing to ask.
    expect(askedM2(4.4)).toBeUndefined();
  });

  it('takes a butt within a metre of a roof to stand by it', () => {
    const tank = { cx: 0, cy: 490, r: 65 };
    /** The shed ends at 640. */
    const kindAt = (gapCm: number) => {
      const shape: Shape = { type: 'circle', ...tank, cx: 640 + gapCm + tank.r };
      const butt = { capacityL: 1000, levelL: 0, levelAt: '2026-05-01' };
      return buttAdvice(placeOf({ structures: [shed, thing('waterbutt', shape, { butt })] }))[0]
        ?.kind;
    };
    expect(kindAt(95)).toBe('link');
    // Further off it is filled some other way, and the shed still has none.
    expect(kindAt(105)).toBe('add');
  });

  it('adds to a butt that is too small for its roof', () => {
    const having = (capacityL: number) => {
      const structures = [shed, buttAt(520, 360, { roofStructureId: 'shed', capacityL })];
      return buttAdvice(placeOf({ structures }));
    };
    const tip = only(having(50));
    expect(tip).toMatchObject({ kind: 'add-capacity', roofId: 'shed', capacityL: 100 });
    // The roof calls for 118 litres, and 60% of that is near enough.
    expect(having(70)).toHaveLength(1);
    expect(having(72)).toEqual([]);
  });

  it('moves a butt only when that saves a real walk', () => {
    const at = (x: number, y: number) =>
      buttAdvice(placeOf({ structures: [shed, buttAt(x, y, { roofStructureId: 'shed' })] }));
    const tip = only(at(360, 440));
    expect(tip).toMatchObject({ kind: 'move', buttId: 'waterbutt', capacityL: 200 });
    expect(tip.walkNowM).toBeCloseTo(4.9, 1);
    expect(tip.spot?.walkM).toBeLessThan(2);
    expect(at(600, 360)).toEqual([]);
  });

  it('does not move a butt for a small part of a long walk', () => {
    /** From one side of the shed to the other saves 3.2 m. */
    const withBedAt = (x: number) => {
      const wide = { ...plot, widthCm: 2000 };
      const beds = [bed('far', rect(x, 440, 100, 100))];
      const structures = [shed, buttAt(361, 434, { roofStructureId: 'shed' })];
      return buttAdvice(placeOf({ plot: wide, beds, structures }));
    };
    expect(only(withBedAt(1380)).kind).toBe('move');
    expect(withBedAt(1480)).toEqual([]);
  });

  it('never moves a butt from the place that it chose itself', () => {
    const tunnel = thing('polytunnel', rect(380, 400, 600, 300));
    const beds = [bed('north', rect(700, 200, 280, 100))];
    const around = { plot: { ...plot, heightCm: 900 }, beds };
    const { spot, capacityL } = only(buttAdvice(placeOf({ ...around, structures: [tunnel] })));
    const { x = 0, y = 0 } = spot?.at ?? {};
    const butt = buttAt(x, y, { roofStructureId: 'polytunnel', capacityL });
    expect(buttAdvice(placeOf({ ...around, structures: [tunnel, butt] }))).toEqual([]);
  });

  it('never moves a butt into the way, but to the best place that has room', () => {
    const structures = [shed, buttAt(60, 60, { roofStructureId: 'shed' })];
    const within = (pathCm: number) =>
      buttAdvice(placeOf({ structures, beds: bedsRound(pathCm) })).map((t) => t.kind);
    expect(within(140)).toEqual(['move']);
    expect(within(80)).toEqual([]);

    // On the shaded side it leaves 52 cm. Round the corner there is room, and that saves enough too.
    const around = {
      plot: { ...plot, northBearingDeg: 90 },
      beds: [bed('e', rect(765, 300, 200, 400))],
    };
    expect(only(buttAdvice(placeOf(around))).spot?.narrows?.toCm).toBe(52);
    const far = [shed, buttAt(360, 540, { roofStructureId: 'shed' })];
    const tip = only(buttAdvice(placeOf({ ...around, structures: far })));
    expect(tip).toMatchObject({ kind: 'move', spot: { at: { x: 606 } } });
    expect(tip.spot).not.toHaveProperty('narrows');
  });

  it('moves a butt past beds that are beside it or inside the roof', () => {
    const move = (roof: Structure, beds: Bed[], [x, y]: [number, number], widthCm = 1000) => {
      const butt = buttAt(x, y, { roofStructureId: roof.id, capacityL: 500 });
      const wide = { ...plot, widthCm };
      return only(buttAdvice(placeOf({ plot: wide, structures: [roof, butt], beds })));
    };
    const tunnel = thing('polytunnel', rect(350, 300, 300, 400));
    const beside = [bed('beside', rect(700, 200, 200, 600))];
    expect(move(tunnel, beside, [310, 500])).toMatchObject({
      kind: 'move',
      spot: { at: { x: 605, y: 250 } },
    });
    const long = thing('polytunnel', rect(400, 300, 600, 300));
    const inside = [rect(410, 310, 580, 60), rect(410, 530, 580, 60), rect(1200, 200, 200, 500)];
    const beds = inside.map((shape, i) => bed(`bed ${i}`, shape));
    const tip = move(long, beds, [350, 450], 2000);
    expect(tip.kind).toBe('move');
    expect(tip.walkNowM).toBeCloseTo(5.4, 1);
    expect(tip.spot?.walkM).toBeCloseTo(1.4, 1);
  });

  it('sizes a butt by the roof, up to the largest there is', () => {
    const under = (w: number, h: number) =>
      only(buttAdvice(placeOf({ structures: [thing('polytunnel', rect(200, 200, w, h))] })));
    expect(under(180, 180).capacityL).toBe(100);
    expect(under(300, 300).capacityL).toBe(300);
    expect(under(300, 600).capacityL).toBe(500);
    expect(under(600, 700).capacityL).toBe(1000);
  });

  it('goes by the weather of the plot once that is known', () => {
    const month = (mm: number) => new Array<number>(12).fill(mm);
    const wet = { rainMm: month(125), et0Mm: month(40), tMinC: month(5), tMaxC: month(12) };
    const tip = only(buttAdvice(placeOf(), { normals: wet }));
    expect(tip.yearL).toBeCloseTo(4.32 * 0.8 * (1500 - 75), 0);
    expect(tip.spot).toBeDefined(); // even where more falls in a summer than a bed loses
  });

  it('takes the summer to be May to August', () => {
    const months = Array.from({ length: 12 }, (_, i) => 2 ** i); // January is 1, December 2048
    const normals = { rainMm: months, et0Mm: months, tMinC: months, tMaxC: months };
    const summer = 16 + 32 + 64 + 128;
    expect(usualWeather(normals)).toEqual({
      yearRainMm: 4095,
      summerRainMm: summer,
      summerEt0Mm: summer,
    });
  });

  it('does not ask for more where a butt stands whose size nobody has said', () => {
    const { butt: _, ...withoutSize } = buttAt(679, 434);
    expect(buttAdvice(placeOf({ structures: [shed, withoutSize] }))).toEqual([]);
    // The one beside it can still be moved.
    const small = { ...buttAt(360, 440, { roofStructureId: 'shed', capacityL: 50 }), id: 'small' };
    const southern = {
      ...withoutSize,
      shape: { type: 'circle', cx: 520, cy: 620, r: 30 } as const,
    };
    const tip = only(buttAdvice(placeOf({ structures: [shed, small, southern] })));
    expect(tip).toMatchObject({ kind: 'move', buttId: 'small' });
  });

  it('says what any roof brings, as in its tip, and nothing for no roof', () => {
    const usual = usualWeather(undefined);
    const { yearL, stormL } = only(buttAdvice(placeOf()));
    expect(roofSheds(4.32, usual)).toEqual({ yearL, stormL });
    expect(roofSheds(0, usual)).toEqual({ yearL: 0, stormL: 0 });
  });

  it('has the figures without a place while there are no beds', () => {
    const tip = only(buttAdvice(placeOf({ beds: [] })));
    expect(tip).toMatchObject({ kind: 'add', capacityL: 200 });
    expect(tip.spot).toBeUndefined();
  });

  it('puts what to do first at the top', () => {
    const greenhouse = thing('greenhouse', rect(60, 60, 260, 180));
    const structures = [shed, greenhouse, buttAt(520, 360)];
    expect(buttAdvice(placeOf({ structures })).map((t) => t.kind)).toEqual(['link', 'add']);
  });
});

describe('the starter plot, which has no roof yet', () => {
  const beds = starter.beds.map((b) => makeBed({ ...(b as Partial<Bed>), id: b.name }));
  const trees = starter.trees.map(
    (t, i): Tree => ({ ...meta(), plotId: 'plot', evergreen: false, ...t, id: `tree-${i}` }),
  );
  const areas = starter.areas.map(
    (a, i): Area => ({ ...meta(), plotId: 'plot', z: i, ...(a as Pick<Area, 'kind' | 'shape'>) }),
  );
  const layout = {
    plot: { ...plot, ...starter.plot, ground: 'grass' as const },
    beds,
    trees,
    areas,
    structures: [] as Structure[],
  };
  const { beds: _, ...around } = layout;
  const influences = plotInfluences(beds, around);

  it('has figures for a small shed, and the best place for a butt among the beds', () => {
    const tip = only(buttAdvice(layout, { influences }));
    expect(tip).toMatchObject({ kind: 'no-roof', capacityL: 200, roofM2: 4.3 });
    const spot = tip.spot;
    if (!spot) throw new Error('no spot');
    expect(spot.walkM).toBeLessThan(2.5);
    // It stands against one bed, and leaves room for a wheelbarrow to every other.
    expect(spot).not.toHaveProperty('narrows');
    const others = beds.filter((b) => b.id !== spot.nearestBedId);
    const room = others.map((b) => distanceToShape(b.shape, spot.at) - spot.radiusCm);
    expect(Math.min(...room)).toBeGreaterThan(60);
  });

  it('has said its piece once there is a butt', () => {
    const { x = 0, y = 0 } = only(buttAdvice(layout, { influences })).spot?.at ?? {};
    const { butt: _, ...withoutFigures } = buttAt(x, y);
    for (const butt of [buttAt(x, y), buttAt(x, y, { roofAreaM2: 6 }), withoutFigures]) {
      expect(buttAdvice({ ...layout, structures: [butt] }, { influences })).toEqual([]);
    }
  });

  it('never stands a butt on a bed, in a hedge or off the plot', () => {
    for (let x = 0; x <= 1240; x += 40) {
      for (const y of [0, 255, 420, 690]) {
        const structures = [thing('shed', rect(x, y, 240, 180))];
        for (const { spot } of buttAdvice({ ...layout, structures }, { influences })) {
          if (!spot) continue;
          const { at, radiusCm } = spot;
          const solid = [
            ...beds.map((b) => b.shape),
            ...structures.map((s) => s.shape),
            ...areas.filter((a) => a.kind === 'hedge').map((a) => a.shape),
          ];
          expect(Math.min(...solid.map((s) => distanceToShape(s, at)))).toBeGreaterThanOrEqual(
            radiusCm,
          );
          expect(
            contains(rect(radiusCm, radiusCm, 1520 - 2 * radiusCm, 850 - 2 * radiusCm), at),
          ).toBe(true);
        }
      }
    }
  });
});
