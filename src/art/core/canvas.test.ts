import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawGlyph } from '../glyphs';
import { ART, paintHex } from '../style';
import { type ArtContext, paintArt } from './canvas';

/** A stand-in for a canvas context that writes down what it was asked to paint. */
function recorder() {
  const painted: Record<string, unknown>[] = [];
  let dash: number[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    setLineDash(next: number[]) {
      dash = next;
    },
    fill(path: { d: string }) {
      painted.push({ op: 'fill', d: path.d, colour: ctx.fillStyle, alpha: ctx.globalAlpha });
    },
    stroke(path: { d: string }) {
      const { strokeStyle: colour, lineWidth: width, lineCap: cap, globalAlpha: alpha } = ctx;
      painted.push({ op: 'stroke', d: path.d, colour, width, cap, alpha, dash });
    },
  };
  return { ctx: ctx as unknown as ArtContext, painted, dash: () => dash };
}

describe('paintArt', () => {
  beforeEach(() => {
    // The test page has no canvas, so a path only needs to remember its data.
    vi.stubGlobal(
      'Path2D',
      class {
        constructor(readonly d: string) {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('paints each layer in order with the plain colours of the theme', () => {
    const art = drawGlyph('asparagus', 4, 60, 3, '#aa0000');
    const { ctx, painted } = recorder();
    paintArt(ctx, art, 'dark');
    expect(painted.map((p) => p.d)).toEqual(art.layers.map((l) => l.d));
    expect(painted.map((p) => p.op)).toEqual(art.layers.map((l) => (l.fill ? 'fill' : 'stroke')));
    for (const p of painted) expect(p.colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(painted[0]).toMatchObject({ colour: paintHex('shadow', 'dark'), alpha: 0.12 });
    // The crop's colour is dimmed with everything else.
    expect(painted.find((p) => p.colour === paintHex('accent', 'dark', '#aa0000'))).toMatchObject({
      op: 'stroke',
      cap: 'round',
    });
    expect(painted.some((p) => p.colour === '#aa0000')).toBe(false);
  });

  it('draws dashed strokes with square ends and solid ones with round ends', () => {
    const { ctx, painted } = recorder();
    paintArt(ctx, drawGlyph('asparagus', 3, 60, 3), 'light');
    const dashed = painted.filter((p) => (p.dash as number[] | undefined)?.length);
    expect(dashed).toHaveLength(1);
    expect(dashed[0]).toMatchObject({ cap: 'butt', dash: [1.8, 2.6], colour: ART.leafLime });
    const solid = painted.filter((p) => p.op === 'stroke' && !(p.dash as number[]).length);
    expect(solid.length).toBeGreaterThan(0);
    for (const p of solid) expect(p.cap).toBe('round');
  });

  it('leaves the context opaque and undashed', () => {
    const { ctx, dash } = recorder();
    paintArt(ctx, drawGlyph('asparagus', 3, 60, 3), 'light');
    expect(ctx.globalAlpha).toBe(1);
    expect(dash()).toEqual([]);
  });
});
