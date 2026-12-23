/**
 * Herbs: parsley, coriander, basil, thyme, sage, mint, chives. A low, textured mound built from
 * many small dabs of leaf. At the last stage it flowers in the crop's colour, which for a leafy
 * herb means it has bolted.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'herb',
  name: 'Herb',
  examples: 'Parsley, coriander, basil, thyme, sage, mint',
  accent: 'purple',
  typicalCm: 30,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');
    if (stage === 1) return void b.seedLeaves('leafBright', 11, 7);

    const reach = [0, 0, 27, 45, 45][stage] ?? 45;
    // Dabs of leaf: a ring near the edge and a looser one inside it, all pointing outwards.
    const outer = stage === 2 ? 5 : b.by(6, 7, 8) - (stage === 4 ? 1 : 0);
    const inner = stage === 2 ? 3 : stage === 4 ? 3 : 4;
    const dabs = [
      ...b.spread(outer, 9).map((a) => ({ a, at: reach * 0.62 })),
      ...b.spread(inner, 14, 30).map((a) => ({ a, at: reach * 0.24 })),
    ].map((d) => ({ ...d, at: d.at * rand.range(0.86, 1.1), turn: rand.around(0, 22) }));
    const dab = b.w(stage === 2 ? 'mid' : 'bold');
    const length = reach * 0.2;

    b.shadow(reach * 0.86);
    b.fill('leafDeep', (p) => p.frill(0, 0, reach, reach * 0.8, stage === 2 ? 6 : 8, b.turn, rand));
    b.stroke('leaf', dab, (p) => {
      for (const d of dabs) if (!b.lit(d.a)) p.ray(...polar(0, 0, d.a, d.at), d.a + d.turn, length);
    });
    b.stroke('leafBright', dab, (p) => {
      for (const d of dabs) if (b.lit(d.a)) p.ray(...polar(0, 0, d.a, d.at), d.a + d.turn, length);
    });
    if (stage === 4) {
      b.stroke('accent', b.w('light'), (p) => {
        for (const a of b.spread(3, 26, 15))
          p.dot(...polar(0, 0, a, reach * rand.range(0.2, 0.72)));
      });
    }
  },
});
