/**
 * The beet family: beetroot, chard, spinach, perpetual spinach. Upright, glossy, paddle-shaped
 * leaves, each with a bold midrib in the crop's colour. For beetroot the shoulder of the root
 * shows at the last stage.
 */
import { defineGlyph } from '../core/glyph';
import type { Pen } from '../core/pen';

export const glyph = defineGlyph({
  key: 'beet',
  name: 'Beet',
  examples: 'Beetroot, chard, spinach, perpetual spinach',
  accent: 'beet',
  typicalCm: 18,
  rowCm: 10,
  lastStage: 'ready',
  // Chard and spinach are cut leaf by leaf, and have no root to show.
  picked: { 'cut-and-come-again': 3 },
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');
    if (stage === 1) {
      // Narrow seed leaves on a stem that is already the crop's colour.
      b.seedLeaves('leafBright', 15, 5.5);
      b.stroke('accent', b.w('light'), (p) => p.dot(0, 0));
      return;
    }

    const reach = [0, 0, 30, 46, 48][stage] ?? 46;
    const count = stage === 2 ? 4 : stage === 4 ? b.by(5, 6, 6) : b.by(5, 6, 7);
    const leaves = b.spread(count, 9).map((angle) => ({
      angle,
      length: reach * rand.range(0.82, 1),
      lean: rand.around(0, 4),
    }));
    const width = reach * b.by(0.4, 0.36, 0.33);
    const paddles = (p: Pen, only: (angle: number) => boolean) => {
      for (const l of leaves) if (only(l.angle)) p.spoon(0, 0, l.angle, l.length, width, l.lean);
    };

    b.shadow(reach * 0.78);
    b.fill('leafDeep', (p) => paddles(p, (a) => !b.lit(a)));
    b.fill('leaf', (p) => paddles(p, b.lit));
    // The gloss: a pale streak beside the rib of each leaf that faces the sun.
    b.stroke('leafLime', b.w('hair'), (p) => {
      for (const l of leaves) {
        if (b.lit(l.angle)) p.sweep(0, 0, l.angle - 9, l.length * 0.62, l.lean * 0.3);
      }
    });
    b.stroke('accent', b.w('fine'), (p) => {
      for (const l of leaves) p.sweep(0, 0, l.angle, l.length * 0.8, l.lean * 0.45);
    });
    if (stage === 4) {
      // The shoulder of the root, with a pale edge so that it reads in any colour.
      b.fill('cream', (p) => p.circle(0, 0, 15.5));
      b.fill('accent', (p) => p.circle(0, 0, 13));
      b.stroke('white', b.w('fine'), (p) => p.ring(0, 0, 8, 190, 262), 'veil');
    }
  },
});
