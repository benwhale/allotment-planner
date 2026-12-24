/**
 * Brassicas: cabbage, kale, sprouting broccoli, cauliflower, sprouts. A rosette of broad, blue-green
 * leaves that overlap like roof tiles, with pale ribs. At the last stage the head shows in the
 * crop's colour: purple spears, a cream curd, a green heart.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';
import { rng } from '../core/rng';

export const glyph = defineGlyph({
  key: 'brassica',
  name: 'Brassica',
  examples: 'Cabbage, kale, sprouting broccoli, cauliflower',
  accent: 'purple',
  typicalCm: 60,
  rowCm: 50,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');

    if (stage === 1) {
      // Two kidney-shaped seed leaves and the first true leaf between them.
      b.seedLeaves('leafBright', 14, 11);
      b.fill('sage', (p) => p.spoon(0, 0, b.turn + 90, 9, 7));
      return;
    }

    const young = stage === 2;
    const reach = young ? 31 : 48;
    const ring = (count: number, length: number, width: number, offset: number) =>
      b.spread(count, 7, offset).map((angle) => ({
        angle,
        length: length * rand.range(0.9, 1),
        width: width * rand.range(0.94, 1.06),
        lean: rand.around(0, 3),
      }));
    const outer = ring(young ? 5 : b.by(5, 6, 7), reach, reach * 0.64, 0);
    const inner = young ? [] : ring(b.by(3, 4, 5), 30, 21, 40);

    b.shadow(reach * 0.84);
    b.fill('sageDeep', (p) => {
      for (const l of outer) if (!b.lit(l.angle)) p.spoon(0, 0, l.angle, l.length, l.width, l.lean);
    });
    b.fill('sage', (p) => {
      for (const l of outer) if (b.lit(l.angle)) p.spoon(0, 0, l.angle, l.length, l.width, l.lean);
      for (const l of inner) if (!b.lit(l.angle)) p.spoon(0, 0, l.angle, l.length, l.width, l.lean);
    });
    b.fill('sageLight', (p) => {
      for (const l of inner) if (b.lit(l.angle)) p.spoon(0, 0, l.angle, l.length, l.width, l.lean);
      if (stage !== 4) p.circle(0, 0, young ? 6 : 9);
    });

    if (stage === 4) {
      // The head: a knobbly dome in the crop's colour, with a few highlights. The leaves round it
      // are pale, so it sits in a deep shade that shows a cauliflower as well as a red cabbage.
      const knobs = rand.int(1, 1e6);
      const dome = (edge: number) => (p: Pen) =>
        p.frill(0, 0, 17 + edge, 12 + edge, 6, b.turn, rng(knobs));
      b.fill('sageDeep', dome(b.by(7, 4, 3)));
      b.fill('accent', dome(0));
      b.stroke(
        'white',
        b.w('fine'),
        (p) => {
          for (const a of b.spread(3, 30)) p.dot(...polar(-2, -3, a, 6));
        },
        'veil',
      );
      return;
    }
    b.stroke('silver', b.w('hair'), (p) => {
      for (const l of outer) {
        const [fx, fy] = polar(0, 0, l.angle, young ? 5 : 8);
        const [tx, ty] = polar(0, 0, l.angle, l.length * 0.72);
        p.arcTo(fx, fy, tx, ty, l.lean * 0.4);
      }
    });
  },
});
