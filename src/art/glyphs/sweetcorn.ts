/**
 * Sweetcorn. A starburst of long strap leaves arching out from a tall stalk, each with a pale
 * midrib. At the last stage the straw-coloured tassel opens at the top and cobs in the crop's
 * colour sit against the stalk.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'sweetcorn',
  name: 'Sweetcorn',
  examples: 'Sweetcorn',
  accent: 'yellow',
  typicalCm: 45,
  rowCm: 40,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');
    if (stage === 1) {
      // A rolled spike that opens into two blades.
      b.stroke('shadow', b.w('light'), (p) => p.ray(2, 2.8, b.turn, 12), 'soft');
      b.fill('leafBright', (p) =>
        p.blade(0, 0, b.turn - 22, 17, 5).blade(0, 0, b.turn + 150, 13, 4.5),
      );
      return;
    }

    const reach = [0, 0, 31, 47, 48][stage] ?? 47;
    const tall = [0, 0, 0.3, 0.8, 1][stage] ?? 1;
    const width = b.by(8.5, 7, 6);
    const leaves = b.spread(stage === 2 ? 4 : b.by(6, 7, 8), 10).map((angle) => ({
      angle,
      length: reach * rand.range(0.76, 1),
      lean: rand.around(0, 5),
    }));
    const straps = (p: Pen, only: (angle: number) => boolean) => {
      for (const l of leaves) {
        if (only(l.angle)) p.blade(0, 0, l.angle, l.length, width, l.lean, 0.36);
      }
    };

    b.shadow(reach * 0.6, tall, 'ghost');
    b.fill('leafDeep', (p) => straps(p, (a) => !b.lit(a)));
    b.fill('leafBright', (p) => straps(p, b.lit));
    let ribs = stage === 4 ? 2 : leaves.length;
    b.stroke('leafPale', b.w('hair'), (p) => {
      for (const l of leaves) {
        if (b.lit(l.angle) && ribs-- > 0) p.sweep(0, 0, l.angle, l.length * 0.68, l.lean * 0.4);
      }
    });
    if (stage < 4) return void b.stroke('leafLime', b.w('mid'), (p) => p.dot(0, 0));

    // Cobs against the stalk, pale-edged so that they read in any colour, then the tassel above
    // everything.
    const cobs = b.spread(2, 30, 50);
    const cob = (p: Pen) => {
      for (const a of cobs) p.ray(...polar(0, 0, a, 9), a, 10);
    };
    b.stroke('cream', b.by('heavy', 'heavy', 'bold'), cob);
    b.stroke('accent', b.by('bold', 'bold', 'mid'), cob);
    b.stroke('strawLight', b.w('light'), (p) => {
      // Three lines through the stalk make a six-point tassel.
      for (const a of [0, 60, 120].map((k) => b.turn + k + rand.around(0, 10))) {
        const [x, y] = polar(0, 0, a, rand.range(11, 16));
        p.line(x, y, ...polar(0, 0, a + 180 + rand.around(0, 14), rand.range(11, 16)));
      }
    });
  },
});
