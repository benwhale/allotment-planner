/**
 * Bare soil. Its tone says how much water it has, and the marks on it say what state it is in:
 * crumbs on ordinary ground, a sheen when wet, cracks when it needs water.
 */
import type { Point } from '../core/pen';
import { defineTexture, type Tile } from './tile';

export const soil = defineTexture({
  key: 'soil',
  name: 'Soil',
  base: 'soil',
  sizeCm: 160,
  paint(t) {
    t.dots('soilWet', 'light', 5, 0.75);
    t.dots('soilWet', 'fine', 6, 0.5);
  },
});

/** Watered or rained on: darker, with short level glints where water lies in the hollows. */
export const soilWet = defineTexture({
  key: 'soilWet',
  name: 'Wet soil',
  base: 'soilWet',
  sizeCm: 160,
  paint(t) {
    t.marks('soil', 'fine', t.places(4, 0.8), 8, (p, at) => {
      const long = 5 + at.pick * 6;
      p.line(at.x - long / 2, at.y, at.x + long / 2, at.y);
    });
    t.dots('earthDeep', 'light', 4, 0.6);
  },
});

/** Needs water: pale, with a net of cracks. */
export const soilDry = defineTexture({
  key: 'soilDry',
  name: 'Dry soil',
  base: 'soilDry',
  // Larger than the others: a crack is a mark the eye would catch repeating.
  sizeCm: 240,
  paint(t) {
    cracks(t);
  },
});

/**
 * Cracks as they form in drying ground: long wandering ones, joined by short ones that meet them
 * squarely and never cross. Built on a grid that wraps, so the net carries on over every edge.
 */
function cracks(t: Tile) {
  const rows = 5;
  const knots = 9;
  const gap = t.size / rows;
  const step = t.size / knots;
  // The height of each long crack at each knot along it. The last knot is the first again.
  const height = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: knots }, () => gap * (row + 0.5 + t.rand.around(0, 0.28))),
  );
  const at = (row: number, knot: number): number => {
    const turns = Math.floor(row / rows);
    const line = height[((row % rows) + rows) % rows] ?? [];
    return (line[((knot % knots) + knots) % knots] ?? 0) + turns * t.size;
  };
  /** Where a long crack is at any distance along it. */
  const along = (row: number, x: number): number => {
    const knot = Math.floor(x / step);
    const part = x / step - knot;
    return at(row, knot) * (1 - part) + at(row, knot + 1) * part;
  };

  t.stroke('soil', 'fine', (p) => {
    for (let row = 0; row < rows; row++) {
      // Each long crack has a place or two where the ground has not yet opened.
      const closed = new Set([t.rand.int(0, knots - 1), t.rand.int(0, knots - 1)]);
      let run: Point[] = [];
      for (let knot = 0; knot <= knots; knot++) {
        run.push([knot * step, at(row, knot)]);
        if (closed.has(knot)) {
          if (run.length > 1) p.polyline(run);
          run = [];
        }
      }
      if (run.length > 1) p.polyline(run);
    }
  });
  t.stroke('soil', 'hair', (p) => {
    for (let row = 0; row < rows; row++) {
      const count = t.rand.int(2, 3);
      const first = t.rand();
      for (let n = 0; n < count; n++) {
        const x = (t.size / count) * (n + first + t.rand.around(0, 0.22));
        const [top, bottom] = [along(row, x), along(row + 1, x)];
        const lean = t.rand.around(0, 6);
        // Drawn again one tile up where it runs off the bottom, and one across near a side.
        const reach = Math.abs(lean) + 2;
        const shifts = x > t.size - reach ? [0, -t.size] : x < reach ? [0, t.size] : [0];
        for (const lift of bottom > t.size ? [0, -t.size] : [0]) {
          for (const shift of shifts) {
            p.polyline([
              [x + shift, top + lift],
              [x + shift + lean, (top + bottom) / 2 + lift],
              [x + shift - lean * 0.4, bottom + lift],
            ]);
          }
        }
      }
    }
  });
}

/** Manure dug in or spread: dark clods, and bits of the straw that came with it. */
export const manured = defineTexture({
  key: 'manured',
  name: 'Manured',
  base: 'soil',
  sizeCm: 140,
  paint(t) {
    t.dots('earthDeep', 'mid', 5, 0.85);
    t.dots('earthDeep', 'light', 5, 0.6);
    t.dashes('straw', 'fine', 4, [6, 10], 0.8);
  },
});

/** Weeds coming up: tufts scattered where nothing was sown. They show on every soil and mulch. */
export const weedy = defineTexture({
  key: 'weedy',
  name: 'Weedy',
  base: 'soil',
  sizeCm: 150,
  paint(t) {
    const tufts = t.places(4, 0.85);
    const blades = (lengths: readonly number[], fan: number) =>
      function draw(p: Parameters<Parameters<Tile['marks']>[4]>[0], at: (typeof tufts)[number]) {
        lengths.forEach((long, i) => {
          p.ray(at.x, at.y, at.turn + (i - (lengths.length - 1) / 2) * fan, long);
        });
      };
    // Deep first and pale on top, so that a tuft stands out from wet, usual and dry soil alike.
    t.marks('leafDeep', 'fine', tufts, 9, blades([5.5, 7, 5.5, 6.5, 5], 72));
    t.marks('leafLime', 'hair', tufts, 8, blades([4, 5.5, 4], 60));
  },
});
