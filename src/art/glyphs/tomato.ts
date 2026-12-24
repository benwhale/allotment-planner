/**
 * Tomatoes, and their cousins grown the same way: peppers, chillies, aubergines. Leaves made of
 * leaflets, round a cane whose long shadow says the plant is tall. Yellow flowers when mature,
 * then fruit in the crop's colour.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'tomato',
  name: 'Tomato',
  examples: 'Tomato, pepper, chilli, aubergine',
  accent: 'red',
  typicalCm: 50,
  rowCm: 45,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');
    if (stage === 1) {
      // Narrow seed leaves and the first toothed leaf.
      b.seedLeaves('leafBright', 15, 5.5);
      b.fill('leaf', (p) => p.sprig(0, 0, b.turn + 90, 9, 90));
      return;
    }

    const reach = [0, 0, 30, 46, 46][stage] ?? 46;
    const staked = stage >= 3;
    const leaves = b.spread(stage === 3 ? 5 : 4, 9).map((angle) => ({
      angle,
      at: reach * rand.range(0.3, 0.4),
      size: reach * rand.range(0.56, 0.66),
    }));
    const leaf = (p: Pen, l: { angle: number; at: number; size: number }) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.sprig(x, y, l.angle, l.size, 124);
    };

    if (staked) b.caneShadow(36);
    b.shadow(reach * 0.8, staked ? 0.5 : 0);
    // The shaded heart of the plant, seen between the leaves, until fruit fills it.
    b.fill('leafDeep', (p) => {
      if (stage < 4) p.circle(0, 0, reach * 0.42);
      for (const l of leaves) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leaf', (p) => {
      for (const l of leaves) if (b.lit(l.angle)) leaf(p, l);
    });
    if (stage === 3) {
      b.stroke('yellow', b.w('light'), (p) => {
        for (const a of b.spread(3, 30, 30)) p.dot(...polar(0, 0, a, rand.range(10, 20)));
      });
    }
    if (stage === 4) {
      // A truss of fruit near the stem, each ringed in cream so that a green pepper shows too.
      const truss = b.spread(3, 24, 36).map((a) => polar(0, 0, a, rand.range(12, 23)));
      b.stroke('cream', b.by('heavy', 'heavy', 'bold'), (p) => {
        for (const [x, y] of truss) p.dot(x, y);
      });
      b.stroke('accent', b.by('bold', 'bold', 'mid'), (p) => {
        for (const [x, y] of truss) p.dot(x, y);
      });
    }
    if (staked) b.caneTop();
    else b.stroke('leafBright', b.w('light'), (p) => p.dot(0, 0));
  },
});
