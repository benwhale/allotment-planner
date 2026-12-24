/**
 * Strawberries. A clump of three-part leaves on a central crown. White flowers among the leaves
 * when mature, then pointed fruit in the crop's colour hanging out past them on to the soil.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'strawberry',
  name: 'Strawberry',
  examples: 'Strawberry, alpine strawberry',
  accent: 'red',
  typicalCm: 38,
  rowCm: 35,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('crown');
    if (stage === 1) {
      b.shadow(10);
      b.fill('leafBright', (p) => p.sprig(0, 0, b.turn, 15, 150));
      return;
    }

    const reach = [0, 0, 29, 44, 44][stage] ?? 44;
    const outer = b.spread(stage === 2 ? 3 : 4, 10).map((angle) => ({
      angle,
      at: reach * 0.4 * rand.range(0.85, 1.12),
      size: reach * 0.6 * rand.range(0.9, 1.08),
    }));
    // The young leaves in the middle all spring from the crown.
    const inner = stage === 2 ? [] : b.spread(stage === 4 ? 1 : 2, 20, 50);
    const leaf = (p: Pen, l: (typeof outer)[number]) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.sprig(x, y, l.angle, l.size, 136);
    };

    b.shadow(reach * 0.84);
    b.fill('leafDeep', (p) => {
      for (const l of outer) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leaf', (p) => {
      for (const l of outer) if (b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leafBright', (p) => {
      for (const a of inner) p.sprig(0, 0, a, reach * 0.44, 136);
    });
    if (stage === 3) {
      const flowers = b.spread(3, 30, 60).map((a) => polar(0, 0, a, reach * rand.range(0.3, 0.6)));
      b.stroke('white', b.w('mid'), (p) => {
        for (const [x, y] of flowers) p.dot(x, y);
      });
      b.stroke('yellow', b.w('hair'), (p) => {
        for (const [x, y] of flowers) p.dot(x, y);
      });
    }
    if (stage === 4) {
      // Fruit hang out between the leaves, point first, each on a pale edge so that it reads in
      // any colour: a white alpine strawberry is still not a flower.
      const fruit = b.spread(4, 16, 45).map((angle) => ({
        angle,
        at: reach * rand.range(0.66, 0.8),
      }));
      const long = b.by(16, 14, 13);
      const berry = (p: Pen, grow: number) => {
        for (const f of fruit) {
          const [x, y] = polar(0, 0, f.angle, f.at - grow);
          p.heart(x, y, f.angle, long + grow * 2, (long + grow * 2) * 0.72);
        }
      };
      b.fill('cream', (p) => berry(p, 2.5));
      b.fill('accent', (p) => berry(p, 0));
    }
  },
});
