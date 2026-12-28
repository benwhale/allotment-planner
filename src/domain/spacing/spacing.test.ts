import { describe, expect, it } from 'vitest';
import { area, contains, distanceToShape, regionToWorld, toWorld } from '../geometry';
import type { Rect, Shape } from '../types';
import {
  bedOccupancy,
  clashes,
  type Fit,
  fitPlants,
  freeDuring,
  type Occupant,
  occupancyTimeline,
  regionForCount,
  type Spacing,
  spacingOf,
} from '.';

const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Rect => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg === undefined ? {} : { rotationDeg }),
});
const lShape: Shape = {
  type: 'polygon',
  points: [
    [0, 0],
    [300, 0],
    [300, 120],
    [120, 120],
    [120, 300],
    [0, 300],
  ],
};
const leeks: Spacing = { inRowCm: 15, betweenRowCm: 30 };
const corn: Spacing = { inRowCm: 40, betweenRowCm: 40 };
const bed = rect(0, 0, 300, 120);

/** The closest that any two plants stand. */
function closest({ positions }: Fit): number {
  let least = Number.POSITIVE_INFINITY;
  for (const [i, a] of positions.entries()) {
    for (const b of positions.slice(i + 1))
      least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
  }
  return least;
}

describe('what trails', () => {
  const squash = (inRowCm: number, betweenRowCm: number, glyph = 'cucurbit') =>
    spacingOf({
      glyph,
      spacing: { inRowCm, betweenRowCm },
      height: { cm: 60, needsSupport: false },
    } as Parameters<typeof spacingOf>[0]);
  const pumpkins = squash(150, 180);

  it('has room for a third pumpkin in a 3 m bed, with the shoots over the paths', () => {
    const three = fitPlants(bed, pumpkins, 'rows', { plantCount: 3 });
    expect(three).toMatchObject({ count: 3, capacity: 3, rows: 1, tight: false, trails: true });
    expect(three.positions.map(({ x }) => x)).toEqual([50, 150, 250]);
    expect(regionForCount(bed, pumpkins, 'rows', 3)?.region.w).toBe(300);
  });

  it('keeps its usual distance where that is enough, or where nobody said how many', () => {
    for (const options of [{ plantCount: 2 }, {}]) {
      const two = fitPlants(bed, pumpkins, 'rows', options);
      expect(two).toMatchObject({ count: 2, capacity: 3, inRowCm: 150 });
      expect(two.positions.map(({ x }) => x)).toEqual([75, 225]);
      expect(two.trails).toBeUndefined();
    }
  });

  it('is given its usual distance where the ground has room for that', () => {
    const two = regionForCount(bed, pumpkins, 'rows', 2);
    expect(two?.region.w).toBe(300);
    expect(fitPlants(two?.region as Rect, pumpkins, 'rows', { plantCount: 2 })).toMatchObject({
      count: 2,
      inRowCm: 150,
    });
    // Beside another crop there is not, and then they are better close than not at all.
    expect(regionForCount(rect(0, 0, 200, 120), pumpkins, 'rows', 2)?.region.w).toBe(200);
  });

  it('never stands closer than bush plants do, nor over the paths from between other rows', () => {
    expect(fitPlants(bed, squash(120, 150), 'rows').capacity).toBe(3);
    expect(squash(100, 120).trailingCm).toBe(90);
    // Two rows have each other beside them, and not a path.
    expect(fitPlants(rect(0, 0, 400, 400), pumpkins, 'rows').capacity).toBe(4);
  });

  it('is no bush courgette, no giant pumpkin and no cabbage', () => {
    for (const other of [squash(90, 90), squash(240, 240), squash(100, 100, 'brassica-head')]) {
      expect(other.trailingCm).toBeUndefined();
    }
  });

  it('stands as its owner says, if they did', () => {
    const crop = { spacing: pumpkins, glyph: 'cucurbit', height: { cm: 60, needsSupport: false } };
    const own = { spacing: { inRowCm: 150, betweenRowCm: 180 } };
    expect(spacingOf(crop as Parameters<typeof spacingOf>[0], own).trailingCm).toBeUndefined();
  });
});

describe('rows', () => {
  it('fits 80 leeks in a 3 m by 1.2 m bed: four rows of twenty', () => {
    const fit = fitPlants(bed, leeks, 'rows');
    expect(fit).toMatchObject({ count: 80, rows: 4, pattern: 'rows', rowDirectionDeg: 0 });
    expect(fit.positions[0]).toEqual({ x: 7.5, y: 15, row: 0 });
    expect(fit.positions.at(-1)?.x).toBeCloseTo(292.5);
  });

  it('runs rows along the longer side unless told otherwise', () => {
    expect(fitPlants(rect(0, 0, 120, 300), leeks, 'rows')).toMatchObject({
      count: 80,
      rowDirectionDeg: 90,
    });
    // Across a 1.2 m bed: ten rows of eight.
    const across = fitPlants(bed, leeks, 'rows', { rowDirectionDeg: 90 });
    expect(across).toMatchObject({ count: 80, rows: 10 });
    expect(across.positions.every((p) => contains(bed, p))).toBe(true);
  });

  it('counts the same in a turned region, with every plant inside it', () => {
    const turned = rect(40, 60, 300, 120, 30);
    const fit = fitPlants(turned, leeks, 'rows');
    expect(fit).toMatchObject({ count: 80, rowDirectionDeg: 30 });
    expect(fit.positions.every((p) => contains(turned, p))).toBe(true);
    expect(closest(fit)).toBeCloseTo(15);
  });

  it('loses no plants to rounding, whichever way the bed is turned', () => {
    const counts = Array.from({ length: 72 }, (_, i) => {
      const turned = rect(40, 60, 300, 120, i * 5);
      return fitPlants(turned, leeks, 'rows', { rowDirectionDeg: i * 5 }).count;
    });
    expect(new Set(counts)).toEqual(new Set([80]));
  });

  it('fills both arms of an L-shaped bed and stays out of the notch', () => {
    const fit = fitPlants(lShape, leeks, 'rows', { rowDirectionDeg: 0 });
    // Four rows of twenty along the top, then six of eight down the arm.
    expect(fit).toMatchObject({ count: 128, rows: 10 });
    expect(fit.positions.every((p) => contains(lShape, p))).toBe(true);
  });

  it('keeps every plant half a spacing from the edge of a round bed', () => {
    const round: Shape = { type: 'circle', cx: 100, cy: 100, r: 100 };
    const fit = fitPlants(round, corn, 'rows');
    expect(fit.count).toBeGreaterThanOrEqual(12);
    expect(fit.count * 1600).toBeLessThan(area(round));
    for (const p of fit.positions) expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThanOrEqual(82);
  });

  it('starts the rows of a round bed where most plants fit', () => {
    const round: Shape = { type: 'circle', cx: 60, cy: 60, r: 60 };
    // One row of three across the middle, rather than two rows with room for none.
    const potatoes = fitPlants(round, { inRowCm: 30, betweenRowCm: 60 }, 'rows');
    expect(potatoes.positions.map((p) => p.y)).toEqual([60, 60, 60]);
    const kale = fitPlants(
      { ...round, cx: 100, cy: 100, r: 90 },
      { inRowCm: 45, betweenRowCm: 60 },
      'rows',
    );
    expect(kale.count).toBeGreaterThanOrEqual(5);
  });

  it('puts a single plant well inside the bed, whatever its shape', () => {
    // The very middle of this one is its inner corner.
    const corner: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [200, 0],
        [200, 100],
        [100, 100],
        [100, 200],
        [0, 200],
      ],
    };
    const [plant] = fitPlants(corner, { inRowCm: 90, betweenRowCm: 90 }, 'single').positions;
    expect(plant).toMatchObject({ x: 100, y: 50 });
    const round: Shape = { type: 'circle', cx: 60, cy: 60, r: 60 };
    const [middle] = fitPlants(round, { inRowCm: 90, betweenRowCm: 90 }, 'single').positions;
    expect(middle?.x).toBeCloseTo(60);
    expect(middle?.y).toBeCloseTo(60);
  });

  it('gives a tapered bed as many plants as a strip along its narrow width', () => {
    // Too narrow for a full row of tomatoes at one end, but nobody would leave that end empty.
    const tapered: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [300, 15],
        [300, 75],
        [0, 90],
      ],
    };
    const fit = fitPlants(tapered, { inRowCm: 50, betweenRowCm: 75 }, 'rows');
    expect(fit).toMatchObject({ count: 6, rows: 1, tight: false });
    expect(fit.positions.every((p) => p.y === 45 && contains(tapered, p))).toBe(true);
  });

  it('puts one row in a strip that is narrower than the row spacing', () => {
    expect(fitPlants(rect(0, 0, 300, 20), leeks, 'rows')).toMatchObject({ count: 20, rows: 1 });
  });

  it('forgives a bed that is a centimetre short', () => {
    expect(fitPlants(rect(0, 0, 299, 119), leeks, 'rows').count).toBe(80);
    expect(fitPlants(rect(0, 0, 297, 117), leeks, 'rows').count).toBe(57);
  });

  it('still takes one plant where there is too little room, and says so', () => {
    const fit = fitPlants(rect(0, 0, 60, 60), { inRowCm: 90, betweenRowCm: 90 }, 'rows');
    expect(fit).toMatchObject({ count: 1, tight: true, positions: [{ x: 30, y: 30, row: 0 }] });
  });

  it('fills whole rows first when there are fewer plants', () => {
    const fit = fitPlants(bed, leeks, 'rows', { plantCount: 30 });
    expect(fit).toMatchObject({ count: 30, capacity: 80, rows: 2 });
    expect(fit.positions).toHaveLength(30);
  });

  it('counts every plant in a clump', () => {
    const clumps: Spacing = { inRowCm: 30, betweenRowCm: 30, perStation: 4 };
    const fit = fitPlants(bed, clumps, 'rows');
    expect(fit.positions).toHaveLength(40);
    expect(fit.count).toBe(160);
    expect(fitPlants(bed, clumps, 'rows', { plantCount: 10 }).positions).toHaveLength(3);
  });
});

describe('blocks', () => {
  it('uses half way between the two spacings, staggered when that fits more', () => {
    const fit = fitPlants(rect(0, 0, 300, 200), leeks, 'block');
    expect(fit).toMatchObject({ pattern: 'staggered', inRowCm: 22.5 });
    // A square grid takes 13 × 8 = 104.
    expect(fit.count).toBeGreaterThan(104);
    expect(closest(fit)).toBeGreaterThanOrEqual(22.49);
    for (const p of fit.positions) {
      expect(p.x).toBeGreaterThanOrEqual(11.2);
      expect(p.x).toBeLessThanOrEqual(288.8);
      expect(p.y).toBeGreaterThanOrEqual(11.2);
      expect(p.y).toBeLessThanOrEqual(188.8);
    }
  });

  it('keeps a square grid when staggering gains nothing', () => {
    expect(fitPlants(rect(0, 0, 120, 120), corn, 'block')).toMatchObject({
      pattern: 'square',
      count: 9,
    });
  });

  it("uses the crop's own block spacing where it has one", () => {
    const fit = fitPlants(rect(0, 0, 100, 100), { ...leeks, blockCm: 50 }, 'block');
    expect(fit).toMatchObject({ inRowCm: 50, count: 4 });
  });
});

describe('other layouts', () => {
  it('puts a single plant in the middle, inside the bed even when it is an L', () => {
    expect(fitPlants(bed, leeks, 'single').positions).toEqual([{ x: 150, y: 60, row: 0 }]);
    const [only] = fitPlants(lShape, leeks, 'single').positions;
    expect(only && distanceToShape(lShape, only)).toBe(0);
  });

  it('estimates broadcast seed without placing it', () => {
    const fit = fitPlants(bed, { inRowCm: 5, betweenRowCm: 15 }, 'broadcast');
    expect(fit).toMatchObject({ positions: [], count: 480, pattern: 'scatter' });
  });

  it("puts a planting's spacing before the crop's", () => {
    const height = { cm: 60, needsSupport: false };
    const crop = { height, spacing: { ...leeks, blockCm: 20, perStation: 3 } };
    expect(spacingOf(crop)).toEqual(crop.spacing);
    expect(spacingOf(crop, { spacing: { inRowCm: 10, betweenRowCm: 20 } })).toEqual({
      inRowCm: 10,
      betweenRowCm: 20,
      perStation: 3,
    });
  });
});

describe('room for a number of plants', () => {
  it('cuts a piece off the end of the free ground', () => {
    const found = regionForCount(bed, leeks, 'rows', 12);
    // Four rows of three along the bed take 45 cm; rows across would take 60 cm.
    expect(found).toEqual({ region: rect(0, 0, 45, 120), rowDirectionDeg: 0 });
    const { region, rowDirectionDeg } = found as NonNullable<typeof found>;
    expect(fitPlants(region, leeks, 'rows', { rowDirectionDeg }).capacity).toBe(12);
  });

  it('gives even one plant its full width', () => {
    const size = (spacing: Spacing, count: number, layout: 'rows' | 'block' = 'rows') =>
      regionForCount(bed, spacing, layout, count)?.region.w;
    expect(size({ inRowCm: 90, betweenRowCm: 90 }, 1)).toBe(90);
    expect(size({ inRowCm: 50, betweenRowCm: 75 }, 2)).toBe(75);
    expect(size(leeks, 8)).toBe(30);
    expect(size(leeks, 5, 'block')).toBe(25);
  });

  it('says when they do not all fit', () => {
    expect(regionForCount(bed, leeks, 'rows', 80)?.region).toEqual(bed);
    expect(regionForCount(bed, leeks, 'rows', 81)).toBeNull();
  });
});

describe('a bed over time', () => {
  const shape = rect(100, 200, 300, 120, 20);
  const potatoes: Occupant = {
    id: 'potatoes',
    region: rect(0, 0, 200, 120),
    from: '2027-03-27',
    until: '2027-07-20',
  };
  const garlic: Occupant = {
    id: 'garlic',
    region: rect(200, 0, 100, 120),
    from: null,
    until: '2027-07-01',
  };

  it('reports free space in a partly planted bed on a day', () => {
    const march = bedOccupancy({ shape }, [potatoes, garlic], '2027-03-01');
    expect(march.present).toEqual([garlic]);
    expect(march.freeFraction).toBeCloseTo(2 / 3);
    expect(march.largest).toEqual(rect(0, 0, 200, 120));
    expect(bedOccupancy({ shape }, [potatoes, garlic], '2027-05-01').largest).toBeNull();
    // The day it is cleared, the ground is free.
    expect(bedOccupancy({ shape }, [potatoes], '2027-07-20').freeFraction).toBe(1);
  });

  it('puts a region where it really is on the plot', () => {
    const region = bedOccupancy({ shape }, [garlic], '2027-03-01').largest as Rect;
    const onPlot = regionToWorld(shape, region);
    const centre = toWorld(shape, { x: 100, y: 60 });
    expect(contains(onPlot, centre)).toBe(true);
    expect(contains(shape, centre)).toBe(true);
  });

  it('finds what stays free for a whole season', () => {
    const later = freeDuring({ shape }, [potatoes, garlic], '2027-07-05', '2027-10-30');
    expect(later.largest).toEqual(rect(200, 0, 100, 120));
    expect(freeDuring({ shape }, [potatoes], '2027-07-20', null).freeFraction).toBe(1);
  });

  it('treats a planting without a region as the whole bed', () => {
    const rhubarb: Occupant = { id: 'rhubarb', from: null, until: null };
    expect(bedOccupancy({ shape }, [rhubarb], '2030-01-01')).toMatchObject({
      freeCm2: 0,
      largest: null,
    });
  });

  it('tells the story of a year in spans that join up', () => {
    const spans = occupancyTimeline({ shape }, [potatoes, garlic], {
      from: '2027-01-01',
      to: '2027-12-31',
    });
    expect(spans.map(({ from, to, present }) => [from, to, present])).toEqual([
      ['2027-01-01', '2027-03-26', ['garlic']],
      ['2027-03-27', '2027-06-30', ['potatoes', 'garlic']],
      ['2027-07-01', '2027-07-19', ['potatoes']],
      ['2027-07-20', '2027-12-31', []],
    ]);
  });

  it('notices two crops in the same place at the same time', () => {
    const leek: Occupant = {
      id: 'leeks',
      region: rect(150, 0, 100, 120),
      from: '2027-07-10',
      until: null,
    };
    const found = clashes({ shape }, [potatoes, garlic], leek);
    expect(found.map((c) => c.id)).toEqual(['potatoes']);
    expect(found[0]?.sharedCm2).toBeCloseTo(6000, -3);
    // Also when it is small, and the other fills the bed.
    const pot: Occupant = { id: 'pot', region: rect(20, 20, 10, 10), from: null, until: null };
    expect(clashes({ shape }, [pot], { id: 'new', from: null, until: null })).toHaveLength(1);
    expect(clashes({ shape }, [{ ...pot, region: undefined }], leek)).toHaveLength(1);
    // One leaves on the day the other arrives, and one only touches the other's edge.
    expect(clashes({ shape }, [potatoes], { ...leek, from: '2027-07-20' })).toEqual([]);
    expect(clashes({ shape }, [potatoes], { ...garlic, until: null })).toEqual([]);
  });

  it('lets crops that share their ground stand together', () => {
    const here = { region: rect(0, 0, 100, 120), from: '2027-05-26', until: '2027-09-23' };
    const corn: Occupant = { ...here, id: 'corn' };
    const beans: Occupant = { ...here, id: 'beans', hostId: 'corn' };
    const squash: Occupant = { ...here, id: 'squash', hostId: 'corn' };
    const ids = (candidate: Occupant, others: Occupant[]) =>
      clashes({ shape }, others, candidate).map((c) => c.id);
    expect(ids(beans, [corn, squash])).toEqual([]);
    expect(ids(corn, [beans, squash])).toEqual([]);
    // What is nobody's guest is in the way of all three.
    expect(ids({ ...here, id: 'leeks' }, [corn, beans, squash])).toHaveLength(3);
    // The link says nothing once the two are no longer in the same place.
    const strayed = { ...beans, region: rect(80, 0, 100, 120) };
    expect(ids(strayed, [corn])).toEqual(['corn']);
  });
});
