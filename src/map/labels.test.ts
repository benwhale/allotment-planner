import { describe, expect, it, vi } from 'vitest';
import starter from '../../docs/starter-plot.json';
import { bounds, boundsOfPoints, contains, outline } from '../domain/geometry';
import type { Rect, Shape } from '../domain/types';
import {
  createLabelLayout,
  labelCorners,
  labelRoom,
  PLATE_PX,
  type PlacedLabel,
  placeLabel,
  roughWidth,
} from './labels';
import { grow } from './outline';
import type { LabelNode, Moisture } from './types';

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
    [800, 0],
    [800, 250],
    [300, 250],
    [300, 340],
    [0, 340],
  ],
};
/** What can be read, and which way it runs. */
const read = (p: PlacedLabel | null) =>
  p && `${p.name?.text ?? ''}${p.name?.isUp ? ' up' : ''}${p.moisture ? ' ■' : ''}`;

describe('placeLabel', () => {
  const name = { text: 'Bed 12', short: '12', moisture: 'fine' as const, edgeCm: 5 };

  it('fits the whole name across, then up a taller bed, then a part of it, then the square', () => {
    expect(read(placeLabel(rect(0, 0, 300, 120), name, 0.4))).toBe('Bed 12 ■');
    expect(read(placeLabel(rect(0, 0, 120, 300), name, 0.4))).toBe('Bed 12 up ■');
    expect(read(placeLabel(rect(0, 0, 300, 120), name, 0.23))).toBe('12 ■');
    expect(read(placeLabel(rect(0, 0, 120, 300), name, 0.2))).toBe('12 up ■');
    expect(read(placeLabel(rect(0, 0, 120, 300), name, 0.15))).toBe(' ■');
    // A wide bed is not read upwards, however much room there is.
    const long = { ...name, text: 'Beans and squashes' };
    expect(read(placeLabel(rect(0, 0, 300, 290), long, 0.4))).toBe('12 ■');
    // The short name may run up as well.
    const bed = { text: 'Strawberry bed', short: 'Strawberry' };
    expect(read(placeLabel(rect(0, 0, 120, 400), bed, 0.28))).toBe('Strawberry up');
    const three = { text: 'Alliums, Legumes', short: 'A L', shortest: 'A' };
    expect(read(placeLabel(rect(0, 0, 120, 300), three, 0.55))).toBe('Alliums, Legumes up');
    expect(read(placeLabel(rect(0, 0, 120, 120), three, 0.45))).toBe('A L');
    expect(read(placeLabel(rect(0, 0, 120, 120), three, 0.3))).toBe('A');
  });

  it('keeps clear of a mark at the lower right', () => {
    const bed = { text: 'Carrots', short: 'R' };
    const cornerPx = { w: 25, h: 26 };
    const tall = rect(0, 0, 120, 300);
    expect(read(placeLabel(tall, bed, 0.3))).toBe('Carrots up');
    expect(read(placeLabel(tall, { ...bed, cornerPx }, 0.3))).toBe('R');
    // Further in it ends above the mark, and then there is room beside it.
    expect(read(placeLabel(tall, { ...bed, cornerPx }, 0.35))).toBe('Carrots up');
    const long = { text: 'Carrot family', short: 'R', cornerPx };
    expect(read(placeLabel(tall, long, 0.45))).toBe('Carrot family up');
  });

  it('starts at the top left, clear of the boards', () => {
    const placed = placeLabel(rect(100, 200, 300, 120), name, 0.5);
    expect(placed?.at).toEqual({ x: 100 + 5 + 2 / 0.5, y: 200 + 5 + 2 / 0.5 });
    expect(placed?.heightPx).toBe(PLATE_PX);
    const up = placeLabel(rect(100, 200, 120, 300), name, 0.5);
    expect(up?.at).toEqual({ x: 109, y: 209 });
    expect(up?.widthPx).toBe(PLATE_PX);
  });

  it('lies over the boards, in the middle, when a bed is hardly wider than the plate', () => {
    const placed = placeLabel(rect(0, 0, 400, 100), name, 0.23); // 23 px high
    expect(read(placed)).toBe('Bed 12 ■');
    expect(placed?.at.y).toBeCloseTo((23 - PLATE_PX) / 2 / 0.23);
  });

  it('lies over the boards at both ends rather than leave a bed without its name', () => {
    const berries = { text: 'Strawberry bed', short: 'Strawberry', edgeCm: 5 };
    const long = roughWidth('Strawberry') + 10;
    const bed = rect(0, 0, 50, long + 4);
    const plate = placeLabel(bed, berries, 1);
    expect(read(plate)).toBe('Strawberry up');
    expect(plate?.at.y).toBeCloseTo(2);
    expect(read(placeLabel(rect(0, 0, 50, long + 1), berries, 1))).toBeNull();
  });

  it('keeps the square whole and in the middle of a bed that is smaller than it', () => {
    const placed = placeLabel(rect(0, 0, 60, 40), name, 0.2);
    expect(read(placed)).toBe(' ■');
    expect(bounds(rect(0, 0, 60, 40))).toMatchObject({ w: 60, h: 40 });
    const [corner, , far] = placed ? labelCorners(placed, 0.2) : [];
    expect(((corner?.x ?? 0) + (far?.x ?? 0)) / 2).toBeCloseTo(30);
    expect(((corner?.y ?? 0) + (far?.y ?? 0)) / 2).toBeCloseTo(20);
    // Without water to show there is nothing worth hiding the bed for.
    expect(placeLabel(rect(0, 0, 60, 40), { text: 'Shed' }, 0.2)).toBeNull();
  });

  it('is as large on screen at every zoom', () => {
    for (const zoom of [0.4, 0.7, 1.5, 4]) {
      const placed = placeLabel(rect(0, 0, 300, 120), name, zoom);
      expect(placed).toMatchObject({ heightPx: PLATE_PX });
      expect(placed?.widthPx).toBeCloseTo(roughWidth('Bed 12') + 10 + PLATE_PX);
    }
  });

  it('follows a turned bed but is never upside down', () => {
    expect(placeLabel(rect(0, 0, 300, 120, 30), name, 0.5)?.leanDeg).toBe(30);
    expect(placeLabel(rect(0, 0, 300, 120, 170), name, 0.5)?.leanDeg).toBe(-10);
    for (let deg = 0; deg < 360; deg += 15) {
      const placed = placeLabel(rect(0, 0, 300, 120, deg), name, 0.5);
      expect(Math.abs(placed?.leanDeg ?? 90)).toBeLessThanOrEqual(45);
    }
    // Turned a quarter, a wide bed is a tall one.
    expect(read(placeLabel(rect(0, 0, 300, 120, 90), name, 0.4))).toBe('Bed 12 up ■');
  });

  it('stays inside its own bed at every zoom and angle', () => {
    const shapes: Shape[] = [
      rect(40, 60, 300, 120),
      rect(40, 60, 120, 380),
      rect(40, 60, 300, 120, 35),
      lShape,
      { ...lShape, rotationDeg: 70 },
      { type: 'circle', cx: 200, cy: 200, r: 150 },
    ];
    let placedCount = 0;
    for (const shape of shapes) {
      for (const zoom of [0.15, 0.2, 0.24, 0.3, 0.5, 0.8, 1.5, 3]) {
        const text = { text: 'Strawberry bed', short: 'Strawberry', edgeCm: 5 };
        const placed = placeLabel(labelRoom(shape), text, zoom);
        if (!placed) continue;
        placedCount++;
        for (const p of labelCorners(placed, zoom)) expect(contains(shape, p)).toBe(true);
      }
    }
    expect(placedCount).toBeGreaterThan(20);
  });

  it('hangs a tree’s name under its trunk, when that leaves most of the tree in sight', () => {
    const tree = { text: 'Apple tree', isHung: true };
    const placed = placeLabel(rect(0, 0, 400, 400), tree, 0.5);
    expect(placed?.at.y).toBeGreaterThan(200 + 10 / 0.5);
    expect((placed?.at.x ?? 0) + (placed?.widthPx ?? 0) / 2 / 0.5).toBeCloseTo(200);
    expect(placeLabel(rect(0, 0, 400, 400), tree, 0.3)).toBeNull();
  });
});

describe('the starter plot', () => {
  const beds = starter.beds as unknown as { name: string; shape: Shape }[];

  it('has every plate on its own bed and on no other, at every zoom that fits a phone', () => {
    // The whole plot upright and on its side, on small and large phones, and closer in.
    for (const zoom of [0.2, 0.224, 0.25, 0.3, 0.354, 0.387, 0.45, 0.6, 1]) {
      for (const { name, shape } of beds) {
        const text = { text: name, moisture: 'fine' as const, edgeCm: 5 };
        const placed = placeLabel(labelRoom(shape), text, zoom);
        if (!placed) throw new Error(`${name} has no plate`);
        const corners = labelCorners(placed, zoom);
        const plate = boundsOfPoints(corners);
        for (const other of beds) {
          if (other.shape === shape) {
            // A hair of play for the outline of the plate, which lies on the edge.
            const own = grow(shape, 0.01);
            expect(corners.every((p) => contains(own, p))).toBe(true);
          } else {
            const box = boundsOfPoints(outline(other.shape));
            const isClear =
              plate.x >= box.x + box.w ||
              plate.x + plate.w <= box.x ||
              plate.y >= box.y + box.h ||
              plate.y + plate.h <= box.y;
            expect(isClear || !corners.some((p) => contains(other.shape, p))).toBe(true);
          }
        }
      }
    }
  });
});

describe('createLabelLayout', () => {
  const label = (key: string, within: Shape, moisture?: Moisture): LabelNode => ({
    key,
    band: 'labels',
    type: 'label',
    text: 'Apple tree',
    within,
    ...(moisture && { moisture }),
  });

  it('drops a later label that would cover an earlier one', () => {
    const nodes = [
      label('bed', rect(0, 0, 400, 200)),
      label('tree', rect(10, 10, 300, 200)),
      label('other', rect(500, 0, 400, 200)),
    ];
    expect(createLabelLayout(0.5)(nodes).map((l) => l.key)).toEqual(['bed', 'other']);
  });

  it('draws the water of every bed, the most urgent on top, before any other name', () => {
    const nodes = [
      label('shed', rect(0, 0, 400, 200)),
      label('today', rect(0, 0, 20, 20), 'today'),
      label('wet', rect(10, 0, 20, 20), 'wet'),
      label('soon', rect(20, 0, 20, 20), 'soon'),
    ];
    // The squares cover each other, and the name of the shed would cover them.
    expect(createLabelLayout(0.5)(nodes).map((l) => l.key)).toEqual(['wet', 'soon', 'today']);
  });

  it('measures with whatever it is given', () => {
    const nodes = [label('bed', rect(0, 0, 400, 100))];
    expect(createLabelLayout(0.5, undefined, roughWidth)(nodes)).toHaveLength(1);
    expect(createLabelLayout(0.5, undefined, () => 1000)(nodes)).toHaveLength(0);
  });

  it('works out again only the label of a shape that moved', () => {
    const [bed, other] = [label('bed', rect(0, 0, 400, 200)), label('b', rect(0, 300, 400, 200))];
    const measure = vi.fn(roughWidth);
    const layout = createLabelLayout(0.5, undefined, measure);
    const before = layout([bed, other]);
    measure.mockClear();
    const after = layout([label('bed', rect(10, 0, 400, 200)), other]);
    expect(after[0]?.placed.at.x).toBe(14);
    expect(after[1]?.placed).toBe(before[1]?.placed);
    expect(new Set(measure.mock.calls.map(([text]) => text)).size).toBe(1);
    const calls = measure.mock.calls.length;
    layout([bed, other]);
    expect(measure).toHaveBeenCalledTimes(calls);
  });
});
