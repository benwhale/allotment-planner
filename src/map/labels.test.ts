import { describe, expect, it, vi } from 'vitest';
import { contains, type Vec } from '../domain/geometry';
import type { Rect, Shape } from '../domain/types';
import {
  createLabelLayout,
  LABEL_PX,
  labelRoom,
  type PlacedLabel,
  placeLabel,
  roughWidth,
} from './labels';
import type { LabelNode } from './types';

const rect = (x: number, y: number, w: number, h: number, rotationDeg?: number): Rect => ({
  type: 'rect',
  x,
  y,
  w,
  h,
  ...(rotationDeg === undefined ? {} : { rotationDeg }),
});
const words = (p: PlacedLabel | null) => p?.lines.map((l) => l.text);

/** The corners of the text on the plot. */
function corners({ at, turnDeg, widthPx, heightPx }: PlacedLabel, zoom: number): Vec[] {
  const rad = (turnDeg * Math.PI) / 180;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx = 0, sy = 0]) => {
    const [dx, dy] = [(sx * widthPx) / 2 / zoom, (sy * heightPx) / 2 / zoom];
    return {
      x: at.x + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: at.y + dx * Math.sin(rad) + dy * Math.cos(rad),
    };
  });
}

describe('placeLabel', () => {
  it('writes across a wide bed and up a tall one', () => {
    const wide = placeLabel(rect(0, 0, 300, 120), { text: 'Bed 1' }, 0.25);
    expect(wide).toMatchObject({ at: { x: 150, y: 60 }, turnDeg: 0 });
    const tall = placeLabel(rect(0, 0, 100, 400), { text: 'Rhubarb bed' }, 0.25);
    expect(tall?.turnDeg).toBe(-90);
  });

  it('breaks a name over two lines before it turns it', () => {
    const placed = placeLabel(rect(0, 0, 300, 160), { text: 'Strawberry bed' }, 0.3);
    expect(words(placed)).toEqual(['Strawberry', 'bed']);
    expect(placed?.turnDeg).toBe(0);
  });

  it('leaves out a label that cannot be read', () => {
    expect(placeLabel(rect(0, 0, 100, 40), { text: 'Bed 1' }, 0.2)).toBeNull();
    expect(placeLabel(rect(0, 0, 300, 120), { text: 'Bed 1' }, 0.05)).toBeNull();
  });

  it('falls back to a short form before it gives up', () => {
    const name = { text: 'Bed 12', short: '12' };
    expect(words(placeLabel(rect(0, 0, 200, 120), name, 0.3))).toEqual(['Bed 12']);
    const number = placeLabel(rect(0, 0, 300, 80), name, 0.2);
    expect(words(number)).toEqual(['12']);
    expect(number?.turnDeg).toBe(0);
    expect(placeLabel(rect(0, 0, 60, 60), name, 0.2)).toBeNull();
  });

  it('is never smaller than 13 px', () => {
    for (const zoom of [0.2, 0.3, 0.5, 1, 3]) {
      const placed = placeLabel(rect(0, 0, 300, 120), { text: 'Bed 1', detail: 'Leek' }, zoom);
      for (const line of placed?.lines ?? []) expect(line.px).toBeGreaterThanOrEqual(LABEL_PX);
    }
  });

  it('adds what is growing when there is room', () => {
    expect(
      words(placeLabel(rect(0, 0, 300, 120), { text: 'Bed 1', detail: 'Leek' }, 0.25)),
    ).toEqual(['Bed 1']);
    expect(words(placeLabel(rect(0, 0, 300, 120), { text: 'Bed 1', detail: 'Leek' }, 0.6))).toEqual(
      ['Bed 1', 'Leek'],
    );
  });

  it('follows a turned bed but is never upside down', () => {
    expect(placeLabel(rect(0, 0, 300, 120, 30), { text: 'Bed 1' }, 0.5)?.turnDeg).toBe(30);
    expect(placeLabel(rect(0, 0, 300, 120, 170), { text: 'Bed 1' }, 0.5)?.turnDeg).toBe(-10);
    for (let deg = 0; deg < 360; deg += 15) {
      const turn = placeLabel(rect(0, 0, 300, 120, deg), { text: 'Bed 1' }, 0.5)?.turnDeg ?? 0;
      expect(Math.abs(turn)).toBeLessThanOrEqual(90);
    }
  });

  it('stays inside its own bed at every zoom and angle', () => {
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
        const placed = placeLabel(
          labelRoom(shape),
          { text: 'Strawberry bed', detail: 'Leek, Parsnip' },
          zoom,
        );
        if (!placed) continue;
        placedCount++;
        for (const p of corners(placed, zoom)) expect(contains(shape, p)).toBe(true);
      }
    }
    expect(placedCount).toBeGreaterThan(30);
  });
});

describe('createLabelLayout', () => {
  const label = (key: string, within: Shape): LabelNode => ({
    key,
    band: 'labels',
    type: 'label',
    text: 'Apple tree',
    within,
  });

  it('drops a later label that would cover an earlier one', () => {
    const nodes = [
      label('bed', rect(0, 0, 400, 200)),
      label('tree', { type: 'circle', cx: 200, cy: 100, r: 120 }),
      label('other', rect(500, 0, 400, 200)),
    ];
    expect(createLabelLayout(0.5)(nodes).map((l) => l.key)).toEqual(['bed', 'other']);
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
    expect(after[0]?.placed.at.x).toBe(210);
    expect(after[1]?.placed).toBe(before[1]?.placed);
    expect(new Set(measure.mock.calls.map(([text]) => text)).size).toBe(1);
    const calls = measure.mock.calls.length;
    layout([bed, other]);
    expect(measure).toHaveBeenCalledTimes(calls);
  });
});
