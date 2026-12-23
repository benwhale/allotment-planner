/**
 * Flowers grown among the vegetables: marigold, calendula, nasturtium, sweet William, dahlia. A
 * soft leafy mound that buds, then opens into blooms in the crop's colour with dark centres.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'flower',
  name: 'Flower',
  examples: 'Marigold, calendula, nasturtium, dahlia',
  accent: 'orange',
  typicalCm: 35,
  rowCm: 25,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');
    if (stage === 1) return void b.seedLeaves('leafBright', 12, 7.5);

    const reach = [0, 0, 27, 43, 44][stage] ?? 43;
    b.shadow(reach * 0.86);
    b.fill('leafDeep', (p) =>
      p.frill(0, 0, reach, reach * 0.74, stage === 2 ? 6 : 7, b.turn, rand),
    );
    b.fill('leafBright', (p) => {
      if (stage === 4) return;
      for (const a of b.spread(stage === 2 ? 3 : 4, 14, 20)) {
        if (b.facing(a) > -0.6)
          p.spoon(...polar(0, 0, a, reach * 0.1), a, reach * 0.62, reach * 0.3);
      }
    });
    if (stage === 2) return;

    const heads = b.spread(3, 16, 30).map((a, i) => ({
      at: polar(0, 0, a, reach * (i === 0 ? 0.1 : rand.range(0.5, 0.6))),
      big: i === 0,
    }));
    if (stage === 3) {
      // In bud: tight green knobs with the colour just showing.
      b.stroke('leafDeep', b.w('bold'), (p) => {
        for (const h of heads) p.dot(h.at[0], h.at[1]);
      });
      b.stroke('accent', b.w('light'), (p) => {
        for (const h of heads) p.dot(h.at[0], h.at[1]);
      });
      return;
    }
    b.fill('accent', (p) => {
      for (const h of heads) {
        const r = reach * (h.big ? 0.4 : 0.3);
        p.frill(h.at[0], h.at[1], r, r * 0.5, h.big ? 7 : 6, rand.range(0, 60), rand);
      }
    });
    b.stroke('redDeep', b.w('mid'), (p) => {
      for (const h of heads) p.dot(h.at[0], h.at[1]);
    });
  },
});
