/**
 * Soft fruit bushes: currants, gooseberries, blueberries. A rounded bush of small leaves: a finely
 * scalloped dome, lighter towards the sun, with dabs of leaf catching the light. Berries in the
 * crop's colour at the last stage.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'soft-fruit',
  name: 'Soft fruit bush',
  examples: 'Blackcurrant, redcurrant, gooseberry, blueberry',
  accent: 'berry',
  typicalCm: 130,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('whip');
    if (stage === 1) {
      // A year-old bush: a few stems, each with a tuft of leaves.
      const stems = b.spread(4, 16).map((a) => ({ a, tip: polar(0, 0, a, rand.range(11, 16)) }));
      b.shadow(13, 0.2);
      b.stroke('woodDeep', b.w('fine'), (p) => {
        for (const s of stems) p.line(0, 0, s.tip[0], s.tip[1]);
      });
      b.fill('leafBright', (p) => {
        for (const s of stems) p.sprig(s.tip[0], s.tip[1], s.a, 9, 160);
      });
      return;
    }

    const reach = [0, 0, 30, 47, 47][stage] ?? 47;
    const fine = stage === 2 ? 9 : b.by(10, 11, 12);
    b.shadow(reach * 0.9, 0.3);
    b.fill('leafDeep', (p) => p.frill(0, 0, reach, reach * 0.9, fine, b.turn, rand));
    b.fill('leaf', (p) =>
      p.frill(
        -reach * 0.09,
        -reach * 0.12,
        reach * 0.76,
        reach * 0.66,
        fine - 3,
        b.turn + 20,
        rand,
      ),
    );
    // Dabs of leaf where the light falls.
    b.stroke('leafBright', b.w(stage === 2 ? 'mid' : 'bold'), (p) => {
      for (const a of b.spread(stage === 4 ? b.by(3, 3, 2) : 5, 20, 200)) {
        const [x, y] = polar(-reach * 0.16, -reach * 0.2, a, reach * rand.range(0.12, 0.36));
        p.ray(x, y, a + rand.around(0, 40), reach * 0.1);
      }
    });
    if (stage === 4) {
      b.stroke('accent', b.w('mid'), (p) => {
        for (const a of b.spread(4, 22, 10)) {
          p.dot(...polar(0, 0, a, reach * rand.range(0.4, 0.84)));
        }
      });
    }
  },
});
