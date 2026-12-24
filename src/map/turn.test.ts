import { describe, expect, it } from 'vitest';
import { nextTurn, roomiestTurn } from './turn';
import type { MapTurn } from './types';
import type { Frame } from './view';

const frame = (width: number, height: number, turn: MapTurn = 0): Frame => ({
  plot: { widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } },
  turn,
  viewport: { width, height },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
});

describe('roomiestTurn', () => {
  it('lays a wide plot on its side on a tall screen, and level on a wide one', () => {
    expect(roomiestTurn(frame(390, 650))).toBe(90);
    expect(roomiestTurn(frame(390, 650, 90))).toBe(90);
    expect(roomiestTurn(frame(844, 260))).toBe(0);
    expect(roomiestTurn(frame(844, 260, 90))).toBe(0);
  });

  it('leaves the plot as it lies when it would gain little', () => {
    expect(roomiestTurn(frame(600, 600))).toBe(0);
    expect(roomiestTurn(frame(600, 600, 90))).toBe(90);
    expect(roomiestTurn(frame(600, 640))).toBe(0);
  });

  it('counts what the controls cover', () => {
    const covered = { ...frame(390, 650), insets: { top: 0, right: 0, bottom: 380, left: 0 } };
    expect(roomiestTurn(covered)).toBe(0);
  });
});

describe('nextTurn', () => {
  it('goes round in quarters', () => {
    expect(([0, 90, 180, 270] as const).map(nextTurn)).toEqual([90, 180, 270, 0]);
  });
});
