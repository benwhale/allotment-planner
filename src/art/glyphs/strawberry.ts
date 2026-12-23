/**
 * Strawberries. A clump of three-part leaves on a central crown. White flowers when mature, then
 * fruit in the crop's colour showing at the edge, and a runner reaching out with a new plantlet.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'strawberry',
  name: 'Strawberry',
  examples: 'Strawberry, alpine strawberry',
  accent: 'red',
  typicalCm: 35,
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
    const inner = stage === 2 ? [] : b.spread(2, 20, 50);
    const leaf = (p: Pen, l: (typeof outer)[number]) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.sprig(x, y, l.angle, l.size, 136);
    };

    if (stage === 4) {
      // The runner goes under the leaves and ends in a plantlet.
      const away = b.turn + 200;
      const [rx, ry] = polar(0, 0, away, 49);
      b.stroke('rhubarb', b.w('hair'), (p) => p.arcTo(0, 0, rx, ry, 5));
      b.fill('leafBright', (p) => p.sprig(rx, ry, away + 60, 9, 150));
    }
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
      b.stroke('accent', b.w('mid'), (p) => {
        for (const a of b.spread(3, 26, 60)) p.dot(...polar(0, 0, a, reach * rand.range(0.5, 0.9)));
      });
    }
  },
});
