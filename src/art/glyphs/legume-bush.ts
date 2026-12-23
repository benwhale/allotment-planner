/**
 * Bush legumes: broad beans, dwarf French beans, short peas. Leaflets in pairs on short stalks
 * round a central stem. At the last stage the flowers are out and the pods hang at the edge in the
 * crop's colour.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'legume-bush',
  name: 'Bush legume',
  examples: 'Broad bean, dwarf French bean, pea',
  accent: 'leafLime',
  typicalCm: 30,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');
    if (stage === 1) {
      // Beans come up with two broad, simple leaves.
      b.shadow(11);
      b.fill('leafBright', (p) => p.heart(0, 0, b.turn, 17, 13).heart(0, 0, b.turn + 180, 17, 13));
      b.stroke('leafDeep', b.w('light'), (p) => p.dot(0, 0));
      return;
    }

    const reach = [0, 0, 30, 47, 47][stage] ?? 47;
    const pairs = (count: number, at: number, size: number, offset: number) =>
      b
        .spread(count, 9, offset)
        .map((angle) => ({ angle, at, size: size * rand.range(0.88, 1.05) }));
    const outer = pairs(stage === 2 ? 4 : 5, reach * 0.3, reach * 0.66, 0);
    const inner = stage === 2 ? [] : pairs(stage === 4 ? 2 : 3, 3, reach * 0.44, 36);
    const pair = (p: Pen, l: { angle: number; at: number; size: number }) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.spoon(x, y, l.angle - 27, l.size, l.size * 0.5);
      p.spoon(x, y, l.angle + 27, l.size, l.size * 0.5);
    };

    b.shadow(reach * 0.82);
    b.fill('leaf', (p) => {
      for (const l of outer) if (!b.lit(l.angle)) pair(p, l);
    });
    b.fill('leafBright', (p) => {
      for (const l of outer) if (b.lit(l.angle)) pair(p, l);
      for (const l of inner) if (!b.lit(l.angle)) pair(p, l);
    });
    b.fill('leafLime', (p) => {
      for (const l of inner) if (b.lit(l.angle)) pair(p, l);
    });
    if (stage === 4) {
      // Pods hang out past the leaves; flowers sit near the stem.
      b.stroke('accent', b.w('light'), (p) => {
        for (const a of b.spread(2, 30, 70)) {
          const [x, y] = polar(0, 0, a, 30);
          p.sweep(x, y, a + 35, 17, 3);
        }
      });
      b.stroke('cream', b.w('light'), (p) => {
        for (const a of b.spread(2, 40, 160)) p.dot(...polar(0, 0, a, 11));
      });
    } else {
      b.stroke('leafDeep', b.w('light'), (p) => p.dot(0, 0));
    }
  },
});
