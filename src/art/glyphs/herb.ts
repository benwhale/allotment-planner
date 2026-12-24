/**
 * Herbs: parsley, coriander, basil, thyme, sage, mint, chives. A low, textured mound built from
 * many small leaves. At the last stage it flowers: the leaves thin out and heads in the crop's
 * colour, each ringed in cream so that it reads in any colour, stand over the middle. For a leafy
 * herb that means it has bolted.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'herb',
  name: 'Herb',
  examples: 'Parsley, coriander, basil, thyme, sage, mint',
  accent: 'purple',
  typicalCm: 30,
  rowCm: 25,
  lastStage: 'over',
  picked: 3,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');
    if (stage === 1) return void b.seedLeaves('leafBright', 11, 7);

    const reach = [0, 0, 27, 45, 45][stage] ?? 45;
    const flowering = stage === 4;
    // Small leaves: a ring near the edge and a looser one inside it, all pointing outwards.
    const outer = stage === 2 || flowering ? 5 : b.by(6, 7, 8);
    const inner = stage === 2 ? 3 : flowering ? 0 : 4;
    const leaves = [
      ...b.spread(outer, 9).map((a) => ({ a, at: reach * 0.52 })),
      ...b.spread(inner, 14, 30).map((a) => ({ a, at: reach * 0.12 })),
    ].map((d) => ({ ...d, at: d.at * rand.range(0.86, 1.1), turn: rand.around(0, 22) }));
    const length = reach * b.by(0.36, 0.33, 0.3);
    const leaf = (only: (angle: number) => boolean) => (p: Pen) => {
      for (const d of leaves) {
        if (only(d.a)) p.spoon(...polar(0, 0, d.a, d.at), d.a + d.turn, length, length * 0.62);
      }
    };

    b.shadow(reach * 0.86);
    b.fill('leafDeep', (p) => p.frill(0, 0, reach, reach * 0.8, stage === 2 ? 6 : 8, b.turn, rand));
    b.fill(
      'leaf',
      leaf((a) => !b.lit(a)),
    );
    b.fill('leafBright', leaf(b.lit));
    if (flowering) {
      const heads = b.spread(4, 20, 45).map((a) => polar(0, 0, a, reach * rand.range(0.2, 0.5)));
      b.stroke('cream', b.by('heavy', 'heavy', 'bold'), (p) => {
        for (const [x, y] of heads) p.dot(x, y);
      });
      b.stroke('accent', b.by('bold', 'bold', 'mid'), (p) => {
        for (const [x, y] of heads) p.dot(x, y);
      });
    }
  },
});
