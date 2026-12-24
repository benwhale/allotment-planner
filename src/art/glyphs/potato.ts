/**
 * Potatoes. An earthed-up mound of soil with a clump of crinkled, deep green haulm on top, which
 * flowers when it is full grown. At the last stage the haulm is yellowing and dying back, and
 * tubers in the crop's colour show at the edge of the ridge: time to lift them.
 *
 * Potatoes stand closer in the row than they spread, so the mounds of a row overlap. The mound is
 * a ground layer in solid soil: laid before any plant, the mounds join into one ridge.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'potato',
  name: 'Potato',
  examples: 'First early, second early and maincrop potatoes',
  accent: 'straw',
  typicalCm: 50,
  rowCm: 30,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('tuber');

    // The ridge, lit from the sunny side.
    const mound = [0, 27, 37, 46, 46][stage] ?? 46;
    b.ground('earth', (p) => p.ellipse(-1.2, -1.6, mound, mound * 0.9, b.turn));

    const reach = [0, 13, 28, 43, 41][stage] ?? 43;
    if (stage === 1) {
      // The first shoots break through as a tight, dark rosette.
      b.shadow(reach * 0.8);
      b.fill('leafDeep', (p) => {
        for (const a of b.spread(4, 12)) p.spoon(0, 0, a, reach, reach * 0.6);
      });
      b.fill('leaf', (p) => p.circle(-0.6, -0.8, 3.5));
      return;
    }

    const dying = stage === 4;
    const leaves = (count: number, at: number, size: number, offset: number) =>
      b.spread(count, 9, offset).map((angle) => ({
        angle,
        at: at * rand.range(0.85, 1.1),
        size: size * rand.range(0.9, 1.08),
      }));
    const outer = leaves(dying ? 4 : stage === 2 ? 4 : 5, reach * 0.38, reach * 0.6, 0);
    // The newest leaves fill the middle; a young plant has one.
    const inner = leaves(stage === 2 ? 1 : 2, reach * 0.06, reach * 0.42, 36);
    const leaf = (p: Pen, l: { angle: number; at: number; size: number }) => {
      const [x, y] = polar(0, 0, l.angle, l.at);
      p.sprig(x, y, l.angle, l.size, 116);
    };

    b.shadow(reach * 0.84);
    b.fill('leafDeep', (p) => {
      for (const l of outer) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill(dying ? 'olive' : 'leaf', (p) => {
      for (const l of outer) if (b.lit(l.angle)) leaf(p, l);
      for (const l of inner) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill(dying ? 'straw' : 'leafBright', (p) => {
      for (const l of inner) if (b.lit(l.angle)) leaf(p, l);
    });
    if (stage === 2) return;
    if (stage === 3) {
      b.stroke('cream', b.w('mid'), (p) => {
        for (const a of b.spread(2, 40, 20)) p.dot(...polar(0, 0, a, rand.range(9, 24)));
      });
      return;
    }
    // Tubers at the foot of the ridge, on the side the light comes from.
    b.stroke('accent', b.w('bold'), (p) => {
      for (const a of [205, 240, 268])
        p.dot(...polar(0, 0, a + rand.around(0, 9), mound * rand.range(0.8, 0.92)));
    });
  },
});
