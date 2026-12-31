import { describe, expect, it } from 'vitest';
import { bounds, pivot } from '@/domain/geometry';
import { AreaSchema, BedSchema, type Shape, StructureSchema, TreeSchema } from '@/domain/types';
import type { MapLayout } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { type Kind, kindsFor, type Sort, shapeAs, sorts, usualBed } from './kinds';

const rect = (w: number, h: number, rotationDeg?: number): Shape => ({
  type: 'rect',
  x: 100,
  y: 200,
  w,
  h,
  ...(rotationDeg && { rotationDeg }),
});
const beds = (...shapes: Shape[]) =>
  shapes.map((shape, i) => ({ ...aBed('plot'), id: `bed${i}`, shape })) as MapLayout['beds'];
const layoutOf = (rows: MapLayout['beds'] = []) =>
  ({ plot: aPlot(), beds: rows, trees: [], structures: [], areas: [] }) as unknown as MapLayout;
const all = (layout = layoutOf()) => kindsFor(layout).flatMap((group) => group.kinds);

const base = { id: 'x', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1, plotId: 'plot' };
/** What the database would say of one of these. */
function problemsOf({ kind, fields, name, shape }: Kind) {
  const place =
    kind === 'tree' ? { x: shape.cx, y: shape.cy, canopyRadiusCm: shape.r } : { shape, z: 1 };
  const row = { ...base, ...fields, name, ...place };
  const schema = { bed: BedSchema, tree: TreeSchema, area: AreaSchema, structure: StructureSchema };
  return schema[kind].safeParse(row).error?.issues ?? [];
}

describe('what can be added', () => {
  it('is something the database takes, each of it', () => {
    for (const kind of all()) expect(problemsOf(kind), kind.label).toEqual([]);
  });

  it('is every sort of area and structure but ground with no name', () => {
    const offered = all().flatMap(({ fields, kind }) =>
      'kind' in fields ? `${kind}:${fields.kind}` : [],
    );
    const left = Object.keys(sorts).filter((sort) => !offered.includes(sort));
    expect(left).toEqual(['area:other']);
    expect(new Set(offered).size).toBe(offered.length);
  });

  it('is drawn about one point, so that it can be put anywhere', () => {
    for (const { label, shape } of all()) {
      const { x, y } = pivot(shape);
      expect([Math.abs(x) <= 0.5, Math.abs(y) <= 0.5], label).toEqual([true, true]);
    }
  });

  it('says nothing about how much a water butt holds, which its own sheet asks', () => {
    expect(sorts['structure:waterbutt'].fields).toEqual({ kind: 'waterbutt' });
  });
});

describe('a new bed', () => {
  const labelled = (layout: MapLayout, label: string) =>
    all(layout).find((kind) => kind.label === label) as Kind;
  const bed = (layout: MapLayout) => labelled(layout, 'Ground-level bed');

  it('is 3 by 1.2 metres on an empty plot, in the soil of the plot', () => {
    expect(bounds(bed(layoutOf()).shape)).toMatchObject({ w: 300, h: 120 });
    expect(bed(layoutOf()).fields).toMatchObject({ soil: 'loam', use: 'annual', cover: 'open' });
  });

  it('is like most of the others, but empty and open', () => {
    const rows = beds(rect(300, 120, 90), rect(240, 90, 90), rect(240, 90, 90), rect(500, 90));
    const like = { soil: 'clay', raised: true, edging: 'timber', soilDepthCm: 30 } as const;
    Object.assign(rows[2] as object, like, { cover: 'net', mulch: 'straw', use: 'resting' });
    const { shape, fields } = labelled(layoutOf(rows), 'Raised bed');
    expect(shape).toMatchObject({ w: 240, h: 90, rotationDeg: 90 });
    expect(fields).toMatchObject({ ...like, cover: 'open', mulch: 'none', use: 'annual' });
    // Only one of the four is raised, so the other shapes are at ground level.
    expect(labelled(layoutOf(rows), 'Round bed').fields).toMatchObject({ raised: false });
  });

  it('is offered at ground level and raised, whichever the others are', () => {
    const rows = beds(rect(240, 90), rect(240, 90));
    const raised = labelled(layoutOf(rows), 'Raised bed');
    expect(raised.shape).toMatchObject({ w: 240, h: 90 });
    expect(raised.fields).toMatchObject({ raised: true });
    expect(bed(layoutOf(rows)).fields).toMatchObject({ raised: false });
    // What a raised bed is filled with is not what the ground is.
    const filled = { raised: true, edging: 'timber', soil: 'clay', soilDepthCm: 30 } as const;
    for (const row of rows) Object.assign(row, filled);
    const { fields } = bed(layoutOf(rows));
    expect(fields).toMatchObject({ raised: false, soil: 'loam', soilDepthCm: null });
    expect(fields).not.toHaveProperty('edging');
    for (const row of rows) Object.assign(row, { raised: false });
    expect(bed(layoutOf(rows)).fields).not.toHaveProperty('edging');
    for (const row of rows) Object.assign(row, { raised: true, edging: 'none' });
    expect(labelled(layoutOf(rows), 'Raised bed').fields).not.toHaveProperty('edging');
    for (const row of rows) Object.assign(row, filled);
    // The other shapes are made like most beds.
    expect(labelled(layoutOf(rows), 'Round bed').fields).toMatchObject(filled);
  });

  it('goes by the last of the most common size', () => {
    const rows = beds(rect(300, 120), rect(300, 120), { type: 'circle', cx: 0, cy: 0, r: 50 });
    expect(usualBed(rows)?.id).toBe('bed1');
    expect(usualBed(rows.slice(2))).toBeUndefined();
  });
});

describe('the shape of something that became something else', () => {
  const as = (sort: Sort, shape: Shape) => shapeAs(shape, sorts[sort].shape, sorts[sort].isRound);
  const round: Shape = { type: 'circle', cx: 700, cy: 300, r: 30 };

  it('stays as it is where it can', () => {
    expect(as('area:fence', rect(400, 40))).toEqual(rect(400, 40));
    expect(as('area:pond', rect(400, 40))).toEqual(rect(400, 40));
    expect(as('area:hedge', round)).toEqual(round);
    expect(as('structure:other', round)).toEqual(round);
    expect(as('structure:waterbutt', round)).toEqual(round);
  });

  it('is of the usual size in the same place where it is always round, or never', () => {
    expect(as('structure:stump', rect(400, 40))).toEqual({
      type: 'circle',
      cx: 300,
      cy: 220,
      r: 30,
    });
    expect(as('structure:shed', round)).toMatchObject({
      type: 'rect',
      x: 610,
      y: 240,
      w: 180,
      h: 120,
    });
    expect(as('area:fence', round)).toMatchObject({ type: 'rect', w: 300, h: 10 });
  });
});
