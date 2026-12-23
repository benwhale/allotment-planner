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
  rowCm: 130,
  lastStage: 'ready',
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
    const fine = stage === 2 ? 9 : stage === 4 ? b.by(9, 10, 10) : b.by(10, 11, 12);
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
    if (stage === 4) {
      // Berries, each ringed in cream: a gooseberry is as green as the bush it hangs on.
      const berries = b.spread(4, 22, 10).map((a) => polar(0, 0, a, reach * rand.range(0.36, 0.8)));
      b.stroke('cream', b.by('heavy', 'bold', 'bold'), (p) => {
        for (const [x, y] of berries) p.dot(x, y);
      });
      b.stroke('accent', b.by('bold', 'mid', 'mid'), (p) => {
        for (const [x, y] of berries) p.dot(x, y);
      });
      return;
    }
    // Dabs of leaf where the light falls.
    b.stroke('leafBright', b.w(stage === 2 ? 'mid' : 'bold'), (p) => {
      for (const a of b.spread(5, 20, 200)) {
        const [x, y] = polar(-reach * 0.16, -reach * 0.2, a, reach * rand.range(0.12, 0.36));
        p.ray(x, y, a + rand.around(0, 40), reach * 0.1);
      }
    });
  },
});
