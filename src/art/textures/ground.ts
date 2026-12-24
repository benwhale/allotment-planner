/** The ground between the beds: grass, paths, a hedge seen from above, and water. */
import { polar } from '../core/pen';
import { defineTexture } from './tile';

export const grass = defineTexture({
  key: 'grass',
  name: 'Grass',
  base: 'grass',
  sizeCm: 200,
  paint(t) {
    // Tufts: two or three blades from one point, all leaning a little the same way.
    t.marks('grassShade', 'fine', t.places(5, 0.9), 12, (p, at) => {
      const lean = -90 + (at.pick - 0.5) * 50;
      p.ray(at.x, at.y, lean - 22, 8);
      p.ray(at.x, at.y, lean + 4, 10);
      if (at.pick > 0.45) p.ray(at.x, at.y, lean + 28, 7);
    });
  },
});

export const woodchip = defineTexture({
  key: 'woodchip',
  name: 'Woodchip',
  base: 'woodchip',
  sizeCm: 120,
  paint(t) {
    t.dashes('timber', 'light', 6, [4, 8]);
    t.dashes('cream', 'fine', 4, [3, 6], 0.7);
  },
});

export const gravel = defineTexture({
  key: 'gravel',
  name: 'Gravel',
  base: 'gravel',
  sizeCm: 100,
  paint(t) {
    t.dots('stoneDeep', 'light', 7, 0.85);
    t.dots('white', 'fine', 6, 0.6);
  },
});

/** Slabs 60 cm square, laid like bricks. */
export const paving = defineTexture({
  key: 'paving',
  name: 'Paving',
  base: 'paving',
  sizeCm: 120,
  paint(t) {
    const slab = 60;
    t.stroke('stoneDeep', 'fine', (p) => {
      for (const y of [0, slab, slab * 2]) p.line(-2, y, t.size + 2, y);
      for (const x of [30, 90]) p.line(x, 0, x, slab);
      for (const x of [0, slab, slab * 2]) p.line(x, slab, x, slab * 2);
    });
  },
});

/**
 * Woven sheet against weeds, black in life: pairs of threads that cross like basketwork. They never
 * join into squares, which would be taken for the metre grid.
 */
export const fabric = defineTexture({
  key: 'fabric',
  name: 'Landscape fabric',
  base: 'fabric',
  sizeCm: 120,
  paint(t) {
    const cell = 30;
    t.stroke('slate', 'fine', (p) => {
      for (let y = cell / 2; y < t.size; y += cell) {
        for (let x = cell / 2; x < t.size; x += cell) {
          for (const off of [-4.5, 4.5]) {
            if ((x + y) % (cell * 2)) p.line(x - 8, y + off, x + 8, y + off);
            else p.line(x + off, y - 8, x + off, y + 8);
          }
        }
      }
    });
  },
});

/** A hedge from above: the scalloped edges of its clumps of leaves. */
export const hedge = defineTexture({
  key: 'hedge',
  name: 'Hedge',
  base: 'hedge',
  sizeCm: 120,
  paint(t) {
    t.marks('leafBright', 'fine', t.places(4, 0.95, 0.3), 14, (p, at) => {
      const turn = -150 + (at.pick - 0.5) * 70;
      const [ax, ay] = polar(at.x, at.y, turn, -9);
      const [bx, by] = polar(at.x, at.y, turn, 9);
      p.arcTo(ax, ay, bx, by, 5);
    });
  },
});

/** Still water: a few ripples. */
export const water = defineTexture({
  key: 'water',
  name: 'Water',
  base: 'water',
  sizeCm: 140,
  paint(t) {
    t.marks('waterLight', 'fine', t.places(3, 0.9), 16, (p, at) => {
      const turn = (at.pick - 0.5) * 24;
      const [ax, ay] = polar(at.x, at.y, turn, -12);
      const [bx, by] = polar(at.x, at.y, turn, 12);
      p.arcTo(ax, ay, bx, by, 2.5);
    });
  },
});
