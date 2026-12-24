/**
 * Climbing legumes: runner beans, climbing French beans, tall peas, sweet peas. One plant on one
 * cane, so a row of them draws the row of canes. Heart-shaped leaves wind round the cane, whose
 * long shadow says how tall it stands. Flowers come in the crop's colour, then pods.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'legume-climbing',
  name: 'Climbing legume',
  examples: 'Runner bean, climbing French bean, tall pea, sweet pea',
  accent: 'red',
  typicalCm: 35,
  rowCm: 20,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    b.caneShadow(stage === 0 ? 22 : 34);
    if (stage === 0) {
      // The cane goes in first, with a seed either side of it.
      b.ground('earthDeep', (p) => p.blob(0, 0, 12, 6, 0.14, rand), 'veil');
      b.stroke('strawLight', b.w('light'), (p) =>
        p.dot(...polar(0, 0, b.turn, 7)).dot(...polar(0, 0, b.turn + 180, 7)),
      );
      return void b.caneTop();
    }
    if (stage === 1) {
      const [x, y] = polar(0, 0, b.turn, 8);
      b.shadow(8, 0, 'soft', x, y);
      b.fill('leafBright', (p) =>
        p.heart(x, y, b.turn + 90, 13, 10).heart(x, y, b.turn - 90, 13, 10),
      );
      return void b.caneTop();
    }

    const reach = [0, 0, 30, 46, 46][stage] ?? 46;
    const ring = (count: number, at: number, size: number, offset: number) =>
      b
        .spread(count, 10, offset)
        .map((angle) => ({ angle, at, size: size * rand.range(0.86, 1.06) }));
    const outer = ring(stage === 2 ? 4 : 5, reach * 0.34, reach * 0.66, 0);
    const inner = stage === 2 ? [] : ring(3, reach * 0.1, reach * 0.5, 40);
    const leaf = (p: Pen, l: { angle: number; at: number; size: number }) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.heart(x, y, l.angle + rand.around(0, 14), l.size, l.size * 0.78);
    };

    b.shadow(reach * 0.8, 0.5);
    b.fill('leafDeep', (p) => {
      for (const l of outer) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leaf', (p) => {
      for (const l of outer) if (b.lit(l.angle)) leaf(p, l);
      for (const l of inner) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leafBright', (p) => {
      for (const l of inner) if (b.lit(l.angle)) leaf(p, l);
    });
    if (stage === 4) {
      // Long pale pods hang out past the leaves, where they show against the soil.
      b.stroke('leafLime', b.w('mid'), (p) => {
        for (const a of b.spread(3, 24, 100)) {
          const [x, y] = polar(0, 0, a, 25);
          p.sweep(x, y, a + 36, 24, 3.5);
        }
      });
    }
    if (stage >= 3) {
      // The first flowers when mature; a plant in full flower while it crops.
      b.stroke('accent', b.w(stage === 4 ? 'mid' : 'light'), (p) => {
        for (const a of b.spread(stage === 4 ? 4 : 2, 30, 20))
          p.dot(...polar(0, 0, a, rand.range(14, 34)));
      });
    }
    b.caneTop();
  },
});
