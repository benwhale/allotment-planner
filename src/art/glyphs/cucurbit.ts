/**
 * Cucurbits: courgette, squash, pumpkin, cucumber. Big lobed leaves on pale stalks, a vine that
 * starts to trail, a yellow flower, and then fruit in the crop's colour lying on the soil in the
 * gaps between the leaves. Each fruit has a pale edge, because a courgette is as green as its leaf.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'cucurbit',
  name: 'Cucurbit',
  examples: 'Courgette, squash, pumpkin, cucumber',
  accent: 'orange',
  typicalCm: 100,
  rowCm: 90,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');
    if (stage === 1) {
      // Thick oval seed leaves, and the first true leaf already lobed.
      b.seedLeaves('leafBright', 16, 11);
      b.fill('leaf', (p) => p.palm(0, 0, b.turn + 90, 13));
      return;
    }

    const reach = [0, 0, 31, 47, 47][stage] ?? 47;
    const count = stage === 2 ? 3 : stage === 4 ? 4 : 5;
    const leaves = b.spread(count, 10).map((angle) => ({
      angle: angle + rand.around(0, 12),
      at: reach * rand.range(0.2, 0.28),
      size: reach * rand.range(0.8, 0.92),
      from: angle,
    }));
    const leaf = (p: Pen, l: (typeof leaves)[number]) => {
      const [x, y] = polar(0, 0, l.from, l.at);
      p.palm(x, y, l.angle, l.size, 4);
    };
    // Fruit and vine go where there is a gap between leaves.
    const gap = (leaves[0]?.from ?? 0) + 180 / count;

    b.shadow(reach * 0.82);
    if (stage >= 3) {
      b.stroke('leafBright', b.w('light'), (p) => {
        const [x, y] = polar(0, 0, gap, reach * 0.5);
        const [tx, ty] = polar(0, 0, gap + 16, reach * 1.02);
        p.moveTo(0, 0).quadTo(x - ty * 0.2, y + tx * 0.2, tx, ty);
      });
    }
    // The pale crown where the leaf stalks meet. Fruit takes its place at the last stage.
    if (stage < 4) b.stroke('leafLime', b.w('mid'), (p) => p.dot(0, 0));
    b.fill('leafDeep', (p) => {
      for (const l of leaves) if (!b.lit(l.from)) leaf(p, l);
    });
    b.fill('leaf', (p) => {
      for (const l of leaves) if (b.lit(l.from)) leaf(p, l);
    });
    if (stage >= 3) {
      b.stroke('yellow', b.w('bold'), (p) => p.dot(...polar(0, 0, gap + 150, reach * 0.2)));
    }
    if (stage === 4) {
      const fruit = [gap - 4, gap + 180 + rand.around(0, 12)].map((angle) => ({
        at: polar(0, 0, angle, reach * 0.74),
        turn: angle + 70 + rand.around(0, 20),
      }));
      b.fill('cream', (p) => {
        for (const f of fruit) p.ellipse(...f.at, 13.5, 9.5, f.turn);
      });
      b.fill('accent', (p) => {
        for (const f of fruit) p.ellipse(...f.at, 11, 7, f.turn);
      });
    }
  },
});
