import { describe, expect, it } from 'vitest';
import { type Camera, contains, type Vec, worldToScreen } from '../domain/geometry';
import type { Shape } from '../domain/types';
import { layoutWith } from './dev/fixtures';
import { between } from './surface';
import type { MapTurn } from './types';
import {
  clearArea,
  extentOf,
  type Frame,
  fitCamera,
  fromTurned,
  keepOnPlot,
  noInsets,
  plotToScreen,
  resizeCamera,
  revealCamera,
  screenToPlot,
  toTurned,
  turnedBox,
  turnMatrix,
  turnPivot,
  turnShape,
  zoomLimits,
} from './view';

const turns: MapTurn[] = [0, 90, 180, 270];
const plot = { widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } };
const phone = (over: Partial<Frame> = {}): Frame => ({
  plot,
  turn: 0,
  viewport: { width: 390, height: 600 },
  insets: noInsets,
  ...over,
});
const close = (a: Vec, b: Vec) => {
  expect(a.x).toBeCloseTo(b.x);
  expect(a.y).toBeCloseTo(b.y);
};

describe('turning the plot', () => {
  it.each(turns)('by %i° goes there and back, and lies in a box from 0,0', (turn) => {
    const p = { x: 300, y: 120 };
    const turned = toTurned(p, plot, turn);
    close(fromTurned(turned, plot, turn), p);
    const box = turnedBox(plot, turn);
    expect([box.x, box.y]).toEqual([0, 0]);
    expect(turned.x).toBeGreaterThanOrEqual(0);
    expect(turned.x).toBeLessThanOrEqual(box.w);
    expect(turned.y).toBeLessThanOrEqual(box.h);
  });

  it('turns clockwise', () => {
    // The top-left corner of a plot turned a quarter clockwise is at the top right.
    close(toTurned({ x: 0, y: 0 }, plot, 90), { x: 800, y: 0 });
    expect(turnedBox(plot, 90)).toEqual({ x: 0, y: 0, w: 800, h: 1500 });
  });

  it.each(turns)('by %i° gives the same place as its SVG transform', (turn) => {
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = (
      turnMatrix(plot, turn).match(/-?\d+/g) ?? []
    ).map(Number);
    const p = { x: 310, y: 95 };
    close(toTurned(p, plot, turn), { x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f });
  });

  it.each<[string, Shape]>([
    ['rectangle', { type: 'rect', x: 100, y: 50, w: 300, h: 120, rotationDeg: 20 }],
    ['circle', { type: 'circle', cx: 200, cy: 90, r: 60 }],
    [
      'polygon',
      {
        type: 'polygon',
        points: [
          [0, 0],
          [300, 0],
          [300, 60],
          [0, 200],
        ],
      },
    ],
  ])('carries a %s with it', (_, shape) => {
    for (const turn of turns) {
      const turned = turnShape(shape, plot, turn);
      for (const p of [
        { x: 200, y: 90 },
        { x: 120, y: 60 },
        { x: 290, y: 150 },
        { x: 390, y: 130 },
      ]) {
        expect(contains(turned, toTurned(p, plot, turn))).toBe(contains(shape, p));
      }
    }
  });
});

describe('swinging round', () => {
  it('turns one look into the other about a point that stays where it is', () => {
    const looks = turns.map((turn, i) => ({
      camera: { x: 40 * i - 60, y: 90 - 25 * i, zoom: 0.3 + 0.2 * i },
      turn,
    }));
    const corners = [
      { x: 0, y: 0 },
      { x: 1500, y: 0 },
      { x: 700, y: 800 },
    ];
    for (const before of looks) {
      for (const after of looks.filter((look) => look !== before)) {
        const pivot = turnPivot(plot, before, after);
        const size = before.camera.zoom / after.camera.zoom;
        const rad = ((before.turn - after.turn) * Math.PI) / 180;
        for (const corner of corners) {
          const now = plotToScreen(after.camera, corner, { plot, turn: after.turn });
          const [dx, dy] = [(now.x - pivot.x) * size, (now.y - pivot.y) * size];
          // Turned and sized as CSS does it, the new picture lies exactly on the old one.
          close(plotToScreen(before.camera, corner, { plot, turn: before.turn }), {
            x: pivot.x + dx * Math.cos(rad) - dy * Math.sin(rad),
            y: pivot.y + dx * Math.sin(rad) + dy * Math.cos(rad),
          });
        }
      }
    }
  });

  it('turns a map that shows the whole plot about its middle', () => {
    const whole = (turn: MapTurn) => ({ camera: fitCamera(phone({ turn })), turn });
    close(turnPivot(plot, whole(0), whole(90)), { x: 195, y: 300 });
  });
});

describe('fitting', () => {
  it.each(turns)('shows the whole plot in what the insets leave, turned by %i°', (turn) => {
    const frame = phone({ turn, insets: { top: 40, right: 0, bottom: 200, left: 10 } });
    const camera = fitCamera(frame);
    const clear = clearArea(frame);
    for (const corner of [
      { x: 0, y: 0 },
      { x: 1500, y: 800 },
    ]) {
      const p = plotToScreen(camera, corner, frame);
      expect(p.x).toBeGreaterThan(clear.x);
      expect(p.x).toBeLessThan(clear.x + clear.w);
      expect(p.y).toBeGreaterThan(clear.y);
      expect(p.y).toBeLessThan(clear.y + clear.h);
      close(screenToPlot(camera, p, frame), corner);
    }
  });

  it('does not shrink the plot to a dot behind a sheet that covers everything', () => {
    const high = fitCamera(phone({ insets: { ...noInsets, bottom: 440 } }));
    expect(fitCamera(phone({ insets: { ...noInsets, bottom: 600 } }))).toEqual(high);
  });

  it('makes room for a canopy that reaches over the boundary', () => {
    const extent = extentOf(
      layoutWith({ trees: [{ x: 100, y: 100, canopyRadiusCm: 250, heightCm: 300 }] }),
    );
    expect(extent.extent.x).toBe(-150);
    const camera = fitCamera(phone({ plot: extent }));
    expect(worldToScreen(camera, { x: -150, y: 0 }).x).toBeGreaterThan(0);
  });
});

describe('moving about', () => {
  it('never loses the plot', () => {
    const frame = phone();
    const { zoom } = fitCamera(frame);
    for (const lost of [
      { x: 9000, y: 9000, zoom },
      { x: -9000, y: 100, zoom: 2 },
    ]) {
      const camera = keepOnPlot(lost, frame);
      const middle = screenToPlot(camera, { x: 195, y: 300 }, frame);
      expect(middle.x).toBeGreaterThanOrEqual(-0.001);
      expect(middle.x).toBeLessThanOrEqual(1500.001);
      expect(middle.y).toBeLessThanOrEqual(800.001);
    }
    const fine = fitCamera(frame);
    expect(keepOnPlot(fine, frame)).toBe(fine);
  });

  it('reveals only as far as it must', () => {
    const frame = phone();
    const camera: Camera = { x: 0, y: 0, zoom: 1 };
    const bed = (x: number, y: number): Shape => ({ type: 'rect', x, y, w: 100, h: 100 });
    expect(revealCamera(camera, bed(100, 100), frame)).toBe(camera);
    // 60 px past the right edge, and it wants a 16 px margin.
    expect(revealCamera(camera, bed(350, 100), frame)).toEqual({ x: 76, y: 0, zoom: 1 });
    const covered = phone({ insets: { ...noInsets, bottom: 400 } });
    const raised = revealCamera(camera, bed(100, 300), covered);
    expect(worldToScreen(raised, { x: 100, y: 400 }).y).toBeCloseTo(600 - 400 - 16);
  });

  it('leaves something too large to be seen whole where it is, while there is enough of it', () => {
    const frame = phone();
    const path: Shape = { type: 'rect', x: 100, y: 100, w: 900, h: 80 };
    const camera: Camera = { x: 850, y: 50, zoom: 1 }; // 150 px of its end
    expect(revealCamera(camera, path, frame)).toBe(camera);
    expect(revealCamera(camera, path, frame, { centre: true }).x).toBe(100 + 450 - 195);
    const lost: Camera = { x: 950, y: 50, zoom: 1 };
    expect(revealCamera(lost, path, frame)).toMatchObject({ x: 100 + 450 - 195, y: 50 });
  });

  it('keeps still when a sheet leaves next to nothing of the map', () => {
    const frame = phone({ insets: { ...noInsets, bottom: 550 } });
    const camera: Camera = { x: 0, y: 0, zoom: 1 };
    const shape: Shape = { type: 'rect', x: 300, y: 300, w: 300, h: 120 };
    for (const options of [{}, { zoom: true }, { minZoom: 0.8 }]) {
      expect(revealCamera(camera, shape, frame, options)).toBe(camera);
    }
  });

  it('brings a shape close when asked, within limits', () => {
    const frame = phone();
    const shape: Shape = { type: 'rect', x: 300, y: 300, w: 300, h: 120 };
    const camera = revealCamera(fitCamera(frame), shape, frame, { zoom: true });
    expect(camera.zoom).toBeCloseTo((390 - 80) / 300);
    close(screenToPlot(camera, { x: 195, y: 300 }, frame), { x: 450, y: 360 });
    const tiny: Shape = { type: 'circle', cx: 400, cy: 400, r: 5 };
    expect(revealCamera(camera, tiny, frame, { zoom: true }).zoom).toBe(1.6);
  });

  it('comes close enough to work on a shape, with all of it in view', () => {
    const frame = phone();
    const shape: Shape = { type: 'rect', x: 300, y: 300, w: 300, h: 120 };
    const whole = fitCamera(frame); // 0.24 pixels per centimetre
    const at = (camera: Camera, minZoom: number, what = shape) =>
      revealCamera(camera, what, frame, { minZoom });
    expect(at(whole, 0.8).zoom).toBeCloseTo(0.8);
    // Close enough already, or nearly so: only as far as it must.
    expect(at({ x: 270, y: 270, zoom: 0.7 }, 0.8)).toEqual({ x: 270, y: 270, zoom: 0.7 });
    expect(at({ x: 280, y: 280, zoom: 1 }, 0.8).zoom).toBe(1);
    // No closer than it has room for, and further off when it is too large to be seen whole.
    expect(at(whole, 1.6).zoom).toBeCloseTo((390 - 32) / 300);
    const hedge: Shape = { type: 'rect', x: 0, y: 0, w: 1500, h: 40 };
    expect(at({ x: 0, y: 0, zoom: 1 }, 1.6, hedge).zoom).toBeCloseTo((390 - 32) / 1500);
  });

  it('keeps the middle in the middle when the screen changes size', () => {
    const before = phone();
    const after = phone({ viewport: { width: 700, height: 300 } });
    const camera = { x: 500, y: 100, zoom: 1 };
    const middle = screenToPlot(camera, { x: 195, y: 300 }, before);
    const resized = resizeCamera(camera, before, after);
    close(screenToPlot(resized, { x: 350, y: 150 }, after), middle);
  });

  it('can zoom from a little under the whole plot to single plants', () => {
    const frame = phone();
    const { min, max } = zoomLimits(frame);
    expect(min).toBeLessThan(fitCamera(frame).zoom);
    expect(max * 20).toBeGreaterThan(60); // a 20 cm plant at least 60 px wide
  });

  it('animates along a straight path that keeps the shared point still', () => {
    const from: Camera = { x: 0, y: 0, zoom: 0.5 };
    const to: Camera = { x: 100, y: 60, zoom: 1 };
    expect(between(from, to, 0)).toEqual(from);
    const end = between(from, to, 1);
    close(end, to);
    expect(end.zoom).toBeCloseTo(1);
    // Zoom 0.5 to 1 about the screen point that shows world 200,120 in both.
    const half = between(from, to, 0.5);
    close(worldToScreen(half, { x: 200, y: 120 }), worldToScreen(from, { x: 200, y: 120 }));
    // Without a zoom it is an even slide.
    expect(between(from, { x: 40, y: 0, zoom: 0.5 }, 0.25)).toEqual({ x: 10, y: 0, zoom: 0.5 });
  });
});
